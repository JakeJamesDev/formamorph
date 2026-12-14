// Wordings stat-invention-probe.cli.ts tries on the Stats request: checked text swaps on the source prompts, and a
// rider for a request with no schema to show the model the reply's keys. The rider follows the user message, or the
// system prompt's last line when `place` says so.
export interface Swap { side: 'system' | 'user'; from: string; to: string }
export interface Wording { swaps?: Swap[]; rider?: (owners: Record<string, string[]>) => string; place?: 'system' }

const statList = (owners: Record<string, string[]>) => Object.entries(owners)
  .map(([owner, stats]) => `- ${owner}: ${stats.join(', ')}`).join('\n');

export const STAT_WORDINGS: Record<string, Wording> = {
  // Stops nearly every invented change on the cloud model, and loses calls a turn earns.
  statsOnly: { rider: (owners) => `\n\nWrite each of these stats under its character, the ones at 0 too:\n${statList(owners)}` },
  // Keeps every call a turn earns, and the calls it doesn't earn double.
  callFirst: { rider: (owners) => `\n\nIf this narration shows what a function records, call that function first. Then write each of these stats under its character, the ones at 0 too:\n${statList(owners)}` },
  // Keeps the calls right, and leaves most invented changes in.
  systemStats: { place: 'system', rider: (owners) => `\n- The object holds each of these stats under its character, the ones at 0 too:\n${statList(owners).replace(/^/gm, '  ')}` },
};
