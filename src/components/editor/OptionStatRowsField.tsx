import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { BreadcrumbPicker, type BreadcrumbPickerNode, type BreadcrumbPickerRow } from '@/components/ui/breadcrumb-picker';
import { MUTED_SENTENCE_TOKEN_CLASS } from '@/components/ui/sentence-token';
import { Meta } from '@/components/ui/typography';
import { labelPlaceholders } from '@/lib/placementLetters';
import { cn } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import { globalStatsOf, resolvedEntityStats } from '@/lib/statLinks';
import type { FacetSet } from '@/managers/ItemEffectsFields';
import { ModifierSentence, type StatTokenOverride } from '@/managers/ModifierSentence';
import type { OptionModifierRow, OptionStatRows, Stat, World } from '@/types';

type RowsWorld = Pick<World, 'stats' | 'statGroups' | 'placeholders' | 'entities'>;

/** The stat a row names, with the entity that owns it when it is not a global stat. */
interface StatTarget {
  statId: string;
  ownerId?: string;
}

/** An Option's facets: Starting Value takes the unnamed base facet, as Value does on an item. */
const OPTION_FACETS: FacetSet = {
  choices: [
    { value: 'value', get label() { return i18n.t(($) => $.editor.optionStatRowsField.startingValue); } },
    { value: 'min', get label() { return i18n.t(($) => $.editor.optionStatRowsField.min); } },
    { value: 'max', get label() { return i18n.t(($) => $.editor.optionStatRowsField.max); } },
    { value: 'regen', get label() { return i18n.t(($) => $.editor.optionStatRowsField.regen); } },
  ],
  width: 'w-36',
};

/** One key per stat target, so a row and the picker row naming its stat compare by it. */
const targetKey = ({ statId, ownerId }: StatTarget) => JSON.stringify([ownerId ?? '', statId]);

/** The stats a row can name: a World page of global stats, then a page per entity holding its own and Blueprint
 *  stats, each named in the owner form ("Wolf: Health"). */
function statTree(world: RowsWorld, t: TFunction<'editor'>): { tree: BreadcrumbPickerNode<string>[]; targets: Map<string, StatTarget>; names: Map<string, string>; stats: Map<string, Stat> } {
  const targets = new Map<string, StatTarget>();
  const names = new Map<string, string>();
  const stats = new Map<string, Stat>();
  const row = (target: StatTarget, stat: Stat, name: string, place: string): BreadcrumbPickerRow<string> => {
    const key = targetKey(target);
    targets.set(key, target);
    names.set(key, name);
    stats.set(key, stat);
    return { key, value: key, name, breadcrumb: [place] };
  };
  const statWorld = { stats: world.stats, statGroups: world.statGroups ?? [] };
  const worldWord = t(($) => $.editor.optionStatRowsField.world);
  const globals = globalStatsOf(world.stats, statWorld.statGroups).map((s) => row({ statId: s.id }, s, s.name, worldWord));
  const entityPages = (world.entities ?? []).flatMap((entity): BreadcrumbPickerNode<string>[] => {
    const rows = resolvedEntityStats(statWorld, entity).map((s) => row({ statId: s.id, ownerId: entity.id }, s, t(($) => $.editor.optionStatRowsField.ownerStat, { owner: entity.name, stat: s.name }), entity.name));
    return rows.length ? [{ kind: 'page', key: `entity:${entity.id}`, heading: entity.name, children: [{ kind: 'section', rows }] }] : [];
  });
  const tree: BreadcrumbPickerNode<string>[] = [
    ...(globals.length ? [{ kind: 'page' as const, key: 'world', heading: worldWord, children: [{ kind: 'section' as const, rows: globals }] }] : []),
    ...entityPages,
  ];
  return { tree, targets, names, stats };
}

/** One Option value's stat rows under its heading, each read as a stat sentence. The stat token offers the
 *  global stats and each entity's own, and names an entity's stat with its owner. */
export function OptionStatRowsField({ when, name, rows, onChange, list, world }: {
  /** The heading's tail, such as "When On". Absent for a choice value. */
  when?: string;
  /** What the list is named after. */
  name: string;
  rows: OptionStatRows;
  onChange: (rows: OptionStatRows) => void;
  /** The record field the rows' history frames sit under. */
  list: string;
  world: RowsWorld;
}) {
  const { t } = useTranslation('editor');
  const { placeholders } = world;
  const { tree, targets, names, stats } = useMemo(() => statTree(world, t), [world, t]);
  const modifiers = rows.modifiers ?? [];
  const setModifiers = (next: OptionModifierRow[]) => onChange({ ...rows, modifiers: next.length ? next : undefined });
  const heading = when
    ? t(($) => $.editor.optionStatRowsField.statChangesWhen, { when })
    : t(($) => $.editor.optionStatRowsField.statChanges);
  const blankRow = (): OptionModifierRow => ({ id: randomUUID(), kind: 'stat', statId: '', facet: 'value', amount: 0 });

  const statToken: StatTokenOverride<OptionModifierRow> = {
    text: (row) => {
      const found = names.get(targetKey(row));
      return found ? labelPlaceholders(found, placeholders) : t(($) => $.editor.optionStatRowsField.aStat);
    },
    stat: (row) => stats.get(targetKey(row)),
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
            searchPlaceholder={t(($) => $.editor.optionStatRowsField.searchStats)}
            renderText={(text) => <PlaceholderText text={text} placeholders={placeholders ?? []} />}
            plainText={(text) => labelPlaceholders(text, placeholders)}
            placeholder={t(($) => $.editor.optionStatRowsField.selectStat)}
            ariaLabel={t(($) => $.editor.optionStatRowsField.stat)}
            className="w-full min-w-0"
          />
        </div>
      );
    },
  };

  return (
    <section aria-label={t(($) => $.editor.optionStatRowsField.sectionName, { name, heading })} className="space-y-1">
      <Meta as="p" className="font-medium">{heading}</Meta>
      {modifiers.map((row) => (
        <ModifierSentence
          key={row.id}
          row={row}
          once={false}
          statToken={statToken}
          facets={OPTION_FACETS}
          list={list}
          onChange={(next) => setModifiers(modifiers.map((m) => (m.id === row.id ? next : m)))}
          onRemove={() => setModifiers(modifiers.filter((m) => m.id !== row.id))}
        />
      ))}
      <button type="button" className={cn(MUTED_SENTENCE_TOKEN_CLASS, 'text-label')} onClick={() => setModifiers([...modifiers, blankRow()])}>
        {t(($) => $.editor.optionStatRowsField.addModifier)}
      </button>
    </section>
  );
}
