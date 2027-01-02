import type { ComponentProps } from 'react';
import { HintInfo } from '@/components/SettingsRows';
import { ReadOnlyNotice } from '@/components/prompt/ReadOnlyNotice';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Hint } from '@/components/ui/typography';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { EndpointRouteField } from './EndpointRouteField';
import { MaxOutputControl, PromptReasoningField, type MaxOutputControlProps } from './PromptOptionFields';
import type { PromptReasoningFieldProps } from './promptReasoningField';
import { SamplerControl, type SamplerControlProps } from './SamplerControl';
import { settingsCopy } from './settingsCopy';

/** Per-prompt control: how many recent turns this prompt receives verbatim (the rest are summarized). */
function VerbatimTurnsField({ id, value, onChange, disabled }: { id: string; value: number; onChange: (n: number) => void; disabled?: boolean }) {
  const c = settingsCopy().verbatimTurns;
  return (
    <div className="flex items-center gap-2 flex-shrink-0">
      <label htmlFor={id} className="text-label">{c.label}</label>
      <Input
        id={id}
        type="number"
        min={0}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Math.max(0, Math.floor(Number(e.target.value)) || 0))}
        className="w-20"
      />
      <Hint as="span" className="hidden sm:inline">{c.description}</Hint>
      <HintInfo>{c.info}</HintInfo>
    </div>
  );
}

/** A prompt's Include Attachments row. On sends the turn's attached images with this prompt's request. */
interface AttachmentsControlProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (include: boolean) => void;
}
function AttachmentsControl({ checked, disabled, onChange }: AttachmentsControlProps) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="promptAttachments" checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
      <label htmlFor="promptAttachments" className="text-label">{settingsCopy().promptAttachments.label}</label>
      <Hint as="span" className="hidden sm:inline">{settingsCopy().promptAttachments.description}</Hint>
    </div>
  );
}

/** The per-prompt Options sub-tab: the verbatim-turns control (only when digests are on and the prompt uses
 *  them), the per-prompt Native Reasoning override (the effort level on external endpoints, or the token budget
 *  on the local engine), plus one override row per tunable sampler.
 *  `disabled` locks every control when the active prompt preset is built-in (Default/Simple). */
export function PromptOptionsPanel({ endpoint, attachments, maxOutput, verbatim, reasoning, samplers, disabled, readOnlyReason, onRequestEdit }: {
  /** Null on a prompt that sends where another prompt sends. */
  endpoint: ComponentProps<typeof EndpointRouteField> | null;
  /** Absent while Image Attachments is off. */
  attachments: Omit<AttachmentsControlProps, 'disabled'> | null;
  /** Absent on a prompt without a Max Output row. */
  maxOutput: Omit<MaxOutputControlProps, 'disabled'> | null;
  verbatim: { value: number; set: (n: number) => void } | null;
  reasoning: Omit<PromptReasoningFieldProps, 'disabled'> | null;
  samplers: SamplerControlProps[];
  disabled: boolean;
  /** What is read-only, named in the notice. Absent on an editable preset. */
  readOnlyReason?: string;
  onRequestEdit?: () => void;
}) {
  return (
    <>
      {/* Outside the padded box, so it sits at the same height as the editor's notice. */}
      {disabled && readOnlyReason && (
        <ReadOnlyNotice reason={readOnlyReason} onRequestEdit={onRequestEdit} />
      )}
      {/* Flush with the editor beside it. The slider thumb's clearance is on the slider rows themselves, so
          it no longer narrows the whole panel; the scroll frame supplies the right-hand gutter. */}
      <div className="space-y-5 py-3">
        {endpoint && (
          <div {...targetAttribute('settingsPromptSurfaces.options', 'prompt-endpoint')}>
            <EndpointRouteField {...endpoint} disabled={disabled} />
          </div>
        )}
        {attachments && <AttachmentsControl {...attachments} disabled={disabled} />}
        {maxOutput && <MaxOutputControl {...maxOutput} disabled={disabled} />}
        {verbatim && <VerbatimTurnsField id="promptVerbatim" value={verbatim.value} onChange={verbatim.set} disabled={disabled} />}
        {reasoning && <PromptReasoningField {...reasoning} disabled={disabled} />}
        {samplers.map((s) => <SamplerControl key={s.id} {...s} disabled={disabled} />)}
      </div>
    </>
  );
}
