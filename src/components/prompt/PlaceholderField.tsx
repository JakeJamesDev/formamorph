import { useCallback, useMemo, useRef, type ReactNode, type Ref } from 'react';
import PromptField, { type WholeRequest } from './PromptField';
import ChipInput, { type ChipFocusHandle } from './ChipInput';
import { promptVocabulary, usePlaceholderChipVocabulary, worldPromptVocabulary } from '@/lib/chipVocabulary';
import type { PromptVariable } from '@/lib/promptVariables';
import { layerValues, type TokenValues } from '@/lib/promptValues';
import { decodePlaceholderToken, directChipTargets, parsePlaceholderText } from '@/lib/placeholders';
import { builtinForToken, hasBuiltin } from '@/lib/builtinPlaceholders';
import {
  type PinRow, allPinRows, canCommitPinSource, commitPinSource, pinsTargeting, sameSource, updatePinAt,
  type PinEditorWorld, type PinSourceRef, type PinWriters,
} from '@/lib/placeholderPins';
import { isPinStop, openStopIndex, placeholderStops, type PinStop, type PlaceholderStop } from '@/lib/placeholderStops';
import { useEditorPreviewRolls } from '@/contexts/EditorPreviewRollsContext';
import { useAuthoredWorldStoreOptional, useGameDataActionsOptional } from '@/contexts/authoredWorldStore';
import { useStoreSelect } from '@/contexts/storeSlice';
import type { WorldSlices } from '@/lib/editorHistory';
import { usePlaceholderCallsOptional, usePlaceholdersOptional } from '@/contexts/placeholderStoreHooks';
import type { Placeholder } from '@/types';
import type { OwnerPreview } from '@/lib/ownedTraitsInPlay';
import { PLACEHOLDER_TRIGGER, placeholderHint } from '@/lib/placeholderInsert';
import { i18n } from '@/i18n/instance';
import type { OpenValueView, StepDirection } from './openValueContext';

/** The header's verbose name for a stop: its place among the values, or the source that pins it. */
const stopLabel = (stop: PlaceholderStop): string =>
  (isPinStop(stop)
    ? i18n.t(($) => $.editor.placeholderField.pinnedBy, { label: stop.row.label })
    : i18n.t(($) => $.editor.placeholderField.valueNumber, { number: stop.index + 1 }));

/** The stop `direction` steps to from `index`, wrapping. */
const stepIndex = (index: number, direction: StepDirection, count: number): number =>
  (index + direction + count) % count;

type PinLists = Pick<WorldSlices, 'traits' | 'locations' | 'stats' | 'options'>;

/** The last rows read, shared by every field: one write asks each mounted field for them. */
let lastRows: { from: readonly unknown[]; rows: PinRow[] } | null = null;

function pinRowsOf({ traits, locations, stats, options }: Partial<PinLists>, placeholders: Placeholder[]): PinRow[] {
  const from = [traits, locations, stats, options, placeholders];
  if (!lastRows || lastRows.from.some((list, i) => list !== from[i])) {
    lastRows = { from, rows: allPinRows({ traits, locations, stats, options, placeholders }) };
  }
  return lastRows.rows;
}

const samePinRows = (held: PinRow[], next: PinRow[]) => held === next || (held.length === next.length && held.every((row, i) => {
  const other = next[i];
  return row.pin === other.pin && row.name === other.name && row.label === other.label && sameSource(row.source, other.source);
}));

/**
 * A chip editor for world text that can embed placeholders. Reuses the prompt chip editor with the
 * placeholder token family: the toolbar inserts the world's placeholders, and a Wildcard chip's Chip Options
 * offers World | Unique (only once it has 2+ values). Stores the same token-string as the rest of the field.
 *
 * A Preview tab (from `PromptField`) swaps each chip for its author-time value — Variable → its value,
 * Wildcard → a pick (World shared per placeholder, Unique per placement) — read from the editor's shared
 * preview rolls, so every field shows the same value until the toolbar's Reroll draws again. The resolved
 * text is tinted the chip's own color, like the prompt previews. A Values tab opens each chip in place on
 * the value its Preview drew.
 */
const PlaceholderField = ({ value, onChange, placeholders, ownerId, ownerName, ownerPreview, trait, promptChips, markdown = false, resizable = false, placeholder, className, readOnly = false, disabledReason, label, info, labelAside, leading, hint, ariaLabel, tourAnchor, historyField, notice, wholeRequest }: {
  value: string;
  onChange: (v: string) => void;
  placeholders: Placeholder[];
  /** Whose field this is. For a placeholder's own value list: a placeholder created from here is born
   *  owned by it, its owned rows read bare, and the palette leaves out anything that would loop back to it.
   *  For an entity's or book's field: its scoped placeholders read bare and come first, and one created
   *  from here lands in its list. */
  ownerId?: string;
  /** The owning entity's authored name, which an Entity Name chip previews as. */
  ownerName?: string;
  /** Previews a trait's text as this owner's: its copies and its pins. */
  ownerPreview?: OwnerPreview;
  /** A trait's or trait group's text; `owned` when an entity holds it. A world one takes blueprint chips. */
  trait?: { owned: boolean };
  /** Makes this a world custom prompt: the field also holds prompt variables, offered from its own toolbar
   *  and previewed from `previewValues`. `sampleData` badges that preview (see `PromptField`). */
  promptChips?: { variables: PromptVariable[]; previewValues: TokenValues; sampleData?: boolean | string };
  /** The field's caption, rendered by the field itself so it can share a row (see `PromptField`). */
  label?: ReactNode;
  /** Sits right after the caption (see `PromptField`). */
  info?: ReactNode;
  /** Rendered at the end of the caption's row. Needs `label`. */
  labelAside?: ReactNode;
  /** Controls at the start of the toolbar row (see `PromptField`). */
  leading?: ReactNode;
  /** One line under the caption, above the editor (see `PromptField`). */
  hint?: ReactNode;
  /** Prose field: adds a markdown toolbar and renders the Preview as markdown (see `PromptField`). */
  markdown?: boolean;
  /** Let the author drag the field taller/shorter (see `PromptField`). */
  resizable?: boolean;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
  /** Why the field can't be used yet (see `PromptField`). */
  disabledReason?: string;
  /** Names the editor for assistive tech, for a field whose caption is not its own `label`. */
  ariaLabel?: string;
  /** The Authoring Tour anchor (see `PromptField`). */
  tourAnchor?: string;
  /** The World Editor field identity (see `PromptField`). */
  historyField?: string;
  /** A line below the editor (see `PromptField`). */
  notice?: ReactNode;
  /** The Show Whole Request button (see `PromptField`). */
  wholeRequest?: WholeRequest;
}) => {
  // A prompt names the player with its Persona variable, so no Built-in chip is offered there.
  const placeholderVocab = usePlaceholderChipVocabulary(placeholders, ownerId, { builtins: !promptChips, trait });
  const variables = promptChips?.variables;
  const vocab = useMemo(
    () => (variables ? worldPromptVocabulary(promptVocabulary(variables), placeholderVocab) : placeholderVocab),
    [variables, placeholderVocab],
  );
  const rolls = useEditorPreviewRolls();
  // The world's pins, which the chevrons step onto and a stepped-to stop may name. Without a world bound
  // (a library item) the only pins are the ones this field's own placeholders' values carry.
  // The field reads the rows, not the lists, so a write that changes no pin draws nothing.
  const store = useAuthoredWorldStoreOptional();
  const heldRows = useRef<PinRow[]>([]);
  const worldRows = useStoreSelect(store, (slices) => {
    const next = pinRowsOf(slices, placeholders);
    if (!samePinRows(heldRows.current, next)) heldRows.current = next;
    return heldRows.current;
  });
  const ownRows = useMemo(() => (store ? [] : allPinRows({ placeholders })), [store, placeholders]);
  const pinRows = worldRows ?? ownRows;
  const actions = useGameDataActionsOptional();
  // Re-read on every reroll: the store's identity carries its version.
  const chipValues = useMemo(
    () => rolls.preview(value, placeholders, pinRows, ownerName, ownerPreview),
    [rolls, value, placeholders, pinRows, ownerName, ownerPreview],
  );
  const promptValues = promptChips?.previewValues;
  const previewValues = useMemo(() => (promptValues ? layerValues(promptValues, chipValues) : chipValues), [promptValues, chipValues]);
  // A value edit goes through the same store a chip rename does, and a pin edit through the writer its source
  // kind uses on the pin editors. Writes made since the world last rendered build on each other, so two in
  // one tick never drop the first.
  const updatePlaceholder = usePlaceholderCallsOptional()?.updatePlaceholder;
  const bound = usePlaceholdersOptional();
  const writers: PinWriters = useMemo(() => ({
    updateTrait: actions?.updateTrait,
    updateLocation: actions?.updateLocation,
    updateStat: actions?.updateStat,
    updatePlaceholder,
    updateOption: actions?.updateOption,
  }), [actions, updatePlaceholder]);
  const writersRef = useRef(writers);
  writersRef.current = writers;
  // The world as this field last wrote it, until a render brings the lists it was built from up to date.
  const pending = useRef<{ from: readonly unknown[]; world: PinEditorWorld } | null>(null);
  const boundRef = useRef(bound);
  boundRef.current = bound;
  // The lists are read when a write runs, since the field renders no write that leaves its pins alone.
  const current = useCallback((): PinEditorWorld => {
    const slices = store?.getSnapshot();
    return { traits: slices?.traits, locations: slices?.locations, stats: slices?.stats, options: slices?.options, placeholders: boundRef.current ?? [] };
  }, [store]);
  const listsOf = (world: PinEditorWorld) => [world.traits, world.locations, world.stats, world.options, world.placeholders];
  const latest = useCallback((): PinEditorWorld => {
    const now = current();
    const lists = listsOf(now);
    if (pending.current?.from.some((list, i) => list !== lists[i])) pending.current = null;
    return pending.current?.world ?? now;
  }, [current]);
  const commit = useCallback((next: PinEditorWorld, source: PinSourceRef) => {
    pending.current = { from: listsOf(current()), world: next };
    commitPinSource(next, source, writersRef.current);
  }, [current]);
  const writeValue = useCallback((placeholderId: string, valueId: string, text: string) => {
    const world = latest();
    const ph = world.placeholders.find((p) => p.id === placeholderId);
    if (!ph) return;
    const updated = { ...ph, values: ph.values.map((v) => (v.id === valueId ? { ...v, text } : v)) };
    const next = { ...world, placeholders: world.placeholders.map((p) => (p.id === placeholderId ? updated : p)) };
    commit(next, { kind: 'value', placeholderId, valueId });
  }, [commit, latest]);
  // The pin is read again at its place on its source, so a second keystroke finds the text the first wrote.
  const writePin = useCallback((targetId: string, stop: PinStop, text: string) => {
    const world = latest();
    const row = pinsTargeting(world, targetId).filter((r) => sameSource(r.source, stop.row.source))[stop.place];
    if (!row) return;
    const next = updatePinAt(world, row.source, row.pin, { ...row.pin, value: text });
    if (next !== world) commit(next, row.source);
  }, [commit, latest]);
  const openValues = useMemo(() => {
    const byId = new Map(placeholders.map((p) => [p.id, p]));
    const out: Record<string, OpenValueView> = {};
    for (const [token, open] of Object.entries(rolls.open(value, placeholders, pinRows))) {
      const ph = byId.get(open.placeholderId);
      const placement = decodePlaceholderToken(token);
      if (!ph || !placement) continue;
      // A World drill target steps under its own id; a Unique one under a chain key no placement names.
      const stepsUnder = placement.path?.length
        ? placement.mode === 'world' ? { ...placement, id: ph.id } : null
        : placement;
      const stops = placeholderStops(ph, pinRows);
      const { index, drawPinned } = openStopIndex(stops, open, stepsUnder ? rolls.chosenStop(stepsUnder) : undefined);
      const stop = stops[index];
      if (!stop) {
        out[token] = { text: open.text, label: '', mark: 'noValues' };
        continue;
      }
      const pin = isPinStop(stop);
      const writable = !readOnly && (pin ? canCommitPinSource(stop.row.source, writers) : !!writers.updatePlaceholder);
      out[token] = {
        text: stop.text,
        label: stopLabel(stop),
        ...(drawPinned && { mark: 'pinned' as const }),
        ...(writable && {
          write: isPinStop(stop)
            ? (text: string) => writePin(ph.id, stop, text)
            : (text: string) => writeValue(ph.id, stop.valueId, text),
          // Every copy open on one stop shares its key, so they mirror.
          valueKey: `${ph.id}:${stop.key}`,
        }),
        ...(stepsUnder && stops.length > 1 && {
          pager: {
            index,
            count: stops.length,
            unit: pin ? 'pin' as const : 'value' as const,
            step: (direction: StepDirection) => rolls.choose(stepsUnder, stops[stepIndex(index, direction, stops.length)].key),
          },
        }),
      };
    }
    // A Built-in has no values to edit, so it opens read-only on what Preview shows.
    for (const seg of parsePlaceholderText(value)) {
      const builtin = seg.type === 'variable' ? builtinForToken(seg.token) : undefined;
      if (seg.type === 'variable' && builtin) out[seg.token] = { text: chipValues[seg.token] ?? builtin.label, label: '' };
    }
    return out;
  }, [rolls, value, placeholders, pinRows, readOnly, writers, writePin, writeValue, chipValues]);
  const reroll = useCallback(
    () => rolls.reroll(directChipTargets([value]), placeholders),
    [rolls, value, placeholders],
  );
  // With no placeholders defined this is a plain text field: no values to preview with, so none are passed.
  // PromptField adds the per-field gate — even with values on offer, Preview disables until a chip is in
  // the text.
  const hasPlaceholders = placeholders.length > 0;
  return (
    <PromptField
      value={value}
      onChange={onChange}
      vocabulary={vocab}
      // A Built-in chip previews as its label, so it needs no placeholder behind it.
      previewValues={promptChips || hasPlaceholders || hasBuiltin(value) ? previewValues : undefined}
      sampleData={promptChips?.sampleData}
      openValues={hasPlaceholders ? openValues : undefined}
      onReroll={hasPlaceholders ? reroll : undefined}
      insertOwnerId={ownerId}
      label={label}
      info={info}
      labelAside={labelAside}
      leading={leading}
      hint={hint}
      markdown={markdown}
      resizable={resizable}
      placeholder={placeholder}
      className={className}
      readOnly={readOnly}
      disabledReason={disabledReason}
      ariaLabel={ariaLabel}
      tourAnchor={tourAnchor}
      historyField={historyField}
      notice={notice}
      wholeRequest={wholeRequest}
      insertTrigger={PLACEHOLDER_TRIGGER}
    />
  );
};

export default PlaceholderField;

/**
 * The name-field form: one line, shaped like an ordinary input, chips inline. A name is a label a few words
 * long, so it gets none of the prose editor's tabs, toolbars or preview pane — the typeahead and the panel's
 * shared palette are the whole insert story.
 *
 * With no placeholders defined this is a plain text box: the vocabulary has nothing to offer, so the hint
 * and the menu both stay away.
 */
export const PlaceholderNameField = ({
  value, onChange, placeholders, ownerId, trait, placeholder, ariaLabel, className, readOnly = false, onFocus, onBlur, onSubmit,
  focusRef, ariaDescribedBy,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholders: Placeholder[];
  /** The entity or book whose field this is — see `ownerId` on `PlaceholderField`. */
  ownerId?: string;
  /** See `trait` on `PlaceholderField`. */
  trait?: { owned: boolean };
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  readOnly?: boolean;
  /** Focus arriving, focus leaving, and Enter — what a rename offer reads an edit's start and end from. */
  onFocus?: () => void;
  onBlur?: () => void;
  onSubmit?: () => void;
  /** Receives the field's focus call, for a caller that focuses it from elsewhere. */
  focusRef?: Ref<ChipFocusHandle>;
  ariaDescribedBy?: string;
}) => {
  const vocab = usePlaceholderChipVocabulary(placeholders, ownerId, { trait });
  const enabled = placeholders.length > 0 && !readOnly;
  return (
    <ChipInput
      value={value}
      onChange={onChange}
      vocabulary={vocab}
      placeholder={placeholderHint(placeholder, enabled)}
      ariaLabel={ariaLabel}
      className={className}
      readOnly={readOnly}
      trigger={enabled ? PLACEHOLDER_TRIGGER : undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      onSubmit={onSubmit}
      focusRef={focusRef}
      ariaDescribedBy={ariaDescribedBy}
    />
  );
};
