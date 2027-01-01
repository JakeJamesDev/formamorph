import { toast } from 'react-toastify';
import { PATREON_OFFERS_ENABLED } from '@/lib/featureFlags';
import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { hostedSession, type HostedSession } from '@/lib/hostedAi/hostedSession';
import { isSpent, pendingWarning } from '@/lib/hostedAi/hostedAllowance';
import {
  cantFitText, hostedOpenInEditorLabel, hostedSeeTiersLabel, hostedStateCopy, hostedWarningText, hostedSwitchBackLabel,
  hostedSupportLabel, openEngineSettingsLabel, type CantFitSubject,
} from '@/lib/hostedAi/hostedCopy';
import { requestSurfaceOutside } from '@/lib/surface/outsideSurfaceRequest';
import type { SurfaceRoute } from '@/lib/surface/surfaceRoute';
import type { CantFit } from '@/lib/hostedAi/hostedPromptCount';
import { CANT_FIT_TURN_TOAST_ID, type CantFitTurn } from '@/lib/hostedAi/cantFitTurn';
import type { HostedState } from '@/lib/hostedAi/hostedState';
import { openExternal } from '@/lib/openExternal';

/** The built-in engine's panel, with Context Size pulsed, whatever preset is active. */
// eslint-disable-next-line no-restricted-syntax -- surface and target ids
export const ENGINE_SETTINGS_ROUTE: SurfaceRoute = { id: 'settingsEndpoints.engine', target: 'context-size' };

const OPTIONS = { position: 'top-right', autoClose: 12000, closeOnClick: false, pauseOnHover: true, draggable: true } as const;

function NoticeBody({ text, actions }: { text: string; actions: { label: string; run: () => void }[] }) {
  return (
    <div className="flex flex-col items-start gap-1" data-hosted-notice>
      <span>{text}</span>
      <div className="flex gap-3">
        {actions.map((a) => (
          <button key={a.label} type="button" className="text-meta underline" onClick={a.run}>{a.label}</button>
        ))}
      </div>
    </div>
  );
}

const support = () => (PATREON_OFFERS_ENABLED ? [{ label: hostedSupportLabel(), run: () => openExternal(PATREON_PAGE_URL) }] : []);

/** Toasts the notice for a crossed threshold. */
export function showWarningNotice(threshold: number, hosted: HostedState | null): void {
  // eslint-disable-next-line i18next/no-literal-string -- toast id, never shown
  toast.info(<NoticeBody text={hostedWarningText(threshold, hosted)} actions={support()} />, { ...OPTIONS, toastId: `hosted-warning-${threshold}` });
}

/** Toasts the end-of-allowance notice with its two actions. */
export function showExhaustedNotice(hosted: HostedState | null, switchBack: () => void): void {
  const reason = hostedStateCopy('exhausted', hosted?.resetAt)?.reason ?? '';
  toast.warn(
    <NoticeBody text={reason} actions={[{ label: hostedSwitchBackLabel(), run: switchBack }, ...support()]} />,
    { ...OPTIONS, autoClose: false, toastId: 'hosted-exhausted' },
  );
}

/**
 * Toasts the message for a request over its window, with what it needs and what the window holds. A game turn
 * names its subject and offers the World Editor; anything else reads as a prompt. The built-in engine's form offers
 * its settings. The tier link shows only for Formamorph AI with a larger tier. A repeat replaces the open toast of its form, so it never shows stale numbers.
 */
export function showCantFitNotice(over: CantFit, turn?: CantFitTurn): void {
  const subject: CantFitSubject = turn?.subject ?? { kind: 'prompt' };
  // eslint-disable-next-line i18next/no-literal-string -- toast id, never shown
  const toastId = turn ? CANT_FIT_TURN_TOAST_ID : 'hosted-cant-fit';
  const actions = [
    ...(turn ? [{ label: hostedOpenInEditorLabel(), run: () => { toast.dismiss(toastId); turn.openEditor(); } }] : []),
    ...(over.source === 'engine' ? [{ label: openEngineSettingsLabel(), run: () => { toast.dismiss(toastId); requestSurfaceOutside(ENGINE_SETTINGS_ROUTE); } }] : []),
    ...(PATREON_OFFERS_ENABLED && over.source === 'hosted' && over.largerTier ? [{ label: hostedSeeTiersLabel(), run: () => openExternal(PATREON_PAGE_URL) }] : []),
  ];
  const body = <NoticeBody text={cantFitText(subject, over)} actions={actions} />;
  if (toast.isActive(toastId)) toast.update(toastId, { render: body });
  else toast.warn(body, { ...OPTIONS, toastId });
}

/**
 * Raises the allowance notice a committed turn earned: the end-of-allowance one at the cap, else the highest
 * unacknowledged threshold. Runs once per commit, never during a stream, and only for a turn that used
 * Formamorph AI.
 */
export function showHostedNotices(switchBack: () => void, session: HostedSession = hostedSession): void {
  if (!session.takeUsageNoted()) return;
  session.settleTurn();
  const hosted = session.getSnapshot().hosted;
  if (isSpent(hosted)) {
    if (session.claimExhaustedNotice()) showExhaustedNotice(hosted, switchBack);
    return;
  }
  const threshold = pendingWarning(hosted, session.shownWarnings());
  if (threshold === null) return;
  showWarningNotice(threshold, hosted);
  void session.acknowledgeWarning(threshold);
}
