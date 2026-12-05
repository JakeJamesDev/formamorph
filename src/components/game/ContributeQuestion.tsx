import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Meta } from '@/components/ui/typography';

/** The yes-or-no Contribute Corrections question, asked once per account (Q64, Q69), in the offer card and in a mention card after a correction. */
export function ContributeQuestion({ onAnswer, focusFirst = false }: {
  onAnswer: (yes: boolean) => void;
  /** Moves focus to the first button, for a card opened from the keyboard. */
  focusFirst?: boolean;
}) {
  const { t } = useTranslation('play');
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (focusFirst) first.current?.focus(); }, [focusFirst]);
  return (
    <div role="group" aria-label={t(($) => $.play.contribute.title)} data-testid="contribute-question" className="space-y-2">
      <div className="text-label font-semibold">{t(($) => $.play.contribute.title)}</div>
      <Meta as="p">{t(($) => $.play.contribute.body)}</Meta>
      <div className="flex justify-end gap-2">
        <Button ref={first} variant="ghost" size="sm" onClick={() => onAnswer(false)}>{t(($) => $.play.contribute.no)}</Button>
        <Button size="sm" onClick={() => onAnswer(true)}>{t(($) => $.play.contribute.yes)}</Button>
      </div>
    </div>
  );
}
