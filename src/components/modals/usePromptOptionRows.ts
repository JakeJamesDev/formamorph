import { useTranslation } from 'react-i18next';
import { useSettings } from '@/contexts/SettingsContext';
import { ATTACHMENT_PROMPTS, includesAttachments } from '@/lib/promptAttachments';
import { hasOwnEndpoint } from '@/lib/promptEndpoints';
import { isMaxOutputKind, shippedMaxOutput } from '@/lib/promptMaxOutput';
import { defaultPromptSampler } from '@/lib/promptSamplers';
import { defaultPromptReasoningSetting, nativeReasoningSuppressed, resolveReasoningBudgetPct, type PromptReasoningSetting } from '@/lib/reasoningEffort';
import { useImageAttachments } from '@/lib/useImageAttachments';
import type { AIRequestType } from '@/types';
import { promptReasoningFieldProps } from './promptReasoningField';
import type { SamplerControlProps } from './SamplerControl';
import { settingsCopy } from './settingsCopy';

/** The rows of one prompt's Options, read from and written to the active preset. `verbatim` is the prompt's own row, or null. */
export function usePromptOptionRows(kind: AIRequestType, verbatim: { value: number; set: (n: number) => void } | null) {
  const { t } = useTranslation('settings');
  const {
    promptSamplers, setPromptSamplerCustom, setPromptSamplerValue, genTemperature, genRepetitionPenalty,
    builtinTextEndpointPresets, textEndpointPresets, activeTextEndpointPresetId, activeTextEndpointPresetName, promptEndpoints, setPromptEndpoint, resolveEndpointForKind,
    promptAttachments, setPromptAttachments, promptMaxOutput, setPromptMaxOutputCustom, setPromptMaxOutputValue,
    promptReasoningSettings, setPromptReasoning, promptReasoningBudget, setPromptReasoningBudget, nativeReasoning, thinkingMode,
  } = useSettings();
  const imageAttachmentsOn = useImageAttachments();
  // A sampler row shows the default until it is checked. An `undefined` default means the request omits that sampler.
  const activeSamplers = promptSamplers[kind];
  // Endpoint routing for this prompt. A pin naming a preset that no longer exists shows as Use Active Endpoint —
  // the same thing it actually resolves to at request time.
  const routableEndpoints = [...builtinTextEndpointPresets, ...textEndpointPresets];
  const pinnedEndpointId = promptEndpoints[kind];
  // The rest of the panel describes what this prompt will actually send, so its engine flag and reasoning
  // support come from the routed target — a prompt pinned off the bundled engine gets the external-endpoint
  // controls even while the engine is running, and vice versa.
  const promptTarget = resolveEndpointForKind(kind);
  const promptLocalEngine = promptTarget.localEngine;
  const pinnedEndpoint = routableEndpoints.find((p) => p.id === pinnedEndpointId);
  const endpointControl = {
    label: settingsCopy().promptEndpoint.label,
    description: settingsCopy().promptEndpoint.description,
    // The ⓘ names the current target; the fixed description does not.
    info: pinnedEndpoint
      ? t(($) => $.settings.settingsModal.endpointPinnedInfo, { name: pinnedEndpoint.name })
      : t(($) => $.settings.settingsModal.endpointFollowsInfo),
    value: pinnedEndpoint ? pinnedEndpoint.id : null,
    activeId: activeTextEndpointPresetId,
    activeName: activeTextEndpointPresetName,
    presets: routableEndpoints,
    onChange: (id: string | null) => setPromptEndpoint(kind, id),
    // Probed only while pinned — an unpinned prompt uses the active endpoint, which the setup gate covers.
    reachability: {
      url: promptTarget.url,
      apiToken: promptTarget.apiToken,
      model: promptTarget.model,
      enabled: promptTarget.presetId !== null,
    },
  };
  // Hidden while Image Attachments is off, and on prompts that never send the action; the stored flags stay.
  const attachmentsControl = imageAttachmentsOn && ATTACHMENT_PROMPTS.has(kind)
    ? { checked: includesAttachments(promptAttachments, kind), onChange: (include: boolean) => setPromptAttachments(kind, include) }
    : null;
  // The cap this prompt sends, which the Max Output row reads.
  const maxOutputControl = isMaxOutputKind(kind)
    ? {
        custom: promptMaxOutput[kind]?.custom ?? false,
        value: promptMaxOutput[kind]?.value ?? shippedMaxOutput(kind),
        shipped: shippedMaxOutput(kind),
        onCustomChange: (c: boolean) => setPromptMaxOutputCustom(kind, c),
        onValueChange: (v: number) => setPromptMaxOutputValue(kind, v),
      }
    : null;
  const samplerControls: SamplerControlProps[] = [
    {
      id: 'customTemp',
      label: settingsCopy().customTemperature.label,
      hint: settingsCopy().customTemperature.description,
      min: 0, max: 2, step: 0.05,
      custom: activeSamplers?.temperature?.custom ?? false,
      value: activeSamplers?.temperature?.value ?? defaultPromptSampler(kind, 'temperature', genTemperature, promptLocalEngine) ?? genTemperature,
      defaultValue: defaultPromptSampler(kind, 'temperature', genTemperature, promptLocalEngine),
      fallbackLabel: promptTarget.samplerOverrides.temperature.enabled ? 'Endpoint Override' : 'Endpoint Default',
      onCustomChange: (c) => setPromptSamplerCustom(kind, 'temperature', c),
      onValueChange: (v) => setPromptSamplerValue(kind, 'temperature', v),
    },
    {
      id: 'customRepPen',
      label: settingsCopy().customRepetitionPenalty.label,
      hint: settingsCopy().customRepetitionPenalty.description,
      min: 1, max: 1.5, step: 0.02,
      custom: activeSamplers?.repetitionPenalty?.custom ?? false,
      value: activeSamplers?.repetitionPenalty?.value ?? defaultPromptSampler(kind, 'repetitionPenalty', genRepetitionPenalty, promptLocalEngine) ?? genRepetitionPenalty,
      defaultValue: defaultPromptSampler(kind, 'repetitionPenalty', genRepetitionPenalty, promptLocalEngine),
      fallbackLabel: promptTarget.samplerOverrides.repetitionPenalty.enabled ? 'Endpoint Override' : 'Endpoint Default',
      onCustomChange: (c) => setPromptSamplerCustom(kind, 'repetitionPenalty', c),
      onValueChange: (v) => setPromptSamplerValue(kind, 'repetitionPenalty', v),
    },
  ];
  // Beside a budget, the stored level still goes out; the Output row is its visible control.
  const reasoningControl = promptReasoningFieldProps({
    target: promptTarget,
    kind,
    setting: promptReasoningSettings[kind] ?? defaultPromptReasoningSetting(kind),
    budgetPct: resolveReasoningBudgetPct(kind, promptReasoningBudget),
    global: nativeReasoning,
    suppressed: nativeReasoningSuppressed(thinkingMode, kind),
    onChange: (v: PromptReasoningSetting) => setPromptReasoning(kind, v),
    onBudgetChange: (v: number) => setPromptReasoningBudget(kind, v),
  });
  // The rows the Options panel shows; its Reset reads the same object.
  return {
    endpoint: hasOwnEndpoint(kind) ? endpointControl : null,
    attachments: attachmentsControl,
    maxOutput: maxOutputControl,
    verbatim,
    reasoning: reasoningControl,
    samplers: samplerControls,
  };
}
