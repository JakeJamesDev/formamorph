import { randomUUID } from "@/lib/uuid";
import { useState, useMemo, useCallback, useEffect, useRef, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { useAuthoredWorldOptional, useDerivedWorldOptional, useGameDataActionsOptional } from "@/contexts/authoredWorldStore";
import { useStatEditorWorld } from "@/lib/useStatEditorWorld";
import { useEditingDraft } from "@/lib/useEditingDraft";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hint } from "@/components/ui/typography";
import { Checkbox } from "@/components/ui/checkbox";
import { PanelTabContent, PanelTabs } from "@/components/ui/panel-tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HelpButton } from "@/components/HelpButton";
import { InfoLabel } from '@/components/editor/InfoLabel';
import { statCodeName } from "@/lib/statCodeNames";
import { followRename } from "@/lib/statDescriptors";
import { useRenameField } from "@/lib/useCodeRename";
import { ScriptsSection } from "./ScriptsSection";
import { useScriptBoxContext } from "./useScriptBoxContext";
import { newScript, noFocus, scriptRow } from "@/lib/scriptRows";
import { statPanelHome, type ScriptBoxWorld } from "@/lib/scriptBoxHome";
import { MultiSelect } from "@/components/ui/multi-select";
import { PlaceholderNameField } from "@/components/prompt/PlaceholderField";
import type { MorphOwner } from "@/lib/useRowModels";
import { useSliderPicker } from "@/lib/useSliderPicker";
import { clamp } from "@/lib/utils";
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { useEditorMode } from '@/lib/editorMode';
import { StatDescriptorsSection, type DescriptorFieldValue } from './StatDescriptorsSection';
import { statPanelTabsFor, statTabForField, type StatPanelTab } from '@/views/statPanelTabs';
import { registerScriptInsert, reportScriptInsert } from "@/lib/formaquestion/scriptInsert";
import { labelPlaceholders } from "@/lib/placementLetters";
import { targetAttribute } from "@/lib/surface/surfaceTargets";
import { useLanding } from "@/lib/surface/useLanding";
import { useCodeUseReveal } from "@/lib/codeUseReveal";
import type { ColorBinding, FocusFieldHint, MorphBinding, RegenUnit, ScriptTiming, Stat, StatDescriptor, StatLinkFields, StatType, ThresholdUnit } from "@/types";
import { REGEN_UNIT_LABELS, REGEN_UNITS, regenPer, regenPerHour, regenUnitOf } from "@/lib/regenUnits";
import { FieldReset, LabelRow } from '@/components/editor/BlueprintReset';
import { WorldInput } from '@/components/editor/WorldField';
import { SliderNumberRow } from '@/components/editor/SliderNumberRow';
import { ColorRowsField } from '@/components/editor/ColorRowsField';
import { fieldFrame } from '@/lib/historyField';
import { Button } from '@/components/ui/button';
import { AppearancePreviewDialog } from '@/components/editor/AppearancePreviewDialog';
import { DetailFooterLead } from '@/components/ui/detail-footer';
import { statLookRows, statRowsFromLook } from '@/lib/appearancePreview';
import { StatEnabledField } from '@/components/editor/HostGateField';
import type { StatHolder } from '@/lib/inPlayGates';

/** The ⓘ body beside Sliders. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const statSlidersInfo = (): string => i18n.t(($) => $.editor.statManager.slidersInfo);

/** The ⓘ body beside Colors. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const statColorsInfo = (): string => i18n.t(($) => $.editor.statManager.colorsInfo);

/** The ⓘ body beside Availability. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const availabilityInfo = (): string => i18n.t(($) => $.editor.statManager.availabilityInfo);

/** What the stat editor reads and writes besides the world: the stats beside the open one, and its write. */
export interface StatEditorStore {
  stats: Stat[];
  updateStat: (stat: Stat) => void;
  /** The id of the entity that owns these stats: `owner` in their code. */
  ownerId: string;
  /** The owner whose model the Sliders picker lists. Absent = the world's player models. */
  morphOwner?: MorphOwner;
  /** What the script boxes read with no world loaded, as in the library: the entity and its links' stats. */
  offWorld?: ScriptBoxWorld;
}

/** A link's edit of the stat it brings: which fields it overrides, which of those the Blueprint changed since,
 *  and the field Reset. The name stays the Blueprint's. `header` sits above the fields. */
export interface StatLinkEdit {
  linkId: string;
  /** The stat the link brings, whose id its scripts run under. */
  originalId: string;
  overridden: readonly (keyof StatLinkFields)[];
  stale: readonly (keyof StatLinkFields)[];
  reset: (field: keyof StatLinkFields) => void;
  header: ReactNode;
}

/** The stat being edited — a loose, partial Stat while fields are filled in. */
type EditingStat = Partial<Stat>;

/** Draft shape for an incoming stat: default a blank type so the editor controls stay bound. */
const normalizeStat = (stat: EditingStat): EditingStat => ({
  ...(stat ?? {}),
  type: stat?.type || "number",
});

/** A stat field's frame. */
const statFrame = (field: keyof Stat) => fieldFrame(field);

const NO_BINDINGS: readonly MorphBinding[] = [];
const NO_COLOR_BINDINGS: readonly ColorBinding[] = [];

/** `binding` with Change By `by`; the default of 1, or none, is stored as absent. */
const withChangeBy = ({ name }: MorphBinding, by: number | undefined): MorphBinding =>
  (by === undefined || by === 1 ? { name } : { name, by });

/**
 * Right-panel editor for one stat: its fields split across Details, Descriptors and Code.
 *
 * The panel remounts per stat, so the chosen tab is the editor's to hold and arrives as a prop. Simple mode
 * leaves Details alone, and a single tab is no choice, so the strip goes away and that body renders bare.
 *
 * `focusField` is the search target the find bar just navigated to. A hit on a tab that isn't showing has no
 * field to mark, so the panel opens the owning tab; the same hint the entity and location panels take.
 */
const StatManager = ({ stat, tab, onTabChange, focusField, store, link }: {
  stat: Stat;
  tab: StatPanelTab;
  onTabChange: (tab: StatPanelTab) => void;
  focusField?: FocusFieldHint | null;
  /** The stats this one sits among and where its writes go: an entity's own. Absent = the world's. */
  store?: StatEditorStore;
  /** Edits the stat as an entity's link reads it: writes go to the link's overrides. */
  link?: StatLinkEdit;
}) => {
  const { t } = useTranslation('editor');
  const { placeholders, placeholderOwners, placementLetters } = useStatEditorWorld();
  // A store carries an owner's own stats; only a world stat reads the world, which an owned stat's editor may not have.
  const actions = useGameDataActionsOptional();
  const worldStats = useAuthoredWorldOptional('stats');
  const playStats = useDerivedWorldOptional('playStats');
  if (!store && !actions) throw new Error('StatManager needs a store or a world');
  // A global stat's code reads the global stats; a Blueprint's own code reads the world list it sits in.
  const stats = store?.stats ?? (playStats!.some((s) => s.id === stat.id) ? playStats! : worldStats!);
  const updateStat = store?.updateStat ?? actions!.updateStat;
  const [newDescriptor, setNewDescriptor] = useState<{ threshold: number | string; description: string }>({
    threshold: "",
    description: "",
  });
  const writeStat = useCallback((next: EditingStat) => updateStat(next as Stat), [updateStat]);
  const { draft: editingStat, apply } = useEditingDraft<EditingStat>(stat, writeStat, normalizeStat);

  const bindings = editingStat.morphBindings ?? NO_BINDINGS;
  const colorBindings = editingStat.colorBindings ?? NO_COLOR_BINDINGS;
  // The model the bindings play on is read only while the stat has any, or once Colors opens to seed a row.
  const [colorsOpened, setColorsOpened] = useState(false);
  useEffect(() => { setColorsOpened(false); }, [stat.id]);
  const sliders = useSliderPicker(store?.morphOwner, bindings.length > 0 || colorBindings.length > 0 || colorsOpened);
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => { setPreviewOpen(false); }, [stat.id]);
  // The Preview opens the first Avatar the row plays on.
  const previewAvatar = sliders.avatars[0];
  const statRange = { min: editingStat.min ?? 0, max: editingStat.max ?? 100 };
  // Play never moves the Avatar for a stat with no span, so the Preview has no look to show.
  const flatRange = statRange.max <= statRange.min;
  const previewHint = sliders.noModelHint ?? sliders.noAvatarHint ?? (flatRange ? t(($) => $.editor.statManager.flatRangePreviewHint) : undefined);
  // A picked slider keeps its Change By; a new one starts at the default.
  const pickSliders = (names: string[]) =>
    handleChange("morphBindings", names.map((name) => bindings.find((b) => b.name === name) ?? { name }));
  const setChangeBy = (name: string, by: number | undefined) =>
    handleChange("morphBindings", bindings.map((b) => (b.name === name ? withChangeBy(b, by) : b)));

  // Code reaches a stat by its code name, so the rename offer compares the two names the way code reads them.
  const nameRename = useRenameField({
    root: 'stats',
    value: editingStat.name ?? '',
    siblings: stats,
    ownId: stat.id,
    codeNameOf: (name) => statCodeName(name, placeholders),
    stat: { id: stat.id, entityId: store?.ownerId },
  });
  // A link's name stays the Blueprint's, so its field never renames.
  const rename = link ? undefined : nameRename;
  // A linked stat's scripts run as the stat it brings, under the original id.
  const ownerId = store?.ownerId;
  const linkId = link?.linkId;
  const originalId = link?.originalId;
  const scriptHome = useMemo(
    () => statPanelHome(stat.id, ownerId, linkId && originalId ? { linkId, originalId } : undefined),
    [ownerId, linkId, originalId, stat.id],
  );
  const codeContext = useScriptBoxContext(scriptHome, store?.offWorld);
  // An owned stat reads its entity; a world stat the player holds reads the player; any other is a Blueprint's.
  const isPlayerStat = !store && !!playStats?.some((s) => s.id === stat.id);
  const holder = useMemo<StatHolder>(
    () => (ownerId ? { kind: 'entity', id: ownerId } : isPlayerStat ? { kind: 'player' } : { kind: 'blueprint' }),
    [ownerId, isPlayerStat],
  );

  const resetControl = (field: keyof StatLinkFields, label: string) => (link?.overridden.includes(field)
    ? <FieldReset field={label} stale={link.stale.includes(field)} onReset={() => link.reset(field)} />
    : undefined);
  /** A field's label, ending in its Reset while a link overrides it. */
  const fieldLabel = (field: keyof StatLinkFields, label: string, info?: string) => {
    const reset = resetControl(field, label);
    const named = info ? <InfoLabel field={label} info={info} /> : <Label>{label}</Label>;
    return reset ? <LabelRow reset={reset}>{named}</LabelRow> : named;
  };

  const handleChange = (field: keyof EditingStat, value: unknown) => {
    apply({ [field]: value } as EditingStat);
  };

  // The draft carries the rebuilt descriptors itself. A key can land before the store's rebuild renders back.
  const handleNameChange = (name: string) => {
    apply((draft) => ({ name, descriptors: followRename(draft as Stat, { ...draft, name } as Stat) }));
  };

  const handleTypeChange = (value: StatType) => {
    const raw = typeof editingStat.value === "number" ? editingStat.value : 0;
    // Percentage stats are pinned to 0–100: clamp the value and force the bounds so display and math agree.
    if (value === "percentage") {
      apply({ type: value, value: clamp(raw, 0, 100), min: 0, max: 100 });
      return;
    }
    apply({ type: value, value: raw });
  };

  // Ascending by threshold; stable so equal thresholds keep authored order. Band lookup expects this order.
  const sortDescriptors = (descriptors: StatDescriptor[]) =>
    [...descriptors].sort((a, b) => Number(a.threshold) - Number(b.threshold));

  const handleDescriptorChange = (index: number, field: string, value: DescriptorFieldValue) => {
    const updatedDescriptors = [...(editingStat.descriptors || [])];
    updatedDescriptors[index] = {
      ...updatedDescriptors[index],
      [field]: value,
    } as StatDescriptor;
    handleChange("descriptors", updatedDescriptors);
  };

  // Re-sort on blur, not on each keystroke, so a row doesn't jump out from under the cursor mid-type.
  const handleDescriptorBlur = () => {
    handleChange("descriptors", sortDescriptors(editingStat.descriptors || []));
  };

  const handleAddDescriptor = () => {
    if (newDescriptor.threshold !== "" && newDescriptor.description) {
      const updatedDescriptors = sortDescriptors([
        ...(editingStat.descriptors || []),
        { ...newDescriptor, threshold: Number(newDescriptor.threshold), id: randomUUID() },
      ]);
      handleChange("descriptors", updatedDescriptors);
      setNewDescriptor({ threshold: "", description: "" });
    }
  };

  // One write: a second `apply` would merge into the draft this one was built from and undo it.
  const handleUnitChange = (thresholdUnit: ThresholdUnit, descriptors: StatDescriptor[]) => {
    apply({ thresholdUnit, descriptors });
  };

  const handleRemoveDescriptor = (descriptorId: string | number) => {
    const updatedDescriptors = (editingStat.descriptors || []).filter(
      (desc) => desc.id !== descriptorId,
    );
    handleChange("descriptors", updatedDescriptors);
  };

  const { advanced } = useEditorMode();

  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by
  // then. A key no tab claims leaves the panel where the author put it.
  useEffect(() => {
    const owning = focusField ? statTabForField(focusField.fieldKey) : null;
    if (owning) onTabChange(owning);
  }, [focusField, onTabChange]);

  // A Find All Uses row bound for one of this stat's scripts shows it on the Scripts tab.
  const reveal = useCodeUseReveal(stat.id, store?.ownerId ?? null);
  useEffect(() => {
    if (reveal) onTabChange('code');
  }, [reveal, onTabChange]);

  // The help window's Insert adds a script of its timing, then shows it on the Scripts tab. It overwrites nothing.
  const landOnScript = useLanding(scriptRow, { focus: noFocus });
  const [inserted, setInserted] = useState<string | null>(null);
  // Read at insert time, so the registration does not change with each keystroke.
  const latestStat = useRef(editingStat);
  latestStat.current = editingStat;
  const writeInsert = useCallback((timing: ScriptTiming, code: string) => {
    const script = newScript(timing, code);
    apply({ scripts: [...latestStat.current.scripts ?? [], script] });
    onTabChange('code');
    setInserted(script.id);
    landOnScript(script.id);
  }, [apply, onTabChange, landOnScript]);
  const statName = labelPlaceholders(editingStat.name ?? '', placeholders, { letters: placementLetters, owners: placeholderOwners });
  // Simple mode has no Scripts tab to show the script on.
  useEffect(() => {
    if (!advanced) return;
    return registerScriptInsert({
      homeName: statName,
      insert: (timing, code) => {
        writeInsert(timing, code);
        reportScriptInsert('written');
      },
    });
  }, [advanced, statName, writeInsert]);

  if (!editingStat) return null;

  const statType = editingStat.type?.toLowerCase();
  const isPercentage = statType === "percentage";
  // Percentage stats share every scalar affordance (descriptors, sliders, code, AI-locks) with number stats;
  // they only differ in the range fields and how the value is displayed.
  const isNumeric = statType === "number" || isPercentage;

  // A stat with no numeric value has nothing for code to calculate or sliders to move, so it takes no Scripts
  // or Appearance tab rather than an empty one. The shared list stays whole: the dev-router ledger is
  // guarded against it.
  const tabs = statPanelTabsFor(advanced).filter((t) => isNumeric || (t.value !== 'code' && t.value !== 'appearance'));

  // `regen` stays per hour; the unit only sets the span the number reads in. Picking a unit keeps the number
  // shown, so typing 2 then picking Day means 2 per day.
  const regenUnit = regenUnitOf(editingStat);
  const regenShown = regenPer(editingStat.regen || 0, regenUnit);
  const regenFields: readonly (keyof StatLinkFields)[] = ['regen', 'regenUnit'];
  const regenLinkFields = regenFields.filter((f) => link?.overridden.includes(f));
  const regenReset = link && regenLinkFields.length > 0
    ? <FieldReset field={t(($) => $.editor.statManager.regen)} stale={regenLinkFields.some((f) => link.stale.includes(f))} onReset={() => link.reset('regen')} />
    : undefined;
  const regenUnitSelect = (
    <Select
      value={regenUnit}
      onValueChange={(unit: RegenUnit) => apply({ regenUnit: unit, regen: regenPerHour(regenShown, unit) })}
    >
      <SelectTrigger className="w-auto shrink-0 gap-1 px-2" aria-label={t(($) => $.editor.statManager.regenUnit)}>
        {/* Every label stacks invisibly under the value, so the trigger holds the widest one's width.
            `!grid` beats the trigger's `[&>span]:line-clamp-1`, which would lay the labels side by side. */}
        <span className="!grid text-left">
          {REGEN_UNITS.map((unit) => (
            <span key={unit} aria-hidden className="invisible col-start-1 row-start-1">{REGEN_UNIT_LABELS[unit]}</span>
          ))}
          <span className="col-start-1 row-start-1"><SelectValue /></span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {REGEN_UNITS.map((unit) => (
          <SelectItem key={unit} value={unit}>{REGEN_UNIT_LABELS[unit]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const regenField = (
    <div {...statFrame('regen')}>
      {regenReset ? <LabelRow reset={regenReset}><Label>{t(($) => $.editor.statManager.regen)}</Label></LabelRow> : <Label>{t(($) => $.editor.statManager.regen)}</Label>}
      <div className="flex items-center gap-1.5">
        <Trans
          t={t}
          i18nKey={($) => $.editor.statManager.regenRate}
          components={{
            amount: (
              <WorldInput
                type="number"
                className="min-w-0 flex-1"
                aria-label={t(($) => $.editor.statManager.regen)}
                value={regenShown}
                onChange={(e) => handleChange("regen", regenPerHour(Number(e.target.value), regenUnit))}
              />
            ),
            per: <span className="shrink-0 text-meta text-muted-foreground" aria-hidden="true" />,
            unit: regenUnitSelect,
          }}
        />
      </div>
    </div>
  );

  const details = (
    <>
      {/* The identity line: the name takes the room it needs and the type select keeps a fixed width, so
          the two read as one row until the pane is too narrow to hold them side by side. */}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div data-tour-anchor="stat-name" className="space-y-2" {...statFrame('name')}>
          <Label>{t(($) => $.editor.statManager.name)}</Label>
          <PlaceholderNameField
            value={editingStat.name || ""}
            onChange={handleNameChange}
            placeholders={placeholders}
            ariaLabel={t(($) => $.editor.statManager.name)}
            readOnly={!!link}
            onFocus={rename?.onFocus}
            onBlur={rename?.onBlur}
            onSubmit={rename?.onSubmit}
          />
        </div>
        <div className="space-y-2" {...statFrame('type')}>
          {fieldLabel('type', t(($) => $.editor.statManager.type))}
          <Select
            value={editingStat.type || "number"}
            onValueChange={handleTypeChange}
          >
            <SelectTrigger>
              <SelectValue placeholder={t(($) => $.editor.statManager.selectStatType)} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="number">{t(($) => $.editor.statManager.number)}</SelectItem>
              <SelectItem value="percentage">{t(($) => $.editor.statManager.percentage)}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div data-tour-anchor="stat-description" className="space-y-2" {...statFrame('description')}>
        {fieldLabel('description', t(($) => $.editor.statManager.description))}
        <PlaceholderNameField
          value={editingStat.description || ""}
          onChange={(v) => handleChange("description", v)}
          placeholders={placeholders}
          ariaLabel={t(($) => $.editor.statManager.description)}
        />
      </div>
      {isNumeric && (
        <div className="flex flex-col gap-4">
          {/* The stat's range as one line of numbers; two columns where the pane is too narrow for four. */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {isPercentage ? (
              <>
                <div {...statFrame('value')}>
                  {fieldLabel('value', t(($) => $.editor.statManager.baseValuePercent))}
                  <WorldInput
                    type="number"
                    min={0}
                    max={100}
                    value={(editingStat.value as number) || 0}
                    onChange={(e) => handleChange("value", clamp(Number(e.target.value), 0, 100))}
                  />
                </div>
                <div>
                  <Label>{t(($) => $.editor.statManager.min)}</Label>
                  <Input type="number" value={0} readOnly disabled />
                </div>
                <div>
                  <Label>{t(($) => $.editor.statManager.max)}</Label>
                  <Input type="number" value={100} readOnly disabled />
                </div>
                {regenField}
              </>
            ) : (
              <>
                <div {...statFrame('value')}>
                  {fieldLabel('value', t(($) => $.editor.statManager.baseValue))}
                  <WorldInput
                    type="number"
                    value={(editingStat.value as number) || 0}
                    onChange={(e) => handleChange("value", Number(e.target.value))}
                  />
                </div>
                <div {...statFrame('min')}>
                  {fieldLabel('min', t(($) => $.editor.statManager.min))}
                  <WorldInput
                    type="number"
                    value={editingStat.min || 0}
                    onChange={(e) => handleChange("min", Number(e.target.value))}
                  />
                </div>
                <div {...statFrame('max')}>
                  {fieldLabel('max', t(($) => $.editor.statManager.max))}
                  <WorldInput
                    type="number"
                    value={editingStat.max || 100}
                    onChange={(e) => handleChange("max", Number(e.target.value))}
                  />
                </div>
                {regenField}
              </>
            )}
          </div>
        </div>
      )}
      {advanced && (
        <div className="space-y-2">
          <InfoLabel field={t(($) => $.editor.statManager.availability)} info={t(($) => $.editor.statManager.availabilityInfo)} />
          <div className="grid grid-cols-2 gap-2">
            <LabelRow reset={resetControl('hidden', t(($) => $.editor.statManager.hidden))}>
              <label className="flex items-center space-x-2 cursor-pointer" {...statFrame('hidden')}>
                <Checkbox
                  checked={editingStat.hidden === true}
                  onCheckedChange={(c) => handleChange("hidden", c === true)}
                />
                <span>{t(($) => $.editor.statManager.hidden)}</span>
              </label>
            </LabelRow>
          </div>
          <div {...statFrame('enabledWhen')}>
            <StatEnabledField
              stat={{ id: stat.id, enabledWhen: editingStat.enabledWhen }}
              holder={holder}
              onChange={(requirements) => handleChange('enabledWhen', requirements.length ? requirements : undefined)}
              labelAside={resetControl('enabledWhen', t(($) => $.editor.statManager.enabled))}
            />
          </div>
        </div>
      )}
      {advanced && (
        <div className="space-y-2">
          <Label>{t(($) => $.editor.statManager.preventAiChanges)}</Label>
          <div className="grid grid-cols-2 gap-2">
            <LabelRow reset={resetControl('noIncrease', t(($) => $.editor.statManager.dontIncrease))}>
              <label className="flex items-center space-x-2 cursor-pointer" {...statFrame('noIncrease')}>
                <Checkbox
                  checked={!!editingStat.noIncrease}
                  onCheckedChange={(c) => handleChange("noIncrease", c === true)}
                />
                <span>{t(($) => $.editor.statManager.dontIncrease)}</span>
              </label>
            </LabelRow>

            {!isPercentage && (
              <LabelRow reset={resetControl('noIncreaseMax', t(($) => $.editor.statManager.dontIncreaseMax))}>
                <label className="flex items-center space-x-2 cursor-pointer" {...statFrame('noIncreaseMax')}>
                  <Checkbox
                    checked={!!editingStat.noIncreaseMax}
                    onCheckedChange={(c) => handleChange("noIncreaseMax", c === true)}
                  />
                  <span>{t(($) => $.editor.statManager.dontIncreaseMax)}</span>
                </label>
              </LabelRow>
            )}

            <LabelRow reset={resetControl('noDecrease', t(($) => $.editor.statManager.dontDecrease))}>
              <label className="flex items-center space-x-2 cursor-pointer" {...statFrame('noDecrease')}>
                <Checkbox
                  checked={!!editingStat.noDecrease}
                  onCheckedChange={(c) => handleChange("noDecrease", c === true)}
                />
                <span>{t(($) => $.editor.statManager.dontDecrease)}</span>
              </label>
            </LabelRow>

            {!isPercentage && (
              <LabelRow reset={resetControl('noDecreaseMax', t(($) => $.editor.statManager.dontDecreaseMax))}>
                <label className="flex items-center space-x-2 cursor-pointer" {...statFrame('noDecreaseMax')}>
                  <Checkbox
                    checked={!!editingStat.noDecreaseMax}
                    onCheckedChange={(c) => handleChange("noDecreaseMax", c === true)}
                  />
                  <span>{t(($) => $.editor.statManager.dontDecreaseMax)}</span>
                </label>
              </LabelRow>
            )}
          </div>
        </div>
      )}
    </>
  );

  // Numeric stats only: the sliders and colors move with the stat's value.
  const appearance = (
    <div className="flex flex-col gap-4">
      <DetailFooterLead>
        <Button size="sm" variant="outline" disabled={!previewAvatar || flatRange} onClick={() => setPreviewOpen(true)}>{t(($) => $.editor.statManager.preview)}</Button>
      </DetailFooterLead>
      {previewHint && <Hint>{previewHint}</Hint>}
      {previewOpen && previewAvatar && !flatRange && (
        <AppearancePreviewDialog
          name={labelPlaceholders(editingStat.name ?? '', placeholders, { letters: placementLetters, owners: placeholderOwners })}
          avatars={sliders.avatars}
          rows={statLookRows(editingStat)}
          stat={statRange}
          onSave={(rows) => apply(statRowsFromLook(rows))}
          onClose={() => setPreviewOpen(false)}
        />
      )}
      <div className="space-y-2" {...statFrame('morphBindings')}>
        {fieldLabel('morphBindings', t(($) => $.editor.statManager.sliders), t(($) => $.editor.statManager.slidersInfo))}
        <MultiSelect
          key={stat.id}
          options={sliders.groups}
          defaultValue={bindings.map((b) => b.name)}
          onValueChange={pickSliders}
          onOpenChange={(open) => { if (open) sliders.load(); }}
          placeholder={t(($) => $.editor.statManager.selectSliders)}
          emptyIndicator={sliders.loading ? t(($) => $.editor.statManager.loadingSliders) : sliders.emptyText}
          maxCount={6}
        />
        {bindings.length > 0 && (
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-3 gap-y-2 pt-1">
            <span />
            <Label className="text-meta text-muted-foreground">{t(($) => $.editor.statManager.changeBy)}</Label>
            {bindings.map((binding) => (
              <SliderNumberRow
                key={binding.name}
                name={binding.name}
                value={binding.by ?? 1}
                field={t(($) => $.editor.statManager.changeBy)}
                missing={sliders.keyOf(binding.name) === null}
                onCommit={(by) => setChangeBy(binding.name, by)}
              />
            ))}
          </div>
        )}
      </div>
      <div {...statFrame('colorBindings')}>
        <ColorRowsField
          id={stat.id}
          label={fieldLabel('colorBindings', t(($) => $.editor.statManager.colors), t(($) => $.editor.statManager.colorsInfo))}
          rows={colorBindings}
          column={t(($) => $.editor.statManager.targetColor)}
          lacksChannel={sliders.lacksChannel}
          seedColor={sliders.seedColor}
          onOpen={() => setColorsOpened(true)}
          onChange={(rows) => handleChange("colorBindings", rows.length ? rows : undefined)}
        />
      </div>
    </div>
  );

  /** The Resets for fields a tab holds without a label row of their own. */
  const tabResets = (fields: [keyof StatLinkFields, string][]) => {
    const shown = fields.filter(([field]) => link?.overridden.includes(field));
    return shown.length > 0 && (
      <div className="space-y-1">
        {shown.map(([field, label]) => (
          <LabelRow key={field} reset={resetControl(field, label)}><Label>{label}</Label></LabelRow>
        ))}
      </div>
    );
  };

  const descriptors = (
    <>
    {tabResets([['descriptors', t(($) => $.editor.statManager.descriptors)], ['thresholdUnit', t(($) => $.editor.statManager.thresholdUnit)]])}
    <StatDescriptorsSection
      stat={editingStat}
      newDescriptor={newDescriptor}
      setNewDescriptor={setNewDescriptor}
      onDescriptorChange={handleDescriptorChange}
      onDescriptorBlur={handleDescriptorBlur}
      onAddDescriptor={handleAddDescriptor}
      onRemoveDescriptor={handleRemoveDescriptor}
      onUnitChange={handleUnitChange}
      ownerId={store?.ownerId}
      linkId={link?.linkId}
    />
    </>
  );

  const code = (
    <div className="space-y-4">
      <LabelRow reset={resetControl('scripts', t(($) => $.editor.statManager.scripts))}>
        <div className="flex items-center gap-2">
          <Label>{t(($) => $.editor.statManager.scripts)}</Label>
          <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
        </div>
      </LabelRow>
      <ScriptsSection
        scripts={editingStat.scripts ?? []}
        onChange={(scripts) => apply({ scripts })}
        ownerName={statName}
        context={codeContext}
        reveal={reveal}
        addTarget={targetAttribute('worldEditorStat.code', 'add-script')}
        focusId={inserted}
      />
    </div>
  );

  const panels: Record<StatPanelTab, ReactNode> = { details, appearance, descriptors, code };
  const header = link?.header;


  return (
    <>
      {header && <div className="mb-4">{header}</div>}
      <PanelTabs tabs={tabs} value={tab} onValueChange={onTabChange} stripLabel={t(($) => $.editor.statManager.statFields)} surfaceTabs="worldEditorStat" focus={focusOn('stat', { id: originalId ?? stat.id, name: stat.name }, placeholders)}>
        {tabs.map((t) => (
          <PanelTabContent key={t.value} value={t.value}>{panels[t.value]}</PanelTabContent>
        ))}
      </PanelTabs>
    </>
  );
};

export default StatManager;
