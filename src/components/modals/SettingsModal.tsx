import { PromptNavigationRail } from './PromptNavigationRail';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useLivePreviewValues } from '@/components/modals/useLivePreviewValues';
import { Trans, useTranslation } from 'react-i18next';
import { formatList } from '@/i18n/formatLocale';
import { useSettings } from '@/contexts/SettingsContext';
import { useTheme } from '../theme-provider';
import LlmSetupGuide from '@/components/modals/LlmSetupGuide';
import { ENGINE_LANDING_ROUTE, ENGINE_LANDING_TAB, endpointTabForRoute, endpointTabsFor, settingsTabGroupsFor, settingsTabLabel, settingsTabsFor, type SettingsTabId } from '@/components/modals/settingsTabs';
import { SETTINGS_DIALOG_SIZE } from '@/components/modals/settingsDialogSize';
import { SurfaceTab } from '@/components/ui/surface';
import { findTargetRow, routeText, targetAttribute, type TargetAttribute } from '@/lib/surface/surfaceTargets';
import { BackupRestoreButtons, type BackupStart } from '@/components/menu/BackupRestoreDialog';
import { AutoBackupRows } from '@/components/modals/AutoBackupRows';
import { useAutoBackupsKeptOnClose } from '@/lib/autoBackup/appAutoBackup';
import { useLanding } from '@/lib/surface/useLanding';
import { ToolsTab } from '@/components/modals/ToolsTab';
import { EMPTY_TOOLS_VIEW, TOOL_EDIT_TABS, type ToolsView } from '@/components/modals/toolsView';
import { blankTool } from '@/lib/tools/toolDraft';
import { randomUUID } from '@/lib/uuid';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import { readSettingsMode, writeSettingsMode, SETTINGS_MODE_DESCRIPTIONS, SETTINGS_HIDDEN_NOTICE, type SettingsMode } from '@/lib/settingsMode';
import { settingsUseAdvancedValues, sectionHiddenFields } from '@/lib/settingsAdvancedData';
import { TutorialPopover } from '@/components/TutorialPopover';
import { useDevRoute } from '@/lib/devRouter';
import { Row, CheckRow, Section, HintInfo, ValueSlider, SettingsNote } from '@/components/SettingsRows';
import { MIN_EDITOR_AUTO_SAVE_IDLE_S, MAX_EDITOR_AUTO_SAVE_IDLE_S, EDITOR_AUTO_SAVE_IDLE_STEP_S } from '@/contexts/settingsDefaults';
import { formatPause } from '@/lib/formatPause';
import { settingsCopy, settingsButtons, settingsConfirms, settingsNotes, settingsOptions } from '@/components/modals/settingsCopy';
import { rowCopy } from '@/components/modals/settingsRowCopy';
import TagField from '@/components/prompt/TagField';
import { reasoningRuledOut, toolsSupported, defaultPromptReasoningSetting, resolveReasoningBudgetPct, nativeReasoningSuppressed, type PromptReasoningSetting } from '@/lib/reasoningEffort';
import { MaxOutputControl, PromptReasoningField, type MaxOutputControlProps } from './PromptOptionFields';
import { promptReasoningFieldProps, type PromptReasoningFieldProps } from './promptReasoningField';
import { DisplaySettingsSection } from './DisplaySettingsSection';
import { OutputSettingsSection } from './OutputSettingsSection';
import type { SettingsSource } from './settingsSource';
import { useEmbeddingDownload } from './useEmbeddingDownload';
import { SectionTabs } from '@/components/SectionTabs';
import { useSectionTabsRoot } from '@/components/useSectionTabsRoot';
import { ModeSelect } from '@/components/ui/mode-select';
import { ExportPresetDialog, ImportPresetDialog } from '@/components/modals/PresetShareDialogs';
import { usePresetPublish } from '@/components/modals/usePresetPublish';
import { type SharedPreset } from '@/lib/promptPresetShare';
import { APP_VERSION } from '@/lib/version';
import { computePromptTabAvailability } from '@/lib/promptTabAvailability';
import { hasOwnEndpoint } from '@/lib/promptEndpoints';
import { optionsChanged, shownOptions } from '@/lib/promptOptionRows';
import { PresetOverviewPanel } from './PresetOverviewPanel';
import { useEndpointModelSuggestions } from './useEndpointModelSuggestions';
import { usePromptCatalogSuggestions } from './usePromptCatalogSuggestions';
import { mergeModelSuggestions } from '@/lib/promptCatalogSuggestions';
import { visibleGroups, SURFACE_LABELS, hubLabel, HUB_ROUTE, overviewLabel, OVERVIEW_ROUTE, PROMPT_DESCRIPTIONS, PROMPT_LABELS, PROMPT_TAB_REQUESTS, isPromptTab, type PromptSurface, type PromptTab } from '@/lib/promptGroups';
import type { MessageField, PromptJumpTarget } from '@/lib/promptJump';
import { revealEditorChip, cancelEditorReveals } from '@/lib/editorFieldFocus';
import type { AnatomyViewMode } from '@/components/game/RequestAnatomyView';
import { RequestAnatomyPanel } from './RequestAnatomyPanel';
import { replyFormatPreviewValue, skillsPreviewValue, userMessagePreviewValues } from '@/lib/anatomyPreview';
import { Settings } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogTitleRow } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { PanelShell } from "@/components/PanelShell";
import { useMorphFullscreen } from "@/lib/useMorphFullscreen";
import { composePreviewValues, languagePreviewValue, type LivePreview } from "@/lib/previewValuePool";
import { layerValues, type TokenValues } from "@/lib/promptValues";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectSeparator, SelectGroup, SelectLabel } from "@/components/ui/select";
import PromptField from '../prompt/PromptField';
import { PROMPT_KIND_VARIABLES, PROMPT_KIND_USER_VARIABLES, NOW_LINE_VARIABLES, ACTION_LIST_MESSAGE_VARIABLES, EFFECTS_MESSAGE_VARIABLES, SKILLS_MESSAGE_VARIABLES, TURN_PLAN_MESSAGE_VARIABLES, REPLY_FORMAT_CHIP, SKILLS_CHIP, SUBJECT, type PromptVariable } from '@/lib/promptVariables';
import { modeSkipsMessage, type SkippableMessage } from '@/lib/narrationMessages';
import { MessageSkipNote } from './MessageSkipNote';
import { defaultPromptSampler } from '@/lib/promptSamplers';
import { numInput } from '@/lib/numInput';
import { MAX_AUTOSAVE_SLOTS } from '@/lib/autosave';
import { FieldError, Hint } from '@/components/ui/typography';
import { SamplerControl, type SamplerControlProps } from './SamplerControl';
import { EndpointRouteField } from './EndpointRouteField';
import { EndpointReachabilityBadge } from './EndpointReachabilityBadge';
import { imageReachabilityTarget } from '@/lib/imageGen/probe';
import { TextEndpointEditor } from './TextEndpointEditor';
import { activePresetEditor, presetEditor, type PresetEditorView } from './textEndpointEditorModel';
import { BUILTIN_ENGINE_PRESET_ID, FORMAMORPH_AI_PRESET_ID } from '@/lib/textEndpointPresets';
import { usageServerAvailable } from '@/lib/usageReports';
import { HOSTED_PRESET_STATES, type HostedPresetState } from '@/lib/hostedAi/refusals';
import type { HostedState } from '@/lib/hostedAi/hostedState';
import { showExhaustedNotice, showWarningNotice } from './hostedNotices';

import { ReadOnlyNotice } from '@/components/prompt/ReadOnlyNotice';
import { MissingReplyFormatNotice, MissingSkillsNotice } from '@/components/prompt/MissingChipNotice';
import { PromptCompareDialog } from '@/components/prompt/PromptCompareDialog';
import { DevChipOptions } from '@/components/prompt/DevChipOptions';
import { PromptOptionsReset } from '@/components/prompt/PromptOptionsReset';
import { PromptResetCompare } from '@/components/prompt/PromptResetCompare';
import { promptVocabulary } from '@/lib/chipVocabulary';
import { lacksShippedChip, promptIsOff } from '@/lib/missingChip';
import { ATTACHMENT_PROMPTS, includesAttachments } from '@/lib/promptAttachments';
import { useImageAttachments } from '@/lib/useImageAttachments';
import { isMaxOutputKind, shippedMaxOutput } from '@/lib/promptMaxOutput';
import { ConfirmDialog } from '../ConfirmDialog';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import WorldStorageService from '@/services/WorldStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import { DownloadsSection } from '@/components/downloads/DownloadsSection';
import { DEFAULT_WORLDS, readDeletedDefaultWorlds, clearDeletedDefaultWorlds } from '@/lib/defaultWorlds';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { PresetNameDialog } from './PresetNameDialog';
import { workflowOwnModels } from '@/lib/imageGen/comfyui';
import { DEFAULT_IMAGE_FILE_NAME } from '@/lib/imageGen/fileName';
import { PresetHeader } from '@/components/presetHeader/PresetHeader';
import { presetHeaderActions } from '@/lib/presetHeaderActions';
import { OPENING_SCENE_CUE, PROMPT_TEXT_DEFAULTS } from '../game/GamePrompts';
import { buildStyledValues } from '@/lib/sectionStyle';
import { statTextFor } from '@/lib/statTextPrompts';
import { isDesktop } from '@/lib/imageGen/desktop';
import { fetchComfyMeta, DEFAULT_COMFY_WORKFLOW, type ComfyMeta } from '@/lib/imageGen/comfyui';
import { fetchInvokeMeta, invokeConnectionMessage, encodersFor, vaesFor, PREFIXED_BASES, type InvokeMeta } from '@/lib/imageGen/invokeai';
import { NOVELAI_MODELS, NOVELAI_DEFAULTS } from '@/lib/imageGen/novelai';
import { DEFAULT_ENDPOINT_BY_PROVIDER, resolveImageEndpoint } from '@/lib/imageGen';
import { TokenAutocomplete } from '@/components/TokenAutocomplete';
import ImageSetupGuide from './ImageSetupGuide';
import ComfyWorkflowGuide from './ComfyWorkflowGuide';
import { DEFAULT_TAG_PROMPT, SUBJECT_GUIDANCE } from '@/lib/imagePrompt';
import { resetTutorials, useSeenTutorialCount, useTutorial } from '@/lib/tutorials';

/** One editable prompt template: its text, its shipped default, its setter and its chip palette. */
/** The `fixture=fai-<state>` dev route's state, or undefined. */
function devHostedStateOf(fixture: string | undefined): HostedPresetState | undefined {
  const state = fixture?.startsWith('fai-') ? fixture.slice(4) : '';
  return HOSTED_PRESET_STATES.find((s) => s === state);
}

/** The dev route's editor shows Formamorph AI and changes nothing. */
const devHostedView: PresetEditorView = {
  onSelect: () => {}, onAdd: () => {}, detectStatus: 'idle', detectContextWindow: async () => {},
};

type EditablePrompt = { value: string; def: string; set: (s: string) => void; variables: PromptVariable[] };

/** The chip families of the Messages fields, for their compare views. */
const NO_VARIABLES: PromptVariable[] = [];
const NO_VARIABLES_VOCABULARY = promptVocabulary(NO_VARIABLES);
const NOW_LINE_VOCABULARY = promptVocabulary(NOW_LINE_VARIABLES);
const ACTION_LIST_MESSAGE_VOCABULARY = promptVocabulary(ACTION_LIST_MESSAGE_VARIABLES);
const EFFECTS_MESSAGE_VOCABULARY = promptVocabulary(EFFECTS_MESSAGE_VARIABLES);
const SKILLS_MESSAGE_VOCABULARY = promptVocabulary(SKILLS_MESSAGE_VARIABLES);
const TURN_PLAN_MESSAGE_VOCABULARY = promptVocabulary(TURN_PLAN_MESSAGE_VARIABLES);

/** One field of Narration's Messages view. */
interface MessageFieldRow {
  key: MessageField;
  label: string;
  description: string;
  sentWhen: string;
  info: string;
  value: string;
  set: (value: string) => void;
  def: string;
  variables?: PromptVariable[];
  vocabulary: typeof NO_VARIABLES_VOCABULARY;
  /** The current Thinking mode leaves this message out. */
  skipped?: boolean;
}
const NARRATION_VOCABULARY = promptVocabulary(PROMPT_KIND_VARIABLES.narration);

/** What the Model trigger shows for a NovelAI preset with no model set — the id the provider falls back to. */
const novelaiDefaultLabel = NOVELAI_MODELS.find((m) => m.id === NOVELAI_DEFAULTS.model)?.label ?? NOVELAI_DEFAULTS.model;

/** Sentinel for the InvokeAI "no board" choice — Radix Select rejects an empty-string item value, and the
 *  stored setting is '' (Uncategorized). */
// eslint-disable-next-line no-restricted-syntax -- a Select item id, not text
const UNCATEGORIZED_BOARD = '__uncategorized__';

/** The prompt that opens first, and the one an unavailable prompt falls back to. */
const firstPromptTab: PromptTab = 'narration';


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
function PromptOptionsPanel({ endpoint, attachments, maxOutput, verbatim, reasoning, samplers, disabled, readOnlyReason, onRequestEdit }: {
  /** Read-only under a built-in prompt preset, like the rest of the panel. */
  /** Null on a prompt that sends where another prompt sends. */
  endpoint: React.ComponentProps<typeof EndpointRouteField> | null;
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
      {/* Same notice the editor carries: every control below is inert under a built-in, and a panel of dead
          checkboxes and sliders reads as broken rather than protected unless it says why. Outside the padded
          box so it lands at the same height as the editor's — inside, the panel's own top padding nudged it
          down and it visibly shifted when moving between a prompt's sub-tabs. */}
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

/** The mode select is the target of the tab it sits over; the other tabs use Data's. */
const MODE_SELECT_TARGETS: Record<string, TargetAttribute> & { data: TargetAttribute } = {
  output: targetAttribute('settings.output', 'settings-mode'),
  data: targetAttribute('settings.data', 'settings-mode'),
};

export const SettingsModal = ({ isOpen, onOpenChange, previewValues: heldPreviewValues, readPreview, subscribePreview, toolWorld, initialTab, initialEndpointTab, initialPromptTab, initialPromptSurface, initialPromptField, initialTarget, requestKey: landingKey, onWorldsRestored, onStartAuthoringTour, onOpenBackup, forcedMode }: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after Restore Default Worlds re-seeds, so a world list on screen can refresh. */
  onWorldsRestored?: () => void;
  /** Starts the Authoring Tour on a new world. Absent in a game, which hides the row. */
  onStartAuthoringTour?: () => void;
  /** Opens Backup & Restore. Absent, the rows hide. */
  onOpenBackup?: (start: BackupStart) => void;
  /** Live variable values for the prompt-editor Preview tab. Supplied only in game; absent, it shows samples. */
  previewValues?: TokenValues;
  /** Builds the live values and turn when asked; read and followed while the Prompts tab shows. Wins over `previewValues`. */
  readPreview?: () => LivePreview;
  /** Calls the listener when `readPreview` may build something new. */
  subscribePreview?: (listener: () => void) => () => void;
  /** The open world as a Tool Snapshot, for Try It. Supplied only in game; absent, Try It uses the sample world. */
  toolWorld?: () => ToolSnapshot;
  /** DEV dev-router: open on this top-level tab instead of the default (see `devRouter.ts`). */
  initialTab?: SettingsTabId;
  /** Which Endpoints sub-tab to open ('text-endpoint' | 'img-endpoint' | 'img-tagprompt'). Used by the
   *  "Open Settings" shortcut in the image generation dialog to land straight on Image. */
  initialEndpointTab?: string;
  /** Which prompt under the Prompts tab to open (e.g. 'narration', 'thinking'). Set by the dev-router, and
   *  by a click on a highlighted run in the in-game AI-context viewer. */
  initialPromptTab?: string;
  initialPromptSurface?: string;
  /** Which stacked field of the Messages view to scroll to and focus on arrival. */
  initialPromptField?: MessageField;
  /** The route text of the row a Take Me There request lands on. */
  initialTarget?: string;
  /** Changes with each outside request, so a repeat request for the tab already set selects it again. */
  requestKey?: string;
  /** Overrides the stored Simple/Advanced preference (the dev-router's `mode` param; tests set it directly). */
  forcedMode?: SettingsMode;
}) => {
  const { t, i18n } = useTranslation('settings');
  const devRoute = useDevRoute();
  // DEV dev-router: `fixture=fai-<state>` shows Formamorph AI's editor in that state, selecting nothing.
  const devHostedState = import.meta.env.DEV ? devHostedStateOf(devRoute?.fixture) : undefined;
  // DEV dev-router: `fixture=fai-notice-75`, `fai-notice-90` and `fai-notice-exhausted` raise the allowance notices.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const kind = devRoute?.fixture?.startsWith('fai-notice-') ? devRoute.fixture.slice(11) : '';
    // eslint-disable-next-line i18next/no-literal-string -- a dev fixture's timestamp
    const sample = { resetAt: '2026-11-09T00:00:00.000Z' } as HostedState;
    if (kind === '75' || kind === '90') showWarningNotice(Number(kind), sample);
    if (kind === 'exhausted') showExhaustedNotice(sample, () => {});
  }, [devRoute]);
  // DEV dev-router: `#dev?modal=settingsCompare` opens the compare view on a canned Narration edit.
  const [devCompare, setDevCompare] = useState(false);
  useEffect(() => { if (import.meta.env.DEV && devRoute?.modal === 'settingsCompare') setDevCompare(true); }, [devRoute]);
  // DEV dev-router: `#dev?modal=chipOptions` opens Chip Options on a canned Entities chip.
  const [devChipOptions, setDevChipOptions] = useState(false);
  useEffect(() => { if (import.meta.env.DEV && devRoute?.modal === 'chipOptions') setDevChipOptions(true); }, [devRoute]);
  const routeMode = import.meta.env.DEV && (devRoute?.mode === 'simple' || devRoute?.mode === 'advanced')
    ? devRoute.mode
    : undefined;
  // Asking for a tab Simple hides is asking for Advanced: `goto('settings', { tab: 'prompts' })` and the
  // image dialog's jump to the Tag Prompt editor both name a destination, and landing somewhere else
  // instead is the dev-router failure that is hardest to notice.
  // A dev-router `tab=endpoints&subtab=…` names an Endpoints tab, the same slot the Tools tab reads.
  const requestedEndpointTab = initialEndpointTab
    ?? (initialTab === 'endpoints' ? endpointTabForRoute(initialPromptTab) : undefined);
  const wantsAdvancedTab = (!!initialTab && settingsTabsFor(false).every((t) => t.value !== initialTab))
    || requestedEndpointTab === 'img-tagprompt';
  const [mode, setModeState] = useState<SettingsMode>(() =>
    forcedMode ?? routeMode ?? (wantsAdvancedTab ? 'advanced' : readSettingsMode()));
  const setMode = useCallback((next: SettingsMode) => { setModeState(next); writeSettingsMode(next); }, []);
  const advanced = mode === 'advanced';
  // Each parsed route is a fresh object, so a `goto` with the mode already showing still re-applies it —
  // a mount-time seed alone would miss that once the switch had been clicked.
  const lastRoute = useRef(devRoute);
  useEffect(() => {
    if (lastRoute.current === devRoute) return;
    lastRoute.current = devRoute;
    if (routeMode) setModeState(routeMode);
    else if (wantsAdvancedTab) setModeState('advanced');
  }, [devRoute, routeMode, wantsAdvancedTab]);
  useEffect(() => { if (forcedMode) setModeState(forcedMode); }, [forcedMode]);
  const requestKey = useRequestKey(landingKey);
  useEffect(() => {
    if (requestKey && wantsAdvancedTab) setModeState('advanced');
    // Only a new request switches the mode; the player's own switch afterwards stands.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the request alone
  }, [requestKey]);
  // The labels read the catalog, so the lists rebuild on a language change.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger, not an input
  const visibleTabs = useMemo(() => settingsTabsFor(advanced), [advanced, i18n.language]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger, not an input
  const visibleTabGroups = useMemo(() => settingsTabGroupsFor(advanced), [advanced, i18n.language]);
  const sectionTabs = useSectionTabsRoot();
  const { active: tutorial, nav: tutorialNav, dismiss } = useTutorial('settings', { active: isOpen });
  const dismissTutorial = useCallback(() => { if (tutorial) dismiss(tutorial.id); }, [tutorial, dismiss]);
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? visibleTabs[0].value);
  const landsOnEngine = requestedEndpointTab === ENGINE_LANDING_TAB;
  const [endpointTab, setEndpointTab] = useState<string>((landsOnEngine ? undefined : requestedEndpointTab) ?? 'text-endpoint');
  // Text shows the engine's panel until Settings closes or the player picks a preset.
  const [engineLanding, setEngineLanding] = useState(landsOnEngine);
  useEffect(() => { if (!isOpen) setEngineLanding(false); }, [isOpen]);
  // Switching to Simple while standing on a hidden tab would blank the panel with no way back to it.
  useEffect(() => {
    if (!visibleTabs.some((t) => t.value === activeTab)) setActiveTab(visibleTabs[0].value);
  }, [visibleTabs, activeTab]);
  useEffect(() => {
    if (!advanced && endpointTab === 'img-tagprompt') setEndpointTab('text-endpoint');
  }, [advanced, endpointTab]);
  // Deleted-default count, refreshed whenever the modal opens: localStorage isn't reactive, and the player
  // may have deleted a world since it last rendered.
  const [deletedDefaultCount, setDeletedDefaultCount] = useState(0);
  useEffect(() => { if (isOpen) setDeletedDefaultCount(readDeletedDefaultWorlds().size); }, [isOpen]);
  const seenTutorialCount = useSeenTutorialCount();

  const restoreDefaultWorlds = async () => {
    clearDeletedDefaultWorlds();
    try {
      const libraryHasEntity = await EntityStorageService.hasEntities();
      const { failed, errors } = await WorldStorageService.loadDefaultWorlds(DEFAULT_WORLDS, bundledWorlds, { libraryHasEntity });
      if (failed.length) {
        toastError(
          new AggregateError(errors, 'Default worlds failed to restore'),
          { headline: t(($) => $.settings.settingsModal.defaultWorldsPartlyRestored, { worlds: formatList(failed, 'unit') }) },
        );
      } else toast.success(t(($) => $.settings.settingsModal.defaultWorldsRestored));
    } catch (error) {
      toastError(error, { headline: t(($) => $.settings.settingsModal.restoreDefaultWorldsFailed) });
    }
    setDeletedDefaultCount(readDeletedDefaultWorlds().size);
    onWorldsRestored?.();
  };
  // Honor a later dev-router tab change while the modal stays open (a fresh __fmDev.goto).
  useEffect(() => { if (initialTab) setActiveTab(initialTab); }, [initialTab, requestKey]);
  useEffect(() => {
    if (!requestedEndpointTab) return;
    const engine = requestedEndpointTab === ENGINE_LANDING_TAB;
    setEndpointTab(engine ? 'text-endpoint' : requestedEndpointTab);
    if (engine) setEngineLanding(true);
  }, [requestedEndpointTab, requestKey]);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const landTarget = useLanding(
    (route: string) => (dialogRef.current ? findTargetRow(dialogRef.current, route) : null),
  );
  useEffect(() => { if (initialTarget) landTarget(initialTarget); }, [initialTarget, requestKey, landTarget]);
  // DEV dev-router: `tab=data&subtab=<target>` lands on that section of Data.
  useEffect(() => {
    if (import.meta.env.DEV && initialTab === 'data' && initialPromptTab) landTarget(routeText('settings.data', initialPromptTab));
  }, [initialTab, initialPromptTab, requestKey, landTarget]);
  const settings = useSettings();
  const imageAttachmentsOn = useImageAttachments();
  const {
    language,
    endpointUrl,
    maxTokens,
    builtinTextEndpointPresets,
    textEndpointPresets,
    activeTextEndpointPresetName,
    activeTextEndpointPresetId,
    systemPrompt,
    setSystemPrompt,
    choicesPrompt,
    setChoicesPrompt,
    statUpdatesPrompt,
    setStatUpdatesPrompt,
    locationChangePromptText,
    setLocationChangePromptText,
    choicesEnabled,
    statUpdatesEnabled,
    locationChangeEnabled,
    locationAutoApply,
    entityMovement,
    narrationVerbatimTurns,
    setNarrationVerbatimTurns,
    thinkingVerbatimTurns,
    setThinkingVerbatimTurns,
    choicesVerbatimTurns,
    setChoicesVerbatimTurns,
    statUpdatesVerbatimTurns,
    setStatUpdatesVerbatimTurns,
    locationChangeVerbatimTurns,
    setLocationChangeVerbatimTurns,
    summaryVerbatimTurns,
    setSummaryVerbatimTurns,
    thinkingMode,
    limitActiveCharacters,
    activeCharacterLimit,
    reasoningCapability,
    nativeReasoning,
    promptReasoningSettings,
    setPromptReasoning,
    promptReasoningBudget,
    setPromptReasoningBudget,
    promptAttachments,
    setPromptAttachments,
    resetPromptOptions,
    promptMaxOutput,
    setPromptMaxOutputCustom,
    setPromptMaxOutputValue,
    thinkingPrompt,
    setThinkingPrompt,
    thinkingUserPrompt,
    setThinkingUserPrompt,
    summaryPrompt,
    setSummaryPrompt,
    diaryPrompt,
    setDiaryPrompt,
    diaryUserPrompt,
    setDiaryUserPrompt,
    directorPrompt,
    setDirectorPrompt,
    directorUserPrompt,
    setDirectorUserPrompt,
    characterPrompt,
    setCharacterPrompt,
    characterUserPrompt,
    setCharacterUserPrompt,
    storyboardPrompt,
    setStoryboardPrompt,
    storyboardUserPrompt,
    setStoryboardUserPrompt,
    narrationUserPrompt,
    setNarrationUserPrompt,
    recapUserPrompt,
    rehydrateUserPrompt,
    setRehydrateUserPrompt,
    setRecapUserPrompt,
    oocDirectivePrompt,
    setOocDirectivePrompt,
    actionListPrompt,
    setActionListPrompt,
    effectsPrompt,
    setEffectsPrompt,
    skillsMessagePrompt,
    setSkillsMessagePrompt,
    inlinePlanPrompt,
    setInlinePlanPrompt,
    turnPlanPrompt,
    setTurnPlanPrompt,
    choicesUserPrompt,
    setChoicesUserPrompt,
    statUpdatesUserPrompt,
    setStatUpdatesUserPrompt,
    statPickPrompt,
    setStatPickPrompt,
    statPickUserPrompt,
    setStatPickUserPrompt,
    locationChangeUserPrompt,
    setLocationChangeUserPrompt,
    moveCheckPrompt,
    setMoveCheckPrompt,
    moveCheckUserPrompt,
    setMoveCheckUserPrompt,
    narratedMovePrompt,
    setNarratedMovePrompt,
    narratedMoveUserPrompt,
    setNarratedMoveUserPrompt,
    entityLocationPrompt,
    setEntityLocationPrompt,
    entityLocationUserPrompt,
    setEntityLocationUserPrompt,
    summaryUserPrompt,
    nowLinePrompt,
    setNowLinePrompt,
    timePassedPrompt,
    setTimePassedPrompt,
    timePassedUserPrompt,
    setTimePassedUserPrompt,
    openingTimePrompt,
    setOpeningTimePrompt,
    openingTimeUserPrompt,
    setOpeningTimeUserPrompt,
    weatherPrompt,
    setWeatherPrompt,
    weatherUserPrompt,
    setWeatherUserPrompt,
    sceneTagsPrompt,
    setSceneTagsPrompt,
    sceneTagsUserPrompt,
    setSceneTagsUserPrompt,
    discoverEntityPrompt,
    setDiscoverEntityPrompt,
    discoverEntityUserPrompt,
    setDiscoverEntityUserPrompt,
    inventoryPrompt,
    setInventoryPrompt,
    inventoryUserPrompt,
    setInventoryUserPrompt,
    skillUsesPrompt,
    setSkillUsesPrompt,
    skillUsesUserPrompt,
    setSkillUsesUserPrompt,
    itemDescriptionPrompt,
    setItemDescriptionPrompt,
    itemDescriptionUserPrompt,
    setItemDescriptionUserPrompt,
    itemPickPrompt,
    setItemPickPrompt,
    itemPickUserPrompt,
    setItemPickUserPrompt,
    setSummaryUserPrompt,
    promptPresets,
    builtinPresets,
    activePresetId,
    activeSectionStyle,
    statTextPrompts,
    presetPinnedToWorld,
    activePresetIsBuiltIn,
    selectPreset,
    addPreset,
    duplicatePreset,
    renamePreset,
    deletePreset,
    resetPreset,
    presetOverview,
    setPresetOverview,
    catalogTools,
    userTools,
    enabledTools,
    saveTool,
    deleteTool,
    setToolEnabled,
    exportActivePreset,
    importPreset,
    memoryDigests,
    sceneRecall,
    timeContext,
    aiClock,
    toolsEnabled,
    autosaveEnabled,
    setAutosaveEnabled,
    autosaveSlots,
    setAutosaveSlots,
    autoBackupsKept,
    setAutoBackupsKept,
    editorAutoSave,
    setEditorAutoSave,
    editorAutoSaveIdleSeconds,
    setEditorAutoSaveIdleSeconds,
    dailySendEnabled,
    setDailySendEnabled,
    characterDiaries,
    describeCharacters,
    genTemperature,
    genRepetitionPenalty,
    promptSamplers,
    setPromptSamplerCustom,
    setPromptSamplerValue,
    promptEndpoints,
    setPromptEndpoint,
    resolveEndpointForKind,
    paragraphLimit,
    markdownOutput,
    imageProvider,
    setImageProvider,
    imageEndpoint,
    setImageEndpoint,
    imageApiToken,
    setImageApiToken,
    imageModel,
    setImageModel,
    imagePositivePrompt,
    setImagePositivePrompt,
    imageNegativePrompt,
    setImageNegativePrompt,
    imagePortraitWidth,
    setImagePortraitWidth,
    imagePortraitHeight,
    setImagePortraitHeight,
    imageLandscapeWidth,
    setImageLandscapeWidth,
    imageLandscapeHeight,
    setImageLandscapeHeight,
    imageSteps,
    setImageSteps,
    imageCfg,
    setImageCfg,
    imageSampler,
    setImageSampler,
    imageAdetailer,
    setImageAdetailer,
    imageCleanTags,
    setImageCleanTags,
    imageWorkflow,
    setImageWorkflow,
    imageFileName,
    setImageFileName,
    imageInvokeEncoder,
    imageInvokeBoard,
    setImageInvokeBoard,
    setImageInvokeEncoder,
    imageInvokeVae,
    setImageInvokeVae,
    imageGenDisabled,
    setImageGenDisabled,
    imageEndpointPresets,
    activeImageEndpointPresetId,
    activeImageEndpointPresetName,
    selectImageEndpointPreset,
    addImageEndpointPreset,
    renameImageEndpointPreset,
    deleteImageEndpointPreset,
    resetImageEndpointPreset,
    imageTagPrompt,
    setImageTagPrompt,
  } = settings;
  // Autosaves Kept as it stood when Settings opened: lowering it below that warns until Settings closes.
  const [autosaveSlotsAtOpen, setAutosaveSlotsAtOpen] = useState(autosaveSlots);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- taken on open only; the edits after it are what it is compared with
  useEffect(() => { if (isOpen) setAutosaveSlotsAtOpen(autosaveSlots); }, [isOpen]);
  // Auto Backups Kept works the same way, and its files go when Settings closes.
  const autoBackupsKeptAtOpen = useAutoBackupsKeptOnClose(isOpen, autoBackupsKept);
  const themeState = useTheme();
  const desktop = isDesktop();
  const [connectionGuideOpen, setConnectionGuideOpen] = useState(false);
  const embeddingModel = useEmbeddingDownload();
  const settingsSource: SettingsSource = { ...settings, ...themeState, embeddingModel };

  // Preset name dialog (Add / Rename); the "Add New Preset…" select option opens it in add mode.
  const [presetDialog, setPresetDialog] = useState<{ mode: 'add' | 'rename' } | null>(null);
  // eslint-disable-next-line no-restricted-syntax -- a Select item id, not text
  const ADD_PRESET_SENTINEL = '__add_preset__';
  const [exportShared, setExportShared] = useState<SharedPreset | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const activePresetName = [...builtinPresets, ...promptPresets].find((p) => p.id === activePresetId)?.name ?? '';
  const handlePresetSelect = (v: string) => {
    if (v === ADD_PRESET_SENTINEL) setPresetDialog({ mode: 'add' });
    else selectPreset(v);
  };
  // A copy takes its name from the original, so it needs no dialog.
  const duplicateActivePreset = () => duplicatePreset(t(($) => $.settings.settingsModal.presetCopyName, { name: activePresetName }));
  const presetPublish = usePresetPublish(() => {
    setOverviewOpen(true);
    setFocusModels((n) => n + 1);
  });
  const presetActions = presetHeaderActions(activePresetIsBuiltIn, {
    duplicate: duplicateActivePreset,
    rename: () => setPresetDialog({ mode: 'rename' }),
    import: () => setImportOpen(true),
    export: () => setExportShared(exportActivePreset(APP_VERSION)),
    ...(presetPublish.canPublish ? { publish: presetPublish.start } : {}),
    reset: {
      run: () => resetPreset(activePresetId),
      description: t(($) => $.settings.settingsModal.resetPromptPresetConfirm, { name: activePresetName }),
    },
    delete: {
      run: () => deletePreset(activePresetId),
      description: t(($) => $.settings.settingsModal.deletePresetConfirm, { name: activePresetName }),
    },
  });
  const handlePresetNameSubmit = (name: string) => {
    if (presetDialog?.mode === 'add') addPreset(name);
    else if (presetDialog?.mode === 'rename') renamePreset(activePresetId, name);
  };
  // Short enough for one line on mobile; the notice puts the whole sentence on hover.
  const readOnlyReason = activePresetIsBuiltIn ? t(($) => $.settings.settingsModal.presetReadOnly, { name: activePresetName }) : undefined;

  // Endpoints → Image preset name dialog (mirrors the prompt preset one; all presets editable).
  const [imagePresetDialog, setImagePresetDialog] = useState<{ mode: 'add' | 'rename' } | null>(null);
  // eslint-disable-next-line no-restricted-syntax -- a Select item id, not text
  const IMG_ADD_PRESET_SENTINEL = '__add_image_preset__';

  // ComfyUI checkpoint/sampler lists that back the Model/Sampler autocompletes. Auto-fetched from
  // /object_info whenever ComfyUI is the active provider (debounced on endpoint edits); fails silently
  // when the server isn't up (it's fast and optional — free text still works). Gated on the modal being
  // open, same as the InvokeAI fetch below: the lists only feed this modal's fields.
  const [comfyMeta, setComfyMeta] = useState<ComfyMeta | null>(null);
  const [showImageSetup, setShowImageSetup] = useState(false);
  const [showComfyWorkflow, setShowComfyWorkflow] = useState(false);
  useEffect(() => {
    if (!isOpen || imageProvider !== 'comfyui') return;
    // The lists belong to one server; a changed endpoint must not name the old server's checkpoint.
    setComfyMeta(null);
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const meta = await fetchComfyMeta(resolveImageEndpoint(imageProvider, imageEndpoint), imageApiToken);
        if (!cancelled) setComfyMeta(meta);
      } catch {
        // Silent: the fields fall back to free text.
        if (!cancelled) setComfyMeta(null);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [isOpen, imageProvider, imageEndpoint, imageApiToken]);

  // InvokeAI model/submodel lists that back the Model + encoder/VAE override dropdowns. Auto-fetched from
  // /api/v2/models/ whenever InvokeAI is the active provider (debounced); fails silently when unreachable.
  // Gated on the modal being open: the component stays mounted while closed, and the lists only feed the
  // modal's own dropdowns — probing on page load just spams the console when InvokeAI isn't running.
  const [invokeMeta, setInvokeMeta] = useState<InvokeMeta | null>(null);
  const [invokeMetaError, setInvokeMetaError] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen || imageProvider !== 'invokeai') return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const endpoint = resolveImageEndpoint(imageProvider, imageEndpoint);
      try {
        const meta = await fetchInvokeMeta(endpoint, imageApiToken);
        if (!cancelled) { setInvokeMeta(meta); setInvokeMetaError(null); }
      } catch (error) {
        // Show what actually failed under the Model field (the fields still take free text): a rejected
        // token reads nothing like an unreachable server, and blaming CORS for a 401 sends the user away
        // from the one field that would fix it.
        if (!cancelled) { setInvokeMeta(null); setInvokeMetaError(invokeConnectionMessage(error, endpoint)); }
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [isOpen, imageProvider, imageEndpoint, imageApiToken]);
  // The selected model's base when it's one that loads its own encoder + VAE (Z-Image, Anima), else ''.
  // Drives whether those two override rows show at all, and what they offer.
  const invokeSubmodelBase = (() => {
    const base = invokeMeta?.models.find((m) => m.name === imageModel || m.key === imageModel)?.base ?? '';
    return PREFIXED_BASES[base] ? base : '';
  })();
  const handleImagePresetSelect = (v: string) => {
    if (v === IMG_ADD_PRESET_SENTINEL) setImagePresetDialog({ mode: 'add' });
    else selectImageEndpointPreset(v);
  };
  // `addImageEndpointPreset` clones the active values and selects the result, so a copy needs no dialog.
  // Every image preset is editable, so none is built in.
  const imagePresetActions = presetHeaderActions(false, {
    duplicate: () => addImageEndpointPreset(t(($) => $.settings.settingsModal.presetCopyName, { name: activeImageEndpointPresetName })),
    rename: () => setImagePresetDialog({ mode: 'rename' }),
    reset: {
      run: () => resetImageEndpointPreset(activeImageEndpointPresetId),
      description: t(($) => $.settings.settingsModal.resetImagePresetConfirm, { name: activeImageEndpointPresetName }),
    },
    ...(imageEndpointPresets.length > 1 ? {
      delete: {
        run: () => deleteImageEndpointPreset(activeImageEndpointPresetId),
        description: t(($) => $.settings.settingsModal.deletePresetConfirm, { name: activeImageEndpointPresetName }),
      },
    } : {}),
  });
  const handleImagePresetNameSubmit = (name: string) => {
    if (imagePresetDialog?.mode === 'add') addImageEndpointPreset(name);
    else if (imagePresetDialog?.mode === 'rename') renameImageEndpointPreset(activeImageEndpointPresetId, name);
  };

  // Preview needs values to swap the chips for, and a game supplies them. Without one the pane (and the
  // side-by-side split that depends on it) had nothing to show, so writing a prompt meant loading a world
  // first. Falling back to samples makes the editor usable from the main menu; `sampleData` badges the pane
  // so the stand-in content is never mistaken for the player's own world.
  // Guidance follows the player's own settings and is real either way; only the world-state tokens are
  // stand-ins, which is what the badge speaks to.
  const livePreview = useLivePreviewValues(readPreview, subscribePreview, isOpen && activeTab === 'prompts');
  const previewValues = livePreview?.values ?? heldPreviewValues;
  const previewTurn = livePreview?.turn;
  const usingSampleValues = !previewValues;
  // Both preview surfaces describe narration, so use the exact cap its request resolves to.
  const narrationPreviewMaxTokens = resolveEndpointForKind('narration').maxTokens;
  // Memoized because the Anatomy hub keys its whole assembly on this pool (see `hubSettings`).
  const effectivePreviewValues = useMemo(
    () => composePreviewValues(
      { paragraphLimit, maxTokens: narrationPreviewMaxTokens, markdownOutput, sectionStyle: activeSectionStyle, limitActiveCharacters, activeCharacterLimit, language },
      previewValues,
      previewTurn,
    ),
    [paragraphLimit, narrationPreviewMaxTokens, markdownOutput, activeSectionStyle, limitActiveCharacters, activeCharacterLimit, language, previewValues, previewTurn],
  );
  // The choices prompt's language chip names itself in the directive, so its preview says "choices" where
  // the pool's default says "narration".
  const choicesPreviewValues = layerValues(effectivePreviewValues, languagePreviewValue('choices', language));

  // The selected prompt sub-tab, so the Reset button can target just that prompt.
  const [promptTab, setPromptTab] = useState<string>(initialPromptTab ?? firstPromptTab);
  // DEV dev-router: honor a requested prompt sub-tab (a `subtab=…` in the hash).
  useEffect(() => { if (initialPromptTab) setPromptTab(initialPromptTab); }, [initialPromptTab, requestKey]);
  // The preset's Overview stands in place of a prompt. A built-in has none, so it falls through to the prompt.
  const [overviewOpen, setOverviewOpen] = useState(initialPromptTab === OVERVIEW_ROUTE);
  useEffect(() => { if (initialPromptTab) setOverviewOpen(initialPromptTab === OVERVIEW_ROUTE); }, [initialPromptTab, requestKey]);
  const showingOverview = overviewOpen && presetOverview !== null;
  // Bumped to put focus on the Overview's Models field, the way out of the empty-Models publish block.
  const [focusModels, setFocusModels] = useState(0);
  const endpointModels = useEndpointModelSuggestions();
  const catalogSuggestions = usePromptCatalogSuggestions(showingOverview);
  const modelSuggestions = useMemo(
    () => mergeModelSuggestions(catalogSuggestions.modelCounts, endpointModels.suggestions),
    [catalogSuggestions.modelCounts, endpointModels.suggestions],
  );
  // The mobile selector's value for the Overview entry; prompt and surface entries use their own prefixes.
  // eslint-disable-next-line i18next/no-literal-string -- a Select item id, not text
  const overviewOption = `preset:${OVERVIEW_ROUTE}`;
  // Each prompt's default in the preset's section style, the text the whole-preset Reset writes too.
  const styledDefaults = useMemo(() => buildStyledValues(PROMPT_TEXT_DEFAULTS, activeSectionStyle), [activeSectionStyle]);
  // Names come from the shared map, so a jump that says where it goes and the rail row it lands on cannot
  // call the same prompt two different things.
  const editablePrompts: Record<string, EditablePrompt & { label: string }> = {
    narration: { label: PROMPT_LABELS.narration, value: systemPrompt, def: styledDefaults.systemPrompt, set: setSystemPrompt, variables: PROMPT_KIND_VARIABLES.narration },
    thinking: { label: PROMPT_LABELS.thinking, value: thinkingPrompt, def: styledDefaults.thinkingPrompt, set: setThinkingPrompt, variables: PROMPT_KIND_VARIABLES.thinking },
    choices: { label: PROMPT_LABELS.choices, value: choicesPrompt, def: styledDefaults.choicesPrompt, set: setChoicesPrompt, variables: PROMPT_KIND_VARIABLES.choices },
    statpick: { label: PROMPT_LABELS.statpick, value: statPickPrompt, def: styledDefaults.statPickPrompt, set: setStatPickPrompt, variables: PROMPT_KIND_VARIABLES.statpick },
    statupdates: { label: PROMPT_LABELS.statupdates, value: statUpdatesPrompt, def: styledDefaults.statUpdatesPrompt, set: setStatUpdatesPrompt, variables: PROMPT_KIND_VARIABLES.statupdates },
    location: { label: PROMPT_LABELS.location, value: locationChangePromptText, def: styledDefaults.locationChangePromptText, set: setLocationChangePromptText, variables: PROMPT_KIND_VARIABLES.location },
    movecheck: { label: PROMPT_LABELS.movecheck, value: moveCheckPrompt, def: styledDefaults.moveCheckPrompt, set: setMoveCheckPrompt, variables: PROMPT_KIND_VARIABLES.movecheck },
    narratedmove: { label: PROMPT_LABELS.narratedmove, value: narratedMovePrompt, def: styledDefaults.narratedMovePrompt, set: setNarratedMovePrompt, variables: PROMPT_KIND_VARIABLES.narratedmove },
    entitylocation: { label: PROMPT_LABELS.entitylocation, value: entityLocationPrompt, def: styledDefaults.entityLocationPrompt, set: setEntityLocationPrompt, variables: PROMPT_KIND_VARIABLES.entitylocation },
    summary: { label: PROMPT_LABELS.summary, value: summaryPrompt, def: styledDefaults.summaryPrompt, set: setSummaryPrompt, variables: PROMPT_KIND_VARIABLES.summary },
    timepassed: { label: PROMPT_LABELS.timepassed, value: timePassedPrompt, def: styledDefaults.timePassedPrompt, set: setTimePassedPrompt, variables: PROMPT_KIND_VARIABLES.timepassed },
    timeopening: { label: PROMPT_LABELS.timeopening, value: openingTimePrompt, def: styledDefaults.openingTimePrompt, set: setOpeningTimePrompt, variables: PROMPT_KIND_VARIABLES.timeopening },
    weather: { label: PROMPT_LABELS.weather, value: weatherPrompt, def: styledDefaults.weatherPrompt, set: setWeatherPrompt, variables: PROMPT_KIND_VARIABLES.weather },
    scenetags: { label: PROMPT_LABELS.scenetags, value: sceneTagsPrompt, def: styledDefaults.sceneTagsPrompt, set: setSceneTagsPrompt, variables: PROMPT_KIND_VARIABLES.scenetags },
    diary: { label: PROMPT_LABELS.diary, value: diaryPrompt, def: styledDefaults.diaryPrompt, set: setDiaryPrompt, variables: PROMPT_KIND_VARIABLES.diary },
    director: { label: PROMPT_LABELS.director, value: directorPrompt, def: styledDefaults.directorPrompt, set: setDirectorPrompt, variables: PROMPT_KIND_VARIABLES.director },
    character: { label: PROMPT_LABELS.character, value: characterPrompt, def: styledDefaults.characterPrompt, set: setCharacterPrompt, variables: PROMPT_KIND_VARIABLES.character },
    discover: { label: PROMPT_LABELS.discover, value: discoverEntityPrompt, def: styledDefaults.discoverEntityPrompt, set: setDiscoverEntityPrompt, variables: PROMPT_KIND_VARIABLES.discover },
    itempick: { label: PROMPT_LABELS.itempick, value: itemPickPrompt, def: styledDefaults.itemPickPrompt, set: setItemPickPrompt, variables: PROMPT_KIND_VARIABLES.itempick },
    inventory: { label: PROMPT_LABELS.inventory, value: inventoryPrompt, def: styledDefaults.inventoryPrompt, set: setInventoryPrompt, variables: PROMPT_KIND_VARIABLES.inventory },
    itemdescription: { label: PROMPT_LABELS.itemdescription, value: itemDescriptionPrompt, def: styledDefaults.itemDescriptionPrompt, set: setItemDescriptionPrompt, variables: PROMPT_KIND_VARIABLES.itemdescription },
    skilluses: { label: PROMPT_LABELS.skilluses, value: skillUsesPrompt, def: styledDefaults.skillUsesPrompt, set: setSkillUsesPrompt, variables: PROMPT_KIND_VARIABLES.skilluses },
    storyboard: { label: PROMPT_LABELS.storyboard, value: storyboardPrompt, def: styledDefaults.storyboardPrompt, set: setStoryboardPrompt, variables: PROMPT_KIND_VARIABLES.storyboard },
  };
  // Each prompt tab only exists while its prompt is enabled (toggled in Generation → System Prompts, or
  // its governing setting for Thinking/Summary). If the open tab is no longer available (disabled since,
  // or on reopen), fall back to Narration so the panel isn't blank.
  const promptAvailable = computePromptTabAvailability({
    thinkingMode, choicesEnabled, statUpdatesEnabled, locationChangeEnabled, entityMovement, memoryDigests, characterDiaries, describeCharacters, aiClock,
    sceneImages: !imageGenDisabled,
  });
  const activePromptTab = promptAvailable[promptTab] ? promptTab : firstPromptTab;
  // Tag Prompt only exists while image generation is on; fall back to Image so the panel is never blank.
  const activeEndpointTab = imageGenDisabled && endpointTab === 'img-tagprompt' ? 'img-endpoint' : endpointTab;
  // Only where the engine exists; elsewhere the landing is plain Text.
  const engineShown = engineLanding && settings.builtinTextEndpointPresets.some((p) => p.id === BUILTIN_ENGINE_PRESET_ID);
  // A pick acts as it does on the active preset's editor, and ends the landing.
  const engineView: PresetEditorView = {
    onSelect: (id) => { setEngineLanding(false); settings.selectTextEndpointPreset(id); },
    onAdd: (name) => { setEngineLanding(false); settings.addTextEndpointPreset(name); },
    detectStatus: 'idle',
    detectContextWindow: async () => {},
  };
  const visibleEndpointTabs = endpointTabsFor(advanced, !imageGenDisabled);
  const selectedPrompt = editablePrompts[activePromptTab] ?? editablePrompts.narration;

  // Each prompt has a System editor, an Options sub-tab, and — for the aux prompts — a User-message editor.
  // Narration additionally has a Messages view: the conditional user-slot lines that ride the narration
  // exchange (Recap, Recall, Direction), stacked with per-field resets, each hidden with its feature.
  // Null is the Anatomy hub — the prompt with no editor open, which is where selecting one lands.
  const [promptView, setPromptView] = useState<PromptSurface | null>(null);
  // The stacked Messages fields, by key, so a jump from the hub can land on the one it named.
  const messageFieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // Instant, not smooth: the field has to be under the cursor by the time focus lands on it. A built-in
  // preset's editors are read-only, so there is nothing to put a caret in; the scroll is the whole jump.
  const landField = useLanding((field: MessageField) => messageFieldRefs.current[field] ?? null, {
    block: 'start',
    focus: (field) => field.querySelector<HTMLElement>('[data-lexical-editor][contenteditable="true"]'),
  });
  // Which chip the arriving editor should scroll to and ring, set by a hub jump onto one.
  const [jumpChip, setJumpChip] = useState<string | null>(null);
  // How the hub draws a request. Held here rather than in the panel so a trip into an editor and back
  // keeps it, and rather than in settings because it is a way of looking, not a preference.
  const [anatomyMode, setAnatomyMode] = useState<AnatomyViewMode>('chips');
  // DEV dev-router: land on a named surface (`surface=…`). Re-runs when the prompt changes too, since
  // switching prompts returns to the hub. `anatomy` is the hub itself, and so is anything unrecognized.
  useEffect(() => {
    if (!initialPromptSurface) return;
    setPromptView(
      initialPromptSurface === HUB_ROUTE || !(initialPromptSurface in SURFACE_LABELS)
        ? null
        : (initialPromptSurface as PromptSurface),
    );
    if (initialPromptField) landField(initialPromptField);
  }, [initialPromptSurface, initialPromptTab, initialPromptField, requestKey, landField]);
  // Fullscreen for the whole Prompts panel (rail included), not for one field — see PanelShell. The
  // morph is the single source of truth: fields read `contentInOverlay`, so they return to their docked
  // form the moment the close starts — under the overlay, by then a fading solid panel.
  const promptsPanelRef = useRef<HTMLDivElement | null>(null);
  const promptsMorph = useMorphFullscreen(promptsPanelRef);
  const promptsFullscreen = promptsMorph.contentInOverlay;
  // The Tools tab's own full screen, the same morph. Its view lives here so the remount keeps it.
  const toolsPanelRef = useRef<HTMLDivElement | null>(null);
  const toolsMorph = useMorphFullscreen(toolsPanelRef);
  const [toolsView, setToolsView] = useState<ToolsView>(EMPTY_TOOLS_VIEW);
  // DEV dev-router: `tab=tools&subtab=<edit tab>` opens a New Tool draft on that tab.
  useEffect(() => {
    const editTab = TOOL_EDIT_TABS.find((t) => t.value === initialPromptTab)?.value;
    if (initialTab === 'tools' && editTab) setToolsView({ selectedId: null, draft: blankTool(randomUUID()), editTab, keptHandlers: {} });
  }, [initialTab, initialPromptTab]);
  // Selecting a prompt — including re-selecting the open one — returns to its hub, so the map is always
  // one click away from any editor.
  const selectPromptTab = (t: string) => { setOverviewOpen(false); setPromptTab(t); setPromptView(null); };
  const selectPromptView = (s: PromptSurface | null) => { setOverviewOpen(false); setPromptView(s); };
  /** A clicked run or chip in the anatomy: open the prompt, the editor that owns it, and — for a chip —
   *  the placement itself. A target with no surface is another prompt's hub. */
  const jumpToPrompt = (target: PromptJumpTarget) => {
    setOverviewOpen(false);
    setPromptTab(target.tab);
    setPromptView(target.surface ?? null);
    if (target.field) landField(target.field);
    setJumpChip(target.chip ?? null);
  };
  // The rail's groups, with prompts whose feature is off already removed.
  const railGroups = visibleGroups(promptAvailable);
  const userPrompts: Record<string, EditablePrompt> = {
    narration: { value: narrationUserPrompt, set: setNarrationUserPrompt, def: styledDefaults.narrationUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.narration ?? NO_VARIABLES },
    choices: { value: choicesUserPrompt, set: setChoicesUserPrompt, def: styledDefaults.choicesUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.choices ?? NO_VARIABLES },
    statpick: { value: statPickUserPrompt, set: setStatPickUserPrompt, def: styledDefaults.statPickUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.statpick ?? NO_VARIABLES },
    statupdates: { value: statUpdatesUserPrompt, set: setStatUpdatesUserPrompt, def: styledDefaults.statUpdatesUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.statupdates ?? NO_VARIABLES },
    location: { value: locationChangeUserPrompt, set: setLocationChangeUserPrompt, def: styledDefaults.locationChangeUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.location ?? NO_VARIABLES },
    movecheck: { value: moveCheckUserPrompt, set: setMoveCheckUserPrompt, def: styledDefaults.moveCheckUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.movecheck ?? NO_VARIABLES },
    narratedmove: { value: narratedMoveUserPrompt, set: setNarratedMoveUserPrompt, def: styledDefaults.narratedMoveUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.narratedmove ?? NO_VARIABLES },
    entitylocation: { value: entityLocationUserPrompt, set: setEntityLocationUserPrompt, def: styledDefaults.entityLocationUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.entitylocation ?? NO_VARIABLES },
    summary: { value: summaryUserPrompt, set: setSummaryUserPrompt, def: styledDefaults.summaryUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.summary ?? NO_VARIABLES },
    timepassed: { value: timePassedUserPrompt, set: setTimePassedUserPrompt, def: styledDefaults.timePassedUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.timepassed ?? NO_VARIABLES },
    timeopening: { value: openingTimeUserPrompt, set: setOpeningTimeUserPrompt, def: styledDefaults.openingTimeUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.timeopening ?? NO_VARIABLES },
    weather: { value: weatherUserPrompt, set: setWeatherUserPrompt, def: styledDefaults.weatherUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.weather ?? NO_VARIABLES },
    director: { value: directorUserPrompt, set: setDirectorUserPrompt, def: styledDefaults.directorUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.director ?? NO_VARIABLES },
    thinking: { value: thinkingUserPrompt, set: setThinkingUserPrompt, def: styledDefaults.thinkingUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.thinking ?? NO_VARIABLES },
    character: { value: characterUserPrompt, set: setCharacterUserPrompt, def: styledDefaults.characterUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.character ?? NO_VARIABLES },
    storyboard: { value: storyboardUserPrompt, set: setStoryboardUserPrompt, def: styledDefaults.storyboardUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.storyboard ?? NO_VARIABLES },
    diary: { value: diaryUserPrompt, set: setDiaryUserPrompt, def: styledDefaults.diaryUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.diary ?? NO_VARIABLES },
    scenetags: { value: sceneTagsUserPrompt, set: setSceneTagsUserPrompt, def: styledDefaults.sceneTagsUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.scenetags ?? NO_VARIABLES },
    discover: { value: discoverEntityUserPrompt, set: setDiscoverEntityUserPrompt, def: styledDefaults.discoverEntityUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.discover ?? NO_VARIABLES },
    itempick: { value: itemPickUserPrompt, set: setItemPickUserPrompt, def: styledDefaults.itemPickUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.itempick ?? NO_VARIABLES },
    inventory: { value: inventoryUserPrompt, set: setInventoryUserPrompt, def: styledDefaults.inventoryUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.inventory ?? NO_VARIABLES },
    itemdescription: { value: itemDescriptionUserPrompt, set: setItemDescriptionUserPrompt, def: styledDefaults.itemDescriptionUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.itemdescription ?? NO_VARIABLES },
    skilluses: { value: skillUsesUserPrompt, set: setSkillUsesUserPrompt, def: styledDefaults.skillUsesUserPrompt, variables: PROMPT_KIND_USER_VARIABLES.skilluses ?? NO_VARIABLES },
  };
  const activeUserPrompt = userPrompts[activePromptTab];
  const showingUser = promptView === 'user' && !!activeUserPrompt;
  // The recap line rides the narration history only while Memory Digests is on; the editor lives on the
  // Narration tab and hides with the feature so an edit can't silently do nothing.
  const recapAvailable = activePromptTab === 'narration' && memoryDigests;
  // The now-line closes the same recap reply, so it lives and hides with the recap itself.
  const nowAvailable = recapAvailable;
  // The recall line rides only while Scene Recall is on — same hide-with-the-feature rule as the recap.
  const recallAvailable = activePromptTab === 'narration' && memoryDigests && sceneRecall;
  const messagesAvailable = activePromptTab === 'narration';
  const showingMessages = promptView === 'messages' && messagesAvailable;
  const skipsMessage = (message: SkippableMessage, text: string) => modeSkipsMessage(thinkingMode, message, text);
  const skipNote = <MessageSkipNote mode={settingsOptions().thinking.find(({ value }) => value === thinkingMode)?.label ?? ''} />;
  // The stacked fields the Messages view renders, each with its own reset.
  const messageFields: MessageFieldRow[] = [
    ...(recapAvailable ? [{
      key: 'recap' as const, ...settingsCopy().recapMessage,
      value: recapUserPrompt, set: setRecapUserPrompt, def: styledDefaults.recapUserPrompt,
      variables: undefined, vocabulary: NO_VARIABLES_VOCABULARY,
    }] : []),
    ...(nowAvailable ? [{
      key: 'now' as const, ...settingsCopy().nowMessage,
      value: nowLinePrompt, set: setNowLinePrompt, def: styledDefaults.nowLinePrompt,
      variables: NOW_LINE_VARIABLES, vocabulary: NOW_LINE_VOCABULARY,
    }] : []),
    ...(recallAvailable ? [{
      key: 'recall' as const, ...settingsCopy().recallMessage,
      value: rehydrateUserPrompt, set: setRehydrateUserPrompt, def: styledDefaults.rehydrateUserPrompt,
      variables: undefined, vocabulary: NO_VARIABLES_VOCABULARY,
    }] : []),
    {
      key: 'direction', ...settingsCopy().directionMessage,
      value: oocDirectivePrompt, set: setOocDirectivePrompt, def: styledDefaults.oocDirectivePrompt,
      variables: undefined, vocabulary: NO_VARIABLES_VOCABULARY, skipped: skipsMessage('direction', oocDirectivePrompt),
    },
    {
      key: 'action-list', ...settingsCopy().actionListMessage,
      value: actionListPrompt, set: setActionListPrompt, def: styledDefaults.actionListPrompt,
      variables: ACTION_LIST_MESSAGE_VARIABLES, vocabulary: ACTION_LIST_MESSAGE_VOCABULARY, skipped: skipsMessage('action-list', actionListPrompt),
    },
    {
      key: 'effects', ...settingsCopy().effectsMessage,
      value: effectsPrompt, set: setEffectsPrompt, def: styledDefaults.effectsPrompt,
      variables: EFFECTS_MESSAGE_VARIABLES, vocabulary: EFFECTS_MESSAGE_VOCABULARY, skipped: skipsMessage('effects', effectsPrompt),
    },
    {
      key: 'skills', ...settingsCopy().skillsMessage,
      value: skillsMessagePrompt, set: setSkillsMessagePrompt, def: styledDefaults.skillsMessagePrompt,
      variables: SKILLS_MESSAGE_VARIABLES, vocabulary: SKILLS_MESSAGE_VOCABULARY,
    },
    ...(thinkingMode === 'inline' ? [{
      key: 'inline-plan' as const, ...settingsCopy().inlinePlanMessage,
      value: inlinePlanPrompt, set: setInlinePlanPrompt, def: styledDefaults.inlinePlanPrompt,
      variables: undefined, vocabulary: NO_VARIABLES_VOCABULARY,
    }] : []),
    ...(thinkingMode === 'precall' || thinkingMode === 'staged' ? [{
      key: 'turn-plan' as const, ...settingsCopy().turnPlanMessage,
      value: turnPlanPrompt, set: setTurnPlanPrompt, def: styledDefaults.turnPlanPrompt,
      variables: TURN_PLAN_MESSAGE_VARIABLES, vocabulary: TURN_PLAN_MESSAGE_VOCABULARY,
    }] : []),
  ];
  // A chip jump lands on the editor holding it; the reveal waits out that editor's mount on its own.
  useEffect(() => {
    if (!jumpChip || !promptView) return;
    revealEditorChip(jumpChip);
    setJumpChip(null);
  }, [jumpChip, promptView]);
  // Its own effect: the jump effect re-runs as soon as it clears `jumpChip`, which would cancel the reveal.
  useEffect(() => cancelEditorReveals, []);

  // The generation settings the Anatomy hub draws under. Memoized alongside its prompts and its value pool
  // so all three inputs are stable: a hub re-runs a turn's worth of assembly, and a fresh object on any of
  // them would redo that for every unrelated state change in the modal.
  const hubSettings = useMemo(() => ({
    thinkingMode, sectionStyle: activeSectionStyle, markdownOutput, paragraphLimit,
    language, maxTokens: narrationPreviewMaxTokens, memoryDigests, sceneRecall, timeContext,
    locationAutoApply,
  }), [
    thinkingMode, activeSectionStyle, markdownOutput, paragraphLimit, language, narrationPreviewMaxTokens,
    memoryDigests, sceneRecall, timeContext, locationAutoApply,
  ]);

  // Every prompt the Anatomy hub renders a request from, as authored.
  const hubPrompts = useMemo(() => ({
    system: systemPrompt,
    recap: recapUserPrompt,
    now: nowLinePrompt,
    recall: rehydrateUserPrompt,
    turn: {
      locationChange: locationChangePromptText || '',
      locationChangeUser: locationChangeUserPrompt,
      moveCheck: moveCheckPrompt,
      moveCheckUser: moveCheckUserPrompt,
      narratedMove: narratedMovePrompt,
      narratedMoveUser: narratedMoveUserPrompt,
      entityLocation: entityLocationPrompt,
      entityLocationUser: entityLocationUserPrompt,
      thinking: thinkingPrompt,
      thinkingUser: thinkingUserPrompt,
      director: directorPrompt,
      directorUser: directorUserPrompt,
      character: characterPrompt,
      characterUser: characterUserPrompt,
      storyboard: storyboardPrompt,
      storyboardUser: storyboardUserPrompt,
      narrationUser: narrationUserPrompt,
      oocDirective: oocDirectivePrompt,
      actionList: actionListPrompt,
      effects: effectsPrompt,
      skills: skillsMessagePrompt,
      inlinePlan: inlinePlanPrompt,
      turnPlan: turnPlanPrompt,
      // The hub draws a mid-story turn, so the opening cue is along for the shape only.
      openingCue: OPENING_SCENE_CUE,
      discoverEntity: discoverEntityPrompt,
      discoverEntityUser: discoverEntityUserPrompt,
      choices: choicesPrompt,
      choicesUser: choicesUserPrompt,
      statPick: statPickPrompt,
      statPickUser: statPickUserPrompt,
      statUpdates: statUpdatesPrompt,
      statUpdatesUser: statUpdatesUserPrompt,
      statText: statTextFor(statTextPrompts, { worldPrompt: false }),
      summary: summaryPrompt,
      summaryUser: summaryUserPrompt,
      timePassed: timePassedPrompt,
      timePassedUser: timePassedUserPrompt,
      openingTime: openingTimePrompt,
      openingTimeUser: openingTimeUserPrompt,
      weather: weatherPrompt,
      weatherUser: weatherUserPrompt,
      diary: diaryPrompt,
      diaryUser: diaryUserPrompt,
      sceneTags: sceneTagsPrompt,
      sceneTagsUser: sceneTagsUserPrompt,
      inventory: inventoryPrompt,
      inventoryUser: inventoryUserPrompt,
      skillUses: skillUsesPrompt,
      skillUsesUser: skillUsesUserPrompt,
      itemDescription: itemDescriptionPrompt,
      itemDescriptionUser: itemDescriptionUserPrompt,
      itemPick: itemPickPrompt,
      itemPickUser: itemPickUserPrompt,
    },
  }), [
    systemPrompt, recapUserPrompt, nowLinePrompt, rehydrateUserPrompt,
    locationChangePromptText, locationChangeUserPrompt, moveCheckPrompt, moveCheckUserPrompt, narratedMovePrompt, narratedMoveUserPrompt, entityLocationPrompt, entityLocationUserPrompt, thinkingPrompt, thinkingUserPrompt, directorPrompt, directorUserPrompt,
    characterPrompt, characterUserPrompt, storyboardPrompt, storyboardUserPrompt, narrationUserPrompt, oocDirectivePrompt, actionListPrompt, effectsPrompt,
    skillsMessagePrompt, inlinePlanPrompt, turnPlanPrompt,
    choicesPrompt, choicesUserPrompt, statPickPrompt, statPickUserPrompt, statUpdatesPrompt, statUpdatesUserPrompt, statTextPrompts,
    summaryPrompt, summaryUserPrompt, timePassedPrompt, timePassedUserPrompt,
    openingTimePrompt, openingTimeUserPrompt, weatherPrompt, weatherUserPrompt, diaryPrompt, diaryUserPrompt, sceneTagsPrompt, sceneTagsUserPrompt,
    discoverEntityPrompt, discoverEntityUserPrompt, inventoryPrompt, inventoryUserPrompt, itemPickPrompt, itemPickUserPrompt,
    skillUsesPrompt, skillUsesUserPrompt, itemDescriptionPrompt, itemDescriptionUserPrompt,
  ]);
  // These chips read differently per prompt, so the open editor layers its own values over the pool.
  const editorPreviewValues = useMemo(
    () => layerValues(effectivePreviewValues, {
      ...replyFormatPreviewValue(activePromptTab, showingUser ? 'user' : 'system', hubPrompts, hubSettings, previewTurn),
      ...skillsPreviewValue(activePromptTab, previewTurn),
      ...userMessagePreviewValues(activePromptTab, showingUser ? 'user' : 'system', hubPrompts, effectivePreviewValues, hubSettings, previewTurn),
    }),
    [effectivePreviewValues, activePromptTab, showingUser, hubPrompts, hubSettings, previewTurn],
  );

  // Which editors the open prompt actually has — the rail lists exactly these under it.
  const surfaceShown: Record<PromptSurface, boolean> = { system: true, user: !!activeUserPrompt, messages: messagesAvailable, options: true };
  const activeSurfaces = (Object.keys(surfaceShown) as PromptSurface[]).filter((s) => surfaceShown[s]);
  const showingOptions = promptView === 'options';
  // The hub: the prompt selected with no editor open. An editor the open prompt doesn't have lands here
  // too, rather than on a blank panel.
  const showingHub = promptView === null || !activeSurfaces.includes(promptView);
  // The footer's Reset and Compare target whichever template is on screen, named by its full noun. The
  // Messages view carries a pair per field, so the footer hides there (like Options).
  const footerPrompt = showingUser && activeUserPrompt
    ? { name: t(($) => $.settings.settingsModal.messageName, { label: selectedPrompt.label }), ...activeUserPrompt }
    : { name: t(($) => $.settings.settingsModal.promptName, { label: selectedPrompt.label }), ...selectedPrompt };
  // A prompt that is off sends nothing, so nothing is missing from it.
  const lacksChip = (chip: string) => lacksShippedChip(footerPrompt.value, footerPrompt.def, chip)
    && !promptIsOff(activePromptTab, (tab) => editablePrompts[tab].value);
  const replyFormatNotice = lacksChip(REPLY_FORMAT_CHIP) && <MissingReplyFormatNotice shipped={footerPrompt.def} />;
  const skillsNotice = activePromptTab === 'skilluses' && lacksChip(SKILLS_CHIP) && <MissingSkillsNotice shipped={footerPrompt.def} />;
  const footerVocabulary = useMemo(() => promptVocabulary(footerPrompt.variables), [footerPrompt.variables]);

  // Verbatim-turns control for the active prompt, shown once in the footer (like Reset).
  const promptVerbatim: Record<string, { value: number; set: (n: number) => void }> = {
    narration: { value: narrationVerbatimTurns, set: setNarrationVerbatimTurns },
    thinking: { value: thinkingVerbatimTurns, set: setThinkingVerbatimTurns },
    choices: { value: choicesVerbatimTurns, set: setChoicesVerbatimTurns },
    statupdates: { value: statUpdatesVerbatimTurns, set: setStatUpdatesVerbatimTurns },
    location: { value: locationChangeVerbatimTurns, set: setLocationChangeVerbatimTurns },
    summary: { value: summaryVerbatimTurns, set: setSummaryVerbatimTurns },
  };
  const activeVerbatimEntry = promptVerbatim[activePromptTab];
  const verbatimApplicable = memoryDigests && !!activeVerbatimEntry;

  // Per-prompt samplers for the active tab. Off shows the kind's default (read-only); on shows the stored
  // custom value (seeded to the default on first enable). A default of `undefined` means the prompt omits the
  // sampler (a non-pinned prompt on a custom endpoint) — the panel names its endpoint state.
  const activeKind = isPromptTab(activePromptTab) ? PROMPT_TAB_REQUESTS[activePromptTab] : PROMPT_TAB_REQUESTS[firstPromptTab];
  const activeSamplers = promptSamplers[activeKind];
  // Endpoint routing for this prompt. A pin naming a preset that no longer exists shows as Use Active Endpoint —
  // the same thing it actually resolves to at request time.
  const routableEndpoints = [...builtinTextEndpointPresets, ...textEndpointPresets];
  const pinnedEndpointId = promptEndpoints[activeKind];
  // The rest of the panel describes what this prompt will actually send, so its engine flag and reasoning
  // support come from the routed target — a prompt pinned off the bundled engine gets the external-endpoint
  // controls even while the engine is running, and vice versa.
  const promptTarget = resolveEndpointForKind(activeKind);
  const promptLocalEngine = promptTarget.localEngine;
  // The model a ComfyUI workflow loads itself, when it ignores the Model setting.
  const workflowModels = useMemo(
    () => (imageProvider === 'comfyui' ? workflowOwnModels(imageWorkflow) : []),
    [imageProvider, imageWorkflow],
  );
  // A custom workflow without %prefix% ignores the File Name setting.
  const workflowIgnoresFileName = imageWorkflow.trim() !== '' && !imageWorkflow.includes('%prefix%');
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
    onChange: (id: string | null) => setPromptEndpoint(activeKind, id),
    // Probed only while pinned — an unpinned prompt uses the active endpoint, which the setup gate covers.
    reachability: {
      url: promptTarget.url,
      apiToken: promptTarget.apiToken,
      model: promptTarget.model,
      enabled: promptTarget.presetId !== null,
    },
  };
  // Hidden while Image Attachments is off, and on prompts that never send the action; the stored flags stay.
  const attachmentsControl = imageAttachmentsOn && ATTACHMENT_PROMPTS.has(activeKind)
    ? { checked: includesAttachments(promptAttachments, activeKind), onChange: (include: boolean) => setPromptAttachments(activeKind, include) }
    : null;
  // The cap this prompt sends, which the Max Output row reads.
  const maxOutputControl = isMaxOutputKind(activeKind)
    ? {
        custom: promptMaxOutput[activeKind]?.custom ?? false,
        value: promptMaxOutput[activeKind]?.value ?? shippedMaxOutput(activeKind),
        shipped: shippedMaxOutput(activeKind),
        onCustomChange: (c: boolean) => setPromptMaxOutputCustom(activeKind, c),
        onValueChange: (v: number) => setPromptMaxOutputValue(activeKind, v),
      }
    : null;
  const samplerControls: SamplerControlProps[] = [
    {
      id: 'customTemp',
      label: settingsCopy().customTemperature.label,
      hint: settingsCopy().customTemperature.description,
      min: 0, max: 2, step: 0.05,
      custom: activeSamplers?.temperature?.custom ?? false,
      value: activeSamplers?.temperature?.value ?? defaultPromptSampler(activeKind, 'temperature', genTemperature, promptLocalEngine) ?? genTemperature,
      defaultValue: defaultPromptSampler(activeKind, 'temperature', genTemperature, promptLocalEngine),
      fallbackLabel: promptTarget.samplerOverrides.temperature.enabled ? 'Endpoint Override' : 'Endpoint Default',
      onCustomChange: (c) => setPromptSamplerCustom(activeKind, 'temperature', c),
      onValueChange: (v) => setPromptSamplerValue(activeKind, 'temperature', v),
    },
    {
      id: 'customRepPen',
      label: settingsCopy().customRepetitionPenalty.label,
      hint: settingsCopy().customRepetitionPenalty.description,
      min: 1, max: 1.5, step: 0.02,
      custom: activeSamplers?.repetitionPenalty?.custom ?? false,
      value: activeSamplers?.repetitionPenalty?.value ?? defaultPromptSampler(activeKind, 'repetitionPenalty', genRepetitionPenalty, promptLocalEngine) ?? genRepetitionPenalty,
      defaultValue: defaultPromptSampler(activeKind, 'repetitionPenalty', genRepetitionPenalty, promptLocalEngine),
      fallbackLabel: promptTarget.samplerOverrides.repetitionPenalty.enabled ? 'Endpoint Override' : 'Endpoint Default',
      onCustomChange: (c) => setPromptSamplerCustom(activeKind, 'repetitionPenalty', c),
      onValueChange: (v) => setPromptSamplerValue(activeKind, 'repetitionPenalty', v),
    },
  ];
  // The Output row reads the ACTIVE endpoint's record, not the selected prompt's routed target. It is the
  // endpoint-wide strength every Global prompt follows, routed ones included, so it gives way only where
  // the active model is ruled out entirely.
  const activeNoNativeReasoning = reasoningRuledOut(reasoningCapability);
  const activeToolsSupported = toolsSupported(reasoningCapability);
  // Beside a budget, the stored level still goes out; the Output row is its visible control.
  const reasoningControl = promptReasoningFieldProps({
    target: promptTarget,
    kind: activeKind,
    setting: promptReasoningSettings[activeKind] ?? defaultPromptReasoningSetting(activeKind),
    budgetPct: resolveReasoningBudgetPct(activeKind, promptReasoningBudget),
    global: nativeReasoning,
    suppressed: nativeReasoningSuppressed(thinkingMode, activeKind),
    onChange: (v: PromptReasoningSetting) => setPromptReasoning(activeKind, v),
    onBudgetChange: (v: number) => setPromptReasoningBudget(activeKind, v),
  });
  // The rows the Options panel shows; its Reset reads the same object.
  const optionRows = {
    endpoint: hasOwnEndpoint(activeKind) ? endpointControl : null,
    attachments: attachmentsControl,
    maxOutput: maxOutputControl,
    verbatim: verbatimApplicable ? activeVerbatimEntry : null,
    reasoning: reasoningControl,
    samplers: samplerControls,
  };

  // Only meaningful in Simple mode, where the settings it reports on are the ones out of sight. Most hidden
  // rows sit behind a switch Simple still shows (Thinking, the image Provider), so Advanced can always reach
  // them. Native Reasoning is the exception: an endpoint that rejects every effort level has no such row to
  // reach, so a stored level there is left out rather than promising one.
  const hasHiddenValues = !advanced && settingsUseAdvancedValues({
    ...sectionHiddenFields(settings),
    maxTokens,
    imagePortraitWidth, imagePortraitHeight, imageLandscapeWidth, imageLandscapeHeight,
    imageWorkflowCustom: imageWorkflow !== DEFAULT_COMFY_WORKFLOW,
    imageInvokeBoard, imageInvokeEncoder, imageInvokeVae,
    promptPresetCustom: !activePresetIsBuiltIn,
  });

  return (
    <>
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {/* Prompts get a wider dialog than the rest of Settings: they're the only tab holding a document
          rather than a list of controls, and the extra width is what lets the editor show edit and
          preview side by side instead of one at a time. */}
      <DialogContent
        ref={dialogRef}
        surface="settings"
        aria-describedby={undefined}
        // One width for every tab, matching the Feedback hub — Prompts wanted a wider window only to fit
        // the side-by-side panes, and those now belong to full screen.
        className={SETTINGS_DIALOG_SIZE}
      >
        <DialogHeader className="flex-shrink-0">
          <div className={cn(dialogTitleRow, 'justify-between gap-4')}>
            <DialogTitle className="flex items-center gap-2"><Settings className="h-4 w-4" /> {t(($) => $.settings.settingsModal.title)}</DialogTitle>
            <TutorialPopover entry={tutorial} nav={tutorialNav}>
              <ModeSelect
                mode={mode}
                // Using the select is itself the lesson, so it retires the tutorial as surely as the button does.
                onModeChange={(next) => { dismissTutorial(); setMode(next); }}
                descriptions={SETTINGS_MODE_DESCRIPTIONS}
                hiddenNotice={hasHiddenValues ? SETTINGS_HIDDEN_NOTICE : undefined}
                size="sm"
                aria-label={t(($) => $.settings.settingsModal.modeLabel)}
                // The Data and Output tabs' guide sections need Advanced, so they land on this select.
                {...(MODE_SELECT_TARGETS[activeTab] ?? MODE_SELECT_TARGETS.data)}
              />
            </TutorialPopover>
          </div>
        </DialogHeader>
        <Tabs {...sectionTabs.rootProps} surfaceTabs="settings" value={activeTab} onValueChange={setActiveTab} className="w-full flex flex-col flex-1 min-h-0">
          <SectionTabs isMobile={sectionTabs.isMobile} groups={visibleTabGroups} value={activeTab} label={t(($) => $.settings.settingsModal.sectionsLabel)} bodyId="settings-sections" />

          <TabsContent value="display" className="px-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            <ScrollArea landingRoom className="flex-1 min-h-0">
              <DisplaySettingsSection source={settingsSource} mode={mode} />
            </ScrollArea>
          </TabsContent>

          <TabsContent value="output" className="px-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            <ScrollArea landingRoom className="flex-1 min-h-0">
              <OutputSettingsSection source={settingsSource} mode={mode} nativeReasoningRuledOut={activeNoNativeReasoning} />
            </ScrollArea>
          </TabsContent>

          <TabsContent value="endpoints" className="py-4 px-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            <Tabs value={activeEndpointTab} onValueChange={setEndpointTab} className="flex flex-col flex-1 min-h-0">
              <SurfaceTab
                ledger="settingsEndpoints"
                tab={engineShown && activeEndpointTab === 'text-endpoint' ? ENGINE_LANDING_ROUTE : visibleEndpointTabs.find((t) => t.value === activeEndpointTab)?.route}
              />
              {/* Equal tabs, except that a long label widens its own tab. */}
              <TabsList className="grid w-full flex-shrink-0" style={{ gridTemplateColumns: `repeat(${visibleEndpointTabs.length}, minmax(max-content, 1fr))` }}>
                {visibleEndpointTabs.map((t) => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}
              </TabsList>
              <TabsContent value="text-endpoint" className="flex-1 min-h-0 data-[state=active]:flex flex-col">
                <TextEndpointEditor
                  model={devHostedState ? presetEditor(settings, FORMAMORPH_AI_PRESET_ID, devHostedView)
                    : engineShown ? presetEditor(settings, BUILTIN_ENGINE_PRESET_ID, engineView)
                    : activePresetEditor(settings)}
                  hostedState={devHostedState}
                  advanced={advanced}
                  onOpenConnectionGuide={() => setConnectionGuideOpen(true)}
                />
              </TabsContent>
              <TabsContent value="img-endpoint" className="pt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-3">
            {/* Preset selector: swaps the whole endpoint field set. Every preset (incl. Default) is editable. */}
            <PresetHeader
              label={t(($) => $.settings.settingsModal.presetLabel)}
              actions={imagePresetActions}
              testId="image-preset-header"
              disabled={imageGenDisabled}
              select={
              <Select value={activeImageEndpointPresetId} onValueChange={handleImagePresetSelect} disabled={imageGenDisabled}>
                <SelectTrigger aria-label={t(($) => $.settings.settingsModal.presetLabel)} className="flex-1 min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {imageEndpointPresets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value={IMG_ADD_PRESET_SENTINEL}>{t(($) => $.settings.settingsModal.addNewPreset)}</SelectItem>
                </SelectContent>
              </Select>
              }
            />
            {/* One `text-meta` line tall in every state (same line-height as the badge), so a probe never moves the rows below. */}
            <div data-testid="image-reachability-slot" className="flex-shrink-0 min-w-0 h-[calc(1rem*var(--fm-line-height,1))]">
              <EndpointReachabilityBadge target={imageReachabilityTarget(settings)} />
            </div>
            {/* Global kill switch: hides every "Generate with AI" image button and disables everything below it here.
                On the same row grid as Face Fix further down, so all three checkboxes share a label column. */}
            <div className="flex-shrink-0">
              <CheckRow
                htmlFor="imageGenEnabled"
                // The rows below hide while it is off, so a landing on any of them points here.
                target={targetAttribute('settingsEndpoints.image', 'enable-image-generation')}
                checked={!imageGenDisabled}
                onChange={(v) => setImageGenDisabled(!v)}
                {...rowCopy('enableImageGeneration')}
              />
            </div>
            {/* The frame keeps its size, so the off label takes the rows' place and nothing moves. The rows stay
                mounted, hidden and disabled, so their state and any detected server data survive a toggle.
                The status region is always mounted, so a screen reader announces the label when it fills in. */}
            <div data-testid="image-scroll-frame" className="flex min-h-0 flex-1 flex-col">
            <div role="status" className={cn('flex items-center justify-center px-6 text-center', imageGenDisabled && 'min-h-0 flex-1')}>
              {imageGenDisabled && <Hint>{settingsNotes().imageGenerationOff}</Hint>}
            </div>
            {/* A class, not the `hidden` attribute: the root's `flex` utility overrides `[hidden]`. */}
            <ScrollArea className={cn('flex-1 min-h-0', imageGenDisabled && 'hidden')}>
            <fieldset disabled={imageGenDisabled} className="m-0 min-w-0 border-0 p-0">
            <div className="grid gap-6">
              <Section title={t(($) => $.settings.settingsModal.connectionTitle)}>
              <Row htmlFor="imageProvider" {...rowCopy('imageProvider')}>
                <Select value={imageProvider} onValueChange={(v) => setImageProvider(v as typeof imageProvider)}>
                  <SelectTrigger id="imageProvider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="comfyui">{t(($) => $.settings.settingsModal.providerComfyui)}</SelectItem>
                    <SelectItem value="invokeai">{t(($) => $.settings.settingsModal.providerInvokeai)}</SelectItem>
                    <SelectItem value="a1111">{t(($) => $.settings.settingsModal.providerA1111)}</SelectItem>
                    <SelectItem value="novelai">{t(($) => $.settings.settingsModal.providerNovelai)}</SelectItem>
                    {/* The disabled item keeps its condition in view, since the ⓘ is optional reading. */}
                    <SelectItem value="openai" disabled={!desktop}>
                      {desktop ? t(($) => $.settings.settingsModal.providerOpenai) : t(($) => $.settings.settingsModal.providerOpenaiDesktopOnly)}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Row>
              <Row>
                <div>
                  <Button variant="outline" size="sm" onClick={() => setShowImageSetup(true)}>{settingsButtons().howToSetUp}</Button>
                </div>
              </Row>
              <Row htmlFor="imageEndpoint" {...rowCopy('imageEndpointUrl')}>
                <Input
                  id="imageEndpoint"
                  value={imageEndpoint}
                  onChange={(e) => setImageEndpoint(e.target.value)}
                  placeholder={DEFAULT_ENDPOINT_BY_PROVIDER[imageProvider] || 'https://api.openai.com'}
                />
              </Row>
              <Row htmlFor="imageApiToken" target={targetAttribute('settingsEndpoints.image', 'api-token')} {...rowCopy('imageApiToken')}>
                <Input id="imageApiToken" type="password" value={imageApiToken} onChange={(e) => setImageApiToken(e.target.value)} />
              </Row>
              <Row htmlFor="imageModel" {...rowCopy('imageModel')}>
                {imageProvider === 'comfyui' && workflowModels.length > 0 ? (
                  // A workflow without %ckpt% loads its own model; the Model setting would change nothing.
                  <div className="grid gap-1">
                    <Input id="imageModel" value={workflowModels.join(', ')} disabled readOnly />
                    <SettingsNote text={settingsNotes().imageModelFromWorkflow} />
                  </div>
                ) : imageProvider === 'comfyui' ? (
                  <TokenAutocomplete
                    single
                    openOnFocus
                    values={imageModel ? [imageModel] : []}
                    onChange={(v) => setImageModel(v[0] ?? '')}
                    options={comfyMeta?.checkpoints ?? []}
                    placeholder={comfyMeta?.checkpoints[0] ? t(($) => $.settings.settingsModal.firstOnServer, { name: comfyMeta.checkpoints[0] }) : t(($) => $.settings.settingsModal.firstCheckpointOnServer)}
                  />
                ) : imageProvider === 'novelai' ? (
                  <Select value={imageModel} onValueChange={setImageModel}>
                    {/* A preset seeded from the env var can arrive with no model; the provider falls back
                        to its default, so the trigger names it rather than sitting blank. */}
                    <SelectTrigger id="imageModel"><SelectValue placeholder={novelaiDefaultLabel} /></SelectTrigger>
                    <SelectContent>
                      {NOVELAI_MODELS.map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                      ))}
                      {/* A preset carrying a model id this build doesn't list still needs an item, or
                          Radix would render an empty trigger. */}
                      {imageModel && !NOVELAI_MODELS.some((m) => m.id === imageModel) && (
                        <SelectItem value={imageModel}>{imageModel}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                ) : imageProvider === 'invokeai' ? (
                  <div className="grid gap-1.5">
                    <TokenAutocomplete
                      single
                      openOnFocus
                      values={imageModel ? [imageModel] : []}
                      onChange={(v) => setImageModel(v[0] ?? '')}
                      options={(invokeMeta?.models ?? []).map((m) => m.name)}
                      placeholder={t(($) => $.settings.settingsModal.pickInstalledModel)}
                    />
                    {invokeMetaError && (
                      <FieldError>{invokeMetaError}</FieldError>
                    )}
                  </div>
                ) : (
                  <Input id="imageModel" value={imageModel} onChange={(e) => setImageModel(e.target.value)} placeholder={t(($) => $.settings.settingsModal.serverDefault)} />
                )}
              </Row>
              </Section>

              <Section title={t(($) => $.settings.settingsModal.imageTitle)}>
              <Row top {...rowCopy('promptPrefix')}>
                <TagField
                  value={imagePositivePrompt}
                  onChange={setImagePositivePrompt}
                  ariaLabel={settingsCopy().promptPrefix.label}
                  placeholder={t(($) => $.settings.settingsModal.promptPrefixPlaceholder)}
                />
              </Row>
              <Row top {...rowCopy('negativePrompt')}>
                <TagField
                  value={imageNegativePrompt}
                  onChange={setImageNegativePrompt}
                  ariaLabel={settingsCopy().negativePrompt.label}
                  placeholder={t(($) => $.settings.settingsModal.negativePromptPlaceholder)}
                />
              </Row>
              {advanced && (<>
              <Row {...rowCopy('portraitSize')}>
                <div className="flex items-center gap-2">
                  <Input aria-label={t(($) => $.settings.settingsModal.portraitWidth)} type="number" min={64} step={64} value={imagePortraitWidth} onChange={(e) => setImagePortraitWidth(numInput(e.target.value, 64))} className="w-28" />
                  <span className="text-muted-foreground">×</span>
                  <Input aria-label={t(($) => $.settings.settingsModal.portraitHeight)} type="number" min={64} step={64} value={imagePortraitHeight} onChange={(e) => setImagePortraitHeight(numInput(e.target.value, 64))} className="w-28" />
                </div>
              </Row>
              <Row {...rowCopy('landscapeSize')}>
                <div className="flex items-center gap-2">
                  <Input aria-label={t(($) => $.settings.settingsModal.landscapeWidth)} type="number" min={64} step={64} value={imageLandscapeWidth} onChange={(e) => setImageLandscapeWidth(numInput(e.target.value, 64))} className="w-28" />
                  <span className="text-muted-foreground">×</span>
                  <Input aria-label={t(($) => $.settings.settingsModal.landscapeHeight)} type="number" min={64} step={64} value={imageLandscapeHeight} onChange={(e) => setImageLandscapeHeight(numInput(e.target.value, 64))} className="w-28" />
                </div>
              </Row>
              </>)}
              <Row {...rowCopy('stepsCfg')}>
                <div className="flex items-center gap-2">
                  <Input aria-label={t(($) => $.settings.settingsModal.steps)} type="number" min={1} value={imageSteps} onChange={(e) => setImageSteps(numInput(e.target.value, 1))} className="w-28" />
                  <Input aria-label={t(($) => $.settings.settingsModal.cfgScale)} type="number" min={0} step={0.5} value={imageCfg} onChange={(e) => setImageCfg(numInput(e.target.value, 0))} className="w-28" />
                </div>
              </Row>
              <Row htmlFor="imageSampler" {...rowCopy('imageSampler')}>
                {imageProvider === 'comfyui' ? (
                  <TokenAutocomplete
                    single
                    openOnFocus
                    values={imageSampler ? [imageSampler] : []}
                    onChange={(v) => setImageSampler(v[0] ?? '')}
                    options={comfyMeta?.samplers ?? []}
                    // eslint-disable-next-line i18next/no-literal-string -- an example ComfyUI sampler id
                    placeholder="euler"
                  />
                ) : (
                  // eslint-disable-next-line i18next/no-literal-string -- an example sampler name the server expects
                  <Input id="imageSampler" value={imageSampler} onChange={(e) => setImageSampler(e.target.value)} placeholder="Euler a" />
                )}
              </Row>
              <CheckRow
                htmlFor="imageCleanTags"
                checked={imageCleanTags}
                onChange={setImageCleanTags}
                {...rowCopy('cleanTags')}
              />
              {(imageProvider === 'a1111' || imageProvider === 'invokeai') && (
                <CheckRow
                  htmlFor="imageAdetailer"
                  checked={imageAdetailer}
                  onChange={setImageAdetailer}
                  {...rowCopy('faceFix')}
                  // The description holds still across providers; only what it costs you differs.
                  info={<HintInfo>{imageProvider === 'a1111'
                    ? t(($) => $.settings.settingsModal.faceFixA1111Info)
                    : t(($) => $.settings.settingsModal.faceFixInvokeInfo)}</HintInfo>}
                />
              )}
              {advanced && imageProvider === 'comfyui' && (
                <Row
                  top
                  htmlFor="imageWorkflow"
                  {...rowCopy('imageWorkflow')}
                  info={<HintInfo>{t(($) => $.settings.settingsModal.workflowTokensInfo)}</HintInfo>}
                >
                  <div className="grid gap-1.5">
                    <Textarea
                      id="imageWorkflow"
                      value={imageWorkflow}
                      onChange={(e) => setImageWorkflow(e.target.value)}
                      spellCheck={false}
                      className="min-h-[200px] font-mono text-meta"
                    />
                    <div className="flex gap-2 justify-between">
                      <ConfirmDialog
                        {...settingsConfirms().resetWorkflow}
                        onConfirm={() => setImageWorkflow(DEFAULT_COMFY_WORKFLOW)}
                      >
                        <Button variant="outline" size="sm" disabled={imageWorkflow === DEFAULT_COMFY_WORKFLOW}>
                          {settingsButtons().resetToDefaults}
                        </Button>
                      </ConfirmDialog>
                      <Button variant="outline" size="sm" onClick={() => setShowComfyWorkflow(true)}>{settingsButtons().howToGetThis}</Button>
                    </div>
                  </div>
                </Row>
              )}
              {advanced && imageProvider === 'comfyui' && (
                <Row htmlFor="imageFileName" {...rowCopy('imageFileName')}>
                  {workflowIgnoresFileName ? (
                    <div className="grid gap-1">
                      <Input id="imageFileName" value={imageFileName} placeholder={DEFAULT_IMAGE_FILE_NAME} disabled readOnly />
                      <SettingsNote text={settingsNotes().imageFileNameNoPrefix} />
                    </div>
                  ) : (
                    <Input id="imageFileName" value={imageFileName} onChange={(e) => setImageFileName(e.target.value)} placeholder={DEFAULT_IMAGE_FILE_NAME} />
                  )}
                </Row>
              )}
              {advanced && imageProvider === 'invokeai' && (
                <Row htmlFor="imageInvokeBoard" {...rowCopy('invokeBoard')}>
                  <Select
                    value={imageInvokeBoard || UNCATEGORIZED_BOARD}
                    onValueChange={(v) => setImageInvokeBoard(v === UNCATEGORIZED_BOARD ? '' : v)}
                  >
                    <SelectTrigger id="imageInvokeBoard"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNCATEGORIZED_BOARD}>{t(($) => $.settings.settingsModal.uncategorizedBoard)}</SelectItem>
                      {(invokeMeta?.boards ?? []).map((b) => (
                        <SelectItem key={b.board_id} value={b.board_id}>{b.board_name}</SelectItem>
                      ))}
                      {/* A board saved in this preset but missing from the server still needs an item, or
                          Radix would render an empty trigger. Only call it unknown once the list actually
                          arrived — while it's loading or unreachable, the board is probably fine. */}
                      {imageInvokeBoard && !(invokeMeta?.boards ?? []).some((b) => b.board_id === imageInvokeBoard) && (
                        <SelectItem value={imageInvokeBoard}>
                          {invokeMeta ? t(($) => $.settings.settingsModal.unknownBoard) : t(($) => $.settings.settingsModal.savedBoardUnavailable)}
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </Row>
              )}
              {/* Z-Image and Anima both load a Qwen3 encoder + VAE alongside the checkpoint; the options
                  are narrowed to the ones that architecture can actually use. */}
              {advanced && imageProvider === 'invokeai' && invokeSubmodelBase && (
                <>
                  <Row
                    htmlFor="imageInvokeEncoder"
                    {...rowCopy('invokeEncoder')}
                    // Which encoder the base needs varies; that it needs one does not.
                    info={<HintInfo>{invokeSubmodelBase === 'anima'
                      ? t(($) => $.settings.settingsModal.encoderAnimaInfo)
                      : t(($) => $.settings.settingsModal.encoderZImageInfo)}</HintInfo>}
                  >
                    <TokenAutocomplete
                      single
                      openOnFocus
                      values={imageInvokeEncoder ? [imageInvokeEncoder] : []}
                      onChange={(v) => setImageInvokeEncoder(v[0] ?? '')}
                      options={encodersFor(invokeMeta?.encoders ?? [], invokeSubmodelBase).map((m) => m.name)}
                      placeholder={t(($) => $.settings.settingsModal.autoPick)}
                    />
                  </Row>
                  <Row
                    htmlFor="imageInvokeVae"
                    {...rowCopy(invokeSubmodelBase === 'anima' ? 'invokeVaeAnima' : 'invokeVaeZImage')}
                    info={<HintInfo>{invokeSubmodelBase === 'anima'
                      ? t(($) => $.settings.settingsModal.vaeAnimaInfo)
                      : t(($) => $.settings.settingsModal.vaeZImageInfo)}</HintInfo>}
                  >
                    <TokenAutocomplete
                      single
                      openOnFocus
                      values={imageInvokeVae ? [imageInvokeVae] : []}
                      onChange={(v) => setImageInvokeVae(v[0] ?? '')}
                      options={vaesFor(invokeMeta?.vaes ?? [], invokeSubmodelBase).map((m) => m.name)}
                      placeholder={t(($) => $.settings.settingsModal.autoPick)}
                    />
                  </Row>
                </>
              )}
              </Section>
            </div>
            </fieldset>
            </ScrollArea>
            </div>
              </TabsContent>
              {!imageGenDisabled && advanced && (
              <TabsContent value="img-tagprompt" className="pt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-2">
                <Hint className="flex-shrink-0">
                  <Trans
                    t={t}
                    i18nKey={($) => $.settings.settingsModal.tagPromptHint}
                    values={{ entity: SUBJECT_GUIDANCE.character, location: SUBJECT_GUIDANCE.location, world: SUBJECT_GUIDANCE.world }}
                    components={{ subject: <span className="mx-1 font-medium" /> }}
                  />
                </Hint>
                <PromptField value={imageTagPrompt} onChange={setImageTagPrompt} variables={[SUBJECT]} chipReads={effectivePreviewValues} />
                <div className="flex justify-start flex-shrink-0">
                  <ConfirmDialog
                    {...settingsConfirms().resetTagPrompt}
                    onConfirm={() => setImageTagPrompt(DEFAULT_TAG_PROMPT)}
                  >
                    <Button variant="outline" size="sm" disabled={imageTagPrompt === DEFAULT_TAG_PROMPT}>
                      {settingsButtons().resetToDefaults}
                    </Button>
                  </ConfirmDialog>
                </div>
              </TabsContent>
              )}
            </Tabs>
            <PresetNameDialog
              open={imagePresetDialog !== null}
              mode={imagePresetDialog?.mode ?? 'add'}
              initialName={imagePresetDialog?.mode === 'rename' ? activeImageEndpointPresetName : ''}
              onOpenChange={(o) => { if (!o) setImagePresetDialog(null); }}
              onSubmit={handleImagePresetNameSubmit}
            />
          </TabsContent>

          {advanced && (
          <TabsContent ref={promptsPanelRef} value="prompts" className="pt-4 px-2 pb-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-4">
            <PanelShell morph={promptsMorph} sourceRef={promptsPanelRef} title={settingsTabLabel('prompts')}>
            {/* Built-in presets are read-only; selecting one switches the whole prompt set. */}
            <PresetHeader
              label={t(($) => $.settings.settingsModal.presetLabel)}
              actions={presetActions}
              testId="preset-header-row"
              select={
              <Select value={activePresetId} onValueChange={handlePresetSelect}>
                <SelectTrigger aria-label={t(($) => $.settings.settingsModal.presetLabel)} className="flex-1 min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {builtinPresets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                  {promptPresets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value={ADD_PRESET_SENTINEL}>{t(($) => $.settings.settingsModal.addNewPreset)}</SelectItem>
                </SelectContent>
              </Select>
              }
            />
            {/* While a pinned world is open the selector edits that world's pin, not the global choice —
                say so, or picking a preset here looks like it silently did nothing to the rest of the app. */}
            {presetPinnedToWorld && (
              <Hint className="-mt-2 flex-shrink-0">
                {t(($) => $.settings.settingsModal.presetPinnedToWorld)}
              </Hint>
            )}
            {/* Rail + panel. The rail replaces both the thirteen wrapped prompt tabs and the
                System/User/Messages/Options row: two rows of chrome the editor gets back, and a list that
                says what each prompt is for. `Tabs` still owns the panel switching — only its list is gone. */}
            <Tabs value={activePromptTab} onValueChange={selectPromptTab} className="w-full flex flex-1 min-h-0 gap-4 flex-col md:flex-row">
              {/* The rail has no tab strip, so the open prompt and its surface report by hand. */}
              {showingOverview ? <SurfaceTab ledger="settingsPromptPreset" tab={OVERVIEW_ROUTE} /> : (
                <>
                  <SurfaceTab ledger="settingsPrompts" tab={activePromptTab} />
                  <SurfaceTab ledger="settingsPromptSurfaces" tab={showingHub ? HUB_ROUTE : promptView} />
                </>
              )}
              {/* Narrow: one dropdown carrying prompt + surface, since a rail and an editor can't share
                  mobile width. Same collapse the top-level Settings tabs already do. */}
              <div className="md:hidden flex-shrink-0">
                {/* Prompt and surface entries live in one list but must not share a value string, or
                    Radix matches both and renders their labels concatenated. */}
                <Select
                  value={showingOverview ? overviewOption : `surface:${promptView ?? HUB_ROUTE}`}
                  onValueChange={(v) => {
                    const [kind, id] = v.split(':');
                    if (kind === 'preset') setOverviewOpen(true);
                    else if (kind === 'prompt') selectPromptTab(id);
                    else selectPromptView(id === HUB_ROUTE ? null : (id as PromptSurface));
                  }}
                >
                  {/* Named outright rather than via SelectValue: the value tracks only the surface, and
                      the reader needs to see which prompt they're in. */}
                  {/* The name wraps to a second line rather than losing its end. */}
                  <SelectTrigger className="h-auto min-h-10">
                    <span className="!line-clamp-none leading-normal">
                      {showingOverview ? overviewLabel() : <>{selectedPrompt.label} &middot; {promptView ? SURFACE_LABELS[promptView] : hubLabel()}</>}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {presetOverview && (
                      <>
                        <SelectItem value={overviewOption}>{overviewLabel()}</SelectItem>
                        <SelectSeparator />
                      </>
                    )}
                    {railGroups.map((g) => (
                      <SelectGroup key={g.label}>
                        <SelectLabel>{g.label}</SelectLabel>
                        {g.tabs.map((t) => (
                          <SelectItem key={t} value={`prompt:${t}`}>{editablePrompts[t]?.label ?? t}</SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>{selectedPrompt.label}</SelectLabel>
                      {/* The hub is a destination on mobile as well, since there is no prompt row to
                          re-tap here — the dropdown carries both levels at once. */}
                      <SelectItem value={`surface:${HUB_ROUTE}`}>{hubLabel()}</SelectItem>
                      {activeSurfaces.map((s) => (
                        <SelectItem key={s} value={`surface:${s}`}>{SURFACE_LABELS[s]}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <PromptNavigationRail
                groups={railGroups}
                labels={Object.fromEntries(Object.entries(editablePrompts).map(([id, prompt]) => [id, prompt.label]))}
                activePrompt={activePromptTab}
                surface={showingHub ? null : promptView}
                surfaces={activeSurfaces}
                showingOverview={showingOverview}
                hasOverview={!!presetOverview}
                onOverview={() => setOverviewOpen(true)}
                onPrompt={selectPromptTab}
                onSurface={selectPromptView}
              />

              <div className="flex flex-1 min-w-0 min-h-0 flex-col gap-2">

              {showingOverview && presetOverview ? (
                <ScrollArea className="flex-1 min-h-0">
                  <PresetOverviewPanel
                    overview={presetOverview}
                    onChange={setPresetOverview}
                    tagSuggestions={catalogSuggestions.tags}
                    modelSuggestions={modelSuggestions}
                    onModelsOpen={endpointModels.load}
                    focusModels={focusModels}
                  />
                </ScrollArea>
              ) : (
              <>
              {/* What this prompt is for, over every surface, so the first thing seen names the prompt's job.
                  The hub draws the same line itself, beside its own controls. Above rather than beneath: at
                  the bottom of a full-height editor it sat below the fold. */}
              {!showingHub && (
                <Hint className="flex-shrink-0">
                  {PROMPT_DESCRIPTIONS[activePromptTab]}
                </Hint>
              )}

              {showingOptions && (
                <ScrollArea landingRoom className="mt-4 flex-1 min-h-0">
                  <PromptOptionsPanel
                    {...optionRows}
                    disabled={activePresetIsBuiltIn}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                  />
                </ScrollArea>
              )}

              {showingHub && (
                <RequestAnatomyPanel
                  tab={activePromptTab}
                  description={PROMPT_DESCRIPTIONS[activePromptTab]}
                  prompts={hubPrompts}
                  values={effectivePreviewValues}
                  turn={previewTurn}
                  settings={hubSettings}
                  mode={anatomyMode}
                  onModeChange={setAnatomyMode}
                  onJump={jumpToPrompt}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                />
              )}

              {!showingOptions && !showingHub && (
              <>
              <TabsContent value="narration" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
                {showingMessages ? (
                  // The padding is the Landing Pulse's room; the negative margin keeps the fields in place.
                  <ScrollArea landingRoom className="-my-3 flex-1 min-h-0">
                    <div className="flex flex-col gap-5 pr-3 py-3">
                      {messageFields.map((f) => (
                        <div
                          key={f.key}
                          ref={(node) => { messageFieldRefs.current[f.key] = node; }}
                          className="flex flex-col gap-1 scroll-my-3"
                        >
                          {/* Wraps rather than squeezes: on mobile the pair drops under the label, still right-aligned. */}
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                            <span className="flex shrink-0 items-center gap-1.5 text-label font-medium">
                              {f.label}
                              <HintInfo>{f.info}</HintInfo>
                            </span>
                            {!activePresetIsBuiltIn && (
                              <PromptResetCompare
                                className="ml-auto"
                                size="sm"
                                name={f.label}
                                value={f.value}
                                defaultValue={f.def}
                                onReset={() => f.set(f.def)}
                                vocabulary={f.vocabulary}
                                surface="settingsCompare"
                              />
                            )}
                          </div>
                          {/* Read before the template: when this message is sent is runtime-conditional,
                              so it can't be inferred from the field being visible. */}
                          <Hint className="italic">{f.sentWhen}</Hint>
                          {f.skipped && skipNote}
                          <PromptField
                            value={f.value}
                            onChange={f.set}
                            variables={f.variables ?? []}
                            previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                            readOnly={activePresetIsBuiltIn}
                          />
                          <Hint>{f.description}</Hint>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                ) : (
                  <PromptField
                    value={showingUser ? narrationUserPrompt : systemPrompt}
                    onChange={showingUser ? setNarrationUserPrompt : setSystemPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.narration ?? []) : PROMPT_KIND_VARIABLES.narration}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                    // Below the editor, so the text holds still when typing a chip shows or hides the note.
                    notice={showingUser && skipsMessage('user', narrationUserPrompt) && skipNote}
                  />
                )}
              </TabsContent>

              {thinkingMode === 'precall' && (
                <TabsContent value="thinking" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
                  <PromptField
                    value={showingUser ? thinkingUserPrompt : thinkingPrompt}
                    onChange={showingUser ? setThinkingUserPrompt : setThinkingPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.thinking ?? []) : PROMPT_KIND_VARIABLES.thinking}
                    previewValues={editorPreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {choicesEnabled && (
                <TabsContent value="choices" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
                  <PromptField
                    value={showingUser ? choicesUserPrompt : choicesPrompt}
                    onChange={showingUser ? setChoicesUserPrompt : setChoicesPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.choices ?? []) : PROMPT_KIND_VARIABLES.choices}
                    previewValues={choicesPreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {statUpdatesEnabled && (
                <TabsContent value="statpick" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
                  <PromptField
                    value={showingUser ? statPickUserPrompt : statPickPrompt}
                    onChange={showingUser ? setStatPickUserPrompt : setStatPickPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.statpick ?? []) : PROMPT_KIND_VARIABLES.statpick}
                    previewValues={editorPreviewValues}
                    notice={replyFormatNotice}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {statUpdatesEnabled && (
                <TabsContent value="statupdates" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
                  <PromptField
                    value={showingUser ? statUpdatesUserPrompt : statUpdatesPrompt}
                    onChange={showingUser ? setStatUpdatesUserPrompt : setStatUpdatesPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.statupdates ?? []) : PROMPT_KIND_VARIABLES.statupdates}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {locationChangeEnabled && (
                <TabsContent value="location" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? locationChangeUserPrompt : locationChangePromptText}
                    onChange={showingUser ? setLocationChangeUserPrompt : setLocationChangePromptText}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.location ?? []) : PROMPT_KIND_VARIABLES.location}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {locationChangeEnabled && (
                <TabsContent value="movecheck" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? moveCheckUserPrompt : moveCheckPrompt}
                    onChange={showingUser ? setMoveCheckUserPrompt : setMoveCheckPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.movecheck ?? []) : PROMPT_KIND_VARIABLES.movecheck}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {locationChangeEnabled && (
                <TabsContent value="narratedmove" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? narratedMoveUserPrompt : narratedMovePrompt}
                    onChange={showingUser ? setNarratedMoveUserPrompt : setNarratedMovePrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.narratedmove ?? []) : PROMPT_KIND_VARIABLES.narratedmove}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {locationChangeEnabled && entityMovement && (
                <TabsContent value="entitylocation" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? entityLocationUserPrompt : entityLocationPrompt}
                    onChange={showingUser ? setEntityLocationUserPrompt : setEntityLocationPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.entitylocation ?? []) : PROMPT_KIND_VARIABLES.entitylocation}
                    previewValues={editorPreviewValues}
                    notice={replyFormatNotice}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {memoryDigests && (
                <TabsContent value="summary" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? summaryUserPrompt : summaryPrompt}
                    onChange={showingUser ? setSummaryUserPrompt : setSummaryPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.summary ?? []) : PROMPT_KIND_VARIABLES.summary}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {aiClock && (
                <TabsContent value="timepassed" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? timePassedUserPrompt : timePassedPrompt}
                    onChange={showingUser ? setTimePassedUserPrompt : setTimePassedPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.timepassed ?? []) : PROMPT_KIND_VARIABLES.timepassed}
                    previewValues={editorPreviewValues}
                    notice={replyFormatNotice}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {aiClock && (
                <TabsContent value="timeopening" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? openingTimeUserPrompt : openingTimePrompt}
                    onChange={showingUser ? setOpeningTimeUserPrompt : setOpeningTimePrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.timeopening ?? []) : PROMPT_KIND_VARIABLES.timeopening}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              <TabsContent value="weather" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                <PromptField
                  value={showingUser ? weatherUserPrompt : weatherPrompt}
                  onChange={showingUser ? setWeatherUserPrompt : setWeatherPrompt}
                  variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.weather ?? []) : PROMPT_KIND_VARIABLES.weather}
                  previewValues={editorPreviewValues}
                  notice={replyFormatNotice}
                  sampleData={usingSampleValues}
                  readOnlyReason={readOnlyReason}
                  onRequestEdit={duplicateActivePreset}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                  readOnly={activePresetIsBuiltIn}
                />
              </TabsContent>

              {!imageGenDisabled && (
                <TabsContent value="scenetags" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? sceneTagsUserPrompt : sceneTagsPrompt}
                    onChange={showingUser ? setSceneTagsUserPrompt : setSceneTagsPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.scenetags ?? []) : PROMPT_KIND_VARIABLES.scenetags}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {characterDiaries && (
                <TabsContent value="diary" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? diaryUserPrompt : diaryPrompt}
                    onChange={showingUser ? setDiaryUserPrompt : setDiaryPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.diary ?? []) : PROMPT_KIND_VARIABLES.diary}
                    previewValues={editorPreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {thinkingMode === 'staged' && (
                <TabsContent value="director" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? directorUserPrompt : directorPrompt}
                    onChange={showingUser ? setDirectorUserPrompt : setDirectorPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.director ?? []) : PROMPT_KIND_VARIABLES.director}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {thinkingMode === 'staged' && (
                <TabsContent value="character" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? characterUserPrompt : characterPrompt}
                    onChange={showingUser ? setCharacterUserPrompt : setCharacterPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.character ?? []) : PROMPT_KIND_VARIABLES.character}
                    previewValues={editorPreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              <TabsContent value="itempick" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                <PromptField
                  value={showingUser ? itemPickUserPrompt : itemPickPrompt}
                  onChange={showingUser ? setItemPickUserPrompt : setItemPickPrompt}
                  variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.itempick ?? []) : PROMPT_KIND_VARIABLES.itempick}
                  previewValues={editorPreviewValues}
                  notice={replyFormatNotice}
                  sampleData={usingSampleValues}
                  readOnlyReason={readOnlyReason}
                  onRequestEdit={duplicateActivePreset}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                  readOnly={activePresetIsBuiltIn}
                />
              </TabsContent>

              <TabsContent value="inventory" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                <PromptField
                  value={showingUser ? inventoryUserPrompt : inventoryPrompt}
                  onChange={showingUser ? setInventoryUserPrompt : setInventoryPrompt}
                  variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.inventory ?? []) : PROMPT_KIND_VARIABLES.inventory}
                  previewValues={editorPreviewValues}
                  notice={replyFormatNotice}
                  sampleData={usingSampleValues}
                  readOnlyReason={readOnlyReason}
                  onRequestEdit={duplicateActivePreset}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                  readOnly={activePresetIsBuiltIn}
                />
              </TabsContent>

              <TabsContent value="itemdescription" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                <PromptField
                  value={showingUser ? itemDescriptionUserPrompt : itemDescriptionPrompt}
                  onChange={showingUser ? setItemDescriptionUserPrompt : setItemDescriptionPrompt}
                  variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.itemdescription ?? []) : PROMPT_KIND_VARIABLES.itemdescription}
                  previewValues={editorPreviewValues}
                  sampleData={usingSampleValues}
                  readOnlyReason={readOnlyReason}
                  onRequestEdit={duplicateActivePreset}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                  readOnly={activePresetIsBuiltIn}
                />
              </TabsContent>

              <TabsContent value="skilluses" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                <PromptField
                  value={showingUser ? skillUsesUserPrompt : skillUsesPrompt}
                  onChange={showingUser ? setSkillUsesUserPrompt : setSkillUsesPrompt}
                  variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.skilluses ?? []) : PROMPT_KIND_VARIABLES.skilluses}
                  previewValues={editorPreviewValues}
                  notice={skillsNotice || replyFormatNotice ? <>{skillsNotice}{replyFormatNotice}</> : undefined}
                  sampleData={usingSampleValues}
                  readOnlyReason={readOnlyReason}
                  onRequestEdit={duplicateActivePreset}
                  fullscreen={promptsFullscreen}
                  onRequestFullscreen={promptsMorph.toggle}
                  readOnly={activePresetIsBuiltIn}
                />
              </TabsContent>

              {describeCharacters && (
                <TabsContent value="discover" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? discoverEntityUserPrompt : discoverEntityPrompt}
                    onChange={showingUser ? setDiscoverEntityUserPrompt : setDiscoverEntityPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.discover ?? []) : PROMPT_KIND_VARIABLES.discover}
                    previewValues={effectivePreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}

              {thinkingMode === 'staged' && (
                <TabsContent value="storyboard" className="mt-4 flex-1 min-h-0 data-[state=active]:flex flex-col gap-1">
                  <PromptField
                    value={showingUser ? storyboardUserPrompt : storyboardPrompt}
                    onChange={showingUser ? setStoryboardUserPrompt : setStoryboardPrompt}
                    variables={showingUser ? (PROMPT_KIND_USER_VARIABLES.storyboard ?? []) : PROMPT_KIND_VARIABLES.storyboard}
                    previewValues={editorPreviewValues}
                    sampleData={usingSampleValues}
                    readOnlyReason={readOnlyReason}
                    onRequestEdit={duplicateActivePreset}
                    fullscreen={promptsFullscreen}
                    onRequestFullscreen={promptsMorph.toggle}
                    readOnly={activePresetIsBuiltIn}
                  />
                </TabsContent>
              )}
              </>
              )}
              </>
              )}
              </div>
            </Tabs>

            {/* The pair targets the on-screen template; hidden on the Options sub-tab (edits no template)
                and the Messages view (a pair per field). */}
            {!activePresetIsBuiltIn && !showingOverview && !showingOptions && !showingMessages && !showingHub && (
              <PromptResetCompare
                className="flex-shrink-0"
                name={footerPrompt.name}
                value={footerPrompt.value}
                defaultValue={footerPrompt.def}
                onReset={() => footerPrompt.set(footerPrompt.def)}
                vocabulary={footerVocabulary}
                surface="settingsCompare"
              />
            )}
            {!activePresetIsBuiltIn && !showingOverview && showingOptions && (
              <PromptOptionsReset
                className="flex-shrink-0"
                name={selectedPrompt.label}
                disabled={!optionsChanged(optionRows, activeKind)}
                onReset={() => resetPromptOptions(activeKind, shownOptions(optionRows))}
              />
            )}
            <PresetNameDialog
              open={presetDialog !== null}
              mode={presetDialog?.mode ?? 'add'}
              initialName={presetDialog?.mode === 'rename' ? activePresetName : ''}
              onOpenChange={(o) => { if (!o) setPresetDialog(null); }}
              onSubmit={handlePresetNameSubmit}
            />
            <ExportPresetDialog
              open={exportShared !== null}
              onOpenChange={(o) => { if (!o) setExportShared(null); }}
              shared={exportShared}
            />
            {presetPublish.dialogs}
            <ImportPresetDialog
              open={importOpen}
              onOpenChange={setImportOpen}
              currentAppVersion={APP_VERSION}
              userTools={userTools}
              existingUserNames={promptPresets}
              onImport={(imported, opts) => { const id = importPreset(imported, opts); selectPreset(id); }}
            />
            </PanelShell>
          </TabsContent>
          )}

          {advanced && (
          <TabsContent ref={toolsPanelRef} value="tools" className="pt-4 px-2 pb-4 flex-1 min-h-0 data-[state=active]:flex flex-col">
            <PanelShell morph={toolsMorph} sourceRef={toolsPanelRef} title={settingsTabLabel('tools')}>
            <ToolsTab
              catalogTools={catalogTools}
              userTools={userTools}
              enabledTools={enabledTools}
              toolsSupported={activeToolsSupported}
              toolsEnabled={toolsEnabled}
              onSaveTool={saveTool}
              onDeleteTool={deleteTool}
              onSetEnabled={setToolEnabled}
              view={toolsView}
              onViewChange={setToolsView}
              fullscreen={toolsMorph.contentInOverlay}
              onToggleFullscreen={toolsMorph.toggle}
              appVersion={APP_VERSION}
              openWorld={toolWorld}
              targets={{ shareTools: targetAttribute('settings.tools', 'share-tools') }}
              // Selection only: Add opens a dialog that lives in the Prompts tab.
              presetSelector={(
                <div className="flex items-center gap-2">
                  <span className="text-helper text-muted-foreground">{t(($) => $.settings.settingsModal.presetLabel)}</span>
                  <Select value={activePresetId} onValueChange={selectPreset}>
                    <SelectTrigger aria-label={t(($) => $.settings.settingsModal.presetLabel)} className="flex-1 min-w-0"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {builtinPresets.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      {promptPresets.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            </PanelShell>
          </TabsContent>
          )}

          <TabsContent value="data" className="px-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            <ScrollArea landingRoom className="flex-1 min-h-0">
            <div className="grid gap-6 py-4">
              <div {...targetAttribute('settings.data', 'downloads')}>
                <DownloadsSection />
              </div>

              <Section title={t(($) => $.settings.settingsModal.backupTitle)}>
              {onOpenBackup && (
              <Row {...rowCopy('backupRestore')}>
                <BackupRestoreButtons onStart={onOpenBackup} backUpLabel={settingsButtons().backUp} restoreLabel={settingsButtons().restoreBackup} />
              </Row>
              )}
              <AutoBackupRows kept={autoBackupsKept} keptAtOpen={autoBackupsKeptAtOpen} onChange={setAutoBackupsKept} />
              </Section>

              <Section title={t(($) => $.settings.settingsModal.savesTitle)}>
              <CheckRow
                htmlFor="autosaveEnabled"
                checked={autosaveEnabled}
                onChange={setAutosaveEnabled}
                {...rowCopy('autosave')}
              />
              {autosaveEnabled && (
                <Row htmlFor="autosaveSlots" {...rowCopy('autosaveSlots')}>
                  <div className="grid gap-1">
                    <ValueSlider
                      id="autosaveSlots"
                      value={autosaveSlots}
                      min={1}
                      max={MAX_AUTOSAVE_SLOTS}
                      step={1}
                      onChange={setAutosaveSlots}
                      format={String}
                    />
                    {autosaveSlots < autosaveSlotsAtOpen && (
                      <FieldError role="status">
                        {t(($) => $.settings.settingsModal.autosavesPastLimit, { slots: autosaveSlots })}
                      </FieldError>
                    )}
                  </div>
                </Row>
              )}
              </Section>

              <Section title={t(($) => $.settings.settingsModal.authoringTitle)}>
              <CheckRow
                htmlFor="editorAutoSave"
                checked={editorAutoSave}
                onChange={setEditorAutoSave}
                {...rowCopy('editorAutoSave')}
              />
              {editorAutoSave && (
              <Row htmlFor="editorAutoSaveIdleSeconds" {...rowCopy('editorAutoSavePause')}>
                <ValueSlider
                  id="editorAutoSaveIdleSeconds"
                  value={editorAutoSaveIdleSeconds}
                  min={MIN_EDITOR_AUTO_SAVE_IDLE_S}
                  max={MAX_EDITOR_AUTO_SAVE_IDLE_S}
                  step={EDITOR_AUTO_SAVE_IDLE_STEP_S}
                  onChange={setEditorAutoSaveIdleSeconds}
                  format={formatPause}
                />
              </Row>
              )}
              {onStartAuthoringTour && (
              <Row {...rowCopy('authoringTour')}>
                <Button variant="outline" size="sm" onClick={onStartAuthoringTour} {...targetAttribute('settings.data', 'start-authoring-tour')}>
                  {settingsButtons().startAuthoringTour}
                </Button>
              </Row>
              )}
              </Section>

              {/* Housekeeping rather than settings — every one is a "put it back" a normal player never
                  needs, so Simple keeps the whole section out of the way. */}
              {advanced && (
              <Section title={t(($) => $.settings.settingsModal.resetTitle)}>
              <Row>
                <div>
                  <ConfirmDialog
                    {...settingsConfirms().restoreDefaultWorlds}
                    onConfirm={restoreDefaultWorlds}
                  >
                    <Button variant="outline" size="sm" disabled={deletedDefaultCount === 0}>
                      {settingsButtons().restoreDefaultWorlds}
                    </Button>
                  </ConfirmDialog>
                  <Hint className="mt-1">
                    {deletedDefaultCount === 0
                      ? t(($) => $.settings.settingsModal.noDeletedDefaultWorlds)
                      : t(($) => $.settings.settingsModal.recreatesDeletedWorlds, { count: deletedDefaultCount })}
                  </Hint>
                </div>
              </Row>
              <Row>
                <div>
                  <ConfirmDialog
                    {...settingsConfirms().resetTutorials}
                    onConfirm={resetTutorials}
                  >
                    <Button variant="outline" size="sm" disabled={seenTutorialCount === 0}>
                      {settingsButtons().resetTutorials}
                    </Button>
                  </ConfirmDialog>
                  <Hint className="mt-1">
                    {seenTutorialCount === 0
                      ? t(($) => $.settings.settingsModal.noDismissedTutorials)
                      : t(($) => $.settings.settingsModal.bringsBackTutorials, { count: seenTutorialCount })}
                  </Hint>
                </div>
              </Row>
              </Section>
              )}

              {usageServerAvailable() && (
              <Section title={t(($) => $.settings.settingsModal.privacyTitle)}>
              <CheckRow
                htmlFor="dailySendEnabled"
                checked={dailySendEnabled}
                onChange={setDailySendEnabled}
                {...rowCopy('dailySendEnabled')}
              />
              </Section>
              )}
            </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
    <ImageSetupGuide provider={imageProvider} open={showImageSetup} onOpenChange={setShowImageSetup} />
    <ComfyWorkflowGuide open={showComfyWorkflow} onOpenChange={setShowComfyWorkflow} />
    <LlmSetupGuide
      open={connectionGuideOpen}
      onOpenChange={setConnectionGuideOpen}
      endpointUrl={endpointUrl}
    />
    {import.meta.env.DEV && (
      <PromptCompareDialog
        open={devCompare && isOpen}
        onOpenChange={setDevCompare}
        name={t(($) => $.settings.settingsModal.promptName, { label: PROMPT_LABELS.narration })}
        defaultText={styledDefaults.systemPrompt}
        // eslint-disable-next-line i18next/no-literal-string -- dev-route canned prompt edit, never shown in a build
        text={`Write in present tense.\n${styledDefaults.systemPrompt.slice(0, Math.floor(styledDefaults.systemPrompt.length * 0.8))}`}
        vocabulary={NARRATION_VOCABULARY}
        surface="settingsCompare"
      />
    )}
    {import.meta.env.DEV && <DevChipOptions open={devChipOptions && isOpen} onOpenChange={setDevChipOptions} />}
    </>
  );
};
