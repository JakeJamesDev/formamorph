import { useRef, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import { CONTINUE_CHOICE_MODES, MIN_DIARY_ENTRY_LIMIT, MIN_MEMORY_LIMIT, type ContinueChoiceMode } from '@/contexts/settingsDefaults';
import { Row, CheckRow, Section, SubGroup, OptionSwitcher, CheckboxOptionGroup, LimitRow } from '@/components/SettingsRows';
import { Hint } from '@/components/ui/typography';
import { settingsCopy, settingsOptions, reasoningEffortHelp, reasoningNotes, toolsNotes, type SettingOptionCopy } from '@/components/modals/settingsCopy';
import { rowCopy, optionRowCopy } from '@/components/modals/settingsRowCopy';
import { reasoningLevelOptions, reasoningOffRefused, toolsSupported, type ReasoningSetting } from '@/lib/reasoningEffort';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import type { SettingsMode } from '@/lib/settingsMode';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { ReasoningSwitch } from './ReasoningSwitch';
import { CapabilityRecheck } from './CapabilityRecheck';
import { addsEmbeddingModelNeed, embeddingModelNeeds, needsEmbeddingModel, rowsNeedingModel, type EmbeddingModelSettings } from '@/lib/embeddingModelNeeds';
import type { EmbeddingModelRow } from '@/lib/embeddingModelState';
import { highestRelevant } from '@/lib/entrySplit';
import { ModelHint } from './ModelHint';
import { PrioritySlider } from './PrioritySlider';
import type { OutputSettingsSource } from './settingsSource';

// Narrows each option's `value` to the setting's union, so a drifted option fails to compile.
const THINKING_OPTIONS: readonly SettingOptionCopy<ThinkingMode>[] = settingsOptions().thinking;

/** The settings that give the model a use by going on, and the limits that do it by their number. */
type ModelSwitch = { [K in keyof EmbeddingModelSettings]: EmbeddingModelSettings[K] extends boolean ? K : never }[keyof EmbeddingModelSettings];
type ModelLimit = 'memoryLimit' | 'diaryEntryLimit';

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
    limitMemories, setLimitMemories,
    memoryLimit, setMemoryLimit,
    memoryPriority, setMemoryPriority,
    sceneRecall, setSceneRecall,
    timeContext, setTimeContext,
    aiClock, setAiClock,
    fixedTurnHours, setFixedTurnHours,
    semanticLore, setSemanticLore,
    describeCharacters, setDescribeCharacters,
    characterDiaries, setCharacterDiaries,
    limitDiaryEntries, setLimitDiaryEntries,
    diaryEntryLimit, setDiaryEntryLimit,
    diaryPriority, setDiaryPriority,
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
  // Lets go of the model when its last use ends. A parent going off also ends the use of the rows it feeds.
  const endModelUse = (before: EmbeddingModelSettings, after: EmbeddingModelSettings) => {
    const needs = embeddingModelNeeds(after);
    const needing = rowsNeedingModel(needs);
    for (const row of Object.keys(needing) as EmbeddingModelRow[]) if (!needing[row]) embeddingModel.leave(row);
    if (needsEmbeddingModel(embeddingModelNeeds(before)) && !needsEmbeddingModel(needs)) embeddingModel.dispose();
  };
  const addsModelUse = (change: Partial<EmbeddingModelSettings>) =>
    addsEmbeddingModelNeed(embeddingModelNeeds(source), embeddingModelNeeds({ ...source, ...change }));
  // Loads the model when a change in this row gives it a use, and lets go of it when the last use ends.
  const changeModelUse = (row: EmbeddingModelRow, change: Partial<EmbeddingModelSettings>) => {
    if (addsModelUse(change)) embeddingModel.start(row);
    else endModelUse(source, { ...source, ...change });
  };
  const modelToggle = (row: EmbeddingModelRow, key: ModelSwitch, store: (on: boolean) => void) => (on: boolean) => {
    store(on);
    changeModelUse(row, { [key]: on });
  };
  // A number on the way to a longer one can end the model's use for a moment, so only leaving the field lets go of
  // it. This holds the settings to compare with then: the last typed ones that started the model, or the ones before.
  const settingsBeforeLimit = useRef<EmbeddingModelSettings | null>(null);
  const modelLimit = (row: EmbeddingModelRow, key: ModelLimit, store: (limit: number) => void) => ({
    onValueChange: (limit: number) => {
      store(limit);
      if (addsModelUse({ [key]: limit })) {
        embeddingModel.start(row);
        settingsBeforeLimit.current = { ...source, [key]: limit };
      }
      settingsBeforeLimit.current ??= source;
    },
    onValueCommit: () => {
      if (settingsBeforeLimit.current) endModelUse(settingsBeforeLimit.current, source);
      settingsBeforeLimit.current = null;
    },
  });
  const changeThinkingMode = (next: ThinkingMode) => {
    setThinkingMode(next);
    // This row has no line for a download, so the row that gets its use back shows it.
    changeModelUse('diaryPriority', { thinkingMode: next });
  };
  // A release away from Newest starts the download again after a failure, also where the use is not new.
  const releasePriority = (key: 'memoryPriority' | 'diaryPriority', store: (share: number) => void) => (share: number) => {
    store(share);
    if (embeddingModelNeeds({ ...source, [key]: share })[key]) embeddingModel.start(key);
    else endModelUse(source, { ...source, [key]: share });
  };
  const modelRow = (row: EmbeddingModelRow, options?: Pick<ComponentProps<typeof ModelHint>, 'showsSize' | 'reason' | 'reasons'>) => ({
    ...rowCopy(row),
    hint: <ModelHint row={row} model={embeddingModel} description={settingsCopy()[row].description} {...options} />,
  });
  const limitNeedsSummaries = t(($) => $.settings.copy.limitMemories.needsMemorySummaries);
  const sceneNeedsSummaries = t(($) => $.settings.copy.sceneRecall.needsMemorySummaries);
  // Why Memory Priority has no effect, shown in place of its description.
  const memoryPriorityReasons = {
    summaries: t(($) => $.settings.copy.memoryPriority.needsMemorySummaries),
    tooLow: t(($) => $.settings.copy.memoryPriority.limitTooLow),
  };
  const memoryPriorityOff = !memoryDigests ? memoryPriorityReasons.summaries
    : limitMemories && highestRelevant('memories', memoryLimit) === 0 ? memoryPriorityReasons.tooLow : null;
  const diaryLimitNeedsDiaries = t(($) => $.settings.copy.limitDiaryEntries.needsCharacterDiaries);
  // Why Diary Priority has no effect, shown in place of its description.
  const diaryPriorityReasons = {
    diaries: t(($) => $.settings.copy.diaryPriority.needsCharacterDiaries),
    limit: t(($) => $.settings.copy.diaryPriority.needsLimit),
    tooLow: t(($) => $.settings.copy.diaryPriority.limitTooLow),
  };
  const diaryPriorityOff = !characterDiaries ? diaryPriorityReasons.diaries
    : !limitDiaryEntries ? diaryPriorityReasons.limit
      : highestRelevant('diaryEntries', diaryEntryLimit) === 0 ? diaryPriorityReasons.tooLow : null;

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
          <OptionSwitcher value={thinkingMode} onChange={(v) => changeThinkingMode(v as ThinkingMode)} options={THINKING_OPTIONS} />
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
        onChange={modelToggle('memorySummaries', 'memoryDigests', setMemoryDigests)}
        {...modelRow('memorySummaries', { showsSize: false })}
      />
      <SubGroup>
      <LimitRow
        id="limitMemories"
        limited={limitMemories}
        onLimitedChange={modelToggle('limitMemories', 'limitMemories', setLimitMemories)}
        value={memoryLimit}
        {...modelLimit('limitMemories', 'memoryLimit', setMemoryLimit)}
        min={MIN_MEMORY_LIMIT}
        disabled={!memoryDigests}
        {...modelRow('limitMemories', {
          showsSize: false, reason: memoryDigests ? null : limitNeedsSummaries, reasons: [limitNeedsSummaries],
        })}
      />
      <Row muted={!!memoryPriorityOff} {...modelRow('memoryPriority', { reason: memoryPriorityOff, reasons: Object.values(memoryPriorityReasons) })}>
        <PrioritySlider
          kind="memories"
          label={settingsCopy().memoryPriority.label}
          limit={limitMemories ? memoryLimit : null}
          share={memoryPriority}
          onRelease={releasePriority('memoryPriority', setMemoryPriority)}
          disabled={!!memoryPriorityOff}
        />
      </Row>
      </SubGroup>
      <CheckRow
        htmlFor="sceneRecall"
        checked={sceneRecall}
        onChange={modelToggle('sceneRecall', 'sceneRecall', setSceneRecall)}
        disabled={!memoryDigests}
        {...modelRow('sceneRecall', { reason: memoryDigests ? null : sceneNeedsSummaries, reasons: [sceneNeedsSummaries] })}
      />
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

      {/* Semantic Lore acts on the dictionary. It shares the on-device model of Memory Priority and Scene Recall. */}
      <Section title={t(($) => $.settings.outputSettingsSection.loreTitle)} hint={t(($) => $.settings.outputSettingsSection.loreHint)}>
      <CheckRow
        htmlFor="semanticLore"
        checked={semanticLore}
        onChange={modelToggle('semanticLore', 'semanticLore', setSemanticLore)}
        {...modelRow('semanticLore')}
      />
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
          onChange={modelToggle('characterDiaries', 'characterDiaries', setCharacterDiaries)}
          {...modelRow('characterDiaries', { showsSize: false })}
        />
        <SubGroup>
        <LimitRow
          id="limitDiaryEntries"
          limited={limitDiaryEntries}
          onLimitedChange={modelToggle('limitDiaryEntries', 'limitDiaryEntries', setLimitDiaryEntries)}
          value={diaryEntryLimit}
          {...modelLimit('limitDiaryEntries', 'diaryEntryLimit', setDiaryEntryLimit)}
          min={MIN_DIARY_ENTRY_LIMIT}
          disabled={!characterDiaries}
          {...modelRow('limitDiaryEntries', {
            showsSize: false, reason: characterDiaries ? null : diaryLimitNeedsDiaries, reasons: [diaryLimitNeedsDiaries],
          })}
        />
        <Row muted={!!diaryPriorityOff} {...modelRow('diaryPriority', { reason: diaryPriorityOff, reasons: Object.values(diaryPriorityReasons) })}>
          <PrioritySlider
            kind="diaryEntries"
            label={settingsCopy().diaryPriority.label}
            limit={limitDiaryEntries ? diaryEntryLimit : null}
            share={diaryPriority}
            onRelease={releasePriority('diaryPriority', setDiaryPriority)}
            disabled={!!diaryPriorityOff}
          />
        </Row>
        </SubGroup>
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
