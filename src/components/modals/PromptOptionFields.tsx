import { useTranslation } from 'react-i18next';
import { HintInfo } from '@/components/SettingsRows';
import { Hint } from '@/components/ui/typography';
import { settingsCopy, reasoningNotes } from '@/components/modals/settingsCopy';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { MIN_REASONING_BUDGET_PCT, MAX_REASONING_BUDGET_PCT, budgetReadout, roomReadout, type PromptReasoningSetting } from '@/lib/reasoningEffort';
import { MAX_OUTPUT_MIN, MAX_OUTPUT_MAX, MAX_OUTPUT_STEP } from '@/lib/promptMaxOutput';
import { ReasoningSwitch, type ReasoningStrength } from './ReasoningSwitch';
import type { PromptReasoningFieldProps, ReasoningFieldCopy } from './promptReasoningField';

/** A prompt's Max Output row. Off reads Auto with the shipped cap; on, the slider sets the cap in tokens. */
export interface MaxOutputControlProps {
  custom: boolean;
  value: number;
  shipped: number;
  disabled?: boolean;
  onCustomChange: (custom: boolean) => void;
  onValueChange: (value: number) => void;
}
export function MaxOutputControl({ custom, value, shipped, disabled, onCustomChange, onValueChange }: MaxOutputControlProps) {
  const { t } = useTranslation('game');
  const shown = custom ? value : shipped;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Checkbox id="promptMaxOutput" checked={custom} disabled={disabled} onCheckedChange={(c) => onCustomChange(c === true)} />
        <label htmlFor="promptMaxOutput" className="text-label">{settingsCopy().promptMaxOutput.label}</label>
        <Hint as="span" className="hidden sm:inline">{settingsCopy().promptMaxOutput.description}</Hint>
      </div>
      {/* pl-2.5 for the thumb's overhang at the floor — see SamplerControl. */}
      <div className="flex items-center gap-3 pl-2.5">
        <Slider
          className={`flex-grow${custom && !disabled ? '' : ' opacity-60'}`}
          value={[shown]}
          min={MAX_OUTPUT_MIN}
          max={MAX_OUTPUT_MAX}
          step={MAX_OUTPUT_STEP}
          disabled={disabled || !custom}
          onValueChange={(v) => onValueChange(v[0])}
          aria-label={settingsCopy().promptMaxOutput.label}
        />
        <span className="w-[17ch] shrink-0 whitespace-nowrap text-right text-label tabular-nums">{custom
          ? t(($) => $.game.promptOptionFields.tokens, { value: shown })
          : t(($) => $.game.promptOptionFields.autoTokens, { value: shown })}</span>
      </div>
    </div>
  );
}

/**
 * A prompt's Native Reasoning control: its switch, then Global or its own level, and on a target that takes a
 * token budget the Reasoning Budget slider under it. Both go out on the wire there, so both are shown; the one
 * switch governs both. Global follows Settings → Output → Native Reasoning, switch included. The built-in
 * engine ignores the effort field, so it shows the slider alone (`level` false).
 */
export function PromptReasoningField({ setting, onChange, options, budget, room, level, lockedOn, globalOff, disabled: readOnly, copy = settingsCopy().promptNativeReasoning, id = 'promptReasoning', switchLabel }: PromptReasoningFieldProps) {
  const disabled = readOnly || globalOff;
  const inert = disabled || !(setting.enabled || lockedOn);
  const levelStrength: ReasoningStrength<PromptReasoningSetting['level']> = {
    kind: 'level', value: setting.level, options, onChange: (next) => onChange({ ...setting, level: next }),
  };
  const budgetStrength: ReasoningStrength<PromptReasoningSetting['level']> | null = budget
    ? { kind: 'budget', value: budget.value, tokens: budget.tokens, onChange: budget.set }
    : null;
  // The field is named for what it actually offers: the budget where that is the only strength, and the
  // switch's own name where the target takes a level, or takes neither and the switch stands alone.
  const lead: ReasoningFieldCopy | null = copy && (level || !budget ? copy : settingsCopy().reasoningBudget);
  return (
    <div className="flex flex-col gap-1">
      {lead && (
        <>
          <div className="flex items-center gap-1.5">
            <label htmlFor={id} className="text-label">{lead.label}</label>
            {lead.info && <HintInfo>{lead.info}</HintInfo>}
          </div>
          <Hint as="span">{lead.description}</Hint>
        </>
      )}
      <ReasoningSwitch
        id={id}
        label={switchLabel}
        enabled={setting.enabled}
        onEnabledChange={(enabled) => onChange({ ...setting, enabled })}
        disabled={disabled}
        lockedOn={lockedOn}
        strength={level ? levelStrength : budgetStrength}
        room={room ? roomReadout(room) : undefined}
      />
      {lockedOn && <Hint>{reasoningNotes().always}</Hint>}
      {globalOff && <Hint>{reasoningNotes().globalOff}</Hint>}
      {level && budget && (
        <div className="mt-2 flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <span className="text-label">{settingsCopy().reasoningBudget.label}</span>
            <HintInfo>{settingsCopy().reasoningBudget.info}</HintInfo>
          </div>
          <Hint as="span">{settingsCopy().reasoningBudget.description}</Hint>
          {/* Same switch as above: the row only carries the slider, flush with every other track. */}
          <div className="flex items-center gap-3 pl-2.5">
            <Slider
              className={`flex-grow${inert ? ' opacity-60' : ''}`}
              value={[budget.value]}
              min={MIN_REASONING_BUDGET_PCT}
              max={MAX_REASONING_BUDGET_PCT}
              step={5}
              disabled={inert}
              onValueChange={(v) => budget.set(v[0])}
              aria-label={settingsCopy().reasoningBudget.label}
            />
            <span className="w-[17ch] shrink-0 whitespace-nowrap text-right text-label tabular-nums">{budgetReadout(budget.value, budget.tokens)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
