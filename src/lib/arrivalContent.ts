/**
 * How content arriving in the library compares with the item it holds, and how a card replaces one.
 * Every error falls on "different", never on "same".
 */
import { buildDictionaryFile, parseDictionaryFile } from '@/lib/dictionaryFile';
import { galleryLinks } from '@/lib/entityImages';
import { asCardPixels, buildEntityCardData, parseEntityCardData } from '@/lib/entityFile';
import { webpPictureKey } from '@/lib/entityCard';
import { readCarriedVrm, type PortableEntity } from '@/lib/entityVrmCarry';
import { assetHash } from '@/lib/libraryVrm';
import { dataUrlMime } from '@/lib/imageBytes';
import { entityPicture } from '@/lib/entityLook';
import { FLAT_LOSSLESS, pictureFile } from '@/lib/layeredFlatten';
import { isEmbeddedLayered } from '@/lib/portableLayered';
import { morphCardImage } from '@/lib/morphArtCanvas';
import { carriedBlueprints } from '@/lib/blueprintTravel';
import { carriedPlaceholders, sharedPlaceholdersUsed } from '@/lib/placeholderHomes';
import { chipTexts, stable, type LinkableContent } from '@/lib/linkedContent';
import type { ComponentFileLinks } from '@/lib/componentFileLinks';
import ModelStorageService from '@/services/ModelStorageService';
import type { Entity, Opening } from '@/types';

/** A listing carries every field; a file holds what the held item would export. */
export type ArrivalOrigin = { kind: 'listing' } | ({ kind: 'file' } & CardArrival);

/** The entity fields a card has no place for. A compare leaves them out and a replacement keeps the held values. */
/* eslint-disable no-restricted-syntax -- field names, not text */
export const CARD_OMITTED_FIELDS = [
  'id', 'personaOnly', 'customPersona', 'body', 'strangerName', 'strangerDescription', 'sound', 'model', 'locations',
  'kind', 'routines', 'knownIn', 'relationships', 'groupId', 'order', 'traitPlacement', 'statPlacement',
  'locationRefs', 'link',
] as const satisfies readonly (keyof Entity)[];
/* eslint-enable no-restricted-syntax */

/** Whether `incoming` holds the content `held` does, judged as `origin` can carry it. */
export async function sameArrivingContent(
  incoming: LinkableContent, held: LinkableContent, origin: ArrivalOrigin,
): Promise<boolean> {
  try {
    if (origin.kind === 'listing') return await comparable(incoming) === await comparable(held, true);
    if ('entries' in held || 'entries' in incoming) {
      return 'entries' in held && await comparable(incoming) === await comparable(parseDictionaryFile(buildDictionaryFile(held)));
    }
    const [arrived, exported] = await Promise.all([
      withoutGeneratedArt(incoming, origin.links, origin.artPortrait),
      exportedForm(held, origin.links).then((form) => withoutGeneratedArt(form, origin.links)),
    ]);
    return await comparable(arrived) === await comparable(exported, true);
  } catch (error) {
    console.error('Could not compare the arriving content:', error);
    return false;
  }
}

/** `held` as a card of it reads back, with the Avatar pick it holds. */
async function exportedForm(held: Entity, links: ComponentFileLinks): Promise<Entity> {
  const primary = entityPicture(held);
  const file = primary && await pictureFile(primary, undefined, FLAT_LOSSLESS);
  const form = parseEntityCardData(buildEntityCardData(held, undefined, links), file ? await asCardPixels(file) : undefined);
  return held.vrmPick ? { ...form, vrmPick: held.vrmPick } : form;
}

const pictureKey = async (data: string): Promise<string> => (dataUrlMime(data) === 'image/webp'
  ? webpPictureKey(new Uint8Array(await (await fetch(data)).arrayBuffer())) ?? data
  : data);

/** Whether the portrait is the art an export of the entity draws. Unsure reads as a real portrait. */
export async function hasGeneratedArt(entity: Entity, links: ComponentFileLinks): Promise<boolean> {
  const seed = links.source?.sourceId || links.source?.libraryId;
  const [primary] = galleryLinks(entity);
  if (!seed || !primary || isEmbeddedLayered(primary) || !('data' in primary)) return false;
  try {
    const art = await asCardPixels(await morphCardImage(seed, entity.name, carriedPlaceholders(entity)));
    return await pictureKey(art) === await pictureKey(primary.data);
  } catch (error) {
    console.warn('Could not draw the card art to compare:', error);
    return false;
  }
}

async function withoutGeneratedArt(entity: Entity, links: ComponentFileLinks, known?: boolean): Promise<Entity> {
  if (!(known ?? await hasGeneratedArt(entity, links))) return entity;
  const { images: _art, ...rest } = entity;
  const extras = galleryLinks(entity).slice(1);
  return extras.length ? { ...rest, images: extras } : rest;
}

/**
 * The Avatar an entity picks, by its file's hash. A commit drops an arriving pick this library lacks, so it reads
 * as none; a held one is still the player's choice, so it matches nothing.
 */
async function avatarToken({ vrm, vrmPick }: PortableEntity, held: boolean): Promise<string | undefined> {
  const carried = readCarriedVrm(vrm);
  if (carried) return `avatar:${await assetHash(carried.file)}`; // eslint-disable-line i18next/no-literal-string -- a compare token
  if (vrmPick?.kind !== 'library') return vrmPick?.kind;
  const hash = (await ModelStorageService.getModelHashes()).get(vrmPick.id)?.hash;
  if (!hash) return held ? `missing:${vrmPick.id}` : undefined; // eslint-disable-line i18next/no-literal-string -- a compare token
  return `avatar:${hash}`; // eslint-disable-line i18next/no-literal-string -- a compare token
}

/** One side of a compare as text: ids a carry mints are left out, pictures lose their embedded card, and the Avatar
 *  is its file's hash. `held` is the library's side. */
async function comparable(item: LinkableContent, held = false): Promise<string> {
  if ('entries' in item) {
    const { id: _book, entries, ...book } = item;
    return JSON.stringify(stable({ ...book, entries: entries.map(({ id: _entry, ...entry }) => entry) }));
  }
  const { id: _id, images: _images, vrm: _vrm, vrmPick: _pick, ...rest } = item as PortableEntity;
  const avatar = await avatarToken(item, held);
  const images = await Promise.all(galleryLinks(item).map(async (link) => (
    'data' in link ? { ...link, data: await pictureKey(link.data) } : link
  )));
  // Ids are replaced before the keys are sorted, so weights keyed by opening id sort alike on both sides.
  const byPosition = new Map((item.openings ?? []).map((opening, index) => [opening.id, `opening#${index}`])); // eslint-disable-line i18next/no-literal-string -- a compare token
  return JSON.stringify(stable(withRewrittenIds({ ...rest, ...(avatar ? { avatar } : {}), ...(images.length ? { images } : {}) }, byPosition)));
}

/** `value` with every occurrence of each old id rewritten. */
function withRewrittenIds<T>(value: T, ids: ReadonlyMap<string, string>): T {
  if (!ids.size) return value;
  let text = JSON.stringify(value);
  for (const [from, to] of ids) text = text.replaceAll(JSON.stringify(from), JSON.stringify(to));
  return JSON.parse(text) as T;
}

const sameOpening = (a: Opening, b: Opening): boolean =>
  a.kind === b.kind && a.name === b.name && a.text === b.text && !!a.self === !!b.self
  && a.time === b.time && a.weather === b.weather;

/** The held id each arriving opening keeps: by the id the card carried, else by identical content. */
function heldOpeningIds(
  arriving: readonly Opening[], held: readonly Opening[], openingIds: ReadonlyMap<string, string>,
): Map<string, string> {
  const carried = new Map([...openingIds].map(([cardId, freshId]) => [freshId, cardId]));
  const free = new Map(held.map((opening) => [opening.id, opening]));
  const out = new Map<string, string>();
  const take = (opening: Opening, match: Opening | undefined) => {
    if (!match) return;
    out.set(opening.id, match.id);
    free.delete(match.id);
  };
  for (const opening of arriving) take(opening, free.get(carried.get(opening.id) ?? ''));
  for (const opening of arriving) {
    if (!out.has(opening.id)) take(opening, [...free.values()].find((other) => sameOpening(opening, other)));
  }
  return out;
}

export interface CardArrival {
  links: ComponentFileLinks;
  /** The card's opening ids, each mapped to the fresh id the parsed card holds. */
  openingIds?: ReadonlyMap<string, string>;
  /** {@link hasGeneratedArt} of the picture as the file holds it, for a caller that resizes it first. */
  artPortrait?: boolean;
}

/** The card's content, with the held item's card-omitted fields and matching opening ids. */
export async function mergeCardIntoHeld(
  card: Entity, held: Entity, { links, openingIds = new Map(), artPortrait }: CardArrival,
): Promise<Entity> {
  const arrived = await withoutGeneratedArt(card, links, artPortrait);
  const matched = withRewrittenIds(arrived, heldOpeningIds(arrived.openings ?? [], held.openings ?? [], openingIds));
  const merged: Record<string, unknown> = { ...matched };
  const kept: Record<string, unknown> = {};
  for (const field of CARD_OMITTED_FIELDS) {
    delete merged[field];
    if (held[field] !== undefined) kept[field] = held[field];
  }
  // The spread of a card and held fields of Entity is an Entity again.
  return withKeptFieldPlaceholders({ ...merged, ...kept } as unknown as Entity, held, kept);
}

/** The merged entity with the placeholders only its kept fields use, which the card's lists leave out. */
function withKeptFieldPlaceholders(merged: Entity, held: Entity, kept: Record<string, unknown>): Entity {
  const have = new Set(carriedPlaceholders(merged).map((p) => p.id));
  const pool = carriedPlaceholders(held);
  const texts = chipTexts({ ...kept, id: held.id, name: '' });
  // A copy's reworded values reach placeholders of their own.
  const reworded = sharedPlaceholdersUsed(texts, [], pool)
    .flatMap((p) => Object.values(p.valueOverrides ?? {}).flatMap((o) => (o.text ? [o.text.value] : [])));
  const missing = sharedPlaceholdersUsed([...texts, ...reworded], [], pool).filter((p) => !have.has(p.id));
  if (!missing.length) return merged;
  const owned = new Set((held.placeholders ?? []).map((p) => p.id));
  const mine = missing.filter((p) => owned.has(p.id));
  const shared = missing.filter((p) => !owned.has(p.id));
  const blueprints = carriedBlueprints({ placeholders: mine, blueprints: held.blueprints }, [])
    .filter((b) => !merged.blueprints?.some((other) => other.id === b.id));
  return {
    ...merged,
    ...(blueprints.length ? { blueprints: [...(merged.blueprints ?? []), ...blueprints] } : {}),
    ...(mine.length ? { placeholders: [...(merged.placeholders ?? []), ...mine] } : {}),
    ...(shared.length ? { sharedPlaceholders: [...(merged.sharedPlaceholders ?? []), ...shared] } : {}),
  };
}
