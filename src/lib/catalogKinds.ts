import { ScrollText, type LucideIcon } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { i18n } from '@/i18n/instance';

/**
 * What a community listing can be. Mirrors the server's `config/kinds` — keep the two in step.
 *
 * The local library calls these worlds/entities/dictionaries (plural, see MainMenu's `cardType`); the
 * server names a single row's kind (singular). `CARD_TYPE_BY_KIND` bridges the two so neither side has to
 * adopt the other's vocabulary.
 */
/* eslint-disable no-restricted-syntax -- kind ids; the list defines their union */
export const CATALOG_KINDS = ['world', 'entity', 'dictionary', 'model', 'prompt', 'mascot'] as const;
/* eslint-enable no-restricted-syntax */

export type CatalogKind = (typeof CATALOG_KINDS)[number];

/**
 * What a list request may ask for: one kind, or the opt-in `'all'`.
 *
 * `'all'` exists because the browser fetches the whole catalog in one request and splits it locally. It is
 * a query value only — never a row's kind — and it must be asked for by name, which is what keeps a client
 * that predates kinds seeing worlds only.
 */
export type CatalogKindQuery = CatalogKind | 'all';

/**
 * The `kind` value a request sends. `'all'` goes out as this build's kinds by name: the server's own `all`
 * covers only the kinds older clients know.
 */
export const kindParam = (kind: CatalogKindQuery): string => (kind === 'all' ? CATALOG_KINDS.join(',') : kind);

/** A kind the local library has a tab for. Prompt and Mascot presets live in Settings instead. */
export type LibraryCatalogKind = Exclude<CatalogKind, 'prompt' | 'mascot'>;

/** The local library's tab value for each kind that has one. */
/* eslint-disable no-restricted-syntax -- library tab ids and kind ids */
export const CARD_TYPE_BY_KIND: Record<LibraryCatalogKind, 'worlds' | 'entities' | 'dictionaries' | 'models'> = {
  world: 'worlds',
  entity: 'entities',
  dictionary: 'dictionaries',
  model: 'models',
};

/** The kind behind each local library tab. */
export const KIND_BY_CARD_TYPE = {
  worlds: 'world',
  entities: 'entity',
  dictionaries: 'dictionary',
  models: 'model',
} as const satisfies Record<string, CatalogKind>;
/* eslint-enable no-restricted-syntax */

/** Player-facing name for a kind, singular and plural. */
export const KIND_LABELS: Record<CatalogKind, { readonly one: string; readonly many: string }> = {
  world: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.world.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.world.many); },
  },
  entity: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.entity.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.entity.many); },
  },
  dictionary: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.dictionary.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.dictionary.many); },
  },
  // The kind id keeps the library's own `models` spelling, because `avatar` in code means Profile
  // Picture on both sides of the wire. The player-facing word is Avatar.
  model: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.model.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.model.many); },
  },
  mascot: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.mascot.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.mascot.many); },
  },
  prompt: {
    get one() { return i18n.t(($) => $.shared.catalogKinds.prompt.one); },
    get many() { return i18n.t(($) => $.shared.catalogKinds.prompt.many); },
  },
};

/** The kinds' names as the help prompt's surface labels read them: fixed English (Q7). */
/* eslint-disable no-restricted-syntax -- prompt copy (Q7); the account site imports this file, so no fixedEnglish */
export const FIXED_KIND_LABELS: Record<CatalogKind, { one: string; many: string }> = {
  world: { one: 'World', many: 'Worlds' },
  entity: { one: 'Entity', many: 'Entities' },
  dictionary: { one: 'Dictionary', many: 'Dictionaries' },
  model: { one: 'Avatar', many: 'Avatars' },
  mascot: { one: 'Mascot', many: 'Mascots' },
  prompt: { one: 'Prompt', many: 'Prompts' },
};
/* eslint-enable no-restricted-syntax */

/** The icon one item of each kind wears, such as a prompt's card art. */
export const KIND_ICONS: Record<CatalogKind, LucideIcon> = {
  world: ELEMENT_ICONS.world,
  entity: ELEMENT_ICONS.entity,
  dictionary: ELEMENT_ICONS.dictionary,
  model: ELEMENT_ICONS.avatar,
  mascot: ELEMENT_ICONS.mascot,
  prompt: ScrollText,
};

/** The icon a tab or section listing many of a kind wears: the browser's sections and profile tabs. */
export const KIND_TAB_ICONS: Record<CatalogKind, LucideIcon> = { ...KIND_ICONS, entity: ELEMENT_ICONS.entities };

/** Whether a kind's listings carry cover art. A prompt shows its kind icon instead. */
export const kindHasThumbnail = (kind: CatalogKind): boolean => kind !== 'prompt';

/** Whether a kind draws Morph art when it has no real picture: entities and Avatars. */
export const kindHasMorphArt = (kind: CatalogKind): boolean => kind === 'entity' || kind === 'model';

/** Whether a listing draws Morph art: an entity or Avatar whose stored thumbnail the server marks as its stand-in. */
export const showsMorphArt = (record: { kind?: string; placeholder?: unknown }): boolean =>
  kindHasMorphArt(kindOf(record)) && record.placeholder === true;

/** A listing's kind, defaulting rows that predate the column (or a server that omits it) to 'world'. */
export function kindOf(record: { kind?: string }): CatalogKind {
  return (CATALOG_KINDS as readonly string[]).includes(record.kind ?? '')
    ? (record.kind as CatalogKind)
    : 'world';
}

/** The model names a listing says it works with. Only prompts carry any; a malformed field reads as none. */
export function listingModels(record: { models?: unknown }): string[] {
  return Array.isArray(record.models) ? record.models.filter((m): m is string => typeof m === 'string' && m !== '') : [];
}

/** A listing's tags; a malformed field reads as none. */
export function listingTags(record: { tags?: unknown }): string[] {
  return Array.isArray(record.tags) ? record.tags.filter((t): t is string => typeof t === 'string') : [];
}

/** The app version a listing was made for, or null when the server sent none. */
export function listingAppVersion(record: { app_version?: unknown }): string | null {
  return typeof record.app_version === 'string' && record.app_version !== '' ? record.app_version : null;
}
