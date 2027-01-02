import { Fragment, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { toast } from 'react-toastify';
import { PresetNameDialog } from '@/components/modals/PresetNameDialog';
import { PanelShell } from '@/components/PanelShell';
import { FULLSCREEN_CORNER_CLEAR } from '@/components/FullscreenShell';
import { PresetHeader } from '@/components/presetHeader/PresetHeader';
import PromptField from '@/components/prompt/PromptField';
import { PromptOptionsReset } from '@/components/prompt/PromptOptionsReset';
import { PromptResetCompare } from '@/components/prompt/PromptResetCompare';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ChipVocabulary } from '@/lib/chipVocabulary';
import { downloadBlob } from '@/lib/downloadBlob';
import { helpChipPreview, helpChipValues, helpChipVocabulary } from '@/lib/formaquestion/helpChips';
import { buildHelpPresetFile, helpPresetFileName, importHelpPresetFile, parseHelpPresetFile } from '@/lib/formaquestion/helpPresetFile';
import {
  activeHelpPreset, DEFAULT_HELP_PRESET_ID, defaultHelpPresetName, deleteHelpPreset, duplicateHelpPreset, editHelpOptions, editHelpPrompt, isDefaultHelpPresetActive,
  helpOptionSwitches, renameHelpPreset, resetHelpOptions, resetHelpPreset, resetHelpPrompt, selectHelpPreset, type HelpOptionSwitches, type HelpPresetStore,
} from '@/lib/formaquestion/helpPresets';
import { DEFAULT_HELP_PROMPTS, HELP_PROMPT_CHIPS, HELP_PROMPT_KEYS, isHelpRequestKey, type HelpPromptKey } from '@/lib/formaquestion/helpPrompt';
import type { HelpSettings, HelpSettingsChange } from '@/lib/formaquestion/helpSettings';
import { filesFrom } from '@/lib/importFiles';
import { toastError } from '@/lib/linkToast';
import { presetHeaderActions } from '@/lib/presetHeaderActions';
import { useMorphFullscreen } from '@/lib/useMorphFullscreen';
import { useMountedRef } from '@/lib/useMountedRef';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { presetScriptToolWarning } from '@/lib/tools/toolPack';
import { randomUUID } from '@/lib/uuid';
import { APP_VERSION } from '@/lib/version';
import { PROMPTS_COPY } from './formaquestionSettingsTabs';
import { RequestOptions } from './RequestOptions';

// eslint-disable-next-line no-restricted-syntax -- select value id
const ADD_PRESET = '__add__';

/** One chip family per prompt, made once: the palette of each is fixed. */
const VOCABULARIES: Record<HelpPromptKey, ChipVocabulary> = {
  answer: helpChipVocabulary(HELP_PROMPT_CHIPS.answer),
  pick: helpChipVocabulary(HELP_PROMPT_CHIPS.pick),
  intent: helpChipVocabulary(HELP_PROMPT_CHIPS.intent),
  create: helpChipVocabulary(HELP_PROMPT_CHIPS.create),
  lookup: helpChipVocabulary(HELP_PROMPT_CHIPS.lookup),
  code: helpChipVocabulary(HELP_PROMPT_CHIPS.code),
  worldEditor: helpChipVocabulary(HELP_PROMPT_CHIPS.worldEditor),
  worldGame: helpChipVocabulary(HELP_PROMPT_CHIPS.worldGame),
};

/** The select value of a prompt's Options row. */
// eslint-disable-next-line i18next/no-literal-string -- select value id
const optionsValue = (key: HelpPromptKey) => `${key}:options`;

/** The prompt a select value names, and whether it is that prompt's Options row. */
const selectionOf = (value: string): { key: HelpPromptKey; options: boolean } | undefined => {
  const key = HELP_PROMPT_KEYS.find((id) => value === id || (isHelpRequestKey(id) && value === optionsValue(id)));
  return key && { key, options: value !== key };
};

type Pending = { kind: 'add' } | { kind: 'rename' } | null;

/**
 * The Prompts tab: the shared preset header, and the prompts in a rail, each with Edit | Preview. Each prompt
 * that runs a request has an Options row; the Code rider goes out with the answer request. The Default preset shows its prompts read-only with a way to duplicate. A custom prompt
 * resets and compares to the default text from the footer, its Options reset there too, and the header resets the whole preset. A preset
 * exports to a help preset file, and a file imports as a new preset. Full screen lifts the whole tab.
 */
export function PromptsTab({ settings, onChange }: { settings: HelpSettings; onChange: (change: HelpSettingsChange) => void }) {
  const { t } = useTranslation('help');
  const store = settings.presets;
  const active = activeHelpPreset(store);
  const readOnly = isDefaultHelpPresetActive(store);
  const [key, setKey] = useState<HelpPromptKey>('answer');
  const [showOptions, setShowOptions] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  // The boxes a player turned on or off, kept until the view or the preset changes, or a Reset.
  const [switched, setSwitched] = useState<{ view: string; switches: HelpOptionSwitches } | null>(null);
  const view = `${active.id}:${key}`;
  const optionsKey = showOptions && isHelpRequestKey(key) ? key : null;
  const switches = optionsKey && (switched?.view === view ? switched.switches : helpOptionSwitches(optionsKey, active.options[optionsKey]));
  const open = (next: HelpPromptKey, options: boolean) => { setKey(next); setShowOptions(options); setSwitched(null); };
  const setStore = (next: HelpPresetStore) => onChange({ presets: next });
  const duplicate = () => setStore(duplicateHelpPreset(store, active.id, randomUUID(), copyName()));
  const copyName = () => i18n.t(($) => $.help.prompts.copyName, { name: active.name });
  const prompt = PROMPTS_COPY.prompts[key];
  const promptName = prompt.editorTitle;
  const fileRef = useRef<HTMLInputElement>(null);
  const mounted = useMountedRef();
  // The import reads the settings after the file text arrives, not as they were at the click.
  const latest = useRef(settings);
  latest.current = settings;
  const { mascot, mascotPresets } = settings;
  const preview = useMemo(() => helpChipPreview(helpChipValues(key, { mascot, mascotPresets })), [key, mascot, mascotPresets]);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const morph = useMorphFullscreen(panelRef);

  const exportPreset = () => {
    const file = buildHelpPresetFile(settings, active.id, APP_VERSION);
    if (file) downloadBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), helpPresetFileName(file.name));
  };

  const importPreset = async (event: ChangeEvent<HTMLInputElement>) => {
    const [chosen] = filesFrom(event);
    if (!chosen) return;
    try {
      const text = await chosen.text();
      if (!mounted.current) return;
      const { change, presetName, skipped, scriptOn } = importHelpPresetFile(latest.current, parseHelpPresetFile(text), randomUUID);
      onChange(change);
      toast.success(i18n.t(($) => $.help.prompts.imported, { name: presetName }));
      if (skipped.length) toast.info(i18n.t(($) => $.help.prompts.alreadyInMyTools, { names: formatList(skipped, 'unit') }));
      if (scriptOn) toast.warn(presetScriptToolWarning());
    } catch (error) {
      toastError(error, i18n.t(($) => $.help.prompts.importFailed));
    }
  };

  const presetActions = presetHeaderActions(readOnly, {
    duplicate,
    rename: () => setPending({ kind: 'rename' }),
    import: () => fileRef.current?.click(),
    export: exportPreset,
    reset: {
      run: () => { setStore(resetHelpPreset(store, active.id)); setSwitched(null); },
      description: t(($) => $.help.prompts.resetBody, { name: active.name }),
    },
    delete: {
      run: () => setStore(deleteHelpPreset(store, active.id)),
      description: t(($) => $.help.prompts.deleteBody, { name: active.name }),
    },
  });

  return (
    <div ref={panelRef} className="flex min-h-0 flex-1 flex-col gap-4 pt-4">
      <PanelShell morph={morph} sourceRef={panelRef} title={t(($) => $.help.settings.tabs.prompts)} showTitle={false}>
      <PresetHeader
        label={PROMPTS_COPY.preset.label}
        actions={presetActions}
        testId="help-preset-header-row"
        className={morph.contentInOverlay ? FULLSCREEN_CORNER_CLEAR : undefined}
        target={targetAttribute('formaquestionSettings.prompts', 'preset')}
        select={(
          <Select value={active.id} onValueChange={(value) => {
            if (value === ADD_PRESET) return setPending({ kind: 'add' });
            setStore(selectHelpPreset(store, value));
            setSwitched(null);
          }}>
            <SelectTrigger aria-label={PROMPTS_COPY.preset.label} className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_HELP_PRESET_ID}>{defaultHelpPresetName()}</SelectItem>
              {store.presets.map((preset) => <SelectItem key={preset.id} value={preset.id}>{preset.name}</SelectItem>)}
              <SelectSeparator />
              <SelectItem value={ADD_PRESET}>{t(($) => $.help.prompts.addNewPreset)}</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="help-preset-input" onChange={(event) => void importPreset(event)} />
      <Hint className="-mt-2 flex-shrink-0">{PROMPTS_COPY.preset.hint}</Hint>

      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <Select value={showOptions ? optionsValue(key) : key} onValueChange={(value) => { const next = selectionOf(value); if (next) open(next.key, next.options); }}>
          <SelectTrigger aria-label={t(($) => $.help.prompts.promptSelect)} className="md:hidden">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HELP_PROMPT_KEYS.map((id) => (
              <Fragment key={id}>
                <SelectItem value={id}>{PROMPTS_COPY.prompts[id].label}</SelectItem>
                {isHelpRequestKey(id) && <SelectItem value={optionsValue(id)}>{PROMPTS_COPY.prompts[id].options}</SelectItem>}
              </Fragment>
            ))}
          </SelectContent>
        </Select>
        <nav aria-label={t(($) => $.help.settings.tabs.prompts)} className="hidden w-[160px] shrink-0 flex-col border-r pr-3 md:flex">
          {HELP_PROMPT_KEYS.map((id) => (
            <Fragment key={id}>
              <CompactSelectionRow selected={key === id && !showOptions} showCheck={false} aria-pressed={undefined} aria-current={key === id && !showOptions ? 'true' : undefined} onClick={() => open(id, false)}>
                {PROMPTS_COPY.prompts[id].label}
              </CompactSelectionRow>
              {isHelpRequestKey(id) && (
                <CompactSelectionRow
                  className="pl-6" selected={key === id && showOptions} showCheck={false} aria-pressed={undefined}
                  aria-label={PROMPTS_COPY.prompts[id].options}
                  aria-current={key === id && showOptions ? 'true' : undefined} onClick={() => open(id, true)}
                >
                  {PROMPTS_COPY.options.title}
                </CompactSelectionRow>
              )}
            </Fragment>
          ))}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {optionsKey && switches ? (
            <RequestOptions
              key={view}
              prompt={optionsKey}
              options={active.options[optionsKey]}
              switches={switches}
              onSwitchesChange={(next) => setSwitched({ view, switches: next })}
              readOnly={readOnly}
              readOnlyReason={readOnly ? PROMPTS_COPY.readOnly(active.name) : undefined}
              onRequestEdit={duplicate}
              // A moved slider keeps its box on, also when it passes the default.
              onChange={(change) => {
                setStore(editHelpOptions(store, active.id, optionsKey, change));
                setSwitched((held) => (held?.view === view ? held : { view, switches }));
              }}
            />
          ) : (
            <PromptField
              key={view}
              label={prompt.label}
              ariaLabel={promptName}
              hint={prompt.hint}
              value={active.prompts[key]}
              onChange={(text) => setStore(editHelpPrompt(store, active.id, key, text))}
              vocabulary={VOCABULARIES[key]}
              previewValues={preview}
              readOnly={readOnly}
              readOnlyReason={readOnly ? PROMPTS_COPY.readOnly(active.name) : undefined}
              onRequestEdit={duplicate}
              fullscreen={morph.contentInOverlay}
              onRequestFullscreen={morph.toggle}
              className="min-h-0 flex-1"
            />
          )}
        </div>
      </div>

      {/* The pair targets the prompt on screen: none on the Default preset or an Options view. */}
      {!readOnly && !showOptions && (
        <PromptResetCompare
          className="flex-shrink-0"
          name={promptName}
          value={active.prompts[key]}
          defaultValue={DEFAULT_HELP_PROMPTS[key]}
          onReset={() => setStore(resetHelpPrompt(store, active.id, key))}
          vocabulary={VOCABULARIES[key]}
          surface="formaquestionCompare"
        />
      )}
      {/* A box that is off holds the default value, so the boxes alone say whether anything changed. */}
      {!readOnly && optionsKey && switches && (
        <PromptOptionsReset
          className="flex-shrink-0"
          name={prompt.label}
          disabled={!Object.values(switches).some(Boolean)}
          onReset={() => { setStore(resetHelpOptions(store, active.id, optionsKey)); setSwitched(null); }}
        />
      )}
      <PresetNameDialog
        open={pending?.kind === 'add' || pending?.kind === 'rename'}
        mode={pending?.kind === 'rename' ? 'rename' : 'add'}
        initialName={pending?.kind === 'rename' ? active.name : ''}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        onSubmit={(name) => setStore(pending?.kind === 'rename' ? renameHelpPreset(store, active.id, name) : duplicateHelpPreset(store, DEFAULT_HELP_PRESET_ID, randomUUID(), name))}
      />
      </PanelShell>
    </div>
  );
}
