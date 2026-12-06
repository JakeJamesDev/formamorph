import { useCallback } from 'react';
import { Settings } from 'lucide-react';
import { CheckRow, HintInfo, OptionSwitcher, Row, Section, ValueSlider } from '@/components/SettingsRows';
import { PromptReasoningField } from '@/components/modals/PromptOptionFields';
import { promptReasoningFieldProps, type ReasoningFieldTarget } from '@/components/modals/promptReasoningField';
import { reasoningNotes } from '@/components/modals/settingsCopy';
import { RevealAnimationDemoButton } from '@/components/RevealAnimationDemo';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import { SETTINGS_DIALOG_SIZE } from '@/components/modals/settingsDialogSize';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { SectionTabs } from '@/components/SectionTabs';
import { useSectionTabsRoot } from '@/components/useSectionTabsRoot';
import {
  chatChrome, HELP_HISTORY_MAX, SCRIM_OPACITY_MAX, SCRIM_OPACITY_MIN, SCRIM_OPACITY_STEP, type HelpSettings, type HelpSettingsChange,
} from '@/lib/formaquestion/helpSettings';
import { routeText, targetAttribute } from '@/lib/surface/surfaceTargets';
import { useRouteLanding } from '@/lib/surface/useLanding';
import { toolsSupported } from '@/lib/reasoningEffort';
import { useSettingsOptional } from '@/contexts/SettingsContext';
import { EndpointTab } from './FormaquestionEndpointTab';
import { MascotTab } from './FormaquestionMascotTab';
import { requestCommunityListing } from '@/lib/communityListingRequest';
import { PromptsTab } from './FormaquestionPromptsTab';
import { ToolsTab } from './FormaquestionToolsTab';
import { useHelpRevealSource } from './useHelpRevealSource';
import { setMascotPlacement, useMascotPlacement } from './useMascotDevice';
import { MascotScaleRow } from './MascotScaleRow';
import { ModelDownloadBar } from './ModelDownloadBar';
import { isMascotPlacement, isVerticalPlacement, type MascotPlacement, type WindowChrome } from '@/lib/formaquestion/windowBox';
import { useMascotDraft } from './useMascotDraft';
import type { SemanticSearch } from './useSemanticSearch';
import { formaquestionSettingsTabGroups, GENERAL_COPY, placementOptions, type FormaquestionSettingsTab } from './formaquestionSettingsTabs';
import { useTranslation } from 'react-i18next';

/** The placement the dropdown marks: Bubble draws a stored Above or Below as Outside, so the dropdown says so. */
const shownPlacement = (placement: MascotPlacement, chrome: WindowChrome): MascotPlacement =>
  (chrome === 'bubble' && isVerticalPlacement(placement) ? 'outside' : placement);

/** The progress bar of the model download, and the failed state with its retry. */
function SemanticStatus({ semantic }: { semantic: SemanticSearch }) {
  const { t } = useTranslation('help');
  const { progress, error, downloading } = semantic;
  if (downloading) {
    return (
      <Row>
        <ModelDownloadBar progress={progress} />
      </Row>
    );
  }
  if (error === null) return null;
  return (
    <Row>
      <div className="flex items-center gap-2">
        <span className="text-helper text-destructive">{t(($) => $.help.semantic.downloadFailed, { error })}</span>
        <Button variant="outline" size="sm" onClick={() => semantic.setOn(true)}>{t(($) => $.help.semantic.retry)}</Button>
      </div>
    </Row>
  );
}

/** The answer request's reasoning, with the effort list and the budget of the endpoint answers resolve to. */
function ReasoningRow({ settings, onChange, target }: { settings: HelpSettings; onChange: (change: HelpSettingsChange) => void; target: ReasoningFieldTarget }) {
  const row = targetAttribute('formaquestionSettings.general', 'reasoning');
  const copy = GENERAL_COPY.reasoning;
  const global = useSettingsOptional()?.nativeReasoning;
  const field = promptReasoningFieldProps({
    target, kind: 'help', setting: settings.reasoning, budgetPct: settings.reasoningBudget, global, suppressed: false, showAwaitingProof: true,
    onChange: (reasoning) => onChange({ reasoning }),
    onBudgetChange: (reasoningBudget) => onChange({ reasoningBudget }),
  });
  // No field: the model is ruled out, since the call is never suppressed and a pending proof still draws one.
  if (!field) {
    return (
      <Row muted target={row} label={copy.label}>
        <Hint className="pt-2">{reasoningNotes().never}</Hint>
      </Row>
    );
  }
  return (
    <Row top target={row} htmlFor="fq-reasoning" label={copy.label} hint={copy.hint} info={<HintInfo>{copy.info}</HintInfo>}>
      <PromptReasoningField {...field} id="fq-reasoning" copy={null} switchLabel={copy.label} />
    </Row>
  );
}

/** The reveal button and dialog of Narration Reveal, on help's own values. */
function AnswerRevealRow({ settings, onChange }: { settings: HelpSettings; onChange: (change: HelpSettingsChange) => void }) {
  const source = useHelpRevealSource(settings.reveal, useCallback((reveal) => onChange({ reveal }), [onChange]));
  return (
    <Row {...GENERAL_COPY.answerReveal}>
      <RevealAnimationDemoButton source={source} kind="answer" />
    </Row>
  );
}

function GeneralTab({ settings, onChange, semantic, answerTarget }: {
  settings: HelpSettings;
  onChange: (change: HelpSettingsChange) => void;
  semantic: SemanticSearch;
  answerTarget: ReasoningFieldTarget;
}) {
  const { t } = useTranslation('help');
  const placement = useMascotPlacement();
  return (
    <div className="grid gap-6 py-4">
      <Section title={t(($) => $.help.settings.general.sections.window)}>
        <CheckRow
          htmlFor="fq-mascot"
          checked={settings.mascot}
          onChange={(mascot) => onChange({ mascot })}
          target={targetAttribute('formaquestionSettings.general', 'mascot-switch')}
          {...GENERAL_COPY.mascot}
        />
        <Row target={targetAttribute('formaquestionSettings.general', 'chat-style')} label={GENERAL_COPY.chatStyle.label} hint={GENERAL_COPY.chatStyle.hint} info={<HintInfo>{GENERAL_COPY.chatStyle.info}</HintInfo>}>
          <OptionSwitcher
            ariaLabel={GENERAL_COPY.chatStyle.label}
            value={settings.chatStyle}
            options={GENERAL_COPY.chatStyle.options}
            onChange={(chatStyle) => onChange({ chatStyle })}
          />
        </Row>
        {/* Without her there is nothing to place or size; Bubble offers Inside and Outside alone (Q34). */}
        {settings.mascot && (
          <>
            <Row
              htmlFor="fq-mascot-position"
              target={targetAttribute('formaquestionSettings.general', 'mascot-position')}
              label={GENERAL_COPY.mascotPosition.label}
              hint={GENERAL_COPY.mascotPosition.hint}
              info={<HintInfo>{GENERAL_COPY.mascotPosition.info}</HintInfo>}
            >
              <Select value={shownPlacement(placement, chatChrome(settings))} onValueChange={(value) => { if (isMascotPlacement(value)) setMascotPlacement(value); }}>
                <SelectTrigger id="fq-mascot-position" aria-label={GENERAL_COPY.mascotPosition.label} className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {placementOptions(chatChrome(settings)).map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Row>
            <MascotScaleRow />
          </>
        )}
        <Row htmlFor="fq-scrim-opacity" target={targetAttribute('formaquestionSettings.general', 'backdrop')} label={GENERAL_COPY.scrimOpacity.label} hint={GENERAL_COPY.scrimOpacity.hint}>
          <ValueSlider
            id="fq-scrim-opacity"
            ariaLabel={GENERAL_COPY.scrimOpacity.label}
            value={settings.scrimOpacity}
            min={SCRIM_OPACITY_MIN}
            max={SCRIM_OPACITY_MAX}
            step={SCRIM_OPACITY_STEP}
            format={(value) => `${value}%`}
            onChange={(scrimOpacity) => onChange({ scrimOpacity })}
            valueClassName="w-14 shrink-0 whitespace-nowrap"
          />
        </Row>
        <CheckRow
          htmlFor="fq-wiki-confirm"
          checked={settings.wikiConfirm}
          onChange={(wikiConfirm) => onChange({ wikiConfirm })}
          {...GENERAL_COPY.wikiConfirm}
        />
      </Section>
      <Section title={t(($) => $.help.settings.general.sections.answer)}>
        <ReasoningRow settings={settings} onChange={onChange} target={answerTarget} />
        <AnswerRevealRow settings={settings} onChange={onChange} />
      </Section>
      <Section title={t(($) => $.help.settings.general.sections.search)}>
        <CheckRow
          htmlFor="fq-keyword"
          target={targetAttribute('formaquestionSettings.general', 'keyword-search')}
          checked={settings.sources.keyword}
          onChange={(keyword) => onChange({ sources: { keyword } })}
          {...GENERAL_COPY.keyword}
        />
        <CheckRow
          htmlFor="fq-ai-picks"
          checked={settings.sources.aiPicks}
          onChange={(aiPicks) => onChange({ sources: { aiPicks } })}
          {...GENERAL_COPY.aiPicks}
        />
        <CheckRow
          htmlFor="fq-semantic"
          checked={semantic.on}
          onChange={semantic.setOn}
          target={targetAttribute('formaquestionSettings.general', 'semantic-search')}
          {...GENERAL_COPY.semantic}
        />
        <SemanticStatus semantic={semantic} />
      </Section>
      <Section title={t(($) => $.help.settings.general.sections.request)}>
        <CheckRow
          htmlFor="fq-sort-questions"
          checked={settings.intentClassifier}
          onChange={(intentClassifier) => onChange({ intentClassifier })}
          {...GENERAL_COPY.sortQuestions}
        />
        <CheckRow
          htmlFor="fq-open-screen"
          checked={settings.openScreen}
          onChange={(openScreen) => onChange({ openScreen })}
          {...GENERAL_COPY.openScreen}
        />
        <CheckRow
          htmlFor="fq-read-world"
          checked={settings.readWorld}
          onChange={(readWorld) => onChange({ readWorld })}
          {...GENERAL_COPY.readWorld}
        />
        <CheckRow
          htmlFor="fq-creation"
          checked={settings.creation}
          onChange={(creation) => onChange({ creation })}
          {...GENERAL_COPY.creation}
        />
        <Row htmlFor="fq-history-length" {...GENERAL_COPY.historyLength}>
          <Input
            id="fq-history-length"
            type="number"
            min={0}
            max={HELP_HISTORY_MAX}
            value={settings.historyLength}
            onChange={(event) => onChange({ historyLength: Math.min(HELP_HISTORY_MAX, Math.max(0, parseInt(event.target.value) || 0)) })}
            className="w-20"
          />
        </Row>
      </Section>
    </div>
  );
}

/**
 * Formaquestion Settings: a dialog the size of Settings, opened from the gear in the Formaquestion header.
 * The help window stays above it. A dirty mascot draft holds the tab and the dialog until it is saved or discarded.
 */
export function FormaquestionSettings({ open, onOpenChange, tab, onTabChange, settings, onChange, semantic, answerTarget }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: FormaquestionSettingsTab;
  onTabChange: (tab: FormaquestionSettingsTab) => void;
  settings: HelpSettings;
  onChange: (change: HelpSettingsChange) => void;
  semantic: SemanticSearch;
  /** The endpoint answers resolve to, which the Reasoning row and the Tools tab read. */
  answerTarget: ReasoningFieldTarget;
}) {
  const { t } = useTranslation('help');
  const mascotDraft = useMascotDraft(settings, onChange);
  const changeTab = (next: FormaquestionSettingsTab) => mascotDraft.guard(() => onTabChange(next));
  const sectionTabs = useSectionTabsRoot();
  // The Mascot tab's off-state link lands on the switch it names, as Take Me There lands on a row.
  const land = useRouteLanding();
  const openGeneralAtMascot = () => mascotDraft.guard(() => {
    onTabChange('general');
    land(routeText('formaquestionSettings.general', 'mascot-switch'));
  });
  // The Mascot tab guards its draft first; the dialog closes so the listing shows.
  const openListing = (id: string) => {
    requestCommunityListing({ id, kind: 'mascot' });
    onOpenChange(false);
  };
  return (
    <>
      {/* A close drops the draft, so an upload a clean draft no longer holds goes with it. */}
      <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : mascotDraft.guard(() => { mascotDraft.cancel(); onOpenChange(false); }))}>
        <DialogContent
          surface="formaquestionSettings"
          aria-describedby={undefined}
          className={SETTINGS_DIALOG_SIZE}
        >
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2"><Settings className="h-4 w-4" /> {t(($) => $.help.settings.title)}</DialogTitle>
          </DialogHeader>
          <Tabs
            {...sectionTabs.rootProps}
            surfaceTabs="formaquestionSettings"
            value={tab}
            onValueChange={(value) => changeTab(value as FormaquestionSettingsTab)}
            className="flex min-h-0 w-full flex-1 flex-col"
          >
            <SectionTabs
              isMobile={sectionTabs.isMobile}
              groups={formaquestionSettingsTabGroups()}
              value={tab}
              label={t(($) => $.help.settings.sectionsLabel)}
              bodyId="formaquestion-settings-sections"
            />
            <TabsContent value="general" className="min-h-0 flex-1 px-2 data-[state=active]:flex flex-col">
              <ScrollArea landingRoom className="min-h-0 flex-1">
                <GeneralTab settings={settings} onChange={onChange} semantic={semantic} answerTarget={answerTarget} />
              </ScrollArea>
            </TabsContent>
            <TabsContent value="endpoint" className="min-h-0 flex-1 px-2 data-[state=active]:flex flex-col">
              <EndpointTab settings={settings} onChange={onChange} />
            </TabsContent>
            <TabsContent value="prompts" className="min-h-0 flex-1 px-2 data-[state=active]:flex flex-col">
              <PromptsTab settings={settings} onChange={onChange} />
            </TabsContent>
            <TabsContent value="tools" className="min-h-0 flex-1 px-2 data-[state=active]:flex flex-col">
              <ToolsTab settings={settings} onChange={onChange} toolsSupported={toolsSupported(answerTarget.reasoning)} />
            </TabsContent>
            <TabsContent value="mascot" className="min-h-0 flex-1 px-2 data-[state=active]:flex flex-col">
              <MascotTab settings={settings} control={mascotDraft} onOpenGeneral={openGeneralAtMascot} onOpenListing={openListing} />
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog {...mascotDraft.leavePrompt} />
    </>
  );
}
