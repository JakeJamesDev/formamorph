// A world copy writes itself to its library item. A Condition whose target the copy's world lacks takes the
// target the item stores for it, so the write never clears what other worlds still bind.

import type {
  BlueprintOverride, Entity, Condition, EmbeddedLayeredImage, GalleryLink, PortableLayered, PortableLayerVariant, Requirement,
} from '@/types';
import { uniqueNamed, type Named } from './carriedBinding';
import { galleryLinks } from './entityImages';
import { mapGateLists, type GateStep } from './gates';
import { comparableGallery, type MediaLookup } from './libraryMedia';
import { mediaToken } from './mediaList';
import { isEmbeddedLayered, variantImages } from './portableLayered';
import type { PortableLink } from './portableLinks';

type Requirements = Requirement[];
/** The fields that say what a Condition names, read alike across the kinds that name something. */
type Targeted = { kind: string; id: string; name?: string; valueId?: string; valueName?: string; owner?: unknown };

const targeted = (condition: Condition): Targeted | null =>
  (condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening' ? null : condition);

/** Whether the Condition, in library form, lacks part of its target: a world names every target it holds. */
const isLost = (r: Targeted): boolean => !r.id || !r.name || (r.valueId !== undefined && (!r.valueId || !r.valueName));

const fits = (a: string | undefined, b: string | undefined): boolean => !a || !b || a === b;

/** Whether `stored` can be what `lost` named: nothing the lost one still says contradicts it. */
const canBe = (lost: Targeted, stored: Targeted): boolean =>
  lost.kind === stored.kind && !!stored.id && (lost.id ? lost.id === stored.id : fits(lost.name, stored.name))
  && (lost.valueId === undefined) === (stored.valueId === undefined)
  && (lost.valueId ? lost.valueId === stored.valueId : fits(lost.valueName, stored.valueName));

/** What the Condition asks of its target, as a key. */
const askOf = ({ id: _id, name: _name, valueId: _v, valueName: _n, owner: _o, ...ask }: Targeted): string =>
  JSON.stringify(Object.entries(ask).sort(([a], [b]) => a.localeCompare(b)));

const only = <T,>(list: readonly T[]): T | undefined => (list.length === 1 ? list[0] : undefined);

/** `requirements` with each lost target taken from `stored`: from the same place when it asks the same, else from the one
 *  Condition that fits. One that fits nothing, or two, stays lost. The same array when none is taken. */
function keptRequirements(requirements: Requirements, stored: Requirements | undefined): Requirements {
  if (!stored?.length) return requirements;
  const all = stored.flatMap((requirement) => requirement.all.flatMap((condition) => targeted(condition) ?? []));
  let changed = false;
  const next = requirements.map((requirement, r) => ({
    all: requirement.all.map((condition, c) => {
      const lost = targeted(condition);
      if (!lost || !isLost(lost)) return condition;
      const fitting = all.filter((s) => canBe(lost, s));
      const asking = fitting.filter((s) => askOf(s) === askOf(lost));
      const there = stored[r]?.all[c] && targeted(stored[r].all[c]);
      const found = there && asking.includes(there) ? there : only(asking) ?? only(fitting);
      if (!found) return condition;
      changed = true;
      const name = lost.name || found.name;
      const valueId = lost.valueId || found.valueId;
      const valueName = lost.valueName || found.valueName;
      return {
        ...condition, id: lost.id || found.id, ...(name && { name }), ...(valueId && { valueId }), ...(valueName && { valueName }),
      } as Condition;
    }),
  }));
  return changed ? next : requirements;
}

/** The one item `named` stands for in the library item: by id, else by name, since a copy can take fresh ids. */
const twin = <T extends Named>(item: Named, stored: readonly T[] | undefined): T | undefined =>
  stored?.find((s) => s.id === item.id) ?? uniqueNamed(stored ?? [], item.name) ?? undefined;

type OverriddenLink<K extends string> = PortableLink & { overrides?: Record<string, Partial<Record<K, BlueprintOverride<Requirements>>>> };

/** The stored override of `field` that the link's override of `id` pairs with. */
function heldOverride<K extends string>(
  link: OverriddenLink<K>, stored: readonly OverriddenLink<K>[] | undefined, id: string, field: K,
): BlueprintOverride<Requirements> | undefined {
  const from = stored?.find((s) => s.id === link.id) ?? only((stored ?? []).filter((s) => s.kind === link.kind && s.originalName === link.originalName));
  if (!from?.overrides) return undefined;
  const named = Object.keys(from.overrides).map((key): Named => ({ id: key, name: from.keyNames?.[key] ?? '' }));
  const key = id === link.originalId ? from.originalId : twin({ id, name: link.keyNames?.[id] ?? '' }, named)?.id;
  return key === undefined ? undefined : from.overrides[key]?.[field];
}

const imageToken = (data: string, media: MediaLookup | undefined): string =>
  (media ? mediaToken(data, undefined, media.hashes) ?? data : data);

/** What tells one gallery picture from another by its files: a Layered Image's set of Variant pictures. */
function pictureToken(link: GalleryLink, media: MediaLookup | undefined): string | undefined {
  if (isEmbeddedLayered(link)) {
    const files = new Set(variantImages(link.layered).map((data) => imageToken(data, media)));
    // A JSON array never matches a plain picture's data or hash.
    return JSON.stringify([...files].sort());
  }
  if (media) return comparableGallery([link], media)[0].media;
  return 'data' in link ? link.data : undefined;
}

const sameList = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Each entry of the content's gallery paired with its stored picture (D11). A blank entry keeps its index, as a Gate's keys count it. */
function pairedPictures(content: Entity, stored: Entity, media: MediaLookup | undefined): (GalleryLink | undefined)[] {
  const from = galleryLinks(stored);
  const theirs = from.map((link) => pictureToken(link, media));
  const entries = (content.images ?? []).map((image) => galleryLinks({ images: [image] })[0]);
  const links = entries.flatMap((link) => link ?? []);
  const ours = links.map((link) => pictureToken(link, media));
  const unchanged = sameList(ours, theirs);
  const rigs = from.flatMap((link, i) => (isEmbeddedLayered(link) ? [{ link, token: theirs[i] }] : []));

  // The stored Layered Images each entry could take, and whether by both files and name.
  const claims = links.map((link, i) => {
    if (!isEmbeddedLayered(link)) return undefined;
    const named = (rig: (typeof rigs)[number]) => rig.link.layered.name === link.layered.name;
    const sameFiles = rigs.filter((rig) => rig.token === ours[i]);
    const exact = sameFiles.filter(named);
    // A picture that another entry holds by its files is not this one's by name.
    const found = exact.length ? exact : sameFiles.length ? sameFiles : rigs.filter((rig) => named(rig) && !ours.includes(rig.token));
    return { exact: exact.length > 0, links: found.map((rig): GalleryLink => rig.link) };
  });
  // A stored image goes to one entry only, and an exact claim goes before the others.
  const taken = claims.map((claim, i) => {
    const link = claim && only(claim.links);
    const contested = link && claims.some((other, j) => j !== i && (other?.exact || !claim.exact) && other?.links.includes(link));
    return contested ? undefined : link;
  });
  const inPlace = (i: number): GalleryLink | undefined =>
    (unchanged && claims[i]?.links.includes(from[i]) && !taken.includes(from[i]) ? from[i] : undefined);

  return entries.map((link) => {
    if (!link) return undefined;
    const i = links.indexOf(link);
    if (isEmbeddedLayered(link)) return taken[i] ?? inPlace(i);
    const own = ours[i];
    if (own === undefined) return undefined;
    return from[theirs[i] === own ? i : theirs.indexOf(own)];
  });
}

/** The stored Variant for `content`'s Variant at `l`, `v`: its Layer by id, then name, and the Variant by picture, then place. */
function pairedVariant(
  content: PortableLayered, stored: PortableLayered, l: number, v: number, media: MediaLookup | undefined,
): PortableLayerVariant | undefined {
  const layer = content.layers[l];
  const held = new Set(stored.layers.map((other) => other.id));
  const taken = new Set(content.layers.map((other) => other.id));
  const rivals = content.layers.filter((other) => other.name === layer.name && !held.has(other.id));
  const from = stored.layers.find((other) => other.id === layer.id)
    ?? (rivals.length === 1 ? only(stored.layers.filter((other) => other.name === layer.name && !taken.has(other.id))) : undefined);
  if (!from) return undefined;
  const ours = layer.variants.map((variant) => imageToken(variant.data, media));
  const theirs = from.variants.map((variant) => imageToken(variant.data, media));
  const same = from.variants.filter((_, i) => theirs[i] === ours[v]);
  if (same.length === 1 && ours.indexOf(ours[v]) === ours.lastIndexOf(ours[v])) return same[0];
  return sameList(ours, theirs) ? from.variants[v] : undefined;
}

/** `content`, a world copy in library form, with each target its world lost taken from `stored`, the library
 *  item it is about to replace. */
export function keepLostTargets(content: Entity, stored: Entity, media?: MediaLookup): Entity {
  const pictures = pairedPictures(content, stored, media);
  const held = ({ path, keys, nodes }: GateStep<'entity'>): Requirements | undefined => {
    switch (path) {
      case 'enabledWhen': return stored.enabledWhen;
      case 'routines.requires': return twin(nodes[2] as Named, stored.routines)?.requires;
      case 'traits.requires': return twin(nodes[2] as Named, stored.traits)?.requires;
      case 'stats.enabledWhen': return twin(nodes[2] as Named, stored.stats)?.enabledWhen;
      case 'traitLinks.overrides.*.requires.value':
      case 'traitLinks.overrides.*.requires.blueprint':
        return heldOverride<'requires'>(nodes[2] as OverriddenLink<'requires'>, stored.traitLinks, String(keys[3]), 'requires')?.[keys[5] as 'value' | 'blueprint'];
      case 'statLinks.overrides.*.enabledWhen.value':
      case 'statLinks.overrides.*.enabledWhen.blueprint':
        return heldOverride<'enabledWhen'>(nodes[2] as OverriddenLink<'enabledWhen'>, stored.statLinks, String(keys[3]), 'enabledWhen')?.[keys[5] as 'value' | 'blueprint'];
      case 'images.requires': return pictures[Number(keys[1])]?.requires;
      case 'images.layered.layers.variants.requires': {
        const picture = pictures[Number(keys[1])];
        if (!picture || !isEmbeddedLayered(picture)) return undefined;
        const { layered } = nodes[2] as EmbeddedLayeredImage;
        return pairedVariant(layered, picture.layered, Number(keys[4]), Number(keys[6]), media)?.requires;
      }
    }
  };
  return mapGateLists('entity', content, (requirements, gate) => keptRequirements(requirements, held(gate)));
}
