import { useTranslation } from 'react-i18next';
import { MaxOutputControl } from '@/components/modals/PromptOptionFields';
import { SamplerControl } from '@/components/modals/SamplerControl';
import { ReadOnlyNotice } from '@/components/prompt/ReadOnlyNotice';
import { Hint } from '@/components/ui/typography';
import { DEFAULT_HELP_OPTIONS, HELP_REPETITION_PENALTY_RANGE, HELP_TEMPERATURE_RANGE, type HelpOptionSwitches, type HelpRequestOptions } from '@/lib/formaquestion/helpPresets';
import type { HelpRequestKey } from '@/lib/formaquestion/helpPrompt';
import { PROMPTS_COPY } from './formaquestionSettingsTabs';

/**
 * The Options panel of one prompt: temperature, repetition penalty and Max Output of that prompt's request in
 * the preset. The Default preset shows them read-only, so each release updates them for every player on it. A
 * field is Custom while its box is on; the box can be on at the default until the slider moves. The caller holds
 * the boxes, since its footer Reset reads them.
 */
export function RequestOptions({ prompt, options, readOnly, readOnlyReason, onRequestEdit, onChange, switches, onSwitchesChange }: {
  prompt: HelpRequestKey;
  options: HelpRequestOptions;
  readOnly: boolean;
  readOnlyReason?: string;
  onRequestEdit?: () => void;
  onChange: (change: Partial<HelpRequestOptions>) => void;
  switches: HelpOptionSwitches;
  onSwitchesChange: (switches: HelpOptionSwitches) => void;
}) {
  useTranslation('help');
  const defaults = DEFAULT_HELP_OPTIONS[prompt];
  const copy = PROMPTS_COPY.options;
  const hints = copy.prompts[prompt];
  const toggle = (key: keyof HelpRequestOptions) => (custom: boolean) => {
    onSwitchesChange({ ...switches, [key]: custom });
    if (!custom) onChange({ [key]: defaults[key] });
  };
  return (
    <section aria-label={PROMPTS_COPY.prompts[prompt].options} className="space-y-4" data-testid={`help-${prompt}-options`}>
      {readOnly && readOnlyReason && <ReadOnlyNotice reason={readOnlyReason} onRequestEdit={onRequestEdit} />}
      <div>
        <h3 className="text-label font-medium">{copy.title}</h3>
        <Hint>{hints.hint}</Hint>
      </div>
      <MaxOutputControl
        custom={switches.maxTokens}
        value={options.maxTokens}
        shipped={defaults.maxTokens}
        disabled={readOnly}
        onCustomChange={toggle('maxTokens')}
        onValueChange={(maxTokens) => onChange({ maxTokens })}
      />
      <SamplerControl
        id={`help-${prompt}-temperature`}
        label={copy.temperature}
        hint={hints.temperature}
        {...HELP_TEMPERATURE_RANGE}
        custom={switches.temperature}
        value={options.temperature}
        defaultValue={defaults.temperature}
        disabled={readOnly}
        onCustomChange={toggle('temperature')}
        onValueChange={(temperature) => onChange({ temperature })}
      />
      <SamplerControl
        id={`help-${prompt}-repetition-penalty`}
        label={copy.repetitionPenalty}
        hint={hints.repetitionPenalty}
        {...HELP_REPETITION_PENALTY_RANGE}
        custom={switches.repetitionPenalty}
        value={options.repetitionPenalty}
        defaultValue={defaults.repetitionPenalty}
        disabled={readOnly}
        onCustomChange={toggle('repetitionPenalty')}
        onValueChange={(repetitionPenalty) => onChange({ repetitionPenalty })}
      />
    </section>
  );
}
