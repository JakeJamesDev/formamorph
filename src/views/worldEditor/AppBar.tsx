import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useWorldSelect } from '@/contexts/authoredWorldStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { SurfaceAppBar } from '@/components/SurfaceAppBar';
import { TruncatedText } from '@/components/TruncatedText';
import { BackButton } from '@/components/BackButton';
import { FindBarPart } from '@/components/editor/FindBarPart';
import { CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { BenchButton, FindButton, HistoryPart, ModeSwitch, SaveStatusButton } from './chromeParts';
import type { EditorRefs } from './editorParts';

/** Desktop's app bar. */
export function AppBarBody({ showBackButton, dockedSearch }: { showBackButton: boolean; dockedSearch: EditorRefs['dockedSearch'] }) {
  const { t } = useTranslation('editor');
  const name = useWorldSelect((world) => world.worldOverview.name);
  const { requestClose, dropFindOpener, navigateToMatch, endDockedSearch } = useEditorActions();
  // Save's face is the only save signal; the bar names the world being edited.
  const worldName = name.trim();
  return (
    <SurfaceAppBar
      start={(
        <>
          {showBackButton && <BackButton onClick={requestClose} />}
          <CardTitle className={cn('shrink-0', showBackButton && 'ml-1')}>{t(($) => $.editor.worldEditor.title)}</CardTitle>
          {worldName && (
            <>
              <ChevronRight aria-hidden className="mx-1 h-3 w-3 shrink-0 text-muted-foreground" />
              <TruncatedText text={worldName} className="text-body text-muted-foreground" />
            </>
          )}
        </>
      )}
      center={(
        <div ref={dockedSearch} className="contents">
          <FindBarPart layout="docked" onLeave={dropFindOpener} onNavigate={navigateToMatch} onClose={endDockedSearch} />
        </div>
      )}
      end={(
        <>
          <HistoryPart />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <ModeSwitch />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <BenchButton />
          <SaveStatusButton />
        </>
      )}
    />
  );
}
export const AppBar = memo(AppBarBody);

/** Mobile's header. No control here shrinks, so a tight row never squeezes a square button; the gap fits 360px. */
export function MobileHeaderBody({ showBackButton }: { showBackButton: boolean }) {
  const { t } = useTranslation('editor');
  const { requestClose } = useEditorActions();
  return (
    <div className="flex w-full items-center gap-2 [&>*]:shrink-0">
      <div className="flex items-center gap-1">
        {showBackButton && <BackButton onClick={requestClose} />}
        {/* You have just come from tapping this world open, and the row needs every pixel for the controls that
            do something — so the heading is read out but not drawn. */}
        <CardTitle className="sr-only">{t(($) => $.editor.worldEditor.title)}</CardTitle>
      </div>
      <ModeSwitch />
      {/* History, the Bench and Search sit at the far right, in thumb reach. */}
      <span className="ml-auto" />
      <HistoryPart layout="icon" />
      <BenchButton />
      <FindButton />
    </div>
  );
}
export const MobileHeader = memo(MobileHeaderBody);
