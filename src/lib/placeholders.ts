import { mapPins, readChipTexts } from './chipFields';
import { randomUUID } from "@/lib/uuid";
import { i18n } from '@/i18n/instance';
import type { Placeholder, PlaceholderPin, PlaceholderRolls, PlaceholderValue } from '@/types';
import type { PromptSegment } from './promptTemplate';
import {
  BUILTIN_PLACEHOLDERS, BUILTIN_TOKEN_SOURCE, CHARACTER_NAME, builtinForToken, builtinLabel, builtinRowLabel, characterAsPlayer, hasBuiltin, labelBuiltins,
  renderBuiltins, withCharacterName,
  type BuiltinPlaceholder, type BuiltinRender,
} from './builtinPlaceholders';
import { withEffectiveCopies, type CopyLookup } from './blueprints';

/**
 * Placeholders — resolve author-defined named values embedded in world text as inline chips. A placeholder
 * either draws one value (a choice) or joins them all (a record); `roll` decides, and without it the value
 * count does — 1 value = a fixed Variable, 2+ = a random Wildcard. A value carries a stable id beside the
 * author's text, so weights and trait pins key by identity and a rename cannot orphan either. Values are
 * chip-capable themselves, so a value whose text is exactly one chip is a structural child a chip's drill
 * path can address by name or by id.
 * This module is the deterministic core: the in-text token codec and one pure recursive resolution pass
 * applied wherever authored text surfaces (player display + AI context). Rolling is lazy — the first
 * resolution of a choice mints and persists its value via `setRoll`; later ones reuse it.
 *
 * The name/token never reaches runtime — the resolved value is what both the player and the AI see.
 */

export type PlaceholderMode = 'world' | 'unique';

/** Chooses one of a Wildcard's values and returns its text — which is what a roll stores. `weights` is the
 *  def's map, keyed by value id (see `placeholderWeight`); tests pass a deterministic chooser that ignores
 *  it. */
export type PlaceholderPick = (values: PlaceholderValue[], weights?: Record<string, number>) => string;

/**
 * One step of a chip's drill path under its root placeholder. `val` names an explicit pick by the target
 * placeholder's id — the value that is exactly that chip. `slot` names a target by name and routes through
 * whichever value a choice placeholder drew, so two chips describing one rolled character agree.
 */
export type PlaceholderSegment =
  | { kind: 'val'; ref: string }
  | { kind: 'slot'; name: string };

/** A decoded in-text chip: which placeholder, the roll mode, the per-placement id (keys Unique rolls), the
 *  optional drill path under the root, and the optional author label that names this placement on editor
 *  surfaces. Resolution and describe never read the label. */
export interface PlaceholderToken {
  id: string; // Placeholder.id
  mode: PlaceholderMode;
  placementId: string;
  path?: PlaceholderSegment[];
  label?: string;
}

// {{ph:<placeholderId>:<world|unique>:<placementId>[:<path>][:=<label>]}} — double-brace keeps it clear of
// prompt `<...>` tokens, and ids are UUIDs (no colons), so `:` is a safe separator. Chips are inserted by
// the editor, not typed, so a stray literal that happens to match still resolves to "" unless its id names
// a real placeholder. The path and label groups are optional, so a token written before either feature
// parses unchanged. A path segment starts with its kind letter, never `=`, which is what tells the two
// trailing groups apart when only one is present.
const TOKEN_RE = /\{\{ph:([^:{}]+):(world|unique):([^:{}]+)(?::([^:{}=][^:{}]*))?(?::=([^:{}]*))?\}\}/g;
/** One placeholder token's grammar, for a reader that has to keep tokens whole without decoding them. */
export const PLACEHOLDER_TOKEN_SOURCE = TOKEN_RE.source;
// The same token with nothing around it: "is this string one whole chip?". Built once — both readers of it
// run per value on render paths. Ungreedy of state: no `g`, so `exec` never carries a `lastIndex`.
const WHOLE_TOKEN_RE = new RegExp(`^${TOKEN_RE.source}$`);
// Every chip the editor shows: a placeholder token or a Built-in, which needs no definition.
const CHIP_RE = new RegExp(`${TOKEN_RE.source}|${BUILTIN_TOKEN_SOURCE}`, 'g');

// Path grammar: segments joined by `>`, each `v<targetId>` (explicit pick) or `s<name>` (slot). Slot names
// and placement labels are author text, so the four characters the grammar owns are percent-escaped.
const SEG_SEP = '>';
const LABEL_PREFIX = ':=';
const escapeSeg = (s: string) => s.replace(/[%:{}>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const unescapeSeg = (s: string) => s.replace(/%([0-9A-F]{2})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/** Encode a drill path to its in-token form. An empty path encodes to `''` (no path segment in the token). */
export function encodePlaceholderPath(path: PlaceholderSegment[]): string {
  // eslint-disable-next-line i18next/no-literal-string -- token syntax, not text
  return path.map((s) => (s.kind === 'val' ? `v${escapeSeg(s.ref)}` : `s${escapeSeg(s.name)}`)).join(SEG_SEP);
}

/** Decode a path's token form, or `null` if any segment is malformed (an unknown kind prefix). */
export function decodePlaceholderPath(raw: string): PlaceholderSegment[] | null {
  const out: PlaceholderSegment[] = [];
  for (const part of raw.split(SEG_SEP)) {
    const body = unescapeSeg(part.slice(1));
    if (part.startsWith('v')) out.push({ kind: 'val', ref: body });
    else if (part.startsWith('s')) out.push({ kind: 'slot', name: body });
    else return null;
  }
  return out;
}

/** The optional tail of a token from its already-encoded path and label segments. Either may be absent, and
 *  an empty one is the same as none. */
const tokenTail = (path?: string, label?: string) =>
  `${path ? `:${path}` : ''}${label ? `${LABEL_PREFIX}${label}` : ''}`;

/** Encode a chip placement to its stored token string. */
export function encodePlaceholderToken(t: PlaceholderToken): string {
  const tail = tokenTail(t.path?.length ? encodePlaceholderPath(t.path) : '', t.label && escapeSeg(t.label));
  // eslint-disable-next-line i18next/no-literal-string -- token syntax, not text
  return `{{ph:${t.id}:${t.mode}:${t.placementId}${tail}}}`;
}

/** Decode a single token string, or `null` if it isn't a well-formed placeholder token. */
export function decodePlaceholderToken(token: string): PlaceholderToken | null {
  const m = WHOLE_TOKEN_RE.exec(token);
  if (!m) return null;
  const base: PlaceholderToken = { id: m[1], mode: m[2] as PlaceholderMode, placementId: m[3] };
  if (m[5]) base.label = unescapeSeg(m[5]);
  if (!m[4]) return base;
  const path = decodePlaceholderPath(m[4]);
  return path ? { ...base, path } : null;
}

/** True if `text` contains at least one chip, Built-ins included (cheap pre-check to skip resolution work). */
export function hasPlaceholders(text: string): boolean {
  TOKEN_RE.lastIndex = 0;
  return TOKEN_RE.test(text) || hasBuiltin(text);
}

/** Reads a chain of placeholder names as one name — a drill path, a breadcrumb, or a name qualified by its
 *  owner. One separator serves all of them, and it matches the trait groups' and the location canvas'. */
export const PLACEHOLDER_PATH_SEPARATOR = ' › ';

/** A freshly minted value record. The id is the value's identity from here on — nothing re-mints it. */
export function newPlaceholderValue(text: string): PlaceholderValue {
  return { id: randomUUID(), text };
}

/**
 * The value list a set of author-typed texts stands for, keeping each unchanged value's id. A text the
 * previous list already held keeps its own record; the texts left over take the ids left over, in order, so
 * an in-place rename keeps its weight and its pins; anything past that is a fresh value. This is the only
 * place a value's identity is decided, which is why the editor no longer carries weights across an edit.
 */
export function reconcilePlaceholderValues(
  prev: readonly PlaceholderValue[],
  nextTexts: readonly string[],
): PlaceholderValue[] {
  const byText = new Map(prev.map((v) => [v.text, v]));
  const kept = new Set<string>();
  const matched = nextTexts.map((text) => {
    const hit = byText.get(text);
    if (!hit || kept.has(hit.id)) return null;
    kept.add(hit.id);
    return hit;
  });
  const spare = prev.filter((v) => !kept.has(v.id));
  let take = 0;
  return matched.map((hit, i) => {
    if (hit) return hit;
    const reused = spare[take++];
    return reused ? { ...reused, text: nextTexts[i] } : newPlaceholderValue(nextTexts[i]);
  });
}

/** Joins a shared row's chip value to the placeholder ids walked below it, making one override key. Ids are
 *  UUIDs, so nothing can carry one itself. */
export const SHARED_PATH_SEP = '/';

/** The weights in force for a placeholder reached through a shared row: the original's own map with the
 *  row's override laid over it. Deny-list — a value in neither weighs 1, so a value added to the original
 *  afterwards rolls under the row too. */
export function mergePlaceholderWeights(
  own: Record<string, number> | undefined,
  override: Record<string, number> | undefined,
): Record<string, number> | undefined {
  return override ? { ...own, ...override } : own;
}

/** Drop override entries whose chip value is gone — what removing a shared row leaves behind. Only the key's
 *  first segment is checked: the rest names placeholders, whose own deletion is already reported as a
 *  dangling reference rather than silently repaired. */
export function pruneSharedWeights(
  sharedWeights: Record<string, Record<string, number>> | undefined,
  values: readonly PlaceholderValue[],
): Record<string, Record<string, number>> | undefined {
  if (!sharedWeights) return undefined;
  const live = new Set(values.map((v) => v.id));
  const out = Object.fromEntries(
    Object.entries(sharedWeights).filter(([key]) => live.has(key.split(SHARED_PATH_SEP)[0])),
  );
  return Object.keys(out).length ? out : undefined;
}

/** Drop weights naming no value in `values` — what an edit that removes a value leaves behind. Returns
 *  `undefined` for an empty result, since an absent map already means a uniform draw. */
export function prunePlaceholderWeights(
  weights: Record<string, number> | undefined,
  values: readonly PlaceholderValue[],
): Record<string, number> | undefined {
  if (!weights) return undefined;
  const live = new Set(values.map((v) => v.id));
  const out = Object.fromEntries(Object.entries(weights).filter(([id]) => live.has(id)));
  return Object.keys(out).length ? out : undefined;
}

/** The token string of a value that is *exactly* one chip — the shape that makes a value a structural child
 *  of the placeholder holding it. A chip with text around it composes into the value instead, and is not
 *  addressable. */
export function lonePlaceholderToken(value: string): string | null {
  const m = WHOLE_TOKEN_RE.exec(value ?? '');
  return m ? m[0] : null;
}

/**
 * Who holds each placeholder as a **part** — {@link lonePlaceholderToken} read across a whole set. Keyed by
 * the part's id, valued by the ids holding it in list order; a parent placeholder is named once however many of its
 * values point there, and a placeholder is never its own part. A chip *inside* a longer value composes into
 * that value rather than becoming a part, so it names nobody here.
 */
export function collectPlaceholderParts(placeholders: Placeholder[]): Map<string, string[]> {
  const parts = new Map<string, string[]>();
  for (const parent of placeholders) {
    for (const value of parent.values) {
      const lone = lonePlaceholderToken(value.text);
      const id = lone ? decodePlaceholderToken(lone)?.id : undefined;
      if (!id || id === parent.id) continue;
      const parents = parts.get(id);
      if (!parents) parts.set(id, [parent.id]);
      else if (!parents.includes(parent.id)) parents.push(parent.id);
    }
  }
  return parts;
}

/**
 * A freshly authored placeholder. Born a Wildcard, stated rather than inferred: the flat workflow is
 * unchanged, and the kind is the author's from the first keystroke instead of shifting as the second value
 * lands. Every surface that creates one goes through here, so no path can quietly leave the kind unsaid.
 * Import and absorb do not — those carry the kind the exporting world declared.
 */
export function newPlaceholder(name: string, values: string[] = []): Placeholder {
  return { id: randomUUID(), name, values: values.map(newPlaceholderValue), roll: true };
}

/** Split text into literal runs and chip tokens: placeholder chips and the Persona Name marker, as written
 *  (mirrors parsePromptTemplate, so the same Lexical chip editor can render placeholder fields). */
export function parsePlaceholderText(text: string): PromptSegment[] {
  const segments: PromptSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(CHIP_RE)) {
    const idx = match.index;
    if (idx > last) segments.push({ type: 'text', value: text.slice(last, idx) });
    segments.push({ type: 'variable', token: match[0] });
    last = idx + match[0].length;
  }
  if (last < text.length) segments.push({ type: 'text', value: text.slice(last) });
  return segments;
}

/** Every placeholder chip found across `texts`, split by mode: `worldIds` (dedup placeholder ids of World
 *  chips) and `unique` (per-placement id + its placeholder id). Drives eager roll priming. */
export function collectPlaceholderPlacements(texts: string[]): {
  worldIds: Set<string>;
  unique: Array<{ id: string; placementId: string }>;
} {
  const worldIds = new Set<string>();
  const unique = new Map<string, { id: string; placementId: string }>();
  for (const text of texts) {
    if (!text) continue;
    TOKEN_RE.lastIndex = 0;
    for (const m of text.matchAll(TOKEN_RE)) {
      const [, id, mode, placementId] = m;
      if (mode === 'unique') unique.set(placementId, { id, placementId });
      else worldIds.add(id);
    }
  }
  return { worldIds, unique: [...unique.values()] };
}

/** Every chip's placement id in `text`, whatever its mode. */
export function placementIdsIn(text: string): Set<string> {
  TOKEN_RE.lastIndex = 0;
  return new Set([...text.matchAll(TOKEN_RE)].map((m) => m[3]));
}

/**
 * Roll every choice a fresh playthrough would reach across `texts`, keeping any `existing` rolls (so a loaded
 * save's frozen values are preserved). Pure: the caller persists the result.
 *
 * Priming *is* a resolution pass with its minted rolls collected, rather than a second walk. Values are
 * chip-capable, so a nested choice's key depends on the value its parent drew — only resolution knows which
 * keys a render will read, and a key priming misses is a value that redraws on every render. Pins are
 * deliberately not applied: a pin masks a roll at resolve time, so the roll under it still has to be drawn.
 * `pinTexts` (placeholder id → every text some trait pins it to) are walked *beside* each roll instead, under
 * the same chain, so a pin's own chips are settled before the trait that lays it is switched on.
 */
export function primeRolls(
  placeholders: Placeholder[],
  texts: string[],
  existing: PlaceholderRolls = {},
  pick: PlaceholderPick = weightedPick,
  pinTexts?: Record<string, readonly string[]>,
  /** The copy lookup of the owner whose texts these are, so its copies get their own rolls. */
  copies?: CopyLookup,
): PlaceholderRolls {
  const ctx = createResolveCtx({ placeholders, rolls: existing, pick, pinTexts, copies });
  for (const text of texts) if (text) resolveText(text, ctx);
  return {
    world: { ...(existing.world ?? {}), ...ctx.minted.world },
    unique: { ...(existing.unique ?? {}), ...ctx.minted.unique },
  };
}

// --- portability (export bundle / import absorb) ---------------------------------------------------------

/** Every placeholder id one text's chips name: each chip's root, plus the target of any explicit-pick segment
 *  in its drill path. A malformed token names nothing. */
export function chipIdsIn(text: string): string[] {
  const ids: string[] = [];
  if (!text || !hasPlaceholders(text)) return ids;
  TOKEN_RE.lastIndex = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const token = decodePlaceholderToken(m[0]);
    if (!token) continue;
    ids.push(token.id);
    for (const seg of token.path ?? []) if (seg.kind === 'val') ids.push(seg.ref);
  }
  return ids;
}

/** Every placeholder the chips in `texts` name directly — each chip's root plus any explicit-pick target.
 *  Deliberately not transitive: what one of those placeholders reaches through its own values is its
 *  structure, not a placement of it. */
export function directChipTargets(texts: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const text of texts) for (const id of chipIdsIn(text)) out.add(id);
  return out;
}

/**
 * Every placeholder reachable from `ids` through values: the ids themselves, whatever their values' chips
 * name, and so on down. Values are chip-capable, so this is the *transitive* closure — what a reroll has to
 * redraw, and what a standalone export has to carry. A reference cycle terminates.
 */
export function reachablePlaceholderIds(
  ids: Iterable<string>,
  placeholders: readonly Placeholder[],
  { forExport = false }: { forExport?: boolean } = {},
): Set<string> {
  const byId = new Map(placeholders.map((p) => [p.id, p]));
  const used = new Set<string>();
  const queue = [...ids];
  while (queue.length) {
    const id = queue.pop()!;
    if (used.has(id)) continue;
    used.add(id);
    for (const value of byId.get(id)?.values ?? []) {
      queue.push(...chipIdsIn(value.text));
      if (forExport) for (const pin of value.pins ?? []) queue.push(pin.placeholderId, ...chipIdsIn(pin.value));
    }
    const found = byId.get(id);
    if (forExport && found) queue.push(...readChipTexts('copy', found).flatMap(chipIdsIn));
  }
  return used;
}

/**
 * The subset of `available` a standalone export has to bundle for `texts` to resolve elsewhere: a chip is
 * useless without the placeholders its own values reach, and a value pin is useless without the placeholder
 * it holds, so the walk follows both. `also` seeds it with the records the export carries whatever places
 * them. Order follows `available`; each def appears at most once.
 */
export function collectUsedPlaceholders(
  texts: string[], available: Placeholder[], also: Iterable<string> = [],
): Placeholder[] {
  const used = reachablePlaceholderIds(
    [...texts.flatMap((text) => chipIdsIn(text)), ...also], available, { forExport: true },
  );
  return available.filter((p) => used.has(p.id));
}

/**
 * Re-mint every chip's placement id — for text copied by a duplicate action or a paste, where the copy would
 * otherwise share the source's Unique rolls forever. `minted` maps old id → new id, so one map passed across
 * a whole copied record keeps its internally-shared placements shared with each other while cutting them
 * loose from the source. Placeholder id, mode, drill path and label are untouched.
 */
export function remintPlaceholderPlacements(text: string, minted: Map<string, string> = new Map()): string {
  if (!text || !hasPlaceholders(text)) return text;
  TOKEN_RE.lastIndex = 0;
  return text.replace(TOKEN_RE, (_full, id: string, mode: string, placementId: string, path?: string, label?: string) => {
    let fresh = minted.get(placementId);
    if (!fresh) {
      fresh = randomUUID();
      minted.set(placementId, fresh);
    }
    // eslint-disable-next-line i18next/no-literal-string -- a placeholder token, not text
    return `{{ph:${id}:${mode}:${fresh}${tokenTail(path, label)}}}`;
  });
}

/** {@link remintPlaceholderPlacements} over every string in a plain record (a `structuredClone`d world item),
 *  arrays and nested objects included. Pure. Not for placeholder defs — a def's values carry ids of their
 *  own, which a copy has to re-mint in step with its weight map. */
export function remintPlaceholdersDeep<T>(value: T, minted: Map<string, string> = new Map()): T {
  // The three casts narrow back to T after a structure-preserving map; the shape never changes.
  if (typeof value === 'string') return remintPlaceholderPlacements(value, minted) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => remintPlaceholdersDeep(v, minted)) as unknown as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, remintPlaceholdersDeep(v, minted)]),
    ) as unknown as T;
  }
  return value;
}

/** A duplicate-ready copy of a placeholder def: every value's chip placements re-minted, its values given
 *  ids of their own (a copy's values are new values), and `weights` plus the shared-row overrides re-keyed
 *  in step so no weight silently detaches from the value it was set on. */
export function remintPlaceholderDef(ph: Placeholder): Placeholder {
  const minted = new Map<string, string>();
  const idMap = new Map<string, string>();
  const values = (ph.values ?? []).map((v) => {
    // The pins ride along as written; `remapValuePins` re-aims them once the whole copy exists.
    const fresh = { ...newPlaceholderValue(remintPlaceholderPlacements(v.text, minted)), ...(v.pins ? { pins: v.pins } : {}) };
    idMap.set(v.id, fresh.id);
    return fresh;
  });
  const weights = ph.weights
    ? Object.fromEntries(
      Object.entries(ph.weights).flatMap(([id, w]) => (idMap.has(id) ? [[idMap.get(id)!, w] as const] : [])),
    )
    : undefined;
  // Only the key's first segment names one of these values; the rest names placeholders the copy still
  // points at, so those ride along as written.
  const sharedWeights = ph.sharedWeights
    ? Object.fromEntries(Object.entries(ph.sharedWeights).flatMap(([key, map]) => {
      const [root, ...under] = key.split(SHARED_PATH_SEP);
      const fresh = idMap.get(root);
      return fresh ? [[[fresh, ...under].join(SHARED_PATH_SEP), map] as const] : [];
    }))
    : undefined;
  const { weights: _old, sharedWeights: _oldShared, ...rest } = ph;
  return {
    ...rest,
    values,
    ...(weights && Object.keys(weights).length ? { weights } : {}),
    ...(sharedWeights && Object.keys(sharedWeights).length ? { sharedWeights } : {}),
  };
}

/**
 * Each pin of a list moved through `idMap`, its text's chips too; the same list when nothing moves. A moved
 * pin takes its value's new id from `valueIds`. Without one, a pin at a copy keeps its id, since a copy keeps
 * its blueprint's value ids, and any other re-binds by value text against its new target in `available`. With
 * `dropUnknown`, a pin whose target `available` does not hold goes, which is what an import wants.
 */
export function pinRepointer(
  idMap: Record<string, string>, available: readonly Placeholder[], valueIds: Record<string, string> = {},
  dropUnknown = false,
): (list: PlaceholderPin[]) => PlaceholderPin[] {
  const byId = new Map(available.map((p) => [p.id, p]));
  const repoint = (held: PlaceholderPin): PlaceholderPin | null => {
    const value = held.value && remapPlaceholderIds(held.value, idMap);
    const pin = value === held.value ? held : { ...held, value };
    const to = idMap[pin.placeholderId] ?? pin.placeholderId;
    const target = byId.get(to);
    if (dropUnknown && !target) return null;
    if (to === pin.placeholderId) return pin;
    const aimed = { ...pin, placeholderId: to };
    if (pin.valueId && valueIds[pin.valueId]) return { ...aimed, valueId: valueIds[pin.valueId] };
    if (target?.blueprintId) return aimed;
    if (target) return relinkedPin(aimed, target);
    const { valueId: _stale, ...rest } = aimed;
    return rest;
  };
  return (list) => {
    const next = list.map(repoint).filter((pin): pin is PlaceholderPin => pin !== null);
    return next.length === list.length && next.every((pin, i) => pin === list[i]) ? list : next;
  };
}

/** Every value pin in `list` settled by {@link pinRepointer}. A record nothing moves keeps its identity. */
export function remapValuePins(
  list: readonly Placeholder[],
  idMap: Record<string, string>,
  available: readonly Placeholder[],
  dropUnknown = false,
  valueIds: Record<string, string> = {},
): Placeholder[] {
  const pins = pinRepointer(idMap, available, valueIds, dropUnknown);
  return list.map((ph) => mapPins('placeholder', ph, pins));
}

/** Rewrite chip tokens' placeholder ids via `idMap` — the chip's root, and the target of every explicit-pick
 *  segment in its drill path, which names its placeholder the same way the root does. Mode, placement id
 *  and label are untouched, and a token nothing in the map applies to comes back byte-identical. */
export function remapPlaceholderIds(text: string, idMap: Record<string, string>): string {
  if (!text || !hasPlaceholders(text)) return text;
  TOKEN_RE.lastIndex = 0;
  return text.replace(TOKEN_RE, (full, id: string, mode: string, placementId: string, path?: string, label?: string) => {
    const segs = path ? decodePlaceholderPath(path) : [];
    if (!segs) return full; // an unreadable path is left exactly as the author's JSON has it
    const moved = segs.map((s) => (s.kind === 'val' && idMap[s.ref] ? { kind: 'val' as const, ref: idMap[s.ref] } : s));
    if (!idMap[id] && moved.every((s, i) => s === segs[i])) return full;
    const tail = tokenTail(moved.length ? encodePlaceholderPath(moved) : '', label);
    // eslint-disable-next-line i18next/no-literal-string -- a placeholder token, not text
    return `{{ph:${idMap[id] ?? id}:${mode}:${placementId}${tail}}}`;
  });
}

/**
 * Carried defs ordered so each one comes after the defs its own values reference. A def whose values carry
 * chips can only be compared against the world once those chips point at the world's ids, and that needs its
 * children resolved first. A reference cycle keeps its authored order rather than looping.
 */
function inReferenceOrder(carried: Placeholder[]): Placeholder[] {
  const byId = new Map(carried.map((p) => [p.id, p]));
  const out: Placeholder[] = [];
  const done = new Set<string>();
  const onStack = new Set<string>();
  const visit = (p: Placeholder) => {
    if (done.has(p.id) || onStack.has(p.id)) return;
    onStack.add(p.id);
    for (const value of p.values ?? []) {
      for (const id of chipIdsIn(value.text)) {
        const child = byId.get(id);
        if (child) visit(child);
      }
    }
    onStack.delete(p.id);
    done.add(p.id);
    out.push(p);
  };
  for (const p of carried) visit(p);
  return out;
}

/**
 * Merge an imported item's carried placeholder defs into a world's list. A **perfect match** — same name,
 * same values, same weights, same roll flag — reuses the existing def's id; anything else becomes a fresh-id
 * def (collision-proof). Pure: returns the defs to add and an id map (every carried id → its resolved world
 * id) for the caller to remap tokens with.
 *
 * A carried def's values are remapped before they are compared, so a structured def matches the world's copy
 * on what its chips *mean* rather than on the ids the exporting world happened to give them. Value ids ride
 * along untouched: they are scoped to their own placeholder, so no host id can collide with one.
 *
 * `connections` names the world def a carried def resolves to whatever it looks like — the author's own
 * answer, from the Connect World References step. `unmatched` reports the carried defs that neither a
 * connection nor a perfect match settled, which is the set that step asks about.
 */
export function absorbPlaceholders(
  carried: Placeholder[],
  worldPlaceholders: Placeholder[],
  connections?: Record<string, string>,
): { toAdd: Placeholder[]; idMap: Record<string, string>; unmatched: string[] } {
  const sameValues = (a: PlaceholderValue[], b: PlaceholderValue[]) =>
    a.length === b.length && a.every((v, i) => v.text === b[i].text);
  // Two defs sharing a name and values but weighted differently are different defs — matching on values
  // alone would silently re-point the import's chips at the host world's distribution. Their value ids
  // differ, so the comparison pairs by position, which `sameValues` has already lined up.
  const sameWeights = (a: Placeholder, b: Placeholder) =>
    (a.values ?? []).every((v, i) => {
      const other = (b.values ?? [])[i];
      return !!other && placeholderWeight(a, v) === placeholderWeight(b, other);
    });
  // Shared-row overrides make two otherwise identical defs behave differently, so they part the same way
  // weights do. Their keys are already remapped when this runs, so the comparison is like for like.
  const sameMap = (x: Record<string, number> = {}, y: Record<string, number> = {}) =>
    [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => (x[k] ?? 1) === (y[k] ?? 1));
  const sameShared = (a: Placeholder, b: Placeholder) => {
    const [x, y] = [a.sharedWeights ?? {}, b.sharedWeights ?? {}];
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sameMap(x[k], y[k]));
  };
  const toAdd: Placeholder[] = [];
  const idMap: Record<string, string> = {};
  const unmatched: string[] = [];
  // Match against the world's list plus anything added so far this pass (so two carried copies of the same def
  // collapse to one).
  const pool = [...worldPlaceholders];
  for (const c of inReferenceOrder(carried)) {
    // A connection the author made outranks any comparison. One whose target is gone is ignored, so the
    // repair flow gets to ask about it again rather than aiming chips at nothing.
    const connected = connections?.[c.id];
    if (connected && pool.some((p) => p.id === connected)) {
      idMap[c.id] = connected;
      continue;
    }
    const values = (c.values ?? []).map((v) => ({ ...v, text: remapPlaceholderIds(v.text, idMap) }));
    // Weights key by value id, which the remap leaves alone, so the map carries across as written. An
    // override key opens on a value id too, but every segment below it names a placeholder, which the
    // children-first order has already resolved.
    const weights = c.weights;
    const sharedWeights = c.sharedWeights && Object.fromEntries(
      Object.entries(c.sharedWeights).map(([key, map]) => {
        const [root, ...under] = key.split(SHARED_PATH_SEP);
        return [[root, ...under.map((id) => idMap[id] ?? id)].join(SHARED_PATH_SEP), map] as const;
      }),
    );
    const resolved: Placeholder = {
      ...c, values, ...(weights ? { weights } : {}), ...(sharedWeights ? { sharedWeights } : {}),
    };
    // Compared by what the flag does, not by whether it is written: a 2-value def with `roll: true` is the
    // same def as one that infers the same choice from its value count, and must not duplicate it.
    const match = pool.find((p) => p.name === c.name
      && sameValues(p.values ?? [], values)
      && placeholderIsChoice(p) === placeholderIsChoice(resolved)
      && sameWeights(resolved, p)
      && sameShared(resolved, p));
    if (match) {
      idMap[c.id] = match.id;
    } else {
      const fresh: Placeholder = {
        id: randomUUID(),
        name: c.name,
        values,
        ...(weights ? { weights } : {}),
        ...(sharedWeights ? { sharedWeights } : {}),
        ...(c.roll !== undefined ? { roll: c.roll } : {}),
      };
      toAdd.push(fresh);
      pool.push(fresh);
      idMap[c.id] = fresh.id;
      unmatched.push(c.id);
    }
  }
  return { toAdd, idMap, unmatched };
}

/** Text with each chip as the author sees it: `{Name}`, never a roll. */
export function chipText(text: string, placeholders: readonly Placeholder[]): string {
  if (!text.includes('{{')) return text;
  return parsePlaceholderText(text).map((segment) => {
    if (segment.type === 'text') return segment.value;
    const token = decodePlaceholderToken(segment.token);
    const name = token ? token.label || placeholders.find((placeholder) => placeholder.id === token.id)?.name : builtinLabel(segment.token);
    return `{${name ?? '?'}}`;
  }).join('');
}

const SCREEN_ROW_RES = BUILTIN_PLACEHOLDERS.map((row) => ({ id: row.id, re: new RegExp(row.source, 'g') }));

/** Each Built-in in the text as its row label on screen, for an editor preview. */
const screenBuiltins = (text: string): string => SCREEN_ROW_RES.reduce((out, { id, re }) => out.replace(re, () => builtinRowLabel(id)), text);

/**
 * Author-time preview: a `token → resolved value` map for every distinct chip in `text`, so a design-time
 * Preview pane can swap chips for values without any save/rolls. Mirrors {@link resolvePlaceholders} exactly —
 * Variable → its value, Wildcard rolled with World shared per placeholder id / Unique per placement id, and a
 * missing/empty placeholder → "". `pick` is injectable (tests pass a deterministic chooser).
 */
export function buildPlaceholderPreview(
  text: string,
  placeholders: Placeholder[],
  pick: PlaceholderPick = weightedPick,
  /** Rolls to read and report into, for a preview shared across fields. Absent, the draws are thrown away
   *  with the pass — a preview never writes a save. */
  store?: AuthorDrawStore,
  /** The owning entity's authored name, which Entity Name previews as. Absent or blank, it shows its label. */
  ownerName?: string,
  /** The owner whose trait text this is: its copies stand in for blueprints, and its pins hold. */
  ownerReads?: Pick<ResolveOptions, 'copies' | 'pins'>,
): Record<string, string> {
  if (!text || !hasPlaceholders(text)) return {};
  // One context across every token, so a structured chip resolves the way play resolves it and the sharing
  // rules still hold: World chips of one placeholder agree, Unique placements stay apart.
  return drawWithValuePins({ ...authorDraw(placeholders, pick, store), ...ownerReads }, (ctx) => {
    // Drawn once, in the same context, so a chip the name shares with the text reads one value.
    let character: string | undefined;
    const previewBuiltin = (builtin: BuiltinPlaceholder): string => {
      if (builtin !== CHARACTER_NAME || !ownerName) return builtinRowLabel(builtin.id);
      character ??= screenBuiltins(resolveText(ownerName, ctx)).trim();
      return character || builtin.label;
    };
    const out: Record<string, string> = {};
    for (const [chip] of text.matchAll(CHIP_RE)) {
      if (chip in out) continue;
      const builtin = builtinForToken(chip);
      out[chip] = builtin ? previewBuiltin(builtin) : screenBuiltins(resolveText(chip, ctx));
    }
    return out;
  });
}

/** The value a chip opens on: its leaf placeholder and the raw text drawn there. No `valueId` when the text is
 *  not one of the leaf's values (a pin typed off the list, or a placeholder with none). */
export interface OpenPlaceholderValue {
  placeholderId: string;
  valueId?: string;
  text: string;
  /** A pin forced this value, so no roll decides it. */
  pinned?: true;
  /** The placeholder value that laid the pin — where an edit to the pin's own text is written. Author draws
   *  only: play settles its pins before resolution, from traits and locations this never reads. */
  pinSource?: DrawPinSource;
}

/** The placeholder value a draw-time pin was laid by. */
export interface DrawPinSource {
  placeholderId: string;
  valueId: string;
}

/** A pin an author draw read off a value it drew: the text it forces, and the value that forced it. */
interface DrawnPin extends DrawPinSource {
  text: string;
}

/** Roll key → the text an author stepped it to, per scope — keyed exactly as `PlaceholderRolls` is. */
export type ChosenTexts = Partial<Record<PlaceholderMode, Record<string, string>>>;

/** What an author draw reads from the editor's shared store: its rolls, where it reports fresh ones, and
 *  the texts an author stepped to. */
export interface AuthorDrawStore extends Pick<ResolveOptions, 'rolls' | 'setRoll'> {
  chosen?: ChosenTexts;
}

const authorDraw = (placeholders: Placeholder[], pick: PlaceholderPick, store: AuthorDrawStore | undefined) =>
  ({ placeholders, rolls: store?.rolls ?? {}, setRoll: store?.setRoll, chosen: store?.chosen, pick });

/**
 * {@link buildPlaceholderPreview}'s draw, reported as the value each chip opens on rather than what it
 * resolves to. A choice opens on its draw, a record on its first value. A chip that names nothing is absent.
 */
export function drawOpenPlaceholderValues(
  text: string,
  placeholders: Placeholder[],
  pick: PlaceholderPick = weightedPick,
  store?: AuthorDrawStore,
): Record<string, OpenPlaceholderValue> {
  if (!text || !hasPlaceholders(text)) return {};
  return drawWithValuePins(authorDraw(placeholders, pick, store), (ctx) => {
    const out: Record<string, OpenPlaceholderValue> = {};
    const opened: OpenedRef = { current: null };
    const walk = { ...ctx, opened };
    TOKEN_RE.lastIndex = 0;
    for (const m of text.matchAll(TOKEN_RE)) {
      if (m[0] in out) continue;
      opened.current = null;
      resolveText(m[0], walk);
      if (opened.current) out[m[0]] = opened.current;
    }
    return out;
  });
}

/** Fills one text of an author draw. `entity` owns the text, and the Entity Name chip reads it. */
export type AuthorTextResolver = (text: string, entity?: { name: string } | null) => string;

/**
 * {@link resolvePlaceholders} for several texts on one screen, over the editor's shared store: one author draw,
 * so a stepped-to stop, and a value pin that any of the texts lays, hold in all of them. `walk` may run again.
 */
export function resolveAuthorTexts<T>(
  placeholders: Placeholder[],
  store: AuthorDrawStore,
  walk: (resolve: AuthorTextResolver) => T,
): T {
  return drawWithValuePins(authorDraw(placeholders, weightedPick, store), (ctx) => {
    const fill = (text: string, character: string | null) => (!text || !hasPlaceholders(text)
      ? text
      : renderBuiltins(resolveText(text, ctx), { kind: 'reference', character }));
    return walk((text, entity) => fill(text, entity ? fill(entity.name, null) : null));
  });
}

/** How many walks an author draw makes to read its own pins. A walk can only lay a pin its predecessor
 *  did not through a chip a pin's text carries, so a chain this long is already an authoring oddity. */
const DRAW_PIN_WALKS = 4;

/**
 * An author draw that reads its own pins: walk once, then walk again over the same rolls with the pins the
 * drawn values laid, until a walk lays nothing new. A chip placed before the value that pins it then
 * reads pinned as well — the way play reads it once the collection has settled — instead of depending on
 * which chip the text happened to put first.
 */
function drawWithValuePins<T>(opts: ResolveOptions & Pick<ResolveCtx, 'chosen'>, walk: (ctx: ResolveCtx) => T): T {
  const drawPins: Record<string, DrawnPin> = {};
  const texts = () => Object.fromEntries(Object.entries(drawPins).map(([id, pin]) => [id, pin.text]));
  let rolls = opts.rolls;
  for (let pass = 1; ; pass++) {
    const before = texts();
    const ctx = createResolveCtx({ ...opts, rolls, drawPins });
    const out = walk(ctx);
    if (pass >= DRAW_PIN_WALKS || sameMap(before, texts())) return out;
    // The next walk reads what this one drew, so the draw is the same draw with more of it pinned.
    rolls = {
      world: { ...(rolls.world ?? {}), ...ctx.minted.world },
      unique: { ...(rolls.unique ?? {}), ...ctx.minted.unique },
    };
  }
}

/** True when two plain string records hold the same keys with the same values — what a roll set and a pin
 *  set are both compared by. */
export function sameMap(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/**
 * One throwaway draw of a whole placeholder, fully resolved — what a single roll of it reads as, nested
 * chips and all. Nothing persists: the rolls minted on the way go with the pass. `weights` is the map the
 * placeholder's own draw reads (a shared row's merged map); everything below it draws by its own.
 */
export function drawPlaceholderOnce(
  ph: Placeholder,
  placeholders: readonly Placeholder[],
  weights?: Record<string, number>,
  pick: PlaceholderPick = weightedPick,
): string {
  return joinSpans(drawPlaceholderSpans(ph, placeholders, weights, pick));
}

/** One run of a drawn value: literal text of the value, or what one of its direct chips resolved to, tagged
 *  with that chip's placeholder. A lone-chip value is one tagged span; nested chips are not distinguished. */
export interface PlaceholderSpan {
  text: string;
  placeholderId?: string;
}

/**
 * {@link drawPlaceholderOnce} in spans, for the Roll field to paint each chip's run in its placeholder's
 * color. The same draw split at the drawn value's own chips: the joined spans are exactly the string form.
 */
export function drawPlaceholderSpans(
  ph: Placeholder,
  placeholders: readonly Placeholder[],
  weights?: Record<string, number>,
  pick: PlaceholderPick = weightedPick,
): PlaceholderSpan[] {
  // The placeholder as handed in stands in for its stored copy, so an edit in flight draws as edited.
  const list = placeholders.some((p) => p.id === ph.id)
    ? placeholders.map((p) => (p.id === ph.id ? ph : p))
    : [...placeholders, ph];
  const rootPick: PlaceholderPick = (values, w) => pick(values, values === ph.values && weights ? weights : w);
  // Starts at the placeholder itself: a root World chip of it would resolve to the same thing.
  return drawWithValuePins({ placeholders: list, rolls: {}, pick: rootPick }, (ctx) => phSpans(ph, ctx))
    .map((span) => ({ ...span, text: screenBuiltins(span.text) }));
}

/**
 * Display-only chip rendering for surfaces with no world or rolls behind them — a library card, a community
 * listing blurb. Mirrors the shape of {@link resolvePlaceholders} without ever drawing: a choice shows its
 * options as `{a|b}` (first 3, then `…`), a record joins its values, and a chip whose def is missing or empty
 * shows nothing. The same text always reads the same.
 *
 * Values are chip-capable, so this recurses — capped at {@link DESCRIBE_DEPTH_CAP} levels, because a card's
 * blurb has to stay a blurb. Past the cap, and on a reference cycle, a chip reads as nothing.
 *
 * `pins` mask chips the way an active trait's do in {@link resolvePlaceholders}, in the same order: a chip
 * whose placeholder the world doesn't have still shows nothing, since play can't pin what it can't find.
 * That is what lets a design-time surface show a pinned character's text without inventing a roll.
 */
export function describePlaceholders(
  text: string,
  placeholders: readonly Placeholder[] = [],
  pins?: Record<string, string>,
  /** The copy lookup of the owner whose text this is, as {@link ResolveOptions.copies}. */
  copies?: CopyLookup,
  /** The owner's name, which the Entity Name shows in place of its label. */
  character?: string,
): string {
  if (!text || !hasPlaceholders(text)) return text;
  const byId = new Map(withEffectiveCopies(placeholders).map((p) => [p.id, p]));
  const described = describeText(text, { byId, copies, pins, depth: 0, seen: new Set() });
  return labelBuiltins(character === undefined ? described : withCharacterName(described, character));
}

/** How many levels of nested chips a describe pass walks. Deep enough to show a character's parts, shallow
 *  enough that one chip cannot turn a card blurb into the whole world. */
const DESCRIBE_DEPTH_CAP = 2;

/** One describe pass. No rolls and no scope: nothing here draws, so a chip's mode and placement id do not
 *  change what it reads. */
interface DescribeCtx {
  byId: Map<string, Placeholder>;
  copies?: CopyLookup;
  pins?: Record<string, string>;
  /** The shared row this pass is inside — what decides which values read as benched here. */
  share?: ShareCtx;
  depth: number;
  seen: ReadonlySet<string>;
}

/** Describe every chip in a text, leaving its literal runs alone. A chip that is the whole text nests a row
 *  and carries the crossing; one with prose around it does not. */
function describeText(text: string, ctx: DescribeCtx, crossing?: Crossing): string {
  if (!text || !hasPlaceholders(text)) return text;
  const lone = crossing ? lonePlaceholderToken(text) : null;
  TOKEN_RE.lastIndex = 0;
  return text.replace(TOKEN_RE, (full) => {
    const token = decodePlaceholderToken(full);
    return token ? describeChip(token, ctx, [], full === lone ? crossing : undefined) : '';
  });
}

/** A set of candidate descriptions as one line: first three joined by `|` and braced, `…` for the rest. One
 *  surviving candidate reads bare, since there is no choice left to show. */
function describeChoice(candidates: string[]): string {
  const shown = candidates.map(placeholderValueLine).filter((s) => s !== '');
  if (shown.length <= 1) return shown[0] ?? '';
  const head = shown.slice(0, 3).join('|');
  return `{${shown.length > 3 ? `${head}|…` : head}}`;
}

/** Enter a chip: its own drill path first, then whatever the caller still has left to walk. */
function describeChip(
  token: PlaceholderToken, ctx: DescribeCtx, tail: PlaceholderSegment[], crossing?: Crossing,
): string {
  const ph = ctx.copies?.(token.id) ?? ctx.byId.get(token.id);
  if (!ph) return '';
  const share = nextShare(ctx.share, crossing, ph);
  return describePh(ph, [...(token.path ?? []), ...tail], share === ctx.share ? ctx : { ...ctx, share });
}

/** Describe a placeholder, optionally through a drill path. With no roll to route through, a slot that no
 *  child answers directly reads as the choice of what each variant offers. */
function describePh(ph: Placeholder, segs: PlaceholderSegment[], ctx: DescribeCtx): string {
  if (ctx.depth > DESCRIBE_DEPTH_CAP || ctx.seen.has(ph.id)) return '';
  // Same order resolution uses: a pin applies before the values are looked at, so a pin on an emptied
  // placeholder is still the author's word.
  const pinned = ctx.pins?.[ph.id];
  // A pin is text the author typed, not a value of this placeholder, so it stands in under a name rather
  // than an id. Nothing on this path reads the id — describing never weighs, and `childChips` reads text.
  const values = pinned != null ? [{ id: 'pin', text: pinned }] : ph.values ?? [];
  if (!values.length) return '';
  const inner: DescribeCtx = { ...ctx, depth: ctx.depth + 1, seen: new Set(ctx.seen).add(ph.id) };
  /** Only a lone-chip value nests a row, and only the pass over the placeholder's own values crosses one. */
  const crossing = (value: PlaceholderValue): Crossing =>
    (pinned == null ? { parent: ph, value } : undefined);

  if (!segs.length) {
    // A benched value can never be drawn, so it is left out of what this advertises — under the active
    // shared row's weights, which are the ones a draw here would read.
    const shown = pinned == null ? drawablePlaceholderValues(ph, weightsUnder(ph, ctx.share)) : values;
    // Every surface reading this takes one line, so a paragraph value is clipped on both branches.
    const described = shown.map((v) => placeholderValueLine(describeText(v.text, inner, crossing(v))));
    // A pin names one value, so the placeholder reads as that value whatever its roll flag says.
    return pinned == null && placeholderIsChoice(ph)
      ? describeChoice(described)
      : described.filter((s) => s !== '').join(VALUE_JOIN);
  }

  const [seg, ...rest] = segs;
  const children = childChips(values, ctx.byId);
  if (seg.kind === 'val') {
    const hit = children.find((c) => c.target.id === seg.ref);
    return hit ? describeChip(hit.token, inner, rest, crossing(hit.value)) : '';
  }
  const direct = children.find((c) => c.target.name === seg.name);
  if (direct) return describeChip(direct.token, inner, rest, crossing(direct.value));
  return describeChoice(children.map((c) => describeChip(c.token, inner, segs, crossing(c.value))));
}

/** One value as a single line — a paragraph-length value becomes its first line plus `…`. Every one-line
 *  surface reads a value through this; resolution never does, so what the AI and the player get is verbatim. */
export function placeholderValueLine(value: string): string {
  const nl = value.indexOf('\n');
  if (nl === -1) return value;
  const head = value.slice(0, nl).trimEnd();
  return head ? `${head} …` : '…';
}

/** {@link placeholderValueLine} of text whose chips read as the names `label` gives them, not as their tokens. */
export function placeholderChipLine(value: string, label: (token: string) => string): string {
  return placeholderValueLine(parsePlaceholderText(value).map((s) => (s.type === 'text' ? s.value : label(s.token))).join(''));
}

/**
 * A Wildcard's options as one short line — first three, then `…`. The shared form behind the braces in
 * {@link describePlaceholders}, the *tooltip* of an in-editor chip, and the *label* of a read-only pill.
 *
 * Values are chip-capable, so pass `placeholders` wherever the list is at hand: a value holding a chip then
 * reads as what that chip will become rather than as the token behind it, and a value that would read as
 * nothing is left out instead of leaving a bare `|` in the line. So is a value benched to zero, which no
 * draw can land on.
 */
export function placeholderValueSummary(ph: Placeholder, placeholders?: readonly Placeholder[]): string {
  const values = drawablePlaceholderValues(ph)
    .map(({ text }) => placeholderValueLine(placeholders ? describePlaceholders(text, placeholders) : text))
    .filter((v) => v !== '');
  const shown = values.slice(0, 3).join('|');
  return values.length > 3 ? `${shown}|…` : shown;
}

/** What went wrong on one step of a walk. Resolution always yields text — a finding is the diagnostic the
 *  Test Bench reads, never a break in play. */
export type PlaceholderFindingKind =
  /** A placed path names a slot the value it routed through does not carry. */
  | 'slot-miss'
  /** A chip whose placeholder no longer exists. */
  | 'dangling'
  /** A chip whose drill path is not readable — only hand-edited world JSON produces one. */
  | 'malformed'
  /** A placeholder reached itself through its own values. */
  | 'cycle'
  /** The walk ran past {@link PLACEHOLDER_DEPTH_CAP} levels. */
  | 'depth';

export interface PlaceholderFinding {
  kind: PlaceholderFindingKind;
  /** The placeholder the walk stood on, when there was one. */
  placeholderId?: string;
  /** What the path asked for — a slot name, or a target id for an explicit pick. */
  asked?: string;
  /** Which kind of segment asked, on a `slot-miss`. A `slot` routes by name and a `val` picks by id, so the
   *  two miss for different reasons and the Bench has different things to say about them. */
  segment?: PlaceholderSegment['kind'];
}

export interface ResolveOptions {
  placeholders: Placeholder[];
  /** Frozen rolls for this playthrough. Not mutated — new rolls are reported via `setRoll`. */
  rolls: PlaceholderRolls;
  /** Persist a freshly-minted roll (`world` keyed by placeholder id, `unique` by the placement chain).
   *  Omit in read-only/design-time contexts; then a not-yet-rolled choice picks a value without persisting. */
  setRoll?: (scope: PlaceholderMode, key: string, value: string) => void;
  /** Injectable chooser (tests pass a deterministic pick). Defaults to a weighted random draw. */
  pick?: PlaceholderPick;
  /** Placeholder id → value forced by an active trait. Masks the roll for as long as the trait is on; the
   *  roll itself is never overwritten, so switching the trait off reveals it again. */
  pins?: Record<string, string>;
  /** Called once per structural problem met while resolving. */
  onFinding?: (finding: PlaceholderFinding) => void;
  /** Who the Persona Name chip names and what kind of text this is. Absent, it is reference text with no
   *  persona. */
  player?: Omit<BuiltinRender, 'character'>;
  /** The resolved name of the entity that owns the text, which the Entity Name chip renders. */
  character?: string | null;
  /** The copy lookup of the owner whose text this is: a blueprint chip reads that owner's copy. Absent, it
   *  reads the blueprint itself. */
  copies?: CopyLookup;
}

/**
 * A value's relative draw weight — 1 unless the author set one. Negatives are treated as 0 (benched).
 *
 * `weights` is the map in force, which is the placeholder's own everywhere except under a shared row: there
 * it is the merged map (see {@link mergePlaceholderWeights}), so one helper serves both.
 */
export function placeholderWeight(
  ph: Placeholder, value: PlaceholderValue, weights: Record<string, number> | undefined = ph.weights,
): number {
  const w = weights?.[value.id];
  return typeof w === 'number' && Number.isFinite(w) ? Math.max(0, w) : 1;
}

/** True if any value carries a non-default weight — what gates the editor's percentage reveal. */
export function isWeighted(ph: Placeholder, weights?: Record<string, number>): boolean {
  const map = weights ?? ph.weights;
  return (ph.values ?? []).some((v) => placeholderWeight(ph, v, map) !== 1);
}

/**
 * Each value's chance of being drawn, as a percentage keyed by value id. Mirrors {@link weightedPick}
 * exactly, including its all-zero fallback to a uniform draw, so the editor's reveal never disagrees with
 * the roll.
 */
export function placeholderChances(ph: Placeholder, weights?: Record<string, number>): Record<string, number> {
  const map = weights ?? ph.weights;
  const out: Record<string, number> = {};
  const values = ph.values ?? [];
  const total = values.reduce((sum, v) => sum + placeholderWeight(ph, v, map), 0);
  for (const v of values) {
    out[v.id] = total > 0 ? (placeholderWeight(ph, v, map) / total) * 100 : 100 / values.length;
  }
  return out;
}

/**
 * The values a display surface may show: everything a draw could actually land on. A benched value is left
 * out, since a preview must never advertise what can never happen; every value benched is the uniform
 * fallback {@link weightedPick} takes, so the list comes back whole rather than empty. An Object joins all
 * of its values and never draws, so nothing is held back from one.
 */
export function drawablePlaceholderValues(
  ph: Placeholder, weights?: Record<string, number>,
): PlaceholderValue[] {
  const values = ph.values ?? [];
  if (!placeholderIsChoice(ph)) return values;
  const live = values.filter((v) => placeholderWeight(ph, v, weights ?? ph.weights) > 0);
  return live.length ? live : values;
}

/** Draw a value honoring per-value weights. Weights that sum to 0 (every value benched) fall back to a
 *  uniform draw rather than resolving to nothing — an author zeroing everything still gets a value. */
export const weightedPick = (values: PlaceholderValue[], weights?: Record<string, number>): string => {
  const uniform = () => values[Math.floor(Math.random() * values.length)].text;
  if (!weights) return uniform();
  const w = values.map((v) => {
    const n = weights[v.id];
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 1;
  });
  const total = w.reduce((a, b) => a + b, 0);
  if (total <= 0) return uniform();
  let r = Math.random() * total;
  for (let i = 0; i < values.length; i++) {
    r -= w[i];
    if (r < 0) return values[i].text;
  }
  return values[values.length - 1].text;
};

/** How many levels the walk descends before it gives up and reports a `depth` finding. */
export const PLACEHOLDER_DEPTH_CAP = 16;

/** What joins the several values an Object holds at once. Stat code's `text` reads the same join, so the
 *  two must agree; the sandbox prelude inlines this rather than restating it. */
export const VALUE_JOIN = ', ';

/** True if a placeholder draws one of its values rather than joining all of them. `roll` decides when the
 *  author set it; otherwise the value count does, exactly as it always has. */
export function placeholderIsChoice(ph: Placeholder): boolean {
  return (ph.values?.length ?? 0) > 1 && (ph.roll ?? true);
}

/**
 * True if resolving `id` can draw at all: it is a Wildcard itself, or a chip in one of its values reaches
 * one, however deep. A one-value Variable holding wildcard chips is a template that rolls them, so it earns
 * the World | Unique picker the same as a Wildcard; a plain Object never draws and gets none. Composed and
 * lone chips both count, exactly as resolution walks them. A reference cycle terminates.
 */
export function placeholderRandomizes(placeholders: readonly Placeholder[], id: string): boolean {
  const byId = new Map(placeholders.map((p) => [p.id, p]));
  for (const reached of reachablePlaceholderIds([id], placeholders)) {
    const ph = byId.get(reached);
    if (ph && placeholderIsChoice(ph)) return true;
  }
  return false;
}

/** A path segment as the walk carries it. `authored` marks a segment that came from a chip sitting inside a
 *  value — an author's pre-selection, which a trait pin overrides. Segments typed into world text are not
 *  authored, so they name the branch they say and no pin moves them. */
type WalkSegment = PlaceholderSegment & { authored?: boolean };

/** One resolution pass. `scope`/`chain` decide which rolls a placeholder reads: World shares a value per
 *  placeholder id; Unique keys the whole subtree under the placement chain that led into it. */
interface ResolveCtx {
  byId: Map<string, Placeholder>;
  copies?: CopyLookup;
  rolls: PlaceholderRolls;
  /** Rolls minted during THIS pass — so two chips sharing a key agree even before `setRoll`'s (async) state
   *  update lands back in `rolls`. Shared by reference across the whole walk. */
  minted: Record<PlaceholderMode, Record<string, string>>;
  setRoll?: (scope: PlaceholderMode, key: string, value: string) => void;
  pick: PlaceholderPick;
  pins?: Record<string, string>;
  /** Priming only: every text some trait pins each placeholder to, walked beside its roll so the keys a
   *  pin's chips read exist before the trait is on. */
  pinTexts?: Record<string, readonly string[]>;
  /** Author draws only: the pins the values drawn so far in this pass lay, under `pins`. Shared by reference
   *  across the whole walk, so a chip resolved after the pinning value reads the pinned text. */
  drawPins?: Record<string, DrawnPin>;
  /** Author draws only: the text an author stepped each roll key to, under `pins` and over `drawPins`, so
   *  a step off a pin the draw lays itself is what every field shows. */
  chosen?: ChosenTexts;
  report: (finding: PlaceholderFinding) => void;
  scope: PlaceholderMode;
  /** Placement chain keying Unique rolls; `''` under World. */
  chain: string;
  /** The placeholder whose Unique roll keeps the bare chain as its key — the chain's own root. */
  chainRootId: string;
  /** The shared row this walk is inside, whose override the draw reads. Absent outside one. */
  share?: ShareCtx;
  seen: ReadonlySet<string>;
  depth: number;
  /** Open-value draws only: the placeholder the current chip opens on, its own or its drill target. */
  opened?: OpenedRef;
}

type OpenedRef = { current: OpenPlaceholderValue | null };

/** Record `text` as the value the current chip opens on, unless an outer level already did. */
function noteOpened(ctx: ResolveCtx, ph: Placeholder, text: string, pinned = false): void {
  if (!ctx.opened || ctx.opened.current) return;
  const valueId = valueCrossing(ph, text)?.value.id;
  // A caller's pin comes from a trait or a location, which no editor draw reads, so only a draw pin has a source.
  const source = pinned ? ctx.drawPins?.[ph.id] : undefined;
  ctx.opened.current = {
    placeholderId: ph.id,
    ...(valueId ? { valueId } : {}),
    text,
    ...(pinned && { pinned }),
    ...(source?.text === text && { pinSource: { placeholderId: source.placeholderId, valueId: source.valueId } }),
  };
}

/** Every structural child in a value list: its lone-chip values, paired with the placeholder each one roots
 *  at. Shared by the resolve and describe walks, which disagree about rolls but not about structure. The
 *  value comes back too — it is what a shared row's override is keyed by. */
function childChips(
  values: PlaceholderValue[],
  byId: Map<string, Placeholder>,
): Array<{ value: PlaceholderValue; token: PlaceholderToken; target: Placeholder }> {
  const out: Array<{ value: PlaceholderValue; token: PlaceholderToken; target: Placeholder }> = [];
  for (const value of values) {
    const raw = lonePlaceholderToken(value.text);
    const token = raw ? decodePlaceholderToken(raw) : null;
    const target = token ? byId.get(token.id) : undefined;
    if (token && target) out.push({ value, token, target });
  }
  return out;
}

/**
 * How a walk entered a chip: the value it sat in and the placeholder holding that value, when the value was
 * exactly that chip. Absent for a chip typed into world text or composed into a longer value — neither
 * nests a row, so neither can carry an override.
 */
type Crossing = { parent: Placeholder; value: PlaceholderValue } | undefined;

/** The shared row a walk is inside: the placeholder whose override map applies, and the key under it. */
interface ShareCtx {
  owner: Placeholder;
  key: string;
}

/** The value a parent placeholder holds `targetId` through, as the tree draws it: the first of its values that is
 *  exactly a chip of it. A parent placeholder naming one target twice still draws one row, so every crossing into that
 *  target has to key by the same value the row was authored against. */
function rowValueId(parent: Placeholder, targetId: string): string | undefined {
  for (const value of parent.values ?? []) {
    const raw = lonePlaceholderToken(value.text);
    if (raw && decodePlaceholderToken(raw)?.id === targetId) return value.id;
  }
  return undefined;
}

/**
 * The shared row in force after crossing into `target`. A row opens where a parent placeholder reaches a placeholder it
 * does not own — that is exactly the row the list draws with the link icon — and every level below extends
 * its key, the same shape as the placement chain a Unique roll is keyed by. Crossing anything that nests no
 * row leaves the shared row behind, since no key below it could be authored.
 */
function nextShare(share: ShareCtx | undefined, crossing: Crossing, target: Placeholder): ShareCtx | undefined {
  if (!crossing) return undefined;
  if (share) return { owner: share.owner, key: `${share.key}${SHARED_PATH_SEP}${target.id}` };
  if (target.ownerId === crossing.parent.id) return undefined;
  return { owner: crossing.parent, key: rowValueId(crossing.parent, target.id) ?? crossing.value.id };
}

/** The weights a placeholder draws by right now: its own, with the active shared row's override over them. */
function weightsUnder(ph: Placeholder, share: ShareCtx | undefined): Record<string, number> | undefined {
  return mergePlaceholderWeights(ph.weights, share?.owner.sharedWeights?.[share.key]);
}

/**
 * A placeholder's structural children — the same lone-chip reading the resolver's own walk uses, so a
 * diagnostic that talks about slots agrees with what routing actually does. A value with text around its
 * chip composes into that value instead and is no child; a chip whose target is gone is no child either.
 */
export function placeholderChildren(
  ph: Placeholder,
  placeholders: readonly Placeholder[],
): Array<{ token: PlaceholderToken; target: Placeholder }> {
  return childChips(ph.values ?? [], new Map(placeholders.map((p) => [p.id, p])));
}

/**
 * How far a chip's drill path can be walked, and where it got to. A `val` step is followed the way
 * {@link walkSegs} follows it; a `slot` names no one target until a roll picks it, so the walk stops in
 * front of one — `depth` says how many segments it got through, which is the deepest ancestor a picker can
 * still show. `null` only when the root itself is gone.
 */
function walkDeepest(
  token: PlaceholderToken,
  byId: Map<string, Placeholder>,
): { at: Placeholder; depth: number } | null {
  const root = byId.get(token.id);
  if (!root) return null;
  let at: Placeholder = root;
  const path = token.path ?? [];
  for (const [i, seg] of path.entries()) {
    if (seg.kind !== 'val') return { at, depth: i };
    const next = childChips(at.values ?? [], byId).find((c) => c.target.id === seg.ref)?.target;
    if (!next) return { at, depth: i };
    at = next;
  }
  return { at, depth: path.length };
}

/** The placeholder a chip's whole path lands on, or `undefined` where any segment names no one target. */
function walkToPath(token: PlaceholderToken, byId: Map<string, Placeholder>): Placeholder | undefined {
  const walk = walkDeepest(token, byId);
  return walk && walk.depth === (token.path?.length ?? 0) ? walk.at : undefined;
}

/** What a placeholder is, in the words every surface uses for it. One value is a Variable whichever kind it
 *  declares — the two coincide there — and past that `roll` decides. */
export type PlaceholderKindNoun = 'Variable' | 'Wildcard' | 'Object';

/** A kind's name on screen, in the UI Language. */
export function placeholderKindLabel(kind: PlaceholderKindNoun): string {
  switch (kind) {
    case 'Variable': return i18n.t(($) => $.game.placeholders.kindNames.variable);
    case 'Wildcard': return i18n.t(($) => $.game.placeholders.kindNames.wildcard);
    case 'Object': return i18n.t(($) => $.game.placeholders.kindNames.object);
  }
}

/** What to call a placeholder, for any surface that names its kind. One word per thing, so a picker heading
 *  and a Test Bench finding never disagree about what a placeholder is. */
export function placeholderKindNoun(ph: Placeholder): PlaceholderKindNoun {
  if ((ph.values?.length ?? 0) === 1) return 'Variable';
  return (ph.roll ?? true) ? 'Wildcard' : 'Object';
}

/** One level as a picker shows it. Its parts come from {@link placeholderPathChildren}; this adds what only
 *  a picker says about them. */
export interface PlaceholderLevel {
  kind: PlaceholderKindNoun;
  /** How many of the chip's path segments the walk got through — the level is that prefix, not the whole
   *  path, wherever a segment named no one target. */
  depth: number;
  /** Names reachable through whichever value rolls. `partial` marks one some value cannot supply. */
  slots: Array<{ name: string; partial: boolean }>;
  /** Values that are not exactly one chip, so no path addresses them. */
  plain: number;
}

/**
 * Where a chip's path lands, read as a picker shows it. Slots come from the variants' own parts, because
 * that is the route {@link walkSegs} takes when a name is no direct part: whichever value rolls is entered
 * and the name tried inside it. A name missing from one value is marked, since the roll that lands there
 * resolves to nothing. Only a placeholder that rolls has slots — an Object applies every value, so a name
 * under it is a part, not a route.
 *
 * A path the walk cannot finish reads as the deepest ancestor it reached, which is the level that offered
 * the segment it stopped on: re-picking a slot chip belongs where that slot was chosen.
 */
export function placeholderPathLevel(
  token: PlaceholderToken,
  placeholders: readonly Placeholder[],
): PlaceholderLevel | null {
  const byId = new Map(placeholders.map((p) => [p.id, p]));
  const walk = walkDeepest(token, byId);
  if (!walk) return null;
  const { at, depth } = walk;
  const values = at.values ?? [];
  const slots = new Map<string, number>();
  if (placeholderIsChoice(at)) {
    for (const { target } of childChips(values, byId)) {
      const seen = new Set<string>();
      for (const { target: part } of childChips(target.values ?? [], byId)) {
        if (seen.has(part.name)) continue;
        seen.add(part.name);
        slots.set(part.name, (slots.get(part.name) ?? 0) + 1);
      }
    }
  }
  return {
    kind: placeholderKindNoun(at),
    depth,
    // Counted against every value, prose ones included: a value with no part of that name is a roll the
    // slot misses on, whether it is another variant or a plain string.
    slots: [...slots].map(([name, held]) => ({ name, partial: held < values.length })),
    plain: values.filter((v) => !lonePlaceholderToken(v.text)).length,
  };
}

/**
 * The parts one level under a chip, following the drill path it already carries — what a picker offers as
 * the next step down. Matching a `val` by the target it names is the same step {@link walkSegs} takes, so a
 * path built by clicking through this addresses what the resolver would walk to. A `slot` names no one
 * target until a roll picks it, so a path holding one has nothing further to offer; nor does a part named
 * twice appear twice.
 */
export function placeholderPathChildren(
  token: PlaceholderToken,
  placeholders: readonly Placeholder[],
): Placeholder[] {
  const byId = new Map(placeholders.map((p) => [p.id, p]));
  const at = walkToPath(token, byId);
  if (!at) return [];
  const seen = new Set<string>();
  return childChips(at.values ?? [], byId)
    .map((c) => c.target)
    .filter((target) => !seen.has(target.id) && seen.add(target.id));
}

/** Where a placeholder's roll is stored under the current scope. */
function rollKey(ph: Placeholder, ctx: ResolveCtx): string {
  if (ctx.scope === 'world') return ph.id;
  // The chain's root keeps the bare placement id, so a save written before drill paths existed still reads.
  return ph.id === ctx.chainRootId ? ctx.chain : `${ctx.chain}/${ph.id}`;
}

/** The pin on a placeholder in this walk: the caller's, else one a value drawn earlier in the pass laid. */
function pinOn(id: string, ctx: ResolveCtx): string | undefined {
  return ctx.pins?.[id] ?? ctx.drawPins?.[id]?.text;
}

/** The text an author stepped this placement to, unless a caller's pin masks it. Author draws only. */
function chosenOn(ph: Placeholder, ctx: ResolveCtx): string | undefined {
  if (ctx.pins?.[ph.id] != null) return undefined;
  return ctx.chosen?.[ctx.scope]?.[rollKey(ph, ctx)];
}

/** In an author draw, lay the pins of a value this placeholder holds at world scope. Play never gets here:
 *  its value pins are settled into `pins` before resolution starts (lib/placeholderPins). */
function layDrawPins(ph: Placeholder, text: string, ctx: ResolveCtx): void {
  if (!ctx.drawPins || ctx.scope !== 'world') return;
  const value = (ph.values ?? []).find((v) => v.text === text);
  if (!value) return;
  for (const pin of value.pins ?? []) {
    const pinned = pinText(pin, ctx.byId);
    if (pinned) ctx.drawPins[pin.placeholderId] = { text: pinned, placeholderId: ph.id, valueId: value.id };
  }
}

/** The value a choice placeholder shows: a pin masks it, else the frozen roll, else a fresh weighted draw. */
function selectValue(ph: Placeholder, ctx: ResolveCtx): string {
  const chosen = chooseValue(ph, ctx);
  layDrawPins(ph, chosen, ctx);
  return chosen;
}

function chooseValue(ph: Placeholder, ctx: ResolveCtx): string {
  const chosen = chosenOn(ph, ctx);
  if (chosen != null) return chosen;
  const pinned = pinOn(ph.id, ctx);
  if (pinned != null) return pinned;
  const key = rollKey(ph, ctx);
  const existing = ctx.rolls[ctx.scope]?.[key] ?? ctx.minted[ctx.scope][key];
  if (existing != null) return existing;
  const rolled = ctx.pick(ph.values, weightsUnder(ph, ctx.share));
  ctx.minted[ctx.scope][key] = rolled;
  ctx.setRoll?.(ctx.scope, key, rolled);
  return rolled;
}

/** The pin texts a priming pass walks beside `ph`'s roll; nothing outside priming. */
const pinTextsFor = (ph: Placeholder, ctx: ResolveCtx): readonly string[] => ctx.pinTexts?.[ph.id] ?? [];

/**
 * The text one pin holds its placeholder to, or undefined for a pin that pins nothing.
 *
 * A pin naming a value by id reads that value's *current* text, so a pin picked off the list follows the
 * author re-spelling it. A pin whose id names nothing — a value since deleted, or a typed pin that never
 * had one — falls back to the text as written, which is what pinning a value off the list is for. An empty
 * text is a half-filled editor row, never a blank pin.
 */
export function pinText(pin: PlaceholderPin, byId: ReadonlyMap<string, Placeholder>): string | undefined {
  if (!pin.placeholderId) return undefined;
  const named = pin.valueId
    ? byId.get(pin.placeholderId)?.values?.find((v) => v.id === pin.valueId)?.text
    : undefined;
  return (named ?? pin.value) || undefined;
}

/** `pin` following the list again: re-aimed at the value spelled exactly as its text when the placeholder
 *  has one, else left as the free text it already reads as. */
export function relinkedPin(pin: PlaceholderPin, ph: Placeholder): PlaceholderPin {
  const { valueId: _dead, ...rest } = pin;
  const match = (ph.values ?? []).find((v) => v.text === pin.value);
  return match ? { ...rest, valueId: match.id } : rest;
}

/** The chip a pin's text is, when it is exactly one — the child a drill or slot walks into through the pin. */
function pinChip(pin: string): PlaceholderToken | null {
  const raw = lonePlaceholderToken(pin);
  return raw ? decodePlaceholderToken(raw) : null;
}

/** Resolve a whole placeholder: a choice shows one value, a record joins them all. */
function resolvePh(ph: Placeholder, ctx: ResolveCtx): string {
  return joinSpans(phSpans(ph, ctx));
}

const joinSpans = (spans: readonly PlaceholderSpan[]): string => spans.map((s) => s.text).join('');

/** {@link resolvePh} in spans: what the placeholder reads as, split at its own direct chips. Empty spans are
 *  dropped, so a chip that resolves to nothing leaves no trace. */
function phSpans(ph: Placeholder, ctx: ResolveCtx): PlaceholderSpan[] {
  if (ctx.depth > PLACEHOLDER_DEPTH_CAP) {
    ctx.report({ kind: 'depth', placeholderId: ph.id });
    return [];
  }
  if (ctx.seen.has(ph.id)) {
    ctx.report({ kind: 'cycle', placeholderId: ph.id });
    return [];
  }
  const inner: ResolveCtx = { ...ctx, seen: new Set(ctx.seen).add(ph.id), depth: ctx.depth + 1 };
  // An active trait's pin masks every chip of this placeholder, Unique ones included — the intent is a fact
  // about the character, not about one sentence. A broken pin still applies, so it is checked before the
  // values are: a pin on an emptied placeholder is still the author's word.
  // An author's step masks a pin the draw lays itself, so the chevrons are never trapped on one.
  const chosen = chosenOn(ph, ctx);
  const pinned = chosen == null ? pinOn(ph.id, ctx) : undefined;
  // A pin is text the author typed, not one of these values, so it crosses into nothing this row could
  // weight.
  if (pinned != null) {
    noteOpened(ctx, ph, pinned, true);
    return valueSpans(pinned, inner);
  }
  const values = ph.values ?? [];
  // A choice reads its step through its own draw, which lays the stepped value's pins. Anything else takes
  // the text whole: an Object is stepped only onto a pin, which masks its join as it does in play.
  if (chosen != null && !placeholderIsChoice(ph)) {
    noteOpened(ctx, ph, chosen);
    layDrawPins(ph, chosen, inner);
    return valueSpans(chosen, inner, valueCrossing(ph, chosen));
  }
  if (!values.length) noteOpened(ctx, ph, '');
  else if (!placeholderIsChoice(ph)) noteOpened(ctx, ph, values[0].text);
  // Every pin a trait could lay over this placeholder reads under this same context once the trait is on.
  for (const text of pinTextsFor(ph, ctx)) valueSpans(text, inner);
  if (!values.length) return [];
  if (placeholderIsChoice(ph)) {
    const drawn = selectValue(ph, inner);
    noteOpened(ctx, ph, drawn);
    return valueSpans(drawn, inner, valueCrossing(ph, drawn));
  }
  const out: PlaceholderSpan[] = [];
  for (const v of values) {
    // An Object holds every value at once, so each one's pins are laid as the walk reaches it.
    layDrawPins(ph, v.text, inner);
    const spans = valueSpans(v.text, inner, { parent: ph, value: v });
    if (!spans.length) continue;
    if (out.length) out.push({ text: VALUE_JOIN });
    out.push(...spans);
  }
  return out;
}

/** Where a drawn text sits in its placeholder's own list — values are unique by text, so one lookup names
 *  the value the roll landed on. Nothing for a pin, which is not a value of this placeholder. */
function valueCrossing(ph: Placeholder, text: string): Crossing {
  const value = (ph.values ?? []).find((v) => v.text === text);
  return value ? { parent: ph, value } : undefined;
}

/** Resolve one value's text: literal runs stay, and every chip inside it walks as an authored one. A chip
 *  that is the whole text nests a row, so it carries the crossing; one with prose around it does not. */
function resolveValue(value: string, ctx: ResolveCtx, crossing?: Crossing): string {
  return joinSpans(valueSpans(value, ctx, crossing));
}

/** {@link resolveValue} in spans: a literal run is a plain span, a chip is one span tagged with its
 *  placeholder, whatever it resolved through underneath. Empty spans are dropped. */
function valueSpans(value: string, ctx: ResolveCtx, crossing?: Crossing): PlaceholderSpan[] {
  if (!value) return [];
  if (!hasPlaceholders(value)) return [{ text: value }];
  const lone = crossing ? lonePlaceholderToken(value) : null;
  const out: PlaceholderSpan[] = [];
  for (const seg of parsePlaceholderText(value)) {
    if (seg.type === 'text' || builtinForToken(seg.token)) {
      out.push({ text: seg.type === 'text' ? seg.value : seg.token });
      continue;
    }
    const token = decodePlaceholderToken(seg.token);
    if (!token) {
      ctx.report({ kind: 'malformed', placeholderId: tokenPlaceholderId(seg.token) });
      continue;
    }
    const text = resolveChip(token, ctx, [], true, seg.token === lone ? crossing : undefined);
    if (text !== '') out.push({ text, placeholderId: token.id });
  }
  return out;
}

/** The placeholder id a matched token names. Its path may fail to decode; the id group never does. */
function tokenPlaceholderId(raw: string): string {
  return WHOLE_TOKEN_RE.exec(raw)?.[1] ?? '';
}

/** The context a chip's target resolves under. A Unique chip opens (or extends) a placement chain; every
 *  other chip inherits, so a Unique placement's whole subtree rolls per placement. */
function chipCtx(token: PlaceholderToken, ctx: ResolveCtx): ResolveCtx {
  if (token.mode !== 'unique') return ctx;
  const chain = ctx.chain ? `${ctx.chain}/${token.placementId}` : token.placementId;
  return { ...ctx, scope: 'unique', chain, chainRootId: token.id };
}

/** Enter a chip: its own path drills first, then whatever the caller still has left to walk. */
function resolveChip(
  token: PlaceholderToken, ctx: ResolveCtx, tail: WalkSegment[], authored: boolean, crossing?: Crossing,
): string {
  const ph = ctx.copies?.(token.id) ?? ctx.byId.get(token.id);
  if (!ph) {
    ctx.report({ kind: 'dangling', asked: token.id });
    return '';
  }
  const drill: WalkSegment[] = (token.path ?? []).map((s) => ({ ...s, authored }));
  const inner = chipCtx(token, ctx);
  const share = nextShare(ctx.share, crossing, ph);
  return walkSegs(ph, [...drill, ...tail], share === inner.share ? inner : { ...inner, share });
}

/** Walk a drill path from `ph`. With nothing left to walk, the placeholder itself resolves. */
function walkSegs(ph: Placeholder, segs: WalkSegment[], ctx: ResolveCtx): string {
  if (ctx.depth > PLACEHOLDER_DEPTH_CAP) {
    ctx.report({ kind: 'depth', placeholderId: ph.id });
    return '';
  }
  if (!segs.length) return resolvePh(ph, ctx);
  const [seg, ...rest] = segs;
  const next: ResolveCtx = { ...ctx, depth: ctx.depth + 1 };
  const intoChild = (token: PlaceholderToken, tail: WalkSegment[], crossing?: Crossing) =>
    resolveChip(token, next, tail, true, crossing);

  if (seg.kind === 'val') {
    // An authored drill is a pre-selection, so a pin overrides it; a path typed into world text names the
    // branch it says and stays pin-immune.
    const viaPin = (pin: string): string | null => {
      if (!rest.length) return resolveValue(pin, next);
      const token = pinChip(pin);
      return token ? intoChild(token, rest) : null;
    };
    const pinned = seg.authored ? pinOn(ph.id, ctx) : undefined;
    if (pinned != null) {
      const out = viaPin(pinned);
      if (out != null) return out;
      ctx.report({ kind: 'slot-miss', placeholderId: ph.id, asked: seg.ref, segment: 'val' });
      return '';
    }
    if (seg.authored) for (const text of pinTextsFor(ph, ctx)) viaPin(text);
    const hit = childChips(ph.values ?? [], ctx.byId).find((c) => c.target.id === seg.ref);
    if (!hit) {
      ctx.report({ kind: 'slot-miss', placeholderId: ph.id, asked: seg.ref, segment: 'val' });
      return '';
    }
    return intoChild(hit.token, rest, { parent: ph, value: hit.value });
  }

  // A slot takes a child of this placeholder by name; failing that, a choice routes through whichever value
  // it drew and the same slot is tried inside that variant.
  const direct = childChips(ph.values ?? [], ctx.byId).find((c) => c.target.name === seg.name);
  if (direct) return intoChild(direct.token, rest, { parent: ph, value: direct.value });
  if (placeholderIsChoice(ph)) {
    // A pin is what `selectValue` hands back while its trait is on, so the slot routes through it as well.
    for (const text of pinTextsFor(ph, ctx)) {
      const token = pinChip(text);
      if (token) intoChild(token, segs);
    }
    const drawn = selectValue(ph, next);
    const token = pinChip(drawn);
    if (token) return intoChild(token, segs, valueCrossing(ph, drawn));
  }
  ctx.report({ kind: 'slot-miss', placeholderId: ph.id, asked: seg.name, segment: 'slot' });
  return '';
}

/**
 * Replace every placeholder chip in `text` with its resolved value. Values are themselves chip-capable, so
 * this recurses: a chip inside a value composes into it, and a value that is exactly one chip is a
 * structural child a path can address. A token whose placeholder is missing or has no values resolves to "",
 * as do a cycle and an over-deep walk — each with a finding for the caller.
 */
export function resolvePlaceholders(text: string, opts: ResolveOptions): string {
  if (!text || !hasPlaceholders(text)) return text;
  return renderBuiltins(
    resolveText(text, createResolveCtx(opts)), { kind: 'reference', ...opts.player, character: opts.character },
  );
}

/**
 * Resolve an entity's own text with that entity as the Entity Name; with no entity, nothing fills it. The
 * name resolves first, with no owner, so a Entity Name chip inside the name itself reads as nothing.
 */
export function resolveEntityText(entity: { name: string } | null, text: string, opts: ResolveOptions): string {
  if (!text || !hasPlaceholders(text)) return text;
  const noOwner = { ...opts, character: null };
  return resolvePlaceholders(text, { ...opts, character: entity && resolvePlaceholders(entity.name, noOwner) });
}

/** Resolve a trait's own text with its owner as the Entity Name. With no entity owner the player owns
 *  it, so the Entity Name reads as the Persona Name. */
export function resolveOwnerText(owner: { name: string } | null, text: string, opts: ResolveOptions): string {
  return resolveEntityText(owner, owner ? text : characterAsPlayer(text), opts);
}

/** One placeholder as play reads it right now: what it resolves to, and each authored value resolved. */
export interface PlaceholderReading {
  id: string;
  name: string;
  value: string;
  /** Every authored value in order, benched ones included, each resolved to text. */
  values: string[];
}

/**
 * Every placeholder resolved at world scope under `rolls` and `pins`, in authored order. One context
 * serves the whole read, so a placeholder with no roll draws once and every chip of it agrees. The read
 * mints nothing: any `setRoll` in `opts` is dropped, and the draws go with the pass.
 */
export function readPlaceholders(opts: ResolveOptions): PlaceholderReading[] {
  const ctx = createResolveCtx({ ...opts, setRoll: undefined });
  return opts.placeholders.map((ph) => {
    const inner: ResolveCtx = { ...ctx, seen: new Set([ph.id]), depth: 1 };
    return {
      id: ph.id,
      name: ph.name,
      value: resolveChip({ id: ph.id, mode: 'world', placementId: ph.id }, ctx, [], false),
      values: (ph.values ?? []).map((v) => resolveValue(v.text, inner, { parent: ph, value: v })),
    };
  });
}

/** A fresh root context. Held across several texts by the priming and preview passes, so their `minted` rolls
 *  accumulate and every text after the first reads what the ones before it drew. */
// `pinTexts` and `drawPins` stay off `ResolveOptions`: a render pass never walks pins it is not showing,
// and never lays pins the collection did not hand it.
function createResolveCtx(opts: ResolveOptions & Pick<ResolveCtx, 'pinTexts' | 'drawPins' | 'chosen'>): ResolveCtx {
  const { placeholders, rolls, setRoll, pick = weightedPick, pins, pinTexts, drawPins, chosen, onFinding, copies } = opts;
  return {
    byId: new Map(withEffectiveCopies(placeholders).map((p) => [p.id, p])),
    copies,
    rolls,
    minted: { world: {}, unique: {} },
    setRoll,
    pick,
    pins,
    pinTexts,
    drawPins,
    chosen,
    report: onFinding ?? (() => {}),
    scope: 'world',
    chain: '',
    chainRootId: '',
    seen: new Set(),
    depth: 0,
  };
}

/** One text, resolved from a root context. Chips here are typed into world text, so their path segments are
 *  pin-immune. */
function resolveText(text: string, ctx: ResolveCtx): string {
  if (!text || !hasPlaceholders(text)) return text;
  TOKEN_RE.lastIndex = 0;
  return text.replace(TOKEN_RE, (full, id: string) => {
    const token = decodePlaceholderToken(full);
    if (!token) {
      ctx.report({ kind: 'malformed', placeholderId: id });
      return '';
    }
    return resolveChip(token, ctx, [], false);
  });
}
