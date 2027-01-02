import { memo, useRef, type ReactNode } from 'react';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { EditorModeProvider } from '@/components/EditorModeProvider';
import { useDevRoute } from '@/lib/devRouter';
import { useTouring } from '@/lib/authoringTour/progress';
import type { EditorMode } from '@/lib/editorMode';
import { editorTabsFor } from '../worldEditorTabs';

export interface ModeGateProps {
  initialTab?: string;
  requestKey?: string;
  children: ReactNode;
}

/** The editor's Simple/Advanced preference. The DEV dev-router's `mode` param seeds it,
 *  so verification can open in either mode without touching localStorage first. */
export function ModeGateBody({ initialTab, requestKey, children }: ModeGateProps) {
  const devRoute = useDevRoute();
  // The Authoring Tour shows Simple while it runs on this world, without touching the stored preference.
  const worldId = useDerivedWorld('worldId');
  const touring = useTouring(worldId);
  // A request for a tab Simple hides is a request for Advanced.
  const requestedMode: EditorMode | undefined = initialTab && !editorTabsFor(false).some((t) => t.value === initialTab)
    ? 'advanced'
    : undefined;
  const forcedMode = import.meta.env.DEV && (devRoute?.mode === 'simple' || devRoute?.mode === 'advanced')
    ? devRoute.mode
    : requestedMode;
  // Each parsed route is a fresh object, so this counts navigations — a `goto` with the same mode still
  // re-applies it, which a mount-time seed alone would miss once the switch had been clicked.
  const nonce = useRef(0);
  const lastRoute = useRef(devRoute);
  const lastRequest = useRef(requestKey);
  if (lastRoute.current !== devRoute || lastRequest.current !== requestKey) {
    lastRoute.current = devRoute;
    lastRequest.current = requestKey;
    nonce.current += 1;
  }
  return (
    <EditorModeProvider forcedMode={forcedMode} forcedNonce={nonce.current} lockedMode={touring ? 'simple' : undefined}>
      {children}
    </EditorModeProvider>
  );
}
export const ModeGate = memo(ModeGateBody);
