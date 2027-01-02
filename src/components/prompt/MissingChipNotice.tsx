import { useContext, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Plus, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChipVocabularyContext } from '@/lib/chipVocabulary';
import type { EffectsChip } from '@/lib/missingEffectsChips';
import { ITEM_EFFECTS_CHIP, REPLY_FORMAT_CHIP, SKILLS_CHIP } from '@/lib/promptVariables';
import { useAddShippedChip } from './useAddShippedChip';

/** A warning that a prompt lacks a chip, with the button that adds it. Goes in a `PromptField`'s `notice`. */
export function MissingChipNotice({ chip, text, onAdd }: {
  /** The chip's token, which names the button. */
  chip: string;
  text: ReactNode;
  onAdd: () => void;
}) {
  const { t } = useTranslation('game');
  const vocab = useContext(ChipVocabularyContext);
  return (
    <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2">
      <p role="status" className="flex flex-[1_1_14rem] items-start gap-1 text-helper text-warning">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{text}</span>
      </p>
      <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 px-2" onClick={onAdd}>
        <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> {t(($) => $.game.promptEditor.missingChipNotice.add, { label: vocab.label(chip) })}
      </Button>
    </div>
  );
}

/** The warning for a prompt that lacks its Reply Format chip. `shipped` is the built-in text of that prompt. */
export function MissingReplyFormatNotice({ shipped }: { shipped: string }) {
  const { t } = useTranslation('game');
  const add = useAddShippedChip(REPLY_FORMAT_CHIP, shipped);
  return (
    <MissingChipNotice
      chip={REPLY_FORMAT_CHIP}
      text={<Trans t={t} i18nKey={($) => $.game.promptEditor.missingChipNotice.replyFormat} components={{ strong: <strong /> }} />}
      onAdd={add}
    />
  );
}

/** The warning for a world's stat prompt that lacks an effects chip. `shipped` is the built-in stat prompt. */
export function MissingEffectsChipNotice({ chip, shipped }: { chip: EffectsChip; shipped: string }) {
  const { t } = useTranslation('game');
  const add = useAddShippedChip(chip, shipped);
  const components = { strong: <strong /> };
  return (
    <MissingChipNotice
      chip={chip}
      text={chip === ITEM_EFFECTS_CHIP
        ? <Trans t={t} i18nKey={($) => $.game.promptEditor.missingChipNotice.itemEffects} components={components} />
        : <Trans t={t} i18nKey={($) => $.game.promptEditor.missingChipNotice.skillEffects} components={components} />}
      onAdd={add}
    />
  );
}

/** The warning for the Skill Updates prompt without its Skills chip. `shipped` is the built-in text of that prompt. */
export function MissingSkillsNotice({ shipped }: { shipped: string }) {
  const { t } = useTranslation('game');
  const add = useAddShippedChip(SKILLS_CHIP, shipped);
  return (
    <MissingChipNotice
      chip={SKILLS_CHIP}
      text={<Trans t={t} i18nKey={($) => $.game.promptEditor.missingChipNotice.skills} components={{ strong: <strong /> }} />}
      onAdd={add}
    />
  );
}
