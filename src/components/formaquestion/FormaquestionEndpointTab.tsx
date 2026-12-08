import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import { EndpointRouteField } from '@/components/modals/EndpointRouteField';
import LlmSetupGuide from '@/components/modals/LlmSetupGuide';
import { TextEndpointEditor } from '@/components/modals/TextEndpointEditor';
import { presetEditor, type PresetEditorView } from '@/components/modals/textEndpointEditorModel';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { helpRoutes } from '@/lib/formaquestion/helpRoutes';
import { SAME_AS_ANSWER, SAME_AS_SEARCH, type HelpSettings, type HelpSettingsChange } from '@/lib/formaquestion/helpSettings';
import { useMountedRef } from '@/lib/useMountedRef';
import { SM_BREAKPOINT, useIsMobile } from '@/lib/useIsMobile';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ENDPOINT_COPY } from './formaquestionSettingsTabs';

type DetectSource = Pick<ReturnType<typeof useSettings>, 'detectContextWindowFor' | 'editTextEndpointPreset'>;

/** The context-window check of a preset that is not the active one. A newer check or an unmount drops a late answer. */
function usePresetDetect(s: DetectSource, id: string): Pick<PresetEditorView, 'detectStatus' | 'detectContextWindow'> {
  const [detectStatus, setDetectStatus] = useState<PresetEditorView['detectStatus']>('idle');
  const mountedRef = useMountedRef();
  const request = useRef(0);
  const { detectContextWindowFor, editTextEndpointPreset } = s;
  useEffect(() => {
    request.current += 1;
    setDetectStatus('idle');
  }, [id]);
  const detectContextWindow = useCallback(async (force = false) => {
    const ask = ++request.current;
    setDetectStatus('detecting');
    const detected = await detectContextWindowFor(id);
    if (!mountedRef.current || ask !== request.current) return;
    if (detected === null) {
      setDetectStatus(force ? 'error' : 'idle');
      return;
    }
    if (force) editTextEndpointPreset(id, () => ({ contextWindowOverride: null }));
    setDetectStatus('success');
  }, [detectContextWindowFor, editTextEndpointPreset, id, mountedRef]);
  return { detectStatus, detectContextWindow };
}

/** The ⓘ of a route: where its choice sends the request now. */
function routeInfo(presetName: string | undefined, follows: string): string {
  return presetName ? i18n.t(($) => $.help.endpoint.alwaysGoesTo, { preset: presetName }) : follows;
}

/**
 * The Endpoint tab: where answers and searches go, and the text-endpoint editor on the presets Settings uses.
 * The editor edits the preset the Answer route resolves to.
 */
export function EndpointTab({ settings, onChange }: { settings: HelpSettings; onChange: (change: HelpSettingsChange) => void }) {
  const s = useSettings();
  const presets = [...s.builtinTextEndpointPresets, ...s.textEndpointPresets];
  const presetOf = (id: string | null) => presets.find((p) => p.id === id);
  const routes = helpRoutes(settings);
  const answer = s.resolveEndpointForKind('help', routes.answer);
  const pick = s.resolveEndpointForKind('help', routes.pick);

  // A deleted preset shows as the default of its route, which is where it sends.
  const answerPreset = presetOf(settings.answerEndpoint);
  const pickPreset = presetOf(settings.pickEndpoint);
  const pickValue = settings.pickEndpoint === null ? null : pickPreset?.id ?? SAME_AS_ANSWER;
  const sort = s.resolveEndpointForKind('help', routes.intent);
  const sortPreset = presetOf(settings.intentEndpoint);
  const sortValue = settings.intentEndpoint === null ? null : sortPreset?.id ?? SAME_AS_SEARCH;
  const create = s.resolveEndpointForKind('help', routes.create);
  const createPreset = presetOf(settings.createEndpoint);
  const createValue = settings.createEndpoint === null ? null : createPreset?.id ?? SAME_AS_ANSWER;

  // The editor always edits where Answer goes. Its select is gone, so only Add and Delete move the route.
  const editedId = answer.endpointId;
  const detect = usePresetDetect(s, editedId);
  const base = presetEditor(s, editedId, {
    onSelect: () => {},
    onAdd: (name) => onChange({ answerEndpoint: s.copyTextEndpointPreset(name, editedId) }),
    ...detect,
  });
  const model = {
    ...base,
    onDelete: (id: string) => {
      base.onDelete(id);
      if (id === settings.answerEndpoint) onChange({ answerEndpoint: null });
    },
  };
  const heading = answerPreset
    ? i18n.t(($) => $.help.endpoint.editPreset, { preset: answerPreset.name })
    : i18n.t(($) => $.help.endpoint.editActive, { preset: s.activeTextEndpointPresetName });
  const [guideOpen, setGuideOpen] = useState(false);
  // Below `sm` the route fields stack into one column and leave the editor no room, so the whole tab scrolls.
  const stacked = useIsMobile(SM_BREAKPOINT);

  const routeFields = (
    <div className="grid flex-shrink-0 gap-4 pt-4 sm:grid-cols-2">
      <EndpointRouteField
        {...ENDPOINT_COPY.answer}
        target={targetAttribute('formaquestionSettings.endpoint', 'answer-endpoint')}
        info={routeInfo(answerPreset?.name, ENDPOINT_COPY.followsActive)}
        value={answerPreset?.id ?? null}
        activeId={s.activeTextEndpointPresetId}
        activeName={s.activeTextEndpointPresetName}
        presets={presets}
        onChange={(answerEndpoint) => onChange({ answerEndpoint })}
        reachability={{ url: answer.url, apiToken: answer.apiToken, model: answer.model, enabled: answer.presetId !== null }}
      />
      <EndpointRouteField
        {...ENDPOINT_COPY.pick}
        info={pickValue === SAME_AS_ANSWER ? ENDPOINT_COPY.sameAsAnswer : routeInfo(pickPreset?.name, ENDPOINT_COPY.followsActive)}
        value={pickValue}
        activeId={s.activeTextEndpointPresetId}
        activeName={s.activeTextEndpointPresetName}
        extraRows={[{ value: SAME_AS_ANSWER, label: i18n.t(($) => $.help.endpoint.sameAsAnswerRow, { preset: answer.presetName }), presetId: answer.presetId }]}
        presets={presets}
        onChange={(pickEndpoint) => onChange({ pickEndpoint })}
        reachability={{ url: pick.url, apiToken: pick.apiToken, model: pick.model, enabled: pickPreset !== undefined }}
      />
      <EndpointRouteField
        {...ENDPOINT_COPY.sort}
        info={sortValue === SAME_AS_SEARCH ? ENDPOINT_COPY.sameAsSearch : routeInfo(sortPreset?.name, ENDPOINT_COPY.followsActive)}
        value={sortValue}
        activeId={s.activeTextEndpointPresetId}
        activeName={s.activeTextEndpointPresetName}
        extraRows={[{ value: SAME_AS_SEARCH, label: i18n.t(($) => $.help.endpoint.sameAsSearchRow, { preset: pick.presetName }), presetId: pick.presetId }]}
        presets={presets}
        onChange={(intentEndpoint) => onChange({ intentEndpoint })}
        reachability={{ url: sort.url, apiToken: sort.apiToken, model: sort.model, enabled: settings.intentClassifier && sortPreset !== undefined }}
      />
      <EndpointRouteField
        {...ENDPOINT_COPY.create}
        info={createValue === SAME_AS_ANSWER ? ENDPOINT_COPY.sameAsAnswer : routeInfo(createPreset?.name, ENDPOINT_COPY.followsActive)}
        value={createValue}
        activeId={s.activeTextEndpointPresetId}
        activeName={s.activeTextEndpointPresetName}
        extraRows={[{ value: SAME_AS_ANSWER, label: i18n.t(($) => $.help.endpoint.sameAsAnswerRow, { preset: answer.presetName }), presetId: answer.presetId }]}
        presets={presets}
        onChange={(createEndpoint) => onChange({ createEndpoint })}
        reachability={{ url: create.url, apiToken: create.apiToken, model: create.model, enabled: settings.intentClassifier && settings.creation && createPreset !== undefined }}
      />
    </div>
  );
  const editor = (
    <TextEndpointEditor
      heading={heading} model={model} advanced parentScrolls={stacked}
      onOpenConnectionGuide={() => setGuideOpen(true)} presetDescription={ENDPOINT_COPY.presetHint}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {stacked
        ? <ScrollArea landingRoom className="flex-1 min-h-0">{routeFields}{editor}</ScrollArea>
        : <>{routeFields}{editor}</>}
      <LlmSetupGuide open={guideOpen} onOpenChange={setGuideOpen} endpointUrl={model.fields.endpointUrl} />
    </div>
  );
}
