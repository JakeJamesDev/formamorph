/**
 * Scripts: one box of code with a timing, on a stat, a trait or the world. The one place that knows how a home
 * holds its list, the order a timing runs in, and how a stat's two old code boxes become scripts. Kept free of
 * the executor, so the editor, the readers and the migration can import it without pulling QuickJS in.
 */

import type { EffectScriptTiming, ItemScriptTiming, Script, ScriptTiming } from '@/types';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';

/* eslint-disable no-restricted-syntax -- script timing ids */
/** Every timing of a stat, a trait or the world, in the order a turn reaches them: the lists and menus an author reads. */
export const SCRIPT_TIMINGS = ['start', 'before', 'output', 'after', 'switch'] as const satisfies readonly ScriptTiming[];

/** The timings in the order the AI prompt text and the help tool's schema list them, which a byte test pins. */
export const HELP_SCRIPT_TIMINGS = ['before', 'after', 'output', 'start', 'switch'] as const satisfies readonly ScriptTiming[];

/** The timings an item's scripts run at, one per Item Instance event (Q33). */
export const ITEM_SCRIPT_TIMINGS = ['gained', 'lost', 'equipped', 'unequipped', 'used'] as const satisfies readonly ItemScriptTiming[];
/* eslint-enable no-restricted-syntax */

/** Whether `timing` is one of an item's. */
export const isItemTiming = (timing: ScriptTiming): timing is ItemScriptTiming =>
  (ITEM_SCRIPT_TIMINGS as readonly ScriptTiming[]).includes(timing);

/** The timings an Effect's scripts run at (R28). */
export const EFFECT_SCRIPT_TIMINGS = ['eachTurn'] as const satisfies readonly EffectScriptTiming[];

/** The timing a Skill's scripts run at: each use of it (Q19). */
// eslint-disable-next-line no-restricted-syntax -- a script timing id
export const SKILL_SCRIPT_TIMINGS = ['used'] as const satisfies readonly ItemScriptTiming[];

/** Whether `timing` is one of an Effect's. */
export const isEffectTiming = (timing: ScriptTiming): timing is EffectScriptTiming =>
  (EFFECT_SCRIPT_TIMINGS as readonly ScriptTiming[]).includes(timing);

/** A timing's name wherever an author reads it on screen, in the UI Language. */
export const SCRIPT_TIMING_LABEL: Readonly<Record<ScriptTiming, string>> = {
  get before() { return i18n.t(($) => $.game.scripts.timing.before); },
  get after() { return i18n.t(($) => $.game.scripts.timing.after); },
  get output() { return i18n.t(($) => $.game.scripts.timing.output); },
  get start() { return i18n.t(($) => $.game.scripts.timing.start); },
  get switch() { return i18n.t(($) => $.game.scripts.timing.switch); },
  get gained() { return i18n.t(($) => $.game.scripts.timing.gained); },
  get lost() { return i18n.t(($) => $.game.scripts.timing.lost); },
  get equipped() { return i18n.t(($) => $.game.scripts.timing.equipped); },
  get unequipped() { return i18n.t(($) => $.game.scripts.timing.unequipped); },
  get used() { return i18n.t(($) => $.game.scripts.timing.used); },
  get eachTurn() { return i18n.t(($) => $.game.scripts.timing.eachTurn); },
};

/** A timing's name where the help AI or a script reads it (Q7). */
export const FIXED_SCRIPT_TIMING_NAMES: Readonly<Record<ScriptTiming, string>> = {
  before: fixedEnglish('Before the AI'),
  after: fixedEnglish('After the AI'),
  output: fixedEnglish('During AI Output'),
  start: fixedEnglish('At Game Start'),
  switch: fixedEnglish('When a Trait Switches'),
  gained: fixedEnglish('When Gained'),
  lost: fixedEnglish('When Lost'),
  equipped: fixedEnglish('When Equipped'),
  unequipped: fixedEnglish('When Unequipped'),
  used: fixedEnglish('When Used'),
  eachTurn: fixedEnglish('Each Turn'),
};

/** Anything that holds scripts: a stat, a trait, the world, an item. */
export interface ScriptHome {
  scripts?: readonly Script[];
}

/** A home's scripts in stored order; none when it lists none. */
export const scriptsOf = (home: ScriptHome): readonly Script[] => home.scripts ?? [];

/** A script's name, or its owner and timing where the name is blank (Q6), such as "Health · After the AI". */
export const scriptLabel = (script: Pick<Script, 'name' | 'timing'>, ownerName: string): string =>
  script.name?.trim() || i18n.t(($) => $.game.scripts.ownerAndTiming, { owner: ownerName, timing: SCRIPT_TIMING_LABEL[script.timing] });

/** Whether a script holds code to run. */
export const hasCode = (script: Pick<Script, 'code'>): boolean => script.code.trim() !== '';

/** A home's scripts that hold code, in stored order. */
export const filledScripts = (home: ScriptHome): Script[] => scriptsOf(home).filter(hasCode);

/** A home's scripts of one timing that hold code, in stored order. */
export const filledScriptsAt = (home: ScriptHome, timing: ScriptTiming): Script[] =>
  filledScripts(home).filter((script) => script.timing === timing);

/** The first script of `timing` on a home: the one a single box for that timing edits. */
export const firstScriptAt = (home: ScriptHome, timing: ScriptTiming): Script | undefined =>
  scriptsOf(home).find((script) => script.timing === timing);

/** One script edit: the fields that changed. A field set to `undefined` is dropped, such as a cleared name. */
export type ScriptPatch = Partial<Omit<Script, 'id'>>;

/** `scripts` with `patch` merged onto the script `id` names; the same list when the id is unknown or nothing changes. */
export function patchScript<T extends readonly Script[]>(scripts: T, id: string, patch: ScriptPatch): T | Script[] {
  const index = scripts.findIndex((script) => script.id === id);
  if (index < 0) return scripts;
  const current = scripts[index];
  const keys = Object.keys(patch) as (keyof ScriptPatch)[];
  // A cleared field already absent reads `undefined` too, so it changes nothing.
  if (keys.every((key) => current[key] === patch[key])) return scripts;
  const next: Script = { ...current, ...patch };
  for (const key of keys) if (patch[key] === undefined) delete (next as Partial<Script>)[key];
  return scripts.map((script, i) => (i === index ? next : script));
}

/** `scripts` with each script `codeById` names holding its new code; the rest as they are. */
export const withScriptCode = (scripts: readonly Script[], codeById: Readonly<Record<string, string>>): Script[] =>
  scripts.map((script) => (script.id in codeById ? { ...script, code: codeById[script.id] } : script));

/** `units` in run order: scripts with an `order` first, ascending; then the rest in the order given, which is
 *  owner order and stat order. Ties keep the order given. */
export const inRunOrder = <T extends { script: Pick<Script, 'order'> }>(units: readonly T[]): T[] =>
  byOrder(units, (unit) => unit.script.order);

/** `items` with an order first, ascending; then the rest in the order given. Ties keep the order given. */
export function byOrder<T>(items: readonly T[], orderOf: (item: T) => number | undefined): T[] {
  const ordered = items.flatMap((item) => {
    const order = orderOf(item);
    return typeof order === 'number' ? [{ item, order }] : [];
  }).sort((a, b) => a.order - b.order);
  return [...ordered.map(({ item }) => item), ...items.filter((item) => typeof orderOf(item) !== 'number')];
}

/** An Effect's Each Turn scripts that hold code, in run order: the order one copy's tick runs them in. */
export const eachTurnScripts = (effect: ScriptHome): Script[] => byOrder(filledScriptsAt(effect, 'eachTurn'), (script) => script.order);

/** Where an Effect ticks among one holder's Effects: the lowest `order` of its Each Turn scripts, blank ones
 *  included so the Each Turn list agrees (T04-1); undefined when none has one, which ticks after every ordered one. */
export function eachTurnOrder(effect: ScriptHome): number | undefined {
  const orders = scriptsOf(effect).flatMap((script) => (script.timing === 'eachTurn' && typeof script.order === 'number' ? [script.order] : []));
  return orders.length ? Math.min(...orders) : undefined;
}

/**
 * The one run order. `rows` are the script rows in the order given, each row holding the units it runs back to
 * back (a Blueprint row holds one per owner); `last` are the units that run after every row and ignore any
 * `order`. A row sorts by its first unit's script, which its units share.
 */
export function inRowOrder<T extends { script: Pick<Script, 'order'> }>(rows: readonly (readonly T[])[], last: readonly T[] = []): T[] {
  const placed = inRunOrder(rows.filter((row) => row.length).map((row) => ({ script: row[0].script, row })));
  return [...placed.flatMap(({ row }) => row), ...last];
}

// ---- Migration from the two code boxes ----

/** The two code boxes a stat stored before scripts, by the timing each became. */
// eslint-disable-next-line no-restricted-syntax -- stored field names
const BOX_FIELDS = { before: 'beforeCode', after: 'code' } as const;

type BoxTiming = keyof typeof BOX_FIELDS;

/** A stat record as files before scripts stored it. */
export type LegacyCodeBoxes = { beforeCode?: unknown; code?: unknown };

/** The id a migrated box's script takes, the same on every load of the same stat. */
export const migratedScriptId = (statId: string, timing: BoxTiming): string => `${statId}:${timing}`;

/** The scripts two boxes hold, blank boxes left out, the before box first. */
export function scriptsFromBoxes(statId: string, boxes: Partial<Record<BoxTiming, unknown>>): Script[] {
  return (Object.keys(BOX_FIELDS) as BoxTiming[]).flatMap((timing) => {
    const code = boxes[timing];
    return typeof code === 'string' && code.trim() ? [{ id: migratedScriptId(statId, timing), timing, code }] : [];
  });
}

/** What a stat's boxes held, from either shape: the old fields, or the first script of each timing. */
function boxesOf(stat: LegacyCodeBoxes & ScriptHome): Record<BoxTiming, unknown> {
  return {
    before: stat.beforeCode ?? firstScriptAt(stat, 'before')?.code,
    after: stat.code ?? firstScriptAt(stat, 'after')?.code,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** A raw stat with its two boxes rewritten as scripts, ahead of any scripts it already lists. The same object
 *  when it carries neither box. Idempotent. */
export function migrateStatBoxes<T>(raw: T): T {
  if (!isRecord(raw) || !('beforeCode' in raw || 'code' in raw)) return raw;
  const { beforeCode, code, ...rest } = raw;
  const migrated = scriptsFromBoxes(typeof raw.id === 'string' ? raw.id : '', { before: beforeCode, after: code });
  const kept = Array.isArray(rest.scripts) ? rest.scripts as Script[] : [];
  const scripts = [...migrated, ...kept.filter((script) => !migrated.some((m) => m.id === script?.id))];
  const { scripts: _old, ...fields } = rest;
  return (scripts.length ? { ...fields, scripts } : fields) as T;
}

/** A link's original stat in either shape, or undefined when it is out of reach. */
export type OriginalOf = (id: string) => (LegacyCodeBoxes & ScriptHome) | undefined;

/** A raw stat link with each original's two box overrides folded into one `scripts` override (Q32). The side a
 *  link left live reads from the original, which `originalOf` gives in either shape. An override whose original
 *  is out of reach stays unfolded until a world binds the link (Q36). Idempotent. */
export function migrateStatLinkBoxes<T>(raw: T, originalOf: OriginalOf): T {
  if (!isRecord(raw) || !isRecord(raw.overrides)) return raw;
  let changed = false;
  const overrides = Object.fromEntries(Object.entries(raw.overrides).map(([statId, map]) => {
    const original = originalOf(statId);
    if (!original || !isRecord(map) || !('beforeCode' in map || 'code' in map)) return [statId, map];
    changed = true;
    const { beforeCode, code, ...rest } = map;
    const live = boxesOf(original);
    const side = (override: unknown, key: 'value' | 'blueprint', timing: BoxTiming) =>
      (isRecord(override) && key in override ? override[key] : live[timing]);
    const sides = (key: 'value' | 'blueprint') =>
      scriptsFromBoxes(statId, { before: side(beforeCode, key, 'before'), after: side(code, key, 'after') });
    return [statId, { ...rest, scripts: { value: sides('value'), blueprint: sides('blueprint') } }];
  }));
  return changed ? { ...raw, overrides } as T : raw;
}
