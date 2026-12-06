import type { ContextFormat } from './statContext';
import { NONE_PLACEHOLDER } from './promptFallbacks';
import { copyTime } from './modifierBreakdown';
import { xmlEscape } from './utils';
import { fixedEnglish } from './fixedEnglish';
import type { Effect, Item, ModifierCopy, ModifierLedger } from '@/types';

/** What the Effects block reads: the authored Effects and items, the ledger, and whom the narrator is told about. */
export interface EffectsScene {
  effects: readonly Effect[];
  /** The authored items, whose timed plain rows the narrator is told about. */
  items: readonly Item[];
  ledger: ModifierLedger | undefined;
  /** The story clock's `gameTime`. */
  now: number;
  /** The player's label and the ledger holders the player's Effects sit under. */
  player: { name: string; holderIds: readonly string[] };
  /** The In Scene entities the player doesn't play, in roster order. */
  holders: readonly { id: string; name: string }[];
}

/** A copy the player sees only under its item's hidden or unidentified face (R15). */
const facedUnknown = (copy: ModifierCopy): boolean => copy.hidden === true || copy.unidentified === true;

/** One told source a holder is under: a named Effect, or an item's timed plain rows. */
interface HeldSource {
  name: string;
  description: string;
  copies: number;
  /** Infinity = Permanent. */
  soonest: number;
  /** The player can't see it, so the narrator hints at it rather than names it. */
  unknown: boolean;
}

/** One copy as a told source: its group key, the key its copies count by, and its line's fields. */
interface CopySource {
  key: string;
  countKey: string;
  source: HeldSource;
}

/** A named Effect's copy, unless its Effect is gone, untold or held by an item (told with that item). */
function effectSource(copy: ModifierCopy, effects: ReadonlyMap<string, Effect>): CopySource | null {
  if (copy.origin.kind !== 'effect' || copy.origin.held) return null;
  const effect = effects.get(copy.origin.effectId);
  if (!effect || effect.tellNarrator === false || !effect.name.trim()) return null;
  return {
    key: `effect:${effect.id}`,
    countKey: '',
    source: {
      name: effect.name.trim(), description: effect.description.trim(), copies: 1, soonest: copy.endsAt ?? Infinity,
      unknown: effect.hidden === true || facedUnknown(copy),
    },
  };
}

/** A timed plain item row's copy while it still has time left. Its copies count per row: one per use. */
function rowSource(copy: ModifierCopy, items: ReadonlyMap<string, Item>, now: number): CopySource | null {
  if (copy.origin.kind !== 'row') return null;
  const item = items.get(copy.origin.itemId);
  const time = copyTime(copy, now);
  if (!item?.name.trim() || time.kind !== 'timed' || time.hoursLeft <= 0) return null;
  return {
    key: `item:${item.id}`,
    countKey: copy.origin.rowId,
    source: {
      name: item.name.trim(), description: (item.aiSummary?.trim() || item.aiDescription?.trim()) ?? '', copies: 1, soonest: copy.endsAt ?? Infinity,
      unknown: facedUnknown(copy),
    },
  };
}

/** The told sources under `holderIds`, one per Effect and per item, soonest end first. */
function heldSources(scene: EffectsScene, holderIds: readonly string[]): HeldSource[] {
  const effects = new Map(scene.effects.map((effect) => [effect.id, effect]));
  const items = new Map(scene.items.map((item) => [item.id, item]));
  const held = new Map<string, { source: HeldSource; counts: Map<string, number> }>();
  for (const copy of holderIds.flatMap((id) => scene.ledger?.[id] ?? [])) {
    const told = effectSource(copy, effects) ?? rowSource(copy, items, scene.now);
    if (!told) continue;
    const seen = held.get(told.key);
    if (!seen) {
      held.set(told.key, { source: told.source, counts: new Map([[told.countKey, 1]]) });
      continue;
    }
    const count = (seen.counts.get(told.countKey) ?? 0) + 1;
    seen.counts.set(told.countKey, count);
    const { source } = seen;
    seen.source = {
      ...source,
      copies: Math.max(source.copies, count),
      soonest: Math.min(source.soonest, told.source.soonest),
      unknown: source.unknown && told.source.unknown,
    };
  }
  return [...held.values()].map(({ source }) => source).sort((a, b) => a.soonest - b.soonest);
}

/** Hours left as the narrator reads them, in whole hours under two days, else whole days. */
export function timeLeftText(hours: number): string {
  if (hours < 1) return fixedEnglish('under an hour left');
  const whole = Math.round(hours);
  if (whole < 48) return whole === 1 ? fixedEnglish('1 hour left') : fixedEnglish(`${whole} hours left`);
  return fixedEnglish(`${Math.round(hours / 24)} days left`);
}

/** A source's line: its name with its copy count, the unknown mark and the soonest copy's time left, then its description. */
function sourceLine(held: HeldSource, now: number): string {
  const marks = [
    ...(held.copies > 1 ? [`×${held.copies}`] : []),
    ...(held.unknown ? [fixedEnglish('unknown to the player')] : []),
    ...(Number.isFinite(held.soonest) ? [timeLeftText(Math.max(0, held.soonest - now))] : []),
  ];
  const name = marks.length ? `${held.name} (${marks.join(', ')})` : held.name;
  return held.description ? `${name}: ${held.description}` : name;
}

/** The player's told sources as `- ` lines, as the Effects block words them; empty when they hold none. */
export function buildPlayerEffectLines(scene: EffectsScene): string {
  return heldSources(scene, scene.player.holderIds).map((source) => `- ${sourceLine(source, scene.now)}`).join('\n');
}

/** The `<EFFECTS>` chip's value: the player's, then each In Scene entity's told sources, one line per source. */
export function buildEffectsContext(scene: EffectsScene, format: ContextFormat): string {
  const md = format === 'markdown';
  const xml = format === 'xml';
  const block = (name: string, held: readonly HeldSource[]) => {
    if (!held.length) return '';
    const lines = held.map((source) => sourceLine(source, scene.now));
    // eslint-disable-next-line i18next/no-literal-string -- XML tags of the prompt block
    if (xml) return `<holder>\n  <name>${xmlEscape(name)}</name>\n${lines.map((line) => `  <effect>${xmlEscape(line)}</effect>\n`).join('')}</holder>\n`;
    if (md) return `- **${name}**\n${lines.map((line) => `  - ${line}\n`).join('')}`;
    return `${name}\n${lines.map((line) => `  ${line}\n`).join('')}`;
  };
  const out = [
    block(scene.player.name, heldSources(scene, scene.player.holderIds)),
    ...scene.holders.map((holder) => block(holder.name, heldSources(scene, [holder.id]))),
  ].join('');
  return out || NONE_PLACEHOLDER;
}
