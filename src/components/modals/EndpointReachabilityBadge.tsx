import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '@/contexts/SettingsContext';
import { useEndpointReachable, type ReachabilityTarget } from '@/lib/useEndpointReachable';
import type { EndpointProbe } from '@/lib/useAiReachable';
import { useMountedRef } from '@/lib/useMountedRef';
import { cn } from '@/lib/utils';
import { isHostedChatUrl } from '@/lib/hostedAi/hostedUrls';
import type { HostedPresetState } from '@/lib/hostedAi/refusals';

/**
 * One probe outcome as a dot, a line and Recheck. `unknownModel` is a reachable server that can't serve the
 * configured model, so it reads as a warning rather than an outage. A null `status` while not checking is
 * "Not checked".
 */
export function EndpointReachabilityView({ status, checking, model, onRecheck }: {
  status: EndpointProbe | null;
  checking: boolean;
  model: string;
  onRecheck: () => void;
}) {
  const { t } = useTranslation('game');
  const state = checking
    ? { dot: 'bg-muted-foreground animate-pulse', text: t(($) => $.game.endpointReachabilityBadge.checking), tone: 'text-muted-foreground' }
    : status === 'ok'
      ? { dot: 'bg-success', text: t(($) => $.game.endpointReachabilityBadge.reachable), tone: 'text-muted-foreground' }
      : status === 'unknownModel'
        ? {
          dot: 'bg-warning',
          text: model.trim()
            ? t(($) => $.game.endpointReachabilityBadge.reachableNoModelNamed, { model })
            : t(($) => $.game.endpointReachabilityBadge.reachableNoModel),
          tone: 'text-warning',
        }
        : status === 'unreachable'
          ? { dot: 'bg-destructive', text: t(($) => $.game.endpointReachabilityBadge.didntAnswer), tone: 'text-destructive' }
          : { dot: 'bg-muted-foreground', text: t(($) => $.game.endpointReachabilityBadge.notChecked), tone: 'text-muted-foreground' };

  return (
    <div className="flex min-w-0 items-center gap-2 text-meta">
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', state.dot)} />
      <span className={cn('min-w-0 truncate', state.tone)}>{state.text}</span>
      <RecheckButton onClick={onRecheck} disabled={checking}>{t(($) => $.game.endpointReachabilityBadge.recheck)}</RecheckButton>
    </div>
  );
}

/** The underlined Recheck link that reachability and capability rows share. */
export function RecheckButton({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="shrink-0 text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/** A read's outcome as a probe's. Null where nothing was read; every refusal still means the server answered. */
function hostedProbe(state: HostedPresetState, read: boolean): EndpointProbe | null {
  if (state === 'signed-out' || !read) return null;
  return state === 'unavailable' ? 'unreachable' : 'ok';
}

/** Formamorph AI's badge, from a read of the hosted state, which spends no allowance. `state` overrides the live one. */
export function HostedReachabilityBadge({ state }: { state?: HostedPresetState }) {
  const { hostedAi, refreshHostedState } = useSettings();
  const mounted = useMountedRef();
  const unread = hostedAi.readCount === 0;
  const [checking, setChecking] = useState(!state && unread);
  const recheck = useCallback(() => {
    setChecking(true);
    void refreshHostedState().finally(() => { if (mounted.current) setChecking(false); });
  }, [refreshHostedState, mounted]);

  // Reads once per session, as a probe does; only Recheck reads again.
  useEffect(() => {
    if (!state && unread) recheck();
  }, [state, unread, recheck]);

  return (
    <EndpointReachabilityView
      status={state ? hostedProbe(state, true) : hostedProbe(hostedAi.presetState, !unread)}
      checking={checking}
      model=""
      onRecheck={recheck}
    />
  );
}

function ProbedReachabilityBadge({ target }: { target: ReachabilityTarget }) {
  const { status, checking, recheck } = useEndpointReachable(
    target.url, target.apiToken, target.model, target.enabled, target.provider ?? 'text',
  );
  if (!target.enabled) return null;
  return <EndpointReachabilityView status={status} checking={checking} model={target.model} onRecheck={recheck} />;
}

/** Whether one named endpoint is actually answering. A disabled target draws nothing and sends no probe. */
export function EndpointReachabilityBadge({ target }: { target: ReachabilityTarget }) {
  if (target.enabled && (target.provider ?? 'text') === 'text' && isHostedChatUrl(target.url)) return <HostedReachabilityBadge />;
  return <ProbedReachabilityBadge target={target} />;
}
