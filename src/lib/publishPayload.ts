import type { World, Entity, Dictionary, VrmLicense } from '@/types';
import type { CatalogKind } from '@/lib/catalogKinds';
import type { ListingVisibility } from '@/lib/publishLinks';
import type { SupporterDaysSchedule } from '@/lib/supporterScheduleEdit';
import { describePlaceholders } from '@/lib/placeholders';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { entityPlacementLetters, labelPlaceholders } from '@/lib/placementLetters';
import { entityPicture } from '@/lib/entityLook';
import { pictureFile, type RasterIO } from '@/lib/layeredFlatten';
import type { PresetOverview } from '@/lib/promptPresets';
import type { SharedPreset } from '@/lib/promptPresetShare';
import { coverData } from '@/lib/mediaImages';
import { worldMarkPicks, type MarkPick } from '@/lib/markPicks';
import { stampContent } from '@/lib/contentFormat';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/**
 * What a publish request carries, whatever kind it is. The server takes the same body for all three; only
 * where the fields come from differs, and that mapping lives here rather than in the dialog so it can be
 * read (and tested) in one place.
 */
export interface PublishPayload {
  kind: CatalogKind;
  name: string;
  /** The listing blurb. Empty is allowed for the kinds that have nothing to put here. */
  description: string;
  /** Cover art. Absent for a dictionary, and optional for a character — the server fills a placeholder. */
  thumbnail?: string;
  /** The item itself, stored verbatim and handed back on download. */
  contentData: unknown;
  /**
   * Listing tags. Sent alongside the content rather than dug out of it, because only a world keeps them
   * somewhere the server already knows to look.
   */
  tags?: string[];
  /**
   * Whether the listing is discoverable. Only a character or a dictionary may be unlisted, and omitting
   * it leaves the listing as it is — so a publish with nothing to say about visibility says nothing.
   */
  visibility?: ListingVisibility;
  /** The listing ids a world requires. Replaces the world's whole required set. Worlds only. */
  requiredDependencies?: string[];
  /** The world listing ids a component or a prompt is offered for. Replaces the whole set. */
  compatibleWorlds?: string[];
  /** The models a prompt works with. Prompts only; the server refuses a prompt with none. */
  models?: string[];
  /** Create the listing Supporter-only and pinned. New listings only; the server takes it from an admin alone. */
  supporterOnly?: boolean;
  /** The stages of a new Supporter-only Mascot or World listing. Omitted means Supporter-only with no end date. */
  supporterSchedule?: SupporterDaysSchedule;
  /** Each entity's start-picture image entry, for the server's Supporter marks. Worlds only; absent = the server approximates. */
  markPicks?: MarkPick[];
}

/**
 * A world publishes its overview: name, description, and thumbnail are all authored fields.
 *
 * The blurb goes through {@link describePlaceholders} because a listing carries no placeholder defs — this is
 * the last point where a chip can be rendered as something a browsing human can read.
 *
 * `tags` is defaulted into the content because the server reads a listing's tags from
 * `contentData.worldOverview.tags` — a world with none would otherwise publish untagged. Copied rather
 * than assigned in place: the caller's world is the live library copy, not ours to edit.
 */
export function worldPublishPayload(world: Omit<World, 'id'>): PublishPayload {
  const overview = world.worldOverview ?? {};
  const markPicks = safeMarkPicks(world);
  return {
    kind: 'world',
    name: overview.name || i18n.t(($) => $.game.publishPayload.untitledWorld),
    description: describePlaceholders(overview.description || '', allPlaceholders(world)),
    thumbnail: coverData(overview) || undefined,
    contentData: stampContent('world', { ...world, worldOverview: { ...overview, tags: overview.tags ?? [] } }),
    tags: overview.tags ?? [],
    ...(markPicks ? { markPicks } : {}),
  };
}

/** The world's mark picks, or undefined when working them out throws. */
function safeMarkPicks(world: Omit<World, 'id'>): MarkPick[] | undefined {
  try {
    return worldMarkPicks(world);
  } catch (err: unknown) {
    console.warn('Mark picks failed', err);
    return undefined;
  }
}

/**
 * A character has no `description` field — it has one description written for the player and two written
 * for the AI. The player's is what a human browsing listings wants to read; `aiSummary` is the short
 * fallback. `aiDescription` is deliberately never used: it's long and full of prompt scaffolding.
 *
 * The blurb goes through {@link describePlaceholders} against the character's carried defs — a listing stores
 * only this string, so a chip left raw here would show as its id forever.
 */
export async function entityPublishPayload(entity: Entity, libraryDetails?: { author?: string }, io?: RasterIO): Promise<PublishPayload> {
  // A Layered Image's listing art is its picture under the entity's starting values, flattened.
  const primary = entityPicture(entity);
  return {
    kind: 'entity',
    name: labelPlaceholders(entity.name, entity.placeholders, { letters: entityPlacementLetters(entity) }) || i18n.t(($) => $.game.publishPayload.unnamedCharacter),
    description: describePlaceholders(entity.playerDescription || entity.aiSummary || '', entity.placeholders),
    thumbnail: primary && await pictureFile(primary, io), // optional; the server supplies stand-in art
    contentData: stampContent('entity', libraryDetails?.author ? { ...entity, author: libraryDetails.author } : entity),
    tags: entity.tags ?? [],
  };
}

/** A dictionary has an optional note and no art at all; the server supplies the cover. The note goes through
 *  {@link describePlaceholders} for the same reason a character's does. */
export function dictionaryPublishPayload(book: Dictionary, libraryDetails?: { author?: string }): PublishPayload {
  return {
    kind: 'dictionary',
    name: book.name || i18n.t(($) => $.game.publishPayload.untitledDictionary),
    description: describePlaceholders(book.description || '', book.placeholders),
    thumbnail: book.thumbnail || undefined, // optional; the server supplies stand-in art
    contentData: stampContent('dictionary', libraryDetails?.author ? { ...book, author: libraryDetails.author } : book),
    tags: book.tags ?? [],
  };
}

/** A model's bytes and everything its file said about itself, resolved by the caller. */
export interface ModelPublishSource {
  /** The library's name for it, which is the fallback when the file names itself nothing. */
  name: string;
  /** The `.vrm` file's own bytes as a data URL. This is what the server re-reads the license from. */
  vrm: string;
  license?: VrmLicense;
  hash?: string;
  /** The model's picture, absent when there is none — the server then fills its stand-in. */
  thumbnail?: string;
}

/** "By Alice.", "By Alice and Bob.", "By Alice, Bob, and Carol." — or nothing, for a file crediting nobody. */
export function creditLine(authors: string[] | undefined): string {
  const names = authors?.filter((name) => name.trim()) ?? [];
  if (names.length === 0) return '';
  return i18n.t(($) => $.game.publishPayload.creditLine, { names: formatList(names, 'conjunction') });
}

/**
 * An Avatar publishes what its own file says: the author's title, the authors it credits, and its embedded
 * picture. There is no authored blurb and no tag field for this kind, so the description is generated and
 * the tags are empty — a listing form nobody has to fill in.
 *
 * The license rides in the content for readers of it. The server never trusts it: it re-reads the same
 * verdict out of `vrm` before storing the row.
 */
export function modelPublishPayload(model: ModelPublishSource): PublishPayload {
  return {
    kind: 'model',
    name: model.license?.title?.trim() || model.name.trim() || i18n.t(($) => $.game.publishPayload.untitledAvatar),
    description: creditLine(model.license?.authors),
    thumbnail: model.thumbnail || undefined, // optional; the server supplies stand-in art
    contentData: { vrm: model.vrm, license: model.license, hash: model.hash },
    tags: [],
  };
}

/**
 * A prompt publishes its share artifact unchanged, so one parser serves a file, a code, and a download. The
 * listing fields come from the Overview. The artifact's explicit field list keeps routing and the community
 * link out.
 */
export function promptPublishPayload(shared: SharedPreset): PublishPayload {
  const overview = shared.overview;
  return {
    kind: 'prompt',
    name: shared.name || i18n.t(($) => $.game.publishPayload.untitledPrompt),
    description: overview?.description ?? '',
    contentData: shared,
    tags: overview?.tags ?? [],
    models: overview?.models ?? [],
  };
}

/** A Mascot publishes its card data. It has no blurb or tags; the thumbnail is the Initial render or the author's own. */
export function mascotPublishPayload(name: string, card: unknown, thumbnail: string): PublishPayload {
  return { kind: 'mascot', name: name.trim() || i18n.t(($) => $.game.publishPayload.untitledMascot), description: '', thumbnail, contentData: card, tags: [] };
}

/** Why a preset can't be published yet: `models` while its Overview names no model, else null. */
export function promptPublishBlock(overview: PresetOverview | null | undefined): 'models' | null {
  return overview?.models.length ? null : 'models';
}

/**
 * The tags a listing will publish with.
 *
 * Read off the payload's own `tags` rather than out of its content: every kind carries them now, and only
 * a world keeps a copy inside `worldOverview` where the server already looks. The content is still the
 * fallback so a payload built by older code is not silently untagged.
 *
 * @param payload - A ready publish payload
 * @returns Its tags, or an empty array for one that has none
 */
export function publishTags(payload: PublishPayload): string[] {
  const overview = (payload.contentData as { worldOverview?: { tags?: unknown } })?.worldOverview;
  const tags = payload.tags ?? overview?.tags;

  return Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : [];
}
