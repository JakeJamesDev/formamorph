import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { DEFAULT_ENDPOINT, DEFAULT_API_TOKEN, DEFAULT_MODEL_NAME, DEFAULT_MAX_TOKENS } from '@/contexts/settingsDefaults';
import { Row, Section } from '@/components/SettingsRows';
import { settingsCopy, settingsButtons, settingsConfirms } from '@/components/modals/settingsCopy';
import { rowCopy } from '@/components/modals/settingsRowCopy';
import { LocalModelPanel } from '@/components/modals/LocalModelPanel';
import { LocalModelRow } from '@/components/modals/LocalModelRow';
import { useModelReturn } from '@/lib/aiSetup/modelReturn';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readExtraParams } from '@/lib/extraParams';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectSeparator } from '@/components/ui/select';
import { normalizeEndpointUrl, endpointUrlWasCompleted } from '@/lib/endpointUrl';
import { numInput } from '@/lib/numInput';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { cn } from '@/lib/utils';
import { Hint, FieldError } from '@/components/ui/typography';
import { PresetHeader } from '@/components/presetHeader/PresetHeader';
import { presetHeaderActions } from '@/lib/presetHeaderActions';
import { EndpointReachabilityBadge, HostedReachabilityBadge } from './EndpointReachabilityBadge';
import { PresetOptionName } from './PresetOptionName';
import { PresetNameDialog } from './PresetNameDialog';
import { PresetAllowanceRing } from '@/components/game/AllowanceRing';
import { HostedPresetStatus } from './HostedPresetStatus';
import type { HostedPresetState } from '@/lib/hostedAi/refusals';
import { SamplerControl, type SamplerControlProps } from './SamplerControl';
import type { TextEndpointEditorModel } from './textEndpointEditorModel';
// eslint-disable-next-line no-restricted-syntax -- a Select value, never shown
const ADD_PRESET_SENTINEL = '__add_text_preset__';

const ENDPOINT_SAMPLERS = [
  { id: 'endpointTemperature', key: 'temperature', min: 0, max: 2, step: 0.05 },
  { id: 'endpointRepetitionPenalty', key: 'repetitionPenalty', min: 1, max: 1.5, step: 0.02 },
  { id: 'endpointTopP', key: 'topP', min: 0, max: 1, step: 0.05 },
  { id: 'endpointTopK', key: 'topK', min: 0, max: 100, step: 1 },
  { id: 'endpointMinP', key: 'minP', min: 0, max: 0.5, step: 0.01 },
] as const;

/** Waits for typing to stop so a half-typed URL or token is never probed. The caller keys it by preset, so a switch probes at once. */
const PROBE_DEBOUNCE_MS = 800;

/** The badge of the edited preset. It probes the normalized URL the route fields probe, so both share one cached answer. */
function EditedPresetBadge({ url, apiToken, model }: { url: string; apiToken: string; model: string }) {
  const target = {
    url: useDebouncedValue(normalizeEndpointUrl(url), PROBE_DEBOUNCE_MS),
    apiToken: useDebouncedValue(apiToken, PROBE_DEBOUNCE_MS),
    model: useDebouncedValue(model, PROBE_DEBOUNCE_MS),
    enabled: true,
  };
  return <EndpointReachabilityBadge target={target} />;
}

/**
 * The text-endpoint editor: the shared preset header (duplicate, rename, reset, delete), then the edited
 * preset's fields. It renders as siblings so the caller's flex column lays it out. The read-only built-ins are
 * the shared endpoint ("Default") and, on desktop, the bundled engine — a preset rather than a mode so a single
 * prompt can be routed to it. The select stays visible for every preset, including the engine, or there'd be
 * no way back. A `heading` swaps the select for a title.
 */
export function TextEndpointEditor({ model, advanced, onOpenConnectionGuide, presetDescription = settingsCopy().textPreset.description, heading, hostedState, parentScrolls = false }: {
  model: TextEndpointEditorModel;
  /** Draws the field list at full height for a caller that scrolls, in place of its own scroll area between a fixed header and footer. */
  parentScrolls?: boolean;
  /** Formamorph AI's state to show in place of the live one: the dev-router. */
  hostedState?: HostedPresetState;
  advanced: boolean;
  onOpenConnectionGuide: () => void;
  /** The help line under the preset select or heading. */
  presetDescription?: string;
  /** Replaces the preset select with a title, for a caller that picks the preset itself. */
  heading?: string;
}) {
  const { t } = useTranslation('settings');
  const { presets, edited, fields, edit, onSelect, onAdd, onRename, onDelete, onReset } = model;
  const {
    endpointUrl, apiToken, modelName, maxTokens, maxOutputOverrideEnabled, samplerOverrides, extraParams,
    contextWindow, contextWindowOverride, detectedContextWindow, detectStatus,
  } = fields;
  const {
    setEndpointUrl, setApiToken, setModelName, setMaxTokens, setMaxOutputOverrideEnabled,
    setContextWindowOverride, detectContextWindow, setSamplerEnabled, setSamplerValue, setExtraParams,
  } = edit;
  const builtIn = edited.builtIn;
  const waiting = useModelReturn() !== null;
  const sharedEndpointActive = builtIn && !edited.engine;
  const extraParamsRead = readExtraParams(extraParams);
  const extraParamsError = 'error' in extraParamsRead ? extraParamsRead.error : null;

  const [presetDialog, setPresetDialog] = useState<{ mode: 'add' | 'rename' } | null>(null);
  const handlePresetSelect = (v: string) => {
    if (v === ADD_PRESET_SENTINEL) setPresetDialog({ mode: 'add' });
    else onSelect(v);
  };
  // The select reports no change for the preset it already shows, and picking the Demo AI again ends a wait.
  const repick = edited.demoAI && waiting && {
    // Prevented for the release of the press that opened the list.
    onPointerUp: (e: PointerEvent) => { if (!e.defaultPrevented) onSelect(edited.id); },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') onSelect(edited.id); },
  };
  const handlePresetNameSubmit = (name: string) => {
    if (presetDialog?.mode === 'add') onAdd(name);
    else if (presetDialog?.mode === 'rename') onRename(edited.id, name);
  };

  // A copy needs no name dialog. The model's `onAdd` clones the edited preset and moves the caller to the copy.
  // The engine has no fields to vary, so a copy of it is just a second engine.
  const presetActions = presetHeaderActions(builtIn, {
    // Formamorph AI's connection is the account's, so a copy of it could never send.
    duplicate: edited.engine || edited.hosted ? undefined : () => onAdd(t(($) => $.settings.textEndpointEditor.copyName, { name: edited.name })),
    rename: () => setPresetDialog({ mode: 'rename' }),
    reset: {
      run: () => onReset(edited.id),
      description: t(($) => $.settings.textEndpointEditor.resetPresetConfirm, { name: edited.name }),
    },
    delete: {
      run: () => onDelete(edited.id),
      description: t(($) => $.settings.textEndpointEditor.deletePresetConfirm, { name: edited.name }),
    },
  });

  const handleResetEndpoint = () => {
    setEndpointUrl(DEFAULT_ENDPOINT);
    setModelName(DEFAULT_MODEL_NAME);
    setApiToken(DEFAULT_API_TOKEN);
    setContextWindowOverride(null);
    setMaxTokens(DEFAULT_MAX_TOKENS);
    setExtraParams('');
  };

  // Single status line under the Context Window field: red for over-limit or a failed manual detect,
  // gray for detecting / detected / the idle helper.
  const contextStatus = builtIn
    ? {
        red: false,
        text: edited.demoAI
          ? t(($) => $.settings.textEndpointEditor.contextDemoAi)
          : t(($) => $.settings.textEndpointEditor.contextBuiltIn),
      }
    : contextWindowOverride != null && detectedContextWindow != null && contextWindowOverride > detectedContextWindow
    ? { red: true, text: t(($) => $.settings.textEndpointEditor.contextOverLimit, { limit: detectedContextWindow }) }
    : detectStatus === 'error'
      ? { red: true, text: t(($) => $.settings.textEndpointEditor.contextDetectFailed) }
      : detectStatus === 'detecting'
        ? { red: false, text: t(($) => $.settings.textEndpointEditor.contextDetecting) }
        : detectStatus === 'success'
          ? { red: false, text: t(($) => $.settings.textEndpointEditor.contextDetected, { tokens: detectedContextWindow ?? contextWindow }) }
          : { red: false, text: t(($) => $.settings.textEndpointEditor.contextIdle) };

  const samplerControls: SamplerControlProps[] = ENDPOINT_SAMPLERS.map(({ id, key, min, max, step }) => {
    const copy = settingsCopy()[id];
    return {
      id,
      label: copy.label,
      hint: copy.description ?? '',
      min,
      max,
      step,
      custom: samplerOverrides[key].enabled,
      value: samplerOverrides[key].value,
      defaultValue: undefined,
      onCustomChange: (enabled: boolean) => setSamplerEnabled(key, enabled),
      onValueChange: (value: number) => setSamplerValue(key, value),
    };
  });

  const samplingSection = (
    <Section title={t(($) => $.settings.textEndpointEditor.samplingTitle)}>
      <Hint>
        <Trans t={t} i18nKey={($) => $.settings.textEndpointEditor.samplingPriority} components={{ strong: <strong /> }} />
      </Hint>
      <div className="grid gap-4 pt-3">
        {samplerControls.map((control) => <SamplerControl key={control.id} {...control} />)}
      </div>
    </Section>
  );
  const hostedCap = fields.hostedMaxOutputCap ?? DEFAULT_MAX_TOKENS;

  const readOnlyField = builtIn ? 'opacity-60 cursor-not-allowed' : undefined;
  const fieldList = (children: ReactNode) => (parentScrolls
    ? <div>{children}</div>
    : <ScrollArea landingRoom className="flex-1 min-h-0">{children}</ScrollArea>);

  return (
    <>
      <div className="flex-shrink-0 pt-4">
        <PresetHeader
          actions={presetActions}
          {...(heading === undefined
            ? {
                label: settingsCopy().textPreset.label,
                select: (
                  <>
                    <Select value={edited.id} onValueChange={handlePresetSelect}>
                      <SelectTrigger
                        aria-label={settingsCopy().textPreset.label}
                        className="flex-1 min-w-0"
                        {...targetAttribute('settingsEndpoints.text', 'text-preset')}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {presets.builtIn.map((p) => (
                          <SelectItem key={p.id} value={p.id} {...(p.id === edited.id && repick)}><PresetOptionName id={p.id}>{p.name}</PresetOptionName></SelectItem>
                        ))}
                        {presets.user.map((p) => (
                          <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                        <SelectSeparator />
                        <SelectItem value={ADD_PRESET_SENTINEL}>{t(($) => $.settings.textEndpointEditor.addNewPreset)}</SelectItem>
                      </SelectContent>
                    </Select>
                    {edited.hosted && <PresetAllowanceRing state={hostedState} />}
                  </>
                ),
              }
            : { heading })}
        />
      </div>
      {/* The engine has no URL to probe. */}
      {!edited.engine && (
        <div className="flex-shrink-0 pt-1">
          {edited.hosted
            ? <HostedReachabilityBadge state={hostedState} />
            : <EditedPresetBadge key={edited.id} url={endpointUrl} apiToken={apiToken} model={modelName} />}
        </div>
      )}
      <Hint className="flex-shrink-0 pt-1">{presetDescription}</Hint>
      {/* The engine has no URL or token to edit — its runtime panel stands in for the field set. */}
      {edited.engine ? <LocalModelPanel /> : edited.hosted ? fieldList(
        <>
          <HostedPresetStatus state={hostedState} lockedPanel showUsage={false} className="pb-0" />
          {advanced && (
            <div className="grid gap-4 py-4">
              <Row htmlFor="maxTokens" {...rowCopy('maxOutputTokens')}>
                <div className="space-y-2">
                  <Input
                    id="maxTokens"
                    type="number"
                    min={1}
                    max={hostedCap}
                    value={Math.min(maxTokens, hostedCap)}
                    onChange={(e) => setMaxTokens(Math.min(hostedCap, numInput(e.target.value, 1)))}
                  />
                  <Hint>{t(($) => $.settings.textEndpointEditor.maxOutputCap, { count: hostedCap })}</Hint>
                </div>
              </Row>
              {samplingSection}
              <Row>
                <Button variant="outline" className="justify-self-start" onClick={() => onReset(edited.id)}>
                  {settingsButtons().resetToDefaults}
                </Button>
              </Row>
            </div>
          )}
        </>,
      ) : fieldList(
        <>
          <div className="grid gap-4 py-4">
            {/* Selecting the engine preset to reach its model list would end the wait. */}
            {edited.demoAI && waiting && <LocalModelRow />}
            <Row top htmlFor="endpointUrl" target={targetAttribute('settingsEndpoints.text', 'endpoint-url')} {...rowCopy('endpointUrl')}>
              <div className="grid gap-1" data-row-stacked>
                <Input
                  id="endpointUrl"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  readOnly={builtIn}
                  className={readOnlyField}
                />
                {endpointUrlWasCompleted(endpointUrl) && (
                  <Hint>
                    <Trans
                      t={t}
                      i18nKey={($) => $.settings.textEndpointEditor.requestsGoTo}
                      values={{ url: normalizeEndpointUrl(endpointUrl) }}
                      components={{ url: <span className="font-mono break-all" /> }}
                    />
                  </Hint>
                )}
              </div>
            </Row>
            <Row>
              <button
                type="button"
                className="justify-self-start text-helper text-muted-foreground underline hover:text-foreground"
                onClick={onOpenConnectionGuide}
              >
                {settingsButtons().troubleConnecting}
              </button>
            </Row>
            <Row htmlFor="apiToken" {...rowCopy('apiToken')}>
              <Input
                id="apiToken"
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                readOnly={builtIn}
                className={readOnlyField}
              />
            </Row>
            <Row htmlFor="modelName" {...rowCopy('modelName')}>
              <Input
                id="modelName"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                readOnly={builtIn}
                className={readOnlyField}
              />
            </Row>
            {advanced && (<>
              <Row htmlFor="contextWindow" {...rowCopy('contextWindow')}>
                <div className="flex items-start gap-2">
                  <Input
                    id="contextWindow"
                    type="number"
                    className={cn('flex-grow', readOnlyField)}
                    value={contextWindow}
                    onChange={(e) => setContextWindowOverride(e.target.value === '' ? null : Number(e.target.value))}
                    readOnly={builtIn}
                  />
                  <Button
                    variant="outline"
                    onClick={() => detectContextWindow(true)}
                    disabled={builtIn || detectStatus === 'detecting'}
                  >
                    {t(($) => $.settings.textEndpointEditor.detect)}
                  </Button>
                </div>
              </Row>
              <Row>
                {contextStatus.red ? <FieldError>{contextStatus.text}</FieldError> : <Hint>{contextStatus.text}</Hint>}
              </Row>
              <Row htmlFor="maxTokens" {...rowCopy('maxOutputTokens')}>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="maxTokensEnabled"
                      checked={maxOutputOverrideEnabled}
                      disabled={sharedEndpointActive}
                      onCheckedChange={(checked) => setMaxOutputOverrideEnabled(checked === true)}
                    />
                    <label htmlFor="maxTokensEnabled" className="text-label">{t(($) => $.settings.textEndpointEditor.overrideEndpointLimit)}</label>
                  </div>
                  <div className="flex items-center gap-3">
                    <Input
                      id="maxTokens"
                      type="number"
                      value={maxTokens}
                      onChange={(e) => setMaxTokens(numInput(e.target.value, 1))}
                      disabled={sharedEndpointActive || !maxOutputOverrideEnabled}
                    />
                    {!maxOutputOverrideEnabled && <Hint as="span">{t(($) => $.settings.textEndpointEditor.noLimit)}</Hint>}
                  </div>
                </div>
              </Row>
              {samplingSection}
              <Row top htmlFor="extraParams" {...rowCopy('extraParams')}>
                <Textarea
                  id="extraParams"
                  className="min-h-24 font-mono text-meta"
                  value={extraParams ?? ''}
                  disabled={sharedEndpointActive}
                  // eslint-disable-next-line i18next/no-literal-string -- a JSON sample of the field's syntax, not prose
                  placeholder={'{"chat_template_kwargs": {"enable_thinking": true}}'}
                  spellCheck={false}
                  aria-invalid={extraParamsError !== null}
                  aria-describedby={extraParamsError !== null ? 'extraParamsError' : undefined}
                  onChange={(e) => setExtraParams(e.target.value)}
                />
                {extraParamsError !== null && (
                  <FieldError id="extraParamsError" className="mt-1">{t(($) => $.settings.textEndpointEditor.extraParamsError, { error: extraParamsError })}</FieldError>
                )}
              </Row>
            </>)}
          </div>
        </>,
      )}
      {!edited.engine && !edited.hosted && (
        <div className="flex flex-wrap justify-start items-center gap-2 flex-shrink-0 pt-4">
          <ConfirmDialog
            {...settingsConfirms().resetAiEndpoint}
            onConfirm={handleResetEndpoint}
          >
            <Button variant="outline" className="flex items-center gap-2" disabled={builtIn}>
              {settingsButtons().resetAiEndpoint}
            </Button>
          </ConfirmDialog>
        </div>
      )}
      <PresetNameDialog
        open={presetDialog !== null}
        mode={presetDialog?.mode ?? 'add'}
        initialName={presetDialog?.mode === 'rename' ? edited.name : ''}
        onOpenChange={(o) => { if (!o) setPresetDialog(null); }}
        onSubmit={handlePresetNameSubmit}
      />
    </>
  );
}
