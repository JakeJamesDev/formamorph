import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import { CONTINUE_CHOICE_MODES, MAX_RELEVANT_DIARY_ENTRIES, MIN_NEWEST_DIARY_ENTRIES, type ContinueChoiceMode } from '@/contexts/settingsDefaults';
import { Row, CheckRow, Section, SubGroup, OptionSwitcher, CheckboxOptionGroup, LimitRow, ValueSlider } from '@/components/SettingsRows';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { settingsCopy, settingsOptions, reasoningEffortHelp, reasoningNotes, toolsNotes, type SettingOptionCopy } from '@/components/modals/settingsCopy';
import { rowCopy, optionRowCopy } from '@/components/modals/settingsRowCopy';
import { reasoningLevelOptions, reasoningOffRefused, toolsSupported, type ReasoningSetting } from '@/lib/reasoningEffort';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import type { SettingsMode } from '@/lib/settingsMode';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { ReasoningSwitch } from './ReasoningSwitch';
import { CapabilityRecheck } from './CapabilityRecheck';
import type { OutputSettingsSource } from './settingsSource';

// Narrows each option's `value` to the setting's union, so a drifted option fails to compile.
const THINKING_OPTIONS: readonly SettingOptionCopy<ThinkingMode>[] = settingsOptions().thinking;

/** The Settings Output tab body: what the AI produces each turn, and what it carries forward. */
export function OutputSettingsSection({ source, mode, nativeReasoningRuledOut }: {
  source: OutputSettingsSource;
  mode: SettingsMode;
  /** The record rules native reasoning out, so the row shows why instead of a control. */
  nativeReasoningRuledOut: boolean;
}) {
  const { t } = useTranslation('settings');
  const advanced = mode === 'advanced';
  const {
    choicesEnabled, setChoicesEnabled,
    statUpdatesEnabled, setStatUpdatesEnabled,
    locationChangeEnabled, setLocationChangeEnabled,
    locationAutoApply, setLocationAutoApply,
    entityMovement, setEntityMovement,
    thinkingMode, setThinkingMode,
    limitActiveCharacters, setLimitActiveCharacters,
    activeCharacterLimit, setActiveCharacterLimit,
    reasoningEffort, nativeReasoning, setNativeReasoning, reasoningCapability,
    capabilityModelName, recheckCapability,
    toolsEnabled, setToolsEnabled,
    memoryDigests, setMemoryDigests,
    semanticMemory, setSemanticMemory,
    semanticBandCap, setSemanticBandCap,
    semanticRehydration, setSemanticRehydration,
    timeContext, setTimeContext,
    aiClock, setAiClock,
    fixedTurnHours, setFixedTurnHours,
    semanticLore, setSemanticLore,
    describeCharacters, setDescribeCharacters,
    characterDiaries, setCharacterDiaries,
    limitNewestDiaryEntries, setLimitNewestDiaryEntries,
    newestDiaryEntries, setNewestDiaryEntries,
    relevantDiaryEntries, setRelevantDiaryEntries,
    continueChoiceMode, setContinueChoiceMode,
    concurrentTurnRequests, setConcurrentTurnRequests,
    imageAttachments, setImageAttachments,
    embeddingModel,
  } = source;
  // The Output rows read the ACTIVE endpoint's record.
  const activeReasoningAlwaysOn = reasoningOffRefused(reasoningCapability);
  const activeToolsSupported = toolsSupported(reasoningCapability);
  // Both capability rows carry it in every state: a stale yes sends what the model rejects.
  const capabilityRecheck = <CapabilityRecheck model={capabilityModelName} onRecheck={() => recheckCapability()} />;
  const handleSemanticMemoryToggle = (on: boolean) => {
    setSemanticMemory(on);
    if (on) embeddingModel.start();
    else if (!semanticLore) embeddingModel.dispose(); // model stays while any semantic feature needs it
  };
  const handleSemanticLoreToggle = (on: boolean) => {
    setSemanticLore(on);
    if (on) embeddingModel.start();
    else if (!semanticMemory) embeddingModel.dispose();
  };
  // Why Relevant Entries can add nothing, shown in place of its description.
  const relevantOff = !limitNewestDiaryEntries ? t(($) => $.settings.copy.relevantEntries.needsLimit)
    : !semanticMemory ? t(($) => $.settings.copy.relevantEntries.needsSemanticMemory)
    : null;
  const { downloading: embedDownloading, progress: embedProgress, error: embedError } = embeddingModel;
  // The help window can download the model with both switches off; its own row shows that.
  const showsDownload = semanticMemory || semanticLore;
  // Once the download line has shown, its space stays, so a download that ends never moves the rows below.
  const [downloadLineHeld, setDownloadLineHeld] = useState(false);
  if (showsDownload && (embedDownloading || embedError) && !downloadLineHeld) setDownloadLineHeld(true);

  return (
    <div className="grid gap-6 py-4">
      <Section title={t(($) => $.settings.outputSettingsSection.turnExtrasTitle)} hint={t(($) => $.settings.outputSettingsSection.turnExtrasHint)}>
      {/* Enable/disable the optional per-turn requests. Synced with the System Prompts tab, which
          shows a prompt's editor tab only while it's enabled here. */}
      <Row target={targetAttribute('settings.output', 'choices')} {...rowCopy('systemPrompts')}>
        <CheckboxOptionGroup options={[
          { id: 'choicesEnabled', label: t(($) => $.settings.outputSettingsSection.choices), checked: choicesEnabled, onChange: setChoicesEnabled },
          { id: 'statUpdatesEnabled', label: t(($) => $.settings.outputSettingsSection.statUpdates), checked: statUpdatesEnabled, onChange: setStatUpdatesEnabled },
          { id: 'locationChangeEnabled', label: t(($) => $.settings.outputSettingsSection.locationChange), checked: locationChangeEnabled, onChange: setLocationChangeEnabled },
        ]} />
      </Row>
      {/* Auto-apply detected location changes — its own row, only shown while Location Change is on. */}
      {locationChangeEnabled && (
        <SubGroup>
        <CheckRow
          htmlFor="locationAutoApply"
          checked={locationAutoApply}
          onChange={setLocationAutoApply}
          {...rowCopy('moveAutomatically')}
        />
        <CheckRow
          htmlFor="entityMovement"
          checked={entityMovement}
          onChange={setEntityMovement}
          {...rowCopy('entityMovement')}
        />
        </SubGroup>
      )}
      </Section>

      <Section title={t(($) => $.settings.outputSettingsSection.reasoningTitle)}>
      <Row
        top
        target={targetAttribute('settings.output', 'thinking-mode')}
        {...optionRowCopy('thinking', THINKING_OPTIONS.find((o) => o.value === thinkingMode))}
      >
        <div>
          <OptionSwitcher value={thinkingMode} onChange={(v) => setThinkingMode(v as ThinkingMode)} options={THINKING_OPTIONS} />
          {/* Stacked like Paragraph Limit so switching thinking modes doesn't reflow the layout. */}
          <div className="grid mt-2">
            {THINKING_OPTIONS.map((o) => (
              <p
                key={o.value}
                className={`col-start-1 row-start-1 text-helper text-muted-foreground${o.value === thinkingMode ? '' : ' invisible'}`}
              >
                {o.help}
              </p>
            ))}
          </div>
        </div>
      </Row>
      {/* Staged only: cap how many characters the director stages per turn (each is its own pass). Off =
          unbounded. Feeds both the hard cap and the <ACTIVE CHARACTER GUIDANCE> chip in the director prompt. */}
      {advanced && thinkingMode === 'staged' && (
        <SubGroup>
        <LimitRow
          id="limitActiveCharacters"
          limited={limitActiveCharacters}
          onLimitedChange={setLimitActiveCharacters}
          value={activeCharacterLimit}
          onValueChange={setActiveCharacterLimit}
          min={1}
          {...rowCopy('limitActiveCharacters')}
        />
        </SubGroup>
      )}
      {/* The endpoint-wide effort every prompt set to Global follows, in every Thinking mode. The levels
          are whichever the active endpoint accepts (detected on connect). */}
      {advanced && nativeReasoningRuledOut && (
        <SubGroup>
        <Row muted label={settingsCopy().nativeReasoning.label}>
          <div className="pt-2">
            <Hint>{reasoningNotes().never}</Hint>
            {capabilityRecheck}
          </div>
        </Row>
        </SubGroup>
      )}
      {advanced && !nativeReasoningRuledOut && (
        <SubGroup>
        <Row top htmlFor="nativeReasoning" {...optionRowCopy('nativeReasoning')}>
          {/* Stacks the selected level's help under the control, so the label pins to the first line. */}
          <div data-row-stacked>
            <ReasoningSwitch
              id="nativeReasoning"
              enabled={nativeReasoning.enabled}
              onEnabledChange={(enabled) => setNativeReasoning({ ...nativeReasoning, enabled })}
              lockedOn={activeReasoningAlwaysOn}
              strength={{
                kind: 'level',
                value: nativeReasoning.level,
                options: reasoningLevelOptions(reasoningCapability, nativeReasoning.level),
                onChange: (level: ReasoningSetting['level']) => setNativeReasoning({ ...nativeReasoning, level }),
              }}
            />
            <Hint className="mt-2">
              {activeReasoningAlwaysOn ? reasoningNotes().always : reasoningEffortHelp()[reasoningEffort]}
            </Hint>
            {capabilityRecheck}
          </div>
        </Row>
        </SubGroup>
      )}
      </Section>

      {/* Reads the active endpoint's record, like the Native Reasoning row; the wire gate checks each
          prompt's own target. */}
      {advanced && (
      <Section title={t(($) => $.settings.outputSettingsSection.toolsTitle)} hint={t(($) => $.settings.outputSettingsSection.toolsHint)}>
      {activeToolsSupported ? (
        <CheckRow
          htmlFor="toolsEnabled"
          checked={toolsEnabled}
          onChange={setToolsEnabled}
          below={capabilityRecheck}
          {...rowCopy('tools')}
        />
      ) : (
        <Row muted label={settingsCopy().tools.label} experimental={settingsCopy().tools.experimental}>
          <div className="pt-2">
            <Hint>{toolsNotes().unsupported}</Hint>
            {capabilityRecheck}
          </div>
        </Row>
      )}
      </Section>
      )}

      {advanced && (<>
      <Section title={t(($) => $.settings.outputSettingsSection.memoryTitle)} hint={t(($) => $.settings.outputSettingsSection.memoryHint)}>
      <CheckRow
        htmlFor="memoryDigests"
        checked={memoryDigests}
        onChange={setMemoryDigests}
        {...rowCopy('memorySummaries')}
      />
      {memoryDigests && (
        <SubGroup>
        <CheckRow
          htmlFor="semanticMemory"
          checked={semanticMemory}
          onChange={handleSemanticMemoryToggle}
          {...rowCopy('semanticMemory')}
        />
        {semanticMemory && (
          <SubGroup>
          {/* A stored 0 is no cap, so turning it back on starts from the default. */}
          <LimitRow
            id="memoryCap"
            limited={semanticBandCap > 0}
            onLimitedChange={(limited) => setSemanticBandCap(limited ? 12 : 0)}
            value={semanticBandCap > 0 ? semanticBandCap : 12}
            onValueChange={setSemanticBandCap}
            min={3}
            {...rowCopy('memoryCap')}
          />
          <CheckRow
            htmlFor="semanticRehydration"
            checked={semanticRehydration}
            onChange={setSemanticRehydration}
            {...rowCopy('sceneRecall')}
          />
          </SubGroup>
        )}
        </SubGroup>
      )}
      </Section>

      {/* The story's clock. It runs without memories too (the Log, stat regeneration), so only Time in
          Memory is gated on Memory Summaries. */}
      <Section title={t(($) => $.settings.outputSettingsSection.timeTitle)} hint={t(($) => $.settings.outputSettingsSection.timeHint)}>
      {memoryDigests && (
      <CheckRow
        htmlFor="timeContext"
        checked={timeContext}
        onChange={setTimeContext}
        {...rowCopy('timeInMemory')}
      />
      )}
      <CheckRow
        htmlFor="aiClock"
        checked={aiClock}
        onChange={setAiClock}
        {...rowCopy('measuredClock')}
      />
      {!aiClock && <TimePerTurnRow hours={fixedTurnHours} onChange={setFixedTurnHours} />}
      </Section>

      {/* Semantic Lore acts on the dictionary. It shares Semantic Memory's on-device model. The model's
          download line sits below both checkboxes, so it never moves the one just clicked. */}
      <Section title={t(($) => $.settings.outputSettingsSection.loreTitle)} hint={t(($) => $.settings.outputSettingsSection.loreHint)}>
      <CheckRow
        htmlFor="semanticLore"
        checked={semanticLore}
        onChange={handleSemanticLoreToggle}
        {...rowCopy('semanticLore')}
      />
      {showsDownload && downloadLineHeld && (
        <Row>
          <div data-testid="model-download-line" className="flex min-h-9 items-center gap-2">
            {embedDownloading && (
              <>
              <Progress
                className="h-2 flex-1"
                value={embedProgress && embedProgress.total > 0 ? (embedProgress.loaded / embedProgress.total) * 100 : 0}
              />
              <Meta className="whitespace-nowrap">
                {embedProgress && embedProgress.total > 0
                  ? t(($) => $.settings.outputSettingsSection.downloadProgress, {
                    loaded: Math.round(embedProgress.loaded / 1048576),
                    total: Math.round(embedProgress.total / 1048576),
                  })
                  : t(($) => $.settings.outputSettingsSection.preparing)}
              </Meta>
              </>
            )}
            {embedError && !embedDownloading && (
              <>
              <FieldError as="span">{t(($) => $.settings.outputSettingsSection.downloadFailed, { error: embedError })}</FieldError>
              <Button variant="outline" size="sm" onClick={embeddingModel.start}>{t(($) => $.settings.outputSettingsSection.retry)}</Button>
              </>
            )}
          </div>
        </Row>
      )}
      </Section>

      {/* The cast's settings, kept apart from Memory. */}
      <Section title={t(($) => $.settings.outputSettingsSection.charactersTitle)}>
      {/* Descriptions work from the narration alone, so unlike diaries this is offered in every mode. */}
      <CheckRow
        htmlFor="describeCharacters"
        checked={describeCharacters}
        onChange={setDescribeCharacters}
        {...rowCopy('describeNewCharacters')}
      />
      {/* Diaries are only read by the staged character pass, so the option only appears in that mode. */}
      {thinkingMode === 'staged' && (
        <>
        <CheckRow
          htmlFor="characterDiaries"
          checked={characterDiaries}
          onChange={setCharacterDiaries}
          {...rowCopy('characterDiaries')}
        />
        {characterDiaries && (
          <SubGroup>
          <LimitRow
            id="limitNewestDiaryEntries"
            limited={limitNewestDiaryEntries}
            onLimitedChange={setLimitNewestDiaryEntries}
            value={newestDiaryEntries}
            onValueChange={setNewestDiaryEntries}
            min={MIN_NEWEST_DIARY_ENTRIES}
            {...rowCopy('newestEntries')}
          />
          <Row htmlFor="relevantDiaryEntries" {...rowCopy('relevantEntries')} {...(relevantOff ? { hint: relevantOff, muted: true } : {})}>
            <ValueSlider
              id="relevantDiaryEntries"
              ariaLabel={rowCopy('relevantEntries').label}
              value={relevantDiaryEntries}
              min={0}
              max={MAX_RELEVANT_DIARY_ENTRIES}
              step={1}
              onChange={setRelevantDiaryEntries}
              format={String}
              disabled={!!relevantOff}
            />
          </Row>
          </SubGroup>
        )}
        </>
      )}
      </Section>
      </>)}

      <Section title={t(($) => $.settings.outputSettingsSection.choicesTitle)}>
      <Row {...rowCopy('continueTheStory')}>
        <OptionSwitcher
          value={continueChoiceMode}
          onChange={(v) => setContinueChoiceMode(v as ContinueChoiceMode)}
          options={CONTINUE_CHOICE_MODES}
        />
      </Row>
      </Section>

      <Section title={t(($) => $.settings.outputSettingsSection.attachmentsTitle)}>
      <CheckRow
        htmlFor="imageAttachments"
        checked={imageAttachments}
        onChange={setImageAttachments}
        {...rowCopy('imageAttachments')}
      />
      </Section>

      {advanced && (
      <Section title={t(($) => $.settings.outputSettingsSection.performanceTitle)}>
      <CheckRow
        htmlFor="concurrentTurnRequests"
        checked={concurrentTurnRequests}
        onChange={setConcurrentTurnRequests}
        {...rowCopy('concurrentRequests')}
      />
      </Section>
      )}
    </div>
  );
}

/** A unit's name in the form the typed amount takes. */
function turnTimeUnitLabel(unit: TurnTimeUnit, count: number): string {
  switch (unit) {
    case 'minutes': return i18n.t(($) => $.settings.outputSettingsSection.minutes, { count });
    case 'hours': return i18n.t(($) => $.settings.outputSettingsSection.hours, { count });
    case 'days': return i18n.t(($) => $.settings.outputSettingsSection.days, { count });
    case 'weeks': return i18n.t(($) => $.settings.outputSettingsSection.weeks, { count });
  }
}

/** The story time a turn costs while Measured Clock is off: an amount and a unit. */
function TimePerTurnRow({ hours, onChange }: { hours: number; onChange: (hours: number) => void }) {
  const { t } = useTranslation('settings');
  const [draft, setDraft] = useState(() => ({ hours, ...splitTurnHours(hours) }));
  // A change from elsewhere (another tab, a reset) replaces the draft; the row's own commits match it already.
  if (draft.hours !== hours) setDraft({ hours, ...splitTurnHours(hours) });
  const valid = joinTurnHours(draft.amount, draft.unit) !== null;

  const edit = (patch: Partial<Pick<typeof draft, 'amount' | 'unit'>>) => {
    const merged = { ...draft, ...patch };
    const value = joinTurnHours(merged.amount, merged.unit);
    setDraft({ ...merged, hours: value ?? draft.hours });
    if (value !== null) onChange(value);
  };

  return (
    <Row htmlFor="timePerTurn" {...rowCopy('timePerTurn')}>
      <div className="flex items-center gap-3">
        <Input
          id="timePerTurn"
          type="number"
          min={0}
          // eslint-disable-next-line i18next/no-literal-string -- the input step keyword
          step="any"
          className={`w-20 ${valid ? '' : 'border-destructive'}`}
          value={draft.amount}
          aria-invalid={!valid}
          onChange={(e) => edit({ amount: e.target.value })}
        />
        <Select value={draft.unit} onValueChange={(v) => edit({ unit: v as TurnTimeUnit })}>
          <SelectTrigger className="w-32" aria-label={t(($) => $.settings.outputSettingsSection.timeUnit)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TURN_TIME_UNITS.map((unit) => (
              <SelectItem key={unit} value={unit}>{turnTimeUnitLabel(unit, Number(draft.amount))}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Row>
  );
}
