import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import { CorrectionMenuRow } from '@/components/corrections/CorrectionMenuSection';
import { ENGLISH, i18n } from '@/i18n/instance';
import { idOf, lazyCatalogIndex, type PickCandidate } from '@/lib/correctionPick/catalogIndex';
import { ANCHOR_ATTRIBUTE, installPickListeners, onCorrectionRequest, type TextPick } from '@/lib/correctionPick/pick';
import { getDevRoute, useDevRoute, type DevRoute } from '@/lib/devRouter';
import { requestSignIn } from '@/lib/signInStore';

const CorrectionPickDialog = lazy(() => import('@/components/corrections/CorrectionPickDialog').then((module) => ({ default: module.CorrectionPickDialog })));

const signIn = () => requestSignIn();

/** DEV: the dev route's canned candidates, by `tab`. */
function devCandidates(route: DevRoute | null): PickCandidate[] | null {
  if (!import.meta.env.DEV || route?.modal !== 'correctionPick') return null;
  const index = lazyCatalogIndex(i18n);
  // `several` keeps every key that reads Delete save; the others keep the one Load Game key the stub serves.
  /* eslint-disable i18next/no-literal-string -- the dev route's canned picks, the English the stub serves */
  const [text, only] = route.tab === 'several' ? ['Delete save', null]
    : route.tab === 'none' ? ['Load Game', 'game:loadGame.title']
    : ["Load a saved game, import a save file, or manage this world's saves.", 'game:loadGame.description'];
  /* eslint-enable i18next/no-literal-string */
  const found = index.get().lookup(text).filter((candidate) => only === null || idOf(candidate) === only);
  index.dispose();
  return found;
}

/**
 * The app's text pick: a right-click or a touch hold on catalog text offers Correct Text, and the row opens
 * the correction dialog. A surface with its own menu shows the row there instead.
 */
export function CorrectionPickHost() {
  const anchor = useRef<HTMLSpanElement>(null);
  const [menuPick, setMenuPick] = useState<TextPick | null>(null);
  const [candidates, setCandidates] = useState<PickCandidate[] | null>(null);
  const devRoute = useDevRoute();
  const devTab = devRoute?.modal === 'correctionPick' ? (devRoute.tab ?? '') : null;
  useEffect(() => {
    if (devTab !== null) setCandidates(devCandidates(getDevRoute()));
  }, [devTab]);

  useEffect(() => {
    const index = lazyCatalogIndex(i18n);
    const uninstall = installPickListeners({
      lookup: (text) => index.get().lookup(text),
      openMenu: (pick) => {
        setMenuPick(pick);
        // Radix opens its menu at the point of the trigger's own right-click.
        anchor.current?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: pick.x, clientY: pick.y }));
      },
    });
    const unsubscribe = onCorrectionRequest(setCandidates);
    return () => {
      unsubscribe();
      uninstall();
      index.dispose();
    };
  }, []);

  return (
    <>
      <ContextMenu onOpenChange={(open) => { if (!open) setMenuPick(null); }}>
        <ContextMenuTrigger asChild>
          <span ref={anchor} {...{ [ANCHOR_ATTRIBUTE]: '' }} aria-hidden className="pointer-events-none fixed left-0 top-0 h-0 w-0" />
        </ContextMenuTrigger>
        <ContextMenuContent data-correction-skip>
          {menuPick && <CorrectionMenuRow pick={menuPick} />}
        </ContextMenuContent>
      </ContextMenu>
      {candidates && (
        <Suspense fallback={null}>
          <CorrectionPickDialog
            candidates={candidates}
            language={i18n.resolvedLanguage ?? ENGLISH}
            onClose={() => setCandidates(null)}
            onSignIn={signIn}
            privacyPromptElsewhere
          />
        </Suspense>
      )}
    </>
  );
}
