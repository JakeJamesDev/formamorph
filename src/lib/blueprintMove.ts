// Refusing a move across the Blueprints edge: every Chip Field and Pin that names a placeholder, each on its side.

import { i18n } from '@/i18n/instance';
import { worldChipRecords, type ChipWorld, type WorldChipRecord } from './chipWorld';
import { blueprintIds, copyName, rootPlaceholder } from './placeholderBlueprints';
import { allPlaceholders, placeholderHomeIndex, type PlaceholderHomesWorld } from './placeholderHomes';
import { allPinRows, isBlueprintSideSource, ownedName, strandedLinkPins, type PinEditorWorld, type PinSourceRef } from './placeholderPins';
import { directChipTargets } from './placeholders';
import type { Entity, Placeholder, StatUpdate, WorldOption } from '@/types';

/** The world a blueprint move reads: every list a chip or a pin can sit in. */
export interface BlueprintUseWorld extends PlaceholderHomesWorld, ChipWorld {
  statUpdates?: StatUpdate[];
  options?: WorldOption[];
}

/** What names a placeholder, as a refusal lists it. */
export interface BlueprintUse {
  kind: 'trait' | 'blueprint' | 'copy' | 'entity' | 'item' | 'location' | 'connection' | 'stat' | 'stat-group'
    | 'stat-update' | 'entry' | 'overview' | 'option' | 'placeholder';
  name: string;
}

/** A refused move: the placeholders it would carry across the group's edge, and what ties them to their
 *  side. `out`: blueprint-side text uses them, or their values `reach` blueprints that stay. `into`:
 *  world-side text uses them. */
export interface BlueprintRefusal {
  reason: 'out' | 'into';
  names: string[];
  uses: BlueprintUse[];
  reaches?: string[];
}

/** One text or pin that names placeholders. `root` is the top-level placeholder a value source belongs to, so
 *  the values of a moving placeholder move with it. */
interface UseSource {
  use: BlueprintUse;
  blueprintSide: boolean;
  root?: string;
  ids: Set<string>;
}

const owned = (owner: Entity | undefined, name: string): string => (owner ? ownedName(owner.name, name) : name);

/** Every record that can name a placeholder, each on its side of the Blueprints edge. */
function sourcesOfUse(world: BlueprintUseWorld, blueprints: ReadonlySet<string>): UseSource[] {
  const out: UseSource[] = [];
  const add = (use: BlueprintUse, blueprintSide: boolean, ids: Set<string>, root?: string) => {
    if (ids.size) out.push({ use, blueprintSide, ids, ...(root ? { root } : {}) });
  };

  const all = allPlaceholders(world);
  const byId = new Map(all.map((p) => [p.id, p]));
  const homes = placeholderHomeIndex(world);
  const ownerNames = new Map([...(world.entities ?? []), ...(world.dictionaries ?? [])].map((o) => [o.id, o.name]));
  /** A placeholder's values as a use, with the side its top-level placeholder gives it. */
  const valueSource = (p: Placeholder) => {
    const root = rootPlaceholder(p, byId);
    // eslint-disable-next-line i18next/no-literal-string -- use kind ids
    const kind = blueprints.has(root.id) ? 'blueprint' : root.blueprintId ? 'copy' : 'placeholder';
    const home = homes.get(root.id);
    const ownerName = home && home.kind !== 'world' ? ownerNames.get(home.ownerId) ?? '' : '';
    const name = kind === 'copy' ? copyName(ownerName, byId.get(root.blueprintId ?? '')?.name ?? root.name)
      : root === p ? p.name : `${root.name} › ${p.name}`;
    return { use: { kind, name } as BlueprintUse, blueprintSide: kind !== 'placeholder', root };
  };
  const locationName = (id: string) => world.locations?.find((l) => l.id === id)?.name ?? '';

  const describe = (ref: WorldChipRecord): BlueprintUse => {
    switch (ref.kind) {
      case 'entity': return { kind: 'entity', name: ref.record.name };
      case 'item': return { kind: 'item', name: ref.record.name };
      case 'location': return { kind: 'location', name: ref.record.name };
      case 'connection':
        return { kind: 'connection', name: i18n.t(($) => $.editor.bench.rules.travelHintItem, { from: locationName(ref.from), to: locationName(ref.to) }) };
      case 'trait':
      case 'traitGroup': return { kind: 'trait', name: owned(ref.owner, ref.record.name) };
      case 'stat': return { kind: 'stat', name: owned(ref.owner, ref.record.name) };
      case 'statLink': return { kind: 'stat', name: owned(ref.owner, ref.record.originalName) };
      case 'statGroup': return { kind: 'stat-group', name: owned(ref.owner, ref.record.name) };
      case 'entry': return { kind: 'entry', name: ref.record.name || ref.record.key?.[0] || '' };
      case 'overview': return { kind: 'overview', name: ref.record.name || i18n.t(($) => $.game.placeholderBlueprints.overview) };
      case 'placeholder':
      case 'copy': return valueSource(ref.record).use;
    }
  };

  for (const ref of worldChipRecords(world)) {
    const ids = directChipTargets(ref.texts);
    if (ref.kind === 'placeholder') {
      const { use, blueprintSide, root } = valueSource(ref.record);
      if (ref.record === root && root.blueprintId) ids.add(root.blueprintId);
      add(use, blueprintSide, ids, root.id);
    } else if (ref.kind === 'copy') {
      // A reworded value is blueprint-side, whatever holds the copy.
      add(describe(ref), true, ids, rootPlaceholder(ref.record, byId).id);
    } else {
      // Only a world trait or group is blueprint-side.
      add(describe(ref), (ref.kind === 'trait' || ref.kind === 'traitGroup') && !ref.owner, ids);
    }
  }
  // The world's player description and old stat updates take no chips, but a stored one reads as world-side.
  const overview = world.worldOverview;
  if (overview) add(describe({ kind: 'overview', record: overview, texts: [] }), false, directChipTargets([overview.description ?? '']));
  for (const update of world.statUpdates ?? []) {
    add({ kind: 'stat-update', name: update.name }, false, directChipTargets([update.prompt ?? '']));
  }

  addPinSources(world, all, add, valueSource);
  return out;
}

/** Every Pin, on the side the Pin rules give its source. */
function addPinSources(
  world: BlueprintUseWorld, all: Placeholder[],
  add: (use: BlueprintUse, blueprintSide: boolean, ids: Set<string>, root?: string) => void,
  valueSource: (p: Placeholder) => { use: BlueprintUse; root: Placeholder },
): void {
  const editor: PinEditorWorld = {
    traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities: world.entities ?? [],
    locations: world.locations ?? [], stats: world.stats ?? [], statGroups: world.statGroups ?? [],
    options: world.options ?? [], placeholderGroups: world.placeholderGroups ?? [], placeholders: all,
  };
  const entity = (id: string | undefined) => (id ? world.entities?.find((e) => e.id === id) : undefined);
  const describe = (source: PinSourceRef): { use: BlueprintUse; root?: string } => {
    switch (source.kind) {
      case 'trait': {
        const owner = entity(source.link?.ownerId) ?? world.entities?.find((e) => e.traits?.some((t) => t.id === source.id));
        const trait = [...(owner?.traits ?? []), ...(world.traits ?? [])].find((t) => t.id === source.id);
        return { use: { kind: 'trait', name: owned(owner, trait?.name ?? '') } };
      }
      case 'location': return { use: { kind: 'location', name: world.locations?.find((l) => l.id === source.id)?.name ?? '' } };
      case 'descriptor': {
        const owner = entity(source.ownerId);
        const link = owner?.statLinks?.find((l) => l.id === source.linkId);
        const stat = (owner && !link ? owner.stats : world.stats)?.find((s) => s.id === source.statId);
        return { use: { kind: 'stat', name: owned(owner, stat?.name ?? link?.originalName ?? '') } };
      }
      case 'option': return { use: { kind: 'option', name: world.options?.find((o) => o.id === source.optionId)?.name ?? '' } };
      case 'value': {
        const holder = all.find((p) => p.id === source.placeholderId)!;
        const { use, root } = valueSource(holder);
        return { use, root: root.id };
      }
    }
  };

  const listed = allPinRows(editor);
  for (const { source, pin } of listed) {
    const { use, root } = describe(source);
    add(use, isBlueprintSideSource(editor, source), new Set([pin.placeholderId]), root);
  }
  // A Link's original is a Blueprint, so a Pin it still stores is blueprint-side.
  for (const { entity: owner, link, pin } of strandedLinkPins(editor, new Set(listed.map((row) => row.pin)))) {
    add({ kind: link.kind === 'trait' ? 'trait' : 'stat', name: owned(owner, link.originalName) }, true, new Set([pin.placeholderId]));
  }
}

/** Each use once, in source order. */
const distinct = (uses: BlueprintUse[]): BlueprintUse[] => {
  const seen = new Set<string>();
  return uses.filter((u) => {
    const key = `${u.kind}\u0000${u.name}`;
    return !seen.has(key) && !!seen.add(key);
  });
};

/**
 * Why the lists in `after` may not replace `before`, or null when they may. A placeholder that leaves the
 * Blueprints group (moved, nested, sent to an owner, or its folder or the group removed) must not be used
 * by blueprint-side text, and its own values must not name a blueprint that stays. A placeholder that joins
 * must not be named by world-side text. Sources that move with it are its own.
 */
export function blueprintMoveRefusal(before: BlueprintUseWorld, after: PlaceholderHomesWorld): BlueprintRefusal | null {
  const was = blueprintIds(before);
  const now = blueprintIds({ ...before, ...after });
  const leaving = new Set([...was].filter((id) => !now.has(id)));
  const joining = new Set([...now].filter((id) => !was.has(id)));
  if (!leaving.size && !joining.size) return null;
  const sources = sourcesOfUse(before, was);
  const nameOf = (ids: ReadonlySet<string>) => (before.placeholders ?? []).filter((p) => ids.has(p.id)).map((p) => p.name);
  const hits = (source: UseSource, ids: ReadonlySet<string>) => [...ids].some((id) => source.ids.has(id));
  const moving = (source: UseSource, ids: ReadonlySet<string>) => !!source.root && ids.has(source.root);

  if (leaving.size) {
    const uses = sources.filter((s) => s.blueprintSide && !moving(s, leaving) && hits(s, leaving)).map((s) => s.use);
    const staying = new Set([...was].filter((id) => !leaving.has(id)));
    const reached = new Set(sources.filter((s) => moving(s, leaving)).flatMap((s) => [...s.ids].filter((id) => staying.has(id))));
    if (uses.length || reached.size) {
      return { reason: 'out', names: nameOf(leaving), uses: distinct(uses), ...(reached.size ? { reaches: nameOf(reached) } : {}) };
    }
  }
  if (joining.size) {
    const uses = sources.filter((s) => !s.blueprintSide && !moving(s, joining) && hits(s, joining)).map((s) => s.use);
    if (uses.length) return { reason: 'into', names: nameOf(joining), uses: distinct(uses) };
  }
  return null;
}
