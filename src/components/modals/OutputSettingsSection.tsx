import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import {
  CONTINUE_CHOICE_MODES, MAX_DIARY_OLDER_ENTRIES, MIN_DIARY_OLDER_ENTRIES, clampDiaryOlderEntries, type ContinueChoiceMode,
} from '@/contexts/settingsDefaults';
import { Row, CheckRow, Section, SubGroup, OptionSwitcher, CheckboxOptionGroup } from '@/components/SettingsRows';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { settingsCopy, settingsOptions, reasoningEffortHelp, reasoningNotes, toolsNotes, type SettingOptionCopy } from '@/components/modals/settingsCopy';
import { rowCopy, optionRowCopy } from '@/components/modals/settingsRowCopy';
import { reasoningLevelOptions, reasoningOffRefused, toolsSupported, type ReasoningSetting } from '@/lib/reasoningEffort';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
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
    semanticDiaries, setSemanticDiaries,
    diaryOlderEntries, setDiaryOlderEntries,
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
  const { loading: embedLoading, progress: embedProgress, error: embedError } = embeddingModel;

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
        <Row {...rowCopy('limitActiveCharacters')}>
          <div className="flex items-center gap-3">
            <Checkbox
              checked={limitActiveCharacters}
              onCheckedChange={(v) => setLimitActiveCharacters(v === true)}
            />
            <Input
              type="number"
              min={1}
              value={activeCharacterLimit}
              disabled={!limitActiveCharacters}
              onChange={(e) => setActiveCharacterLimit(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-20"
            />
          </div>
        </Row>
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
          {/* Always-on top-K cap: derived checkbox (cap > 0), enabling seeds a sensible default. */}
          <Row {...rowCopy('memoryCap')}>
            <div className="flex items-center gap-3">
              <Checkbox
                checked={semanticBandCap > 0}
                onCheckedChange={(v) => setSemanticBandCap(v === true ? 12 : 0)}
              />
              <Input
                type="number"
                min={3}
                value={semanticBandCap > 0 ? semanticBandCap : 12}
                disabled={semanticBandCap === 0}
                onChange={(e) => setSemanticBandCap(Math.max(3, parseInt(e.target.value) || 3))}
                className="w-20"
              />
            </div>
          </Row>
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
      {embedLoading && (
        <Row>
          <div className="flex items-center gap-2">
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
          </div>
        </Row>
      )}
      {embedError && !embedLoading && (semanticMemory || semanticLore) && (
        <Row>
          <div className="flex items-center gap-2">
            <FieldError as="span">{t(($) => $.settings.outputSettingsSection.downloadFailed, { error: embedError })}</FieldError>
            <Button variant="outline" size="sm" onClick={embeddingModel.start}>{t(($) => $.settings.outputSettingsSection.retry)}</Button>
          </div>
        </Row>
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

      {/* Semantic Lore acts on the dictionary. It shares Semantic Memory's on-device model, whose
          download progress shows under Memory. */}
      <Section title={t(($) => $.settings.outputSettingsSection.loreTitle)} hint={t(($) => $.settings.outputSettingsSection.loreHint)}>
      <CheckRow
        htmlFor="semanticLore"
        checked={semanticLore}
        onChange={handleSemanticLoreToggle}
        {...rowCopy('semanticLore')}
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
          onChange={setCharacterDiaries}
          {...rowCopy('characterDiaries')}
        />
        {characterDiaries && semanticMemory && (
          <SubGroup>
          <CheckRow
            htmlFor="semanticDiaries"
            checked={semanticDiaries}
            onChange={setSemanticDiaries}
            {...rowCopy('diaryRecall')}
          />
          {semanticDiaries && <OlderEntriesRow count={diaryOlderEntries} onChange={setDiaryOlderEntries} />}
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

/** How many older diary entries Diary Recall adds. A blank field keeps the last count until a number is typed. */
function OlderEntriesRow({ count, onChange }: { count: number; onChange: (count: number) => void }) {
  const [blank, setBlank] = useState(false);
  return (
    <Row htmlFor="diaryOlderEntries" {...rowCopy('olderEntries')}>
      <Input
        id="diaryOlderEntries"
        type="number"
        min={MIN_DIARY_OLDER_ENTRIES}
        max={MAX_DIARY_OLDER_ENTRIES}
        value={blank ? '' : count}
        onChange={(e) => {
          const typed = parseInt(e.target.value);
          setBlank(Number.isNaN(typed));
          if (!Number.isNaN(typed)) onChange(clampDiaryOlderEntries(typed));
        }}
        onBlur={() => setBlank(false)}
        className="w-20"
      />
    </Row>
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
