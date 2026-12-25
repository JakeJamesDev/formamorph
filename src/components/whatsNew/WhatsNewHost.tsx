import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { i18n } from '@/i18n/instance';
import bundledSummary from 'virtual:whats-new-summary';
import bundledRecent from 'virtual:whats-new-recent';
import { APP_VERSION } from '@/lib/version';
import { useSettings } from '@/contexts/SettingsContext';
import type { UpdateChecker } from '@/hooks/useUpdateChecker';
import { useAppUpdateChecker } from '@/contexts/UpdateCheckerContext';
import { updateBridge } from '@/lib/updates/updateBridge';
import type { UpdateState } from '@/lib/updates/updateState';
import { releaseBodies } from '@/services/UpdateService';
import { pickSummary } from '@/lib/whatsNew/summarySource';
import { summaryVersion } from '@/lib/whatsNew/releaseKind';
import type { ReleaseSummary } from '@/lib/whatsNew/releaseSummary';
import { useDevRoute } from '@/lib/devRouter';
import { useMountedRef } from '@/lib/useMountedRef';
import { WHATS_NEW_DEV_STATES, type WhatsNewDevState as DevState } from './whatsNewDevStates';
import { WhatsNewContext, applyLabel } from './whatsNewContext';
import { WhatsNewDialog, type SummaryState, type WhatsNewTab, type WhatsNewUpdate } from './WhatsNewDialog';

/** How long What's New waits for the GitHub release before it falls back. */
const SUMMARY_TIMEOUT_MS = 4000;

interface HostProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
  /** Tests shorten the GitHub wait. */
  summaryTimeoutMs?: number;
}

/** What's New for the main menu: one dialog every footer version button opens. `open` is the caller's, so
 *  startup prompts can wait on it. */
export function WhatsNewHost(props: HostProps) {
  return updateBridge() ? <BridgeHost {...props} /> : <WebHost {...props} />;
}

function BridgeHost(props: HostProps) {
  const { setUpdateChannel } = useSettings();
  const checker = useAppUpdateChecker();
  if (!checker) throw new Error('WhatsNewHost needs an UpdateCheckerProvider on a bridge build');
  const { state, check, download } = checker;
  const { onOpenChange } = props;
  const update = useMemo<WhatsNewUpdate>(() => ({
    state,
    applyLabel: applyLabel(),
    onCheck: check,
    // A copy with no launcher keeps the dialog open: its steps follow the browser download.
    onDownload: () => { download(); if (!state.missingLauncher) onOpenChange(false); },
    onChannelChange: setUpdateChannel,
  }), [state, check, download, onOpenChange, setUpdateChannel]);
  return <HostCore {...props} checker={checker} update={update} />;
}

function WebHost(props: HostProps) {
  return <HostCore {...props} checker={null} update={null} />;
}

interface DevOverride {
  summary: SummaryState;
  preview: ReleaseSummary | null;
  update: WhatsNewUpdate | null;
  /** The canned installed version; the build's own when absent. */
  version?: string;
}

/** The dev route's seed summary, and a Patch Release of it. */
const DEV_SEED_VERSION = '3.7.0';
const DEV_PATCH_VERSION = '3.7.1';

function HostCore({ open, onOpenChange, children, summaryTimeoutMs = SUMMARY_TIMEOUT_MS, checker, update }: HostProps & {
  checker: UpdateChecker | null;
  update: WhatsNewUpdate | null;
}) {
  const [summary, setSummary] = useState<SummaryState>({ status: 'loading' });
  const [tab, setTab] = useState<WhatsNewTab>('new');
  const [dev, setDev] = useState<DevOverride | null>(null);
  const [fetchedPreview, setFetchedPreview] = useState<ReleaseSummary | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const resolving = useRef(false);
  const mounted = useMountedRef();
  const devRoute = useDevRoute();

  // The newest available release is the one Download installs. Its body comes from the live list, then the
  // cache, never the bundle, and the link shows only when it renders.
  const available = update?.state.phase === 'available' ? update.state.latestVersion ?? null : null;
  const previewVersion = open && !dev ? available : null;
  useEffect(() => {
    setFetchedPreview(null);
    if (!previewVersion) return;
    let stale = false;
    void releaseBodies(previewVersion, summaryTimeoutMs).then(({ live, cached }) => {
      if (stale || !mounted.current) return;
      setFetchedPreview(pickSummary({ github: live, cache: cached, bundled: null }, previewVersion));
    });
    return () => { stale = true; };
  }, [previewVersion, summaryTimeoutMs, mounted]);
  const preview = dev ? dev.preview : fetchedPreview;
  useEffect(() => { if (!preview) setPreviewing(false); }, [preview]);

  // The summary resolves once, on first open: GitHub, then the cached release, then the bundled file. A Patch
  // Release reads all three from its Feature Release.
  useEffect(() => {
    if (!open || resolving.current) return;
    resolving.current = true;
    const version = summaryVersion(APP_VERSION);
    void releaseBodies(version, summaryTimeoutMs).then(({ live, cached }) => {
      if (!mounted.current) return;
      const picked = pickSummary({ github: live, cache: cached, bundled: bundledSummary }, version);
      if (picked) setSummary({ status: 'ready', summary: picked });
      else {
        setSummary({ status: 'none' });
        setTab('recent');
      }
    });
  }, [open, summaryTimeoutMs, mounted]);

  // DEV: `#dev?modal=whatsNew&tab=web|upToDate|update|missingLauncher|patch` opens on the seed summary and a canned update state.
  // A plain DEV branch, so the build drops the seed import.
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'whatsNew') {
      // eslint-disable-next-line i18next/no-literal-string -- a dev state id, not text
      const state = (WHATS_NEW_DEV_STATES as readonly string[]).includes(devRoute.tab ?? '') ? devRoute.tab as DevState : 'web';
      import('../../../docs/whats-new/3.7.0.md?raw').then((seed) => {
        if (!mounted.current) return;
        const picked = pickSummary({ github: null, cache: null, bundled: seed.default }, DEV_SEED_VERSION);
        // The canned update is v3.8.0; its preview reuses the seed under that title.
        const next = pickSummary({ github: seed.default.replace('v3.7.0', 'v3.8.0'), cache: null, bundled: null }, '3.8.0');
        setDev({
          summary: picked ? { status: 'ready', summary: picked } : { status: 'none' },
          preview: state === 'update' || state === 'missingLauncher' ? next : null,
          update: state === 'web' || state === 'patch' ? null : devUpdate(state),
          version: state === 'patch' ? DEV_PATCH_VERSION : undefined,
        });
        setTab('new');
        onOpenChange(true);
      }).catch((e: unknown) => console.error('whatsNew dev route', e));
    }
  }, [devRoute?.modal, devRoute?.tab, mounted, onOpenChange]);

  const openWhatsNew = useCallback(() => onOpenChange(true), [onOpenChange]);
  const context = useMemo(() => ({ openWhatsNew, checker }), [openWhatsNew, checker]);

  return (
    <WhatsNewContext.Provider value={context}>
      {children}
      <WhatsNewDialog
        open={open}
        onOpenChange={onOpenChange}
        version={dev?.version ?? APP_VERSION}
        summary={dev?.summary ?? summary}
        recent={bundledRecent}
        update={dev ? dev.update : update}
        tab={tab}
        onTabChange={setTab}
        preview={preview}
        previewing={previewing}
        onPreviewingChange={setPreviewing}
      />
    </WhatsNewContext.Provider>
  );
}

/** A canned bridge build for the dev route; its buttons do nothing. */
function devUpdate(state: Exclude<DevState, 'web' | 'patch'>): WhatsNewUpdate {
  const updateState: UpdateState = state === 'update' || state === 'missingLauncher'
    ? { phase: 'available', currentVersion: APP_VERSION, channel: 'stable', latestVersion: 'v3.8.0', missingLauncher: state === 'missingLauncher' }
    : { phase: 'up-to-date', currentVersion: APP_VERSION, channel: 'stable' };
  const noop = () => {};
  return { state: updateState, applyLabel: i18n.t(($) => $.game.whatsNew.updateAndRestart), onCheck: noop, onDownload: noop, onChannelChange: noop };
}
