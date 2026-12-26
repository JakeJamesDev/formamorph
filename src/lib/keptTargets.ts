// A world copy writes itself to its library item. A Condition whose target the copy's world lacks takes the
// target the item stores for it, so the write never clears what other worlds still bind.

import type { BlueprintOverride, Entity, Condition, GalleryLink, Requirement } from '@/types';
import { uniqueNamed, type Named } from './carriedBinding';
import { galleryLinks } from './entityImages';
import { mapGateLists, type GateStep } from './gates';
import { comparableGallery, type MediaLookup } from './libraryMedia';
import { isEmbeddedLayered, mapVariants, sorted } from './portableLayered';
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

/** What tells one picture from another. A Layered Image is read without its Variants' rules, since a lost target
 *  in one must not keep the two apart. */
function pictureTokens(links: readonly GalleryLink[], media: MediaLookup | undefined): (string | undefined)[] {
  const bare = links.map((link) => (isEmbeddedLayered(link)
    ? { ...link, layered: mapVariants(link.layered, ({ requires: _rule, ...variant }) => variant) }
    : link));
  if (media) return comparableGallery(bare, media).map((picture) => picture.media);
  return bare.map((link) => {
    if (isEmbeddedLayered(link)) return JSON.stringify(sorted(link.layered.layers));
    return 'data' in link ? link.data : undefined;
  });
}

/** Each entry of the content's gallery paired with the stored picture of the same file, the one in its own place first.
 *  A blank entry keeps its index, as a Gate's keys count it. */
function pairedPictures(content: Entity, stored: Entity, media: MediaLookup | undefined): (GalleryLink | undefined)[] {
  const from = galleryLinks(stored);
  const theirs = pictureTokens(from, media);
  const entries = (content.images ?? []).map((image) => galleryLinks({ images: [image] })[0]);
  const links = entries.flatMap((link) => link ?? []);
  const ours = pictureTokens(links, media);
  return entries.map((link) => {
    if (!link) return undefined;
    const i = links.indexOf(link);
    const own = ours[i];
    if (own === undefined) return undefined;
    return from[theirs[i] === own ? i : theirs.indexOf(own)];
  });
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
        return picture && isEmbeddedLayered(picture) ? picture.layered.layers[Number(keys[4])]?.variants[Number(keys[6])]?.requires : undefined;
      }
    }
  };
  return mapGateLists('entity', content, (requirements, gate) => keptRequirements(requirements, held(gate)));
}
