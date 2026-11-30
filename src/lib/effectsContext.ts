import type { ContextFormat } from './statContext';
import { NONE_PLACEHOLDER } from './promptFallbacks';
import { xmlEscape } from './utils';
import type { Effect, ModifierCopy, ModifierLedger } from '@/types';

/** What the Effects block reads: the authored Effects, the ledger, and whom the narrator is told about. */
export interface EffectsScene {
  effects: readonly Effect[];
  ledger: ModifierLedger | undefined;
  /** The player's label and the ledger holders the player's Effects sit under. */
  player: { name: string; holderIds: readonly string[] };
  /** The In Scene entities the player doesn't play, in roster order. */
  holders: readonly { id: string; name: string }[];
}

/** A copy the player sees only under its item's hidden or unidentified face (R15). */
const facedUnknown = (copy: ModifierCopy): boolean => copy.hidden === true || copy.unidentified === true;

/** Whether the player can't see this Effect, so the narrator hints at it rather than names it. */
const unknownToPlayer = ({ effect, faceUnknown }: HeldEffect): boolean => effect.hidden === true || faceUnknown;

/** One told Effect a holder is under, its copies counted, the soonest end first. */
interface HeldEffect {
  effect: Effect;
  copies: number;
  /** Infinity = Permanent. */
  soonest: number;
  /** Every copy goes by a hidden or unidentified item face. */
  faceUnknown: boolean;
}

/** The told Effects under `holderIds`, one per Effect, soonest end first. */
function heldEffects(scene: EffectsScene, holderIds: readonly string[]): HeldEffect[] {
  const byId = new Map(scene.effects.map((effect) => [effect.id, effect]));
  const held = new Map<string, HeldEffect>();
  const copies: ModifierCopy[] = holderIds.flatMap((id) => scene.ledger?.[id] ?? []);
  for (const copy of copies) {
    // A held source's copy is told with its item, a plain row's with ticket 10's line.
    if (copy.origin.kind !== 'effect' || copy.origin.held) continue;
    const effect = byId.get(copy.origin.effectId);
    if (!effect || effect.tellNarrator === false || !effect.name.trim()) continue;
    const ends = copy.endsAt ?? Infinity;
    const seen = held.get(effect.id);
    if (seen) {
      held.set(effect.id, {
        ...seen, copies: seen.copies + 1, soonest: Math.min(seen.soonest, ends), faceUnknown: seen.faceUnknown && facedUnknown(copy),
      });
    } else held.set(effect.id, { effect, copies: 1, soonest: ends, faceUnknown: facedUnknown(copy) });
  }
  return [...held.values()].sort((a, b) => a.soonest - b.soonest);
}

/** An Effect's line: its name with its copy count and the unknown mark, then its description. */
function effectLine(held: HeldEffect): string {
  const { effect, copies } = held;
  const marks = [...(copies > 1 ? [`×${copies}`] : []), ...(unknownToPlayer(held) ? ['unknown to the player'] : [])];
  const name = marks.length ? `${effect.name.trim()} (${marks.join(', ')})` : effect.name.trim();
  const description = effect.description.trim();
  return description ? `${name}: ${description}` : name;
}

/** The `<EFFECTS>` chip's value: the player's, then each In Scene entity's told Effects, one line per Effect. */
export function buildEffectsContext(scene: EffectsScene, format: ContextFormat): string {
  const md = format === 'markdown';
  const xml = format === 'xml';
  const block = (name: string, held: readonly HeldEffect[]) => {
    if (!held.length) return '';
    const lines = held.map(effectLine);
    if (xml) return `<holder>\n  <name>${xmlEscape(name)}</name>\n${lines.map((line) => `  <effect>${xmlEscape(line)}</effect>\n`).join('')}</holder>\n`;
    if (md) return `- **${name}**\n${lines.map((line) => `  - ${line}\n`).join('')}`;
    return `${name}\n${lines.map((line) => `  ${line}\n`).join('')}`;
  };
  const out = [
    block(scene.player.name, heldEffects(scene, scene.player.holderIds)),
    ...scene.holders.map((holder) => block(holder.name, heldEffects(scene, [holder.id]))),
  ].join('');
  return out || NONE_PLACEHOLDER;
}
