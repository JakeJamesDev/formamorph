import { useMemo } from 'react';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { BreadcrumbPicker, type BreadcrumbPickerNode, type BreadcrumbPickerRow } from '@/components/ui/breadcrumb-picker';
import { MUTED_SENTENCE_TOKEN_CLASS } from '@/components/ui/sentence-token';
import { Meta } from '@/components/ui/typography';
import { labelPlaceholders } from '@/lib/placementLetters';
import { cn } from '@/lib/utils';
import { globalStatsOf, resolvedEntityStats } from '@/lib/statLinks';
import type { FacetSet } from '@/managers/ItemEffectsFields';
import { ModifierSentence, type StatTokenOverride } from '@/managers/ModifierSentence';
import type { OptionStatChange, OptionStatRows, StatModifierRow, World } from '@/types';

type RowsWorld = Pick<World, 'stats' | 'statGroups' | 'placeholders' | 'entities'>;

/** The stat a row names, with the entity that owns it when it is not a global stat. */
interface StatTarget {
  statId: string;
  ownerId?: string;
}

/** A stat change read as a stat sentence's row. Its place in the list is its id, since a stat change has none. */
type OptionSentenceRow = StatModifierRow & { ownerId?: string };

/** An Option's facets: Starting takes the unnamed base facet, as Value does on an item. */
const OPTION_FACETS: FacetSet = {
  choices: [
    { value: 'value', label: 'Starting Value' },
    { value: 'min', label: 'Min' },
    { value: 'max', label: 'Max' },
    { value: 'regen', label: 'Regen' },
  ],
  width: 'w-36',
};

/** The stored names of the sentence's fields, so history frames keep the stat change's paths. */
const STORED_FIELDS = { amount: 'value', facet: 'type' } as const;

const toRow = (change: OptionStatChange, index: number): OptionSentenceRow => ({
  id: String(index), kind: 'stat', statId: change.statId, amount: change.value,
  facet: !change.type || change.type === 'starting' ? 'value' : change.type,
  ...(change.ownerId ? { ownerId: change.ownerId } : {}),
});

/** `was` with the row's edits written back; an unset Starting facet stays unset. */
function fromRow(row: OptionSentenceRow, was: OptionStatChange): OptionStatChange {
  const { ownerId: _owner, type: _type, ...rest } = was;
  // A row stored with no type keeps none while it stays on Starting.
  const type = row.facet === 'value' ? (was.type && 'starting') : row.facet;
  return { ...rest, statId: row.statId, value: row.amount, ...(type ? { type } : {}), ...(row.ownerId ? { ownerId: row.ownerId } : {}) };
}

/** One key per stat target, so a row and the picker row naming its stat compare by it. */
const targetKey = ({ statId, ownerId }: StatTarget) => JSON.stringify([ownerId ?? '', statId]);

/** The stats a row can name: a World page of global stats, then a page per entity holding its own and Blueprint
 *  stats, each named in the owner form ("Wolf: Health"). */
function statTree(world: RowsWorld): { tree: BreadcrumbPickerNode<string>[]; targets: Map<string, StatTarget>; names: Map<string, string> } {
  const targets = new Map<string, StatTarget>();
  const names = new Map<string, string>();
  const row = (target: StatTarget, name: string, place: string): BreadcrumbPickerRow<string> => {
    const key = targetKey(target);
    targets.set(key, target);
    names.set(key, name);
    return { key, value: key, name, breadcrumb: [place] };
  };
  const statWorld = { stats: world.stats, statGroups: world.statGroups ?? [] };
  const globals = globalStatsOf(world.stats, statWorld.statGroups).map((s) => row({ statId: s.id }, s.name, 'World'));
  const entityPages = (world.entities ?? []).flatMap((entity): BreadcrumbPickerNode<string>[] => {
    const rows = resolvedEntityStats(statWorld, entity).map((s) => row({ statId: s.id, ownerId: entity.id }, `${entity.name}: ${s.name}`, entity.name));
    return rows.length ? [{ kind: 'page', key: `entity:${entity.id}`, heading: entity.name, children: [{ kind: 'section', rows }] }] : [];
  });
  const tree: BreadcrumbPickerNode<string>[] = [
    ...(globals.length ? [{ kind: 'page' as const, key: 'world', heading: 'World', children: [{ kind: 'section' as const, rows: globals }] }] : []),
    ...entityPages,
  ];
  return { tree, targets, names };
}

/** One Option value's stat changes under its heading, each read as a stat sentence. The stat token offers the
 *  global stats and each entity's own, and names an entity's stat with its owner. */
export function OptionStatRowsField({ when, name, rows, onChange, valueId, world }: {
  /** The heading's tail, such as "When On". Absent for a choice value. */
  when?: string;
  /** What the list is named after. */
  name: string;
  rows: OptionStatRows;
  onChange: (rows: OptionStatRows) => void;
  valueId: string;
  world: RowsWorld;
}) {
  const { placeholders } = world;
  const { tree, targets, names } = useMemo(() => statTree(world), [world]);
  const changes = rows.statChanges ?? [];
  const setChanges = (next: OptionStatChange[]) => onChange({ ...rows, statChanges: next.length ? next : undefined });
  const heading = when ? `Stat Changes ${when}` : 'Stat Changes';

  const statToken: StatTokenOverride<OptionSentenceRow> = {
    text: (row) => {
      const found = names.get(targetKey(row));
      return found ? labelPlaceholders(found, placeholders) : 'a stat';
    },
    editor: (row, onPick, frame) => {
      const key = targetKey(row);
      return (
        <div className="w-56" {...frame}>
          <BreadcrumbPicker
            tree={tree}
            value={targets.has(key) ? key : undefined}
            onPick={(picked) => {
              const target = targets.get(picked);
              if (!target) return;
              const { ownerId: _was, ...rest } = row;
              onPick({ ...rest, ...target });
            }}
            searchPlaceholder="Search stats"
            renderText={(text) => <PlaceholderText text={text} placeholders={placeholders ?? []} />}
            plainText={(text) => labelPlaceholders(text, placeholders)}
            placeholder="Select stat"
            ariaLabel="Stat"
            className="w-full min-w-0"
          />
        </div>
      );
    },
  };

  return (
    <section aria-label={`${name} ${heading}`} className="space-y-1">
      <Meta as="p" className="font-medium">{heading}</Meta>
      {changes.map((change, index) => (
        <ModifierSentence
          // A stat change has no id, and two can name one stat, so its place in the list names it.
          key={index}
          row={toRow(change, index)}
          once={false}
          statToken={statToken}
          facets={OPTION_FACETS}
          fields={STORED_FIELDS}
          list={`statRows/${valueId}/statChanges`}
          onChange={(row) => setChanges(changes.map((c, i) => (i === index ? fromRow(row, c) : c)))}
          onRemove={() => setChanges(changes.filter((_, i) => i !== index))}
        />
      ))}
      <button type="button" className={cn(MUTED_SENTENCE_TOKEN_CLASS, 'text-label')} onClick={() => setChanges([...changes, { statId: '', value: 0, type: 'starting' }])}>
        Add a modifier…
      </button>
    </section>
  );
}
