import { useTranslation } from 'react-i18next';
import { SemanticModelLine } from '@/components/setup/SemanticModelLine';
import { SetupWindow } from '@/components/setup/SetupWindow';
import emberwatchCover from '@/components/setup/emberwatchCover.webp';
import { useSemanticModelChoice } from '@/components/setup/useSemanticModelChoice';
import { Button } from '@/components/ui/button';

interface FirstRunStepProps {
  open: boolean;
  /** False when the player deleted Emberwatch: the step then offers Browse Worlds alone. */
  canPlay: boolean;
  onPlay: () => void;
  onBrowse: () => void;
}

/** The step a new player meets when the intro ends: one clear start and a way to look around first. */
export function FirstRunStep({ open, canPlay, onPlay, onBrowse }: FirstRunStepProps) {
  const { t } = useTranslation('game');
  const semanticModel = useSemanticModelChoice(open);
  return (
    <SetupWindow
      open={open}
      surface="firstRun"
      onDismiss={onBrowse}
      image={emberwatchCover}
      step={{
        title: canPlay ? t(($) => $.game.firstRun.title) : t(($) => $.game.firstRun.browseOnlyTitle),
        line: canPlay ? t(($) => $.game.firstRun.canPlay) : t(($) => $.game.firstRun.browseOnly),
        focus: '56% 30%',
        largeTitle: canPlay,
        panel: semanticModel && <SemanticModelLine {...semanticModel} />,
        footer: (
          <>
            <Button variant="outline" onClick={onBrowse}>{t(($) => $.game.firstRun.browse)}</Button>
            {canPlay && <Button onClick={onPlay}>{t(($) => $.game.firstRun.play)}</Button>}
          </>
        ),
      }}
    />
  );
}
