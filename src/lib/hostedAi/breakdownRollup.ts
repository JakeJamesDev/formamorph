import { i18n } from '@/i18n/instance';
import { REQUEST_LABELS } from '@/lib/promptGroups';
import type { AIRequestType, EditorRequestType } from '@/types';

/** The server's name for spend with no known prompt type. */
// eslint-disable-next-line i18next/no-literal-string -- the server's id for spend with no known prompt type
const otherType = 'other';

/** The prompt names the editor types carry, since AI settings has no row for them. */
function editorLabel(type: EditorRequestType): string {
  switch (type) {
    case 'help': return i18n.t(($) => $.game.breakdownRollup.editor.help);
    case 'descriptionSummary': return i18n.t(($) => $.game.breakdownRollup.editor.descriptionSummary);
    case 'descriptionBridge': return i18n.t(($) => $.game.breakdownRollup.editor.descriptionBridge);
    case 'imageTags': return i18n.t(($) => $.game.breakdownRollup.editor.imageTags);
  }
}

const editorTypes: ReadonlySet<string> = new Set<EditorRequestType>(['help', 'descriptionSummary', 'descriptionBridge', 'imageTags']);

/** Every prompt type sits in exactly one group; the order here is the order shown. */
export const breakdownGroups: readonly { id: string; readonly label: string; types: readonly AIRequestType[] }[] = [
  { id: 'narration', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.narration); }, types: ['narration'] },
  { id: 'planning', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.planning); }, types: ['thinking', 'director', 'character', 'storyboard'] },
  { id: 'choices', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.choices); }, types: ['choices'] },
  {
    id: 'tracking',
    get label() { return i18n.t(($) => $.game.breakdownRollup.groups.tracking); },
    types: ['statPick', 'statUpdates', 'locationChange', 'moveCheck', 'narratedMove', 'entityLocation', 'discoverEntity', 'timePassed', 'openingTime', 'weather', 'sceneTags', 'skillUses'],
  },
  { id: 'inventory', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.inventory); }, types: ['itemPick', 'inventory', 'itemDescription'] },
  { id: 'memory', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.memory); }, types: ['summary', 'milestoneSelect', 'diary'] },
  { id: 'help', get label() { return i18n.t(($) => $.game.breakdownRollup.groups.help); }, types: ['help', 'descriptionSummary', 'descriptionBridge', 'imageTags'] },
];

const GROUP_OF = new Map<string, string>(
  breakdownGroups.flatMap((group) => group.types.map((type) => [type, group.id] as const)),
);

/** The name a prompt carries in a breakdown: its AI settings name, or its own for an editor type. */
export function breakdownPromptLabel(type: AIRequestType): string {
  return editorTypes.has(type) ? editorLabel(type as EditorRequestType) : REQUEST_LABELS[type];
}

export interface BreakdownPromptRow {
  type: AIRequestType;
  label: string;
  percent: number;
}

export interface BreakdownGroupRow {
  id: string;
  label: string;
  /** A whole percent; the rows total 100. */
  percent: number;
  /** The prompts at or above the threshold, in the group's order; empty for a one-prompt group. */
  prompts: BreakdownPromptRow[];
}

export interface BreakdownRollup {
  /** True when nothing is spent this week. */
  empty: boolean;
  groups: BreakdownGroupRow[];
}

/** Whole numbers that total `target`: each floors, then the largest remainders take the spare points. */
function largestRemainder(exact: number[], target = 100): number[] {
  const floors = exact.map(Math.floor);
  let spare = target - floors.reduce((sum, n) => sum + n, 0);
  const order = exact.map((value, index) => ({ index, rest: value - floors[index] })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (spare <= 0) break;
    floors[index] += 1;
    spare -= 1;
  }
  return floors;
}

/** Turns the server's per-type shares into group rows with the large prompts nested under them. */
export function rollupBreakdown(breakdown: Record<string, number>, threshold: number | null): BreakdownRollup {
  const groupSums = new Map<string, number>();
  let other = 0;
  let total = 0;
  for (const [type, share] of Object.entries(breakdown)) {
    if (!(share > 0)) continue;
    total += share;
    const group = type === otherType ? undefined : GROUP_OF.get(type);
    if (group) groupSums.set(group, (groupSums.get(group) ?? 0) + share);
    else other += share;
  }
  if (total <= 0) return { empty: true, groups: [] };

  const rows = breakdownGroups.map((group) => ({ group, raw: groupSums.get(group.id) ?? 0 }));
  const raws = [...rows.map((row) => row.raw), ...(other > 0 ? [other] : [])];
  const percents = largestRemainder(raws.map((raw) => (raw / total) * 100));

  const groups: BreakdownGroupRow[] = rows.map(({ group, raw }, i) => {
    // The group's shown percent is split among its prompts, so nested rows never read above it.
    const split = largestRemainder(
      group.types.map((type) => (raw > 0 && breakdown[type] > 0 ? (breakdown[type] / raw) * percents[i] : 0)),
      percents[i],
    );
    return {
      id: group.id,
      // Read at render, so a rollup kept in a memo follows the UI Language.
      get label() { return group.label; },
      percent: percents[i],
      prompts: group.types.length < 2 || threshold === null ? [] : group.types
        .map((type, t) => ({ type, get label() { return breakdownPromptLabel(type); }, percent: split[t] }))
        .filter(({ type }) => (breakdown[type] ?? 0) >= threshold),
    };
  });
  if (other > 0) groups.push({ id: otherType, get label() { return i18n.t(($) => $.game.breakdownRollup.other); }, percent: percents[rows.length], prompts: [] });
  return { empty: false, groups };
}
