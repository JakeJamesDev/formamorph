import { i18n } from "@/i18n/instance";
import {
  changedFields, touchedIds, type OverviewEdit, type RecordEdit, type RecordSliceName, type SliceName, type Step, type StepKey,
} from "./editorHistory";

/** What a Step did to its records: one record added, edited or removed, several edited, or the order changed. */
type StepAction = "add" | "edit" | "remove" | "editMany" | "reorder";

/** A slice's action phrases ("Add Stat", "Reorder Stats"), each read when the label is built. */
function sliceActions(slice: RecordSliceName): Record<StepAction, () => string> {
  switch (slice) {
    case "stats": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.stats.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.stats.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.stats.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.stats.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.stats.reorder),
    };
    case "statGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statGroups.reorder),
    };
    case "locations": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.locations.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.locations.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.locations.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.locations.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.locations.reorder),
    };
    case "connections": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.connections.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.connections.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.connections.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.connections.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.connections.reorder),
    };
    case "entities": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entities.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entities.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entities.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entities.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entities.reorder),
    };
    case "entityGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entityGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entityGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entityGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entityGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.entityGroups.reorder),
    };
    case "traits": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traits.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traits.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traits.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traits.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traits.reorder),
    };
    case "traitGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traitGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traitGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traitGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traitGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.traitGroups.reorder),
    };
    case "statUpdates": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statUpdates.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statUpdates.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statUpdates.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statUpdates.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.statUpdates.reorder),
    };
    case "dictionaries": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.dictionaries.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.dictionaries.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.dictionaries.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.dictionaries.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.dictionaries.reorder),
    };
    case "placeholders": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholders.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholders.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholders.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholders.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholders.reorder),
    };
    case "placeholderGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholderGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholderGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholderGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholderGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placeholderGroups.reorder),
    };
    case "scripts": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.scripts.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.scripts.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.scripts.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.scripts.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.scripts.reorder),
    };
    case "tools": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.tools.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.tools.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.tools.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.tools.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.tools.reorder),
    };
    case "items": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.items.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.items.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.items.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.items.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.items.reorder),
    };
    case "itemGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.itemGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.itemGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.itemGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.itemGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.itemGroups.reorder),
    };
    case "slots": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.slots.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.slots.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.slots.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.slots.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.slots.reorder),
    };
    case "bodies": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.bodies.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.bodies.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.bodies.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.bodies.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.bodies.reorder),
    };
    case "placements": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placements.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placements.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placements.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placements.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.placements.reorder),
    };
    case "currencies": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.currencies.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.currencies.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.currencies.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.currencies.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.currencies.reorder),
    };
    case "effects": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effects.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effects.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effects.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effects.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effects.reorder),
    };
    case "effectGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effectGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effectGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effectGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effectGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.effectGroups.reorder),
    };
    case "skills": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skills.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skills.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skills.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skills.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skills.reorder),
    };
    case "skillGroups": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skillGroups.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skillGroups.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skillGroups.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skillGroups.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.skillGroups.reorder),
    };
    case "options": return {
      add: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.options.add),
      edit: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.options.edit),
      remove: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.options.remove),
      editMany: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.options.editMany),
      reorder: () => i18n.t(($) => $.editor.editorHistoryLabels.actions.options.reorder),
    };
  }
}

/** A dictionary entry's action phrases: an entry lives inside its book's record. */
const entryActions: Record<Exclude<StepAction, "editMany" | "reorder">, () => string> = {
  add: () => i18n.t(($) => $.editor.editorHistoryLabels.entry.add),
  edit: () => i18n.t(($) => $.editor.editorHistoryLabels.entry.edit),
  remove: () => i18n.t(($) => $.editor.editorHistoryLabels.entry.remove),
};

const editWorld = (): string => i18n.t(($) => $.editor.editorHistoryLabels.editWorld);

/** Field labels as the editor shows them. A field missing here reads as its name in title case. */
const FIELD_LABELS: Partial<Record<SliceName | "*", Record<string, string>>> = {
  "*": {
    get name() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.name); },
    get description() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.description); },
    get playerDescription() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.playerDescription); },
    get aiDescription() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.aiDescription); },
    get aiSummary() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.aiSummary); },
    get aiVisible() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.aiVisible); },
    get imageTags() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.imageTags); },
    get placeholderPins() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.placeholderPins); },
    get openings() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.openings); },
    get enabledWhen() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.enabledWhen); },
    get unlockedWhen() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.unlockedWhen); },
    get lockedText() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.common.lockedText); },
  },
  worldOverview: {
    get name() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.name); },
    get author() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.author); },
    get tags() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.tags); },
    get thumbnail() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.thumbnail); },
    get bgm() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.bgm); },
    get systemPrompt() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.systemPrompt); },
    get vrmStore() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.vrmStore); },
    get readme() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.readme); },
    get introReadme() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.introReadme); },
    get promptOverrides() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.promptOverrides); },
    get openingWeights() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.openingWeights); },
    get startPersona() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.startPersona); },
    get mapBackground() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.worldOverview.mapBackground); },
  },
  stats: {
    get type() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.type); },
    get min() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.min); },
    get max() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.max); },
    get value() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.value); },
    get starting() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.starting); },
    get regen() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.regen); },
    get regenUnit() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.regenUnit); },
    get descriptors() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.descriptors); },
    get morphBindings() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.morphBindings); },
    get colorBindings() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.colorBindings); },
    get scripts() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.stats.scripts); },
  },
  locations: {
    get images() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.locations.images); },
    get ambientSound() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.locations.ambientSound); },
    get isStarting() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.locations.isStarting); },
    get canvasPosition() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.locations.canvasPosition); },
  },
  traits: {
    get morphPins() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.traits.morphPins); },
    get colorPins() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.traits.colorPins); },
  },
  connections: {
    get aToB() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.connections.aToB); },
    get bToA() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.connections.bToA); },
  },
  entities: {
    get vrmPick() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.entities.vrmPick); },
  },
  statUpdates: {
    get prompt() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.statUpdates.prompt); },
    get stats() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.statUpdates.stats); },
  },
  // A book's own fields fall through to "*"; these are its entries'.
  dictionaries: {
    get key() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.key); },
    get value() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.value); },
    get matchWholeWords() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.matchWholeWords); },
    get caseSensitive() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.caseSensitive); },
    get constant() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.constant); },
    get useRegex() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.useRegex); },
    get recursive() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.recursive); },
    get scanDepth() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.scanDepth); },
    get secondaryKeys() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.secondaryKeys); },
    get secondaryAll() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.secondaryAll); },
    get secondaryExclude() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.dictionaries.secondaryExclude); },
  },
  placeholders: {
    get values() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.placeholders.values); },
    get weights() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.placeholders.weights); },
  },
  items: {
    get currencyId() { return i18n.t(($) => $.editor.editorHistoryLabels.fields.items.currencyId); },
  },
};

const titleCase = (field: string) => field
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replace(/^./, (first) => first.toUpperCase());

export function fieldLabel(slice: SliceName, field: string): string {
  return FIELD_LABELS[slice]?.[field] ?? FIELD_LABELS["*"]?.[field] ?? titleCase(field);
}

type NamedRecord = { id: string; name?: string; placeholders?: NamedRecord[]; entries?: NamedRecord[] };

/** A Step's label in parts, so the History list can style and truncate each on its own. */
export interface StepLabelParts {
  /** The action on its type as one phrase ("Add Stat", "Reorder Stats", "Edit Entry"), or a batch label in full. */
  action: string;
  slice?: SliceName;
  /** The record's own name. An empty name is left out. */
  name?: string;
  /** The field, resolved through the field labels. */
  field?: string;
}

/** The flat label: the parts as one line, "Add Stat Hunger: Description". */
export function joinLabelParts({ action, name, field }: StepLabelParts): string {
  const label = name ? i18n.t(($) => $.editor.editorHistoryLabels.withName, { action, name }) : action;
  return field ? i18n.t(($) => $.editor.editorHistoryLabels.withField, { label, field }) : label;
}

/** Builds parts, leaving out each empty one. */
function parts(action: string, slice: SliceName, rest: Pick<StepLabelParts, "name" | "field"> = {}): StepLabelParts {
  const result: StepLabelParts = { action, slice };
  if (rest.name) result.name = rest.name;
  if (rest.field) result.field = rest.field;
  return result;
}

const fieldPart = (slice: SliceName, field?: string) => (field ? fieldLabel(slice, field) : undefined);

function overviewParts(edit: OverviewEdit | undefined, key?: StepKey): StepLabelParts {
  const fields = key?.field ? [key.field] : edit ? changedFields(edit.before, edit.after) : [];
  return parts(editWorld(), "worldOverview", {
    field: fieldPart("worldOverview", fields.length === 1 ? fields[0] : undefined),
  });
}

/** A record by id inside an owner the Step touched: a Copy an entity or dictionary holds, or a book's entry. */
function findNested(
  step: Step, side: "before" | "after", id: string, list: "placeholders" | "entries",
): NamedRecord | undefined {
  for (const edit of step.edits) {
    if (edit.slice === "worldOverview") continue;
    for (const record of edit[side] as NamedRecord[]) {
      const nested = record[list]?.find((child) => child.id === id);
      if (nested) return nested;
    }
  }
  return undefined;
}

function changeOf(was: unknown, became: unknown): "add" | "remove" | "edit" {
  if (!was) return "add";
  if (!became) return "remove";
  return "edit";
}

/** A Step's label parts: the action on its type, the record's name, and the field when the key names one. */
export function stepLabelParts(step: Step): StepLabelParts {
  if (step.label) return { action: step.label };
  const key = step.key;
  if (key?.slice === "worldOverview") {
    return overviewParts(step.edits.find((edit): edit is OverviewEdit => edit.slice === "worldOverview"), key);
  }
  const id = key?.id ?? (key?.ids?.length === 1 ? key.ids[0] : undefined);
  if (key && id) return keyedParts(step, key.slice, id, key.field);
  if (step.edits.length !== 1) return { action: editWorld() };
  const [edit] = step.edits;
  if (edit.slice === "worldOverview") return overviewParts(edit);
  return recordEditParts(edit);
}

/** A Step's flat label: its parts joined. */
export const stepLabel = (step: Step): string => joinLabelParts(stepLabelParts(step));

function keyedParts(step: Step, slice: RecordSliceName, id: string, field?: string): StepLabelParts {
  let change: "add" | "remove" | "edit" = "edit";
  let entry = false;
  let name: string | undefined;
  const edit = step.edits.find((e): e is RecordEdit => e.slice === slice);
  if (edit && (edit.beforeOrder.includes(id) || edit.afterOrder.includes(id))) {
    change = changeOf(edit.beforeOrder.includes(id), edit.afterOrder.includes(id));
    const records = [...edit.after, ...edit.before] as NamedRecord[];
    name = records.find((record) => record.id === id)?.name;
  } else if (slice === "placeholders" || slice === "dictionaries") {
    // A Copy or an entry lives inside its owner's record, so the owner's edit carries it.
    const list: "placeholders" | "entries" = slice === "placeholders" ? "placeholders" : "entries";
    entry = list === "entries";
    const was = findNested(step, "before", id, list);
    const became = findNested(step, "after", id, list);
    if (was || became) change = changeOf(was, became);
    name = (became ?? was)?.name;
  }
  const action = entry ? entryActions[change]() : sliceActions(slice)[change]();
  return parts(action, slice, { name, field: fieldPart(slice, field) });
}

function recordEditParts(edit: RecordEdit): StepLabelParts {
  const actions = sliceActions(edit.slice);
  const ids = touchedIds(edit);
  if (ids.size === 0) return parts(actions.reorder(), edit.slice);
  if (ids.size > 1) return parts(actions.editMany(), edit.slice);
  const was = (edit.before as NamedRecord[])[0];
  const became = (edit.after as NamedRecord[])[0];
  return parts(actions[changeOf(was, became)](), edit.slice, { name: (became ?? was)?.name });
}
