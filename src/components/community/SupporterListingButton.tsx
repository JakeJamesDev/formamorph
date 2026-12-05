import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check, Download, Loader2, LogIn, RefreshCw } from 'lucide-react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { i18n } from '@/i18n/instance';

import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { PATREON_TONE, PatreonIcon } from '@/components/PatreonMark';
import { Tip } from '@/components/ui/tooltip';
import { WorldActionButton } from '@/components/WorldActionButton';
import { toastError } from '@/lib/linkToast';
import { useMountedRef } from '@/lib/useMountedRef';
import { supporterContent } from '@/lib/supporterContent';
import { supporterListingAction, type SupporterListingAction } from '@/lib/supporterListingAction';
import type { DownloadState } from '@/lib/downloadState';
import { offerNewerContentUpdate } from '@/lib/needsVersion';
import { listingNeed, type ListingNeed } from '@/lib/listingFormat';
import type { WorldRecord } from '@/components/WorldDetails';

interface SupporterListingButtonProps {
  world: WorldRecord;
  kind: string;
  signedIn: boolean;
  /** Sends a signed-out reader to sign-in. */
  onSignIn?: (world: WorldRecord) => void;
  /** `card` is the corner icon on a thumbnail; `details` is the full-width button. */
  variant: 'card' | 'details';
  /** A world's state in the world store, which picks Download, Update or Re-download. */
  downloadState?: DownloadState;
  /** Starts a world's download. Without it a world's button is inert. */
  onDownload?: (world: WorldRecord, state: DownloadState) => void;
  /** What this app lacks for the listing. Read from the listing when absent. */
  need?: ListingNeed;
}

function actionLabel(t: TFunction<'shared'>, action: SupporterListingAction): string {
  switch (action) {
    case 'sign-in': return t(($) => $.shared.community.supporterListing.labels.signIn);
    case 'checking': return t(($) => $.shared.community.supporterListing.labels.checking);
    case 'install': return t(($) => $.shared.community.supporterListing.labels.install);
    case 'installed': return t(($) => $.shared.community.supporterListing.labels.installed);
    case 'download': return t(($) => $.shared.community.supporterListing.labels.download);
    case 'update': return t(($) => $.shared.community.supporterListing.labels.update);
    case 'redownload': return t(($) => $.shared.community.supporterListing.labels.redownload);
    case 'unsupported': return t(($) => $.shared.community.supporterListing.labels.unsupported);
    case 'patreon': return 'Patreon';
    case 'upgrade': return t(($) => $.shared.community.supporterListing.labels.upgrade);
  }
}

function actionTip(t: TFunction<'shared'>, action: SupporterListingAction): string {
  switch (action) {
    case 'sign-in': return t(($) => $.shared.community.supporterListing.tips.signIn);
    case 'checking': return t(($) => $.shared.community.supporterListing.tips.checking);
    case 'install': return t(($) => $.shared.community.supporterListing.tips.install);
    case 'installed': return t(($) => $.shared.community.supporterListing.tips.installed);
    case 'download': return t(($) => $.shared.community.supporterListing.tips.download);
    case 'update': return t(($) => $.shared.community.supporterListing.tips.update);
    case 'redownload': return t(($) => $.shared.community.supporterListing.tips.redownload);
    case 'unsupported': return t(($) => $.shared.community.supporterListing.tips.unsupported);
    case 'patreon': return t(($) => $.shared.community.supporterListing.tips.patreon);
    case 'upgrade': return t(($) => $.shared.community.supporterListing.tips.upgrade);
  }
}

const ICONS = { 'sign-in': LogIn, checking: Loader2, install: Download, installed: Check, download: Download, update: Download, redownload: RefreshCw, unsupported: Download, patreon: PatreonIcon, upgrade: PatreonIcon } as const;

/** The actions that bring content in, which a listing this app cannot read refuses. */
const takesContent: readonly SupporterListingAction[] = ['install', 'download', 'update', 'redownload'];

const subscribe = supporterContent.subscribe;
const getSnapshot = supporterContent.getSnapshot;

type ActionProps = Pick<SupporterListingButtonProps, 'world' | 'kind' | 'signedIn' | 'downloadState'>;

function useSupporterListingAction({ world, kind, signedIn, downloadState }: ActionProps): SupporterListingAction {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  return supporterListingAction({ signedIn, kind, id: String(world._id || world.id), snapshot, downloadState, listing: world });
}

/** Shows `children` only while the listing's button offers content, which is when a needs-version state applies. */
export function SupporterNeedsVersion({ children, ...props }: ActionProps & { children: ReactNode }) {
  return takesContent.includes(useSupporterListingAction(props)) ? <>{children}</> : null;
}

/** The one button that replaces Download on a Supporter-only listing. */
export function SupporterListingButton({ world, kind, signedIn, onSignIn, variant, downloadState, onDownload, need = listingNeed(world) }: SupporterListingButtonProps) {
  const { t } = useTranslation('shared');
  const [installing, setInstalling] = useState(false);
  const mounted = useMountedRef();
  const id = String(world._id || world.id);
  const action = useSupporterListingAction({ world, kind, signedIn, downloadState });
  const refused = Boolean(need) && takesContent.includes(action);
  // The same rule as `offeredState`, in this button's action names.
  const shown: SupporterListingAction = refused && action === 'update' ? 'redownload' : action;
  const opensPatreon = action === 'patreon' || action === 'upgrade';
  const worldAction = action === 'download' || action === 'update' || action === 'redownload';
  const inert = refused || action === 'checking' || action === 'installed' || action === 'unsupported' || installing
    || (worldAction && !onDownload)
    || (action === 'sign-in' && !onSignIn);
  const Icon = installing ? Loader2 : ICONS[shown];
  const label = installing
    ? (worldAction
      ? t(($) => $.shared.community.supporterListing.downloading)
      : t(($) => $.shared.community.supporterListing.installing))
    : actionLabel(t, shown);

  const press = async () => {
    if (action === 'sign-in') onSignIn?.(world);
    else if (opensPatreon) {
      // eslint-disable-next-line i18next/no-literal-string -- window target and features, not text
      window.open(PATREON_PAGE_URL, '_blank', 'noopener');
      // A stale check may hide a pledge already made; this one lands by the time the player is back.
      void supporterContent.refresh();
    }
    else if (worldAction) {
      setInstalling(true);
      try {
        await onDownload?.(world, downloadState ?? 'none');
      } finally {
        if (mounted.current) setInstalling(false);
      }
    }
    else if (action === 'install') {
      setInstalling(true);
      try {
        await supporterContent.install(id);
        toast.success(world.name
          ? i18n.t(($) => $.shared.community.supporterListing.installedNamed, { name: world.name })
          : i18n.t(($) => $.shared.community.supporterListing.installedUnnamed));
      } catch (error) {
        if (!offerNewerContentUpdate(error, world.min_version as string | undefined)) {
          toastError(error, i18n.t(($) => $.shared.community.supporterListing.installFailed));
        }
      } finally {
        if (mounted.current) setInstalling(false);
      }
    }
  };

  if (variant === 'card') {
    return (
      <Tip tip={actionTip(t, shown)}>
        <button
          disabled={inert}
          onClick={(e) => { e.stopPropagation(); void press(); }}
          className="p-1 rounded bg-overlay/50 text-white hover:bg-overlay/70 disabled:opacity-60 opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={label}
        >
          <Icon className={installing || action === 'checking' ? 'h-5 w-5 animate-spin' : 'h-5 w-5'} />
        </button>
      </Tip>
    );
  }

  return (
    <WorldActionButton tone={opensPatreon ? PATREON_TONE : 'sky'} disabled={inert} onClick={() => void press()}>
      <Icon className={installing || action === 'checking' ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} /> {label}
    </WorldActionButton>
  );
}
