import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Hint } from '@/components/ui/typography';
import { choiceRowClass } from '@/components/game/setupChoiceRow';

/** How the player spends the wait for their own model: on the Demo AI, or not playing yet. */
export type AiWait = 'demoAI' | 'wait';

function WaitRow({ value, selected, label, hint }: { value: AiWait; selected: boolean; label: string; hint: string }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={choiceRowClass(selected)}
    >
      <span className="flex h-[1lh] items-center text-label">
        <RadioGroupItem value={value} id={id} aria-describedby={`${id}-hint`} aria-labelledby={`${id}-label`} />
      </span>
      <span className="min-w-0">
        <span id={`${id}-label`} className="block text-label font-medium">{label}</span>
        <Hint as="span" id={`${id}-hint`} className="block">{hint}</Hint>
      </span>
    </label>
  );
}

/** The choice between the Demo AI and waiting, with one line each on where the story text goes. The caller acts on it. */
export function AiWaitChoice({ value, onChange }: { value: AiWait | null; onChange: (value: AiWait) => void }) {
  const { t } = useTranslation('game');
  const labelId = useId();
  return (
    <div className="space-y-2">
      <p id={labelId} className="text-label font-medium">{t(($) => $.game.aiSetupGate.untilReady)}</p>
      <RadioGroup aria-labelledby={labelId} value={value ?? ''} onValueChange={(next) => onChange(next === 'demoAI' ? 'demoAI' : 'wait')}>
        <WaitRow
          value="demoAI"
          selected={value === 'demoAI'}
          label={t(($) => $.game.aiSetupGate.playOnDemoAi)}
          hint={t(($) => $.game.aiSetupGate.playOnDemoAiHint)}
        />
        <WaitRow
          value="wait"
          selected={value === 'wait'}
          label={t(($) => $.game.aiSetupGate.waitForModel)}
          hint={t(($) => $.game.aiSetupGate.waitForModelHint)}
        />
      </RadioGroup>
    </div>
  );
}
