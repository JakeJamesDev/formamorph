// Blueprint chips read per owner, so only text that always has an owner takes one (acceptsBlueprintChips).

import { mapChipTexts } from './chipFields';
import { blueprintIds, rootPlaceholder } from './placeholderBlueprints';
import type { PlaceholderHomesWorld } from './placeholderHomes';
import { decodePlaceholderToken, PLACEHOLDER_TOKEN_SOURCE } from './placeholders';
import type { Dictionary, Entity, Placeholder } from '@/types';
import { i18n } from '@/i18n/instance';

const TOKEN_RE = new RegExp(PLACEHOLDER_TOKEN_SOURCE, 'g');

/** A chip-bearing field, as the blueprint-chip rule reads it. */
export type ChipField =
  /** A trait's or trait group's text. `owned`: an entity holds it rather than the world. */
  | { kind: 'trait'; owned: boolean }
  /** One placeholder's own value list. */
  | { kind: 'values'; placeholderId: string }
  /** Any other chip field: entity, location, stat, lore, overview, prompt. */
  | { kind: 'text' };

/** The top of `id`'s owner chain: the placeholder whose values hold it, or itself. */
function rootOf(placeholders: readonly Placeholder[], id: string): Placeholder | undefined {
  const byId = new Map(placeholders.map((p) => [p.id, p]));
  const start = byId.get(id);
  return start && rootPlaceholder(start, byId);
}

/** True where `field` takes a blueprint chip: a world trait's or group's text, and a blueprint's or copy's
 *  values, a placeholder owned by one included. */
export function acceptsBlueprintChips(field: ChipField, world: PlaceholderHomesWorld): boolean {
  if (field.kind === 'trait') return !field.owned;
  if (field.kind === 'text') return false;
  const all = [...(world.placeholders ?? []), ...(world.entities ?? []).flatMap((e) => e.placeholders ?? [])];
  const root = rootOf(all, field.placeholderId);
  return !!root && (!!root.blueprintId || blueprintIds(world).has(root.id));
}

/** True for a chip token naming one of `blueprints`. */
export const isBlueprintChip = (token: string, blueprints: ReadonlySet<string>): boolean => {
  const id = decodePlaceholderToken(token)?.id;
  return !!id && blueprints.has(id);
};

/** `text` with every chip naming one of `blueprints` removed, the text around it kept, and how many went. */
export function dropBlueprintChips(text: string, blueprints: ReadonlySet<string>): { text: string; dropped: number } {
  if (!blueprints.size || !text) return { text, dropped: 0 };
  let dropped = 0;
  const out = text.replace(TOKEN_RE, (token) => {
    if (!isBlueprintChip(token, blueprints)) return token;
    dropped += 1;
    return '';
  });
  return { text: out, dropped };
}

/** The notice a paste, or content that arrived in a world, shows when it lost blueprint chips. */
export function blueprintChipsRemovedNotice(count: number, lostBy: 'paste' | 'arrival'): string {
  if (lostBy === 'paste') {
    return count === 1
      ? i18n.t(($) => $.game.blueprintChips.removedByPasteOne)
      : i18n.t(($) => $.game.blueprintChips.removedByPaste, { lost: count });
  }
  return count === 1
    ? i18n.t(($) => $.game.blueprintChips.removedFromNewContentOne)
    : i18n.t(($) => $.game.blueprintChips.removedFromNewContent, { count });
}

/** Drops blueprint chips from texts, counting them across every call. */
function dropper(blueprints: ReadonlySet<string>) {
  let dropped = 0;
  const text = (t: string) => {
    const out = dropBlueprintChips(t, blueprints);
    dropped += out.dropped;
    return out.text;
  };
  return { text, count: () => dropped };
}

/**
 * The entity with every blueprint chip dropped from its own text and its own placeholders' values. A copy's
 * values, and those of a placeholder a copy owns, keep theirs. Its owned traits keep theirs too: the copies
 * reconcile points them at the entity's own copies. The same entity when nothing dropped.
 */
export function dropEntityBlueprintChips(entity: Entity, blueprints: ReadonlySet<string>): { entity: Entity; dropped: number } {
  if (!blueprints.size) return { entity, dropped: 0 };
  const d = dropper(blueprints);
  const next = mapChipTexts('entity', entity, d.text, { own: false });
  const owned = entity.placeholders ?? [];
  const placeholders = owned.map((p) => (acceptsBlueprintChips({ kind: 'values', placeholderId: p.id }, { placeholders: owned })
    ? p : mapChipTexts('placeholder', p, d.text)));
  if (!d.count()) return { entity, dropped: 0 };
  return { entity: entity.placeholders ? { ...next, placeholders } : next, dropped: d.count() };
}

/** The book with every blueprint chip dropped from its entries and its own placeholders' values. The same
 *  book when nothing dropped. */
export function dropBookBlueprintChips(book: Dictionary, blueprints: ReadonlySet<string>): { book: Dictionary; dropped: number } {
  if (!blueprints.size) return { book, dropped: 0 };
  const d = dropper(blueprints);
  const next: Dictionary = {
    ...book,
    entries: book.entries.map((e) => mapChipTexts('entry', e, d.text)),
    ...(book.placeholders ? { placeholders: book.placeholders.map((p) => mapChipTexts('placeholder', p, d.text)) } : {}),
  };
  return d.count() ? { book: next, dropped: d.count() } : { book, dropped: 0 };
}
