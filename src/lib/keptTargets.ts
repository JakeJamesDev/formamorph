// A world copy writes itself to its library item. A Condition whose target the copy's world lacks takes the
// target the item stores for it, so the write never clears what other worlds still bind.

import type { BlueprintOverride, Entity, TraitRequirement, TraitRequirementRow } from '@/types';
import { uniqueNamed, type Named } from './carriedBinding';
import { galleryLinks } from './entityImages';
import { comparableGallery, type MediaLookup } from './libraryMedia';
import type { PortableLink } from './portableLinks';

type Rows = TraitRequirementRow[];
/** The fields that say what a Condition names, read alike across the kinds that name something. */
type Targeted = { kind: string; id: string; name?: string; valueId?: string; valueName?: string; owner?: unknown };

const targeted = (req: TraitRequirement): Targeted | null =>
  (req.kind === 'time' || req.kind === 'weather' || req.kind === 'opening' ? null : req);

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

/** `rows` with each lost target taken from `stored`: from the same place when it asks the same, else from the one
 *  Condition that fits. One that fits nothing, or two, stays lost. */
function keptRows(rows: Rows, stored: Rows | undefined): Rows {
  if (!stored?.length) return rows;
  const all = stored.flatMap((row) => row.all.flatMap((req) => targeted(req) ?? []));
  return rows.map((row, r) => ({
    all: row.all.map((req, c) => {
      const lost = targeted(req);
      if (!lost || !isLost(lost)) return req;
      const fitting = all.filter((s) => canBe(lost, s));
      const asking = fitting.filter((s) => askOf(s) === askOf(lost));
      const there = stored[r]?.all[c] && targeted(stored[r].all[c]);
      const found = there && asking.includes(there) ? there : only(asking) ?? only(fitting);
      if (!found) return req;
      const name = lost.name || found.name;
      const valueId = lost.valueId || found.valueId;
      const valueName = lost.valueName || found.valueName;
      return {
        ...req, id: lost.id || found.id, ...(name && { name }), ...(valueId && { valueId }), ...(valueName && { valueName }),
      } as TraitRequirement;
    }),
  }));
}

/** The one item `named` stands for in the library item: by id, else by name, since a copy can take fresh ids. */
const twin = <T extends Named>(item: Named, stored: readonly T[]): T | undefined =>
  stored.find((s) => s.id === item.id) ?? uniqueNamed(stored, item.name) ?? undefined;

/** Each item of `list` with the rows under `field` kept from its twin. */
const keptList = <K extends string, T extends Named & Partial<Record<K, Rows>>>(list: T[], stored: readonly T[] | undefined, field: K): T[] =>
  list.map((item) => {
    const rows = item[field] as Rows | undefined;
    return rows?.length ? { ...item, [field]: keptRows(rows, twin(item, stored ?? [])?.[field]) } : item;
  });

/** Each link with both sides of its overrides of `field` kept from the same link's override of the same item. */
const keptLinks = <K extends string, L extends PortableLink & { overrides?: Record<string, Partial<Record<K, BlueprintOverride<Rows>>>> }>(
  links: L[], stored: readonly L[] | undefined, field: K,
): L[] => links.map((link) => {
    const from = stored?.find((s) => s.id === link.id) ?? only((stored ?? []).filter((s) => s.kind === link.kind && s.originalName === link.originalName));
    if (!from?.overrides || !link.overrides) return link;
    const named = Object.keys(from.overrides).map((id): Named => ({ id, name: from.keyNames?.[id] ?? '' }));
    const overrides = Object.fromEntries(Object.entries(link.overrides).map(([id, fields]) => {
      const rows = fields?.[field];
      const key = id === link.originalId ? from.originalId : twin({ id, name: link.keyNames?.[id] ?? '' }, named)?.id;
      const held = key === undefined ? undefined : from.overrides?.[key]?.[field];
      return [id, rows && held
        ? { ...fields, [field]: { value: keptRows(rows.value, held.value), blueprint: keptRows(rows.blueprint, held.blueprint) } }
        : fields];
    }));
    return { ...link, overrides };
  });

/** The gallery with each picture's rule kept from the same picture, matched by its file. */
function keptImages(content: Entity, stored: Entity, media: MediaLookup | undefined): Entity['images'] {
  const links = galleryLinks(content);
  const from = galleryLinks(stored);
  const tokens = (list: typeof links) => (media
    ? comparableGallery(list, media).map((picture) => picture.media)
    : list.map((link) => ('data' in link ? link.data : undefined)));
  const own = tokens(links);
  const theirs = tokens(from);
  return links.map((link, i) => {
    if (!link.requires?.length || own[i] === undefined) return link;
    const at = theirs[i] === own[i] ? i : theirs.indexOf(own[i]);
    return at < 0 ? link : { ...link, requires: keptRows(link.requires, from[at].requires) };
  });
}

/** `content`, a world copy in library form, with each target its world lost taken from `stored`, the library
 *  item it is about to replace. */
export function keepLostTargets(content: Entity, stored: Entity, media?: MediaLookup): Entity {
  return {
    ...content,
    ...(content.traits && { traits: keptList(content.traits, stored.traits, 'requires') }),
    ...(content.traitLinks && { traitLinks: keptLinks(content.traitLinks, stored.traitLinks, 'requires') }),
    ...(content.enabledWhen?.length && { enabledWhen: keptRows(content.enabledWhen, stored.enabledWhen) }),
    ...(content.routines && { routines: keptList(content.routines, stored.routines, 'requires') }),
    ...(content.stats && { stats: keptList(content.stats, stored.stats, 'enabledWhen') }),
    ...(content.statLinks && { statLinks: keptLinks(content.statLinks, stored.statLinks, 'enabledWhen') }),
    ...(galleryLinks(content).some((link) => link.requires?.length) && { images: keptImages(content, stored, media) }),
  };
}
