// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import type { Effect, Entity, Item, Placement, PlayerStat, Script, World } from '@/types';

/** A stat re-roll's Effect step: expiry, then the Each Turn ticks, as the live turn ran them. */

playedGameSuite();

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [stat('nerve', 'Nerve')] };
const tonic = (effectId: string, quantity = 1): { item: Item; placement: Placement } => ({
  item: { id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], modifiers: [{ id: 'a', kind: 'effect', effectId, when: 'used' }], },
  placement: { id: 'p-tonic', where: { kind: 'you' }, quantity, source: { kind: 'item', itemId: 'tonic' } },
});
const eachTurn = (code: string): Script[] => [{ id: 'tick', timing: 'eachTurn', code }];
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

const worldOf = (effect: Effect, { quantity = 1, scripts = [] }: { quantity?: number; scripts?: Script[] } = {}): World => {
  const { item, placement } = tonic(effect.id, quantity);
  return { ...harborWorld({ stats: [stat('vigor', 'Vigor')], entities: [ash] }), items: [item], effects: [effect], placements: [placement], scripts };
};

let game: PlayedGame;
const gameplay = () => game.state();
const nerve = () => gameplay().entityStats.ash?.find((s) => s.id === 'nerve')?.value;
const endTimes = () => (gameplay().modifiers.ash ?? []).map((copy) => copy.endsAt);
const effectLines = (from: number) => gameplay().logEntries.slice(from).map((entry) => entry.text).filter((text) => text.startsWith('Bleed'));

/** Starts `world`, uses the Tonic `uses` times at hour 0, then plays one turn; hands back the log length before the turn. */
async function useThenPlay(world: World, uses = 1) {
  game = playedGame(world, { replies: { stats: '{"Global Stats": {"Vigor": 0}}', narration: 'The night passes.' } });
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
  expect(gameplay().itemInstances).toHaveLength(1);
  for (let n = 1; n <= uses; n += 1) {
    await game.use('tonic');
    expect(Object.values(gameplay().modifiers).flat()).toHaveLength(n);
  }
  const before = gameplay().logEntries.length;
  await game.send('I rest.');
  return { before };
}

/** Re-rolls the stats; hands back the log length before it. */
async function rerollStats() {
  const from = gameplay().logEntries.length;
  await game.rerollStats();
  return from;
}

describe('a stat re-roll\'s Effect step', () => {
  // Bleed starts at hour 0 from the Tonic and ends at 2; the turn takes four hours.
  const bleed = (over: Partial<Effect> = {}): Effect => ({
    id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: -5 }], ...over,
  });
  const fourHours = script('rest', 'before', 'clock.advance(240);');

  it.each([['stack'], ['extend']] as const)('ends a %s copy the turn outlasted, as the live turn did', async (stackMode) => {
    await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [fourHours] }));
    expect(nerve()).toBe(50);
    expect(gameplay().modifiers).toEqual({});
    const from = await rerollStats();
    expect(nerve()).toBe(50);
    expect(gameplay().modifiers).toEqual({});
    expect(effectLines(from)).toEqual(['Bleed ended', 'Bleed: Nerve +5']);
  });

  it('runs the Each Turn scripts once more over the pre-turn state, as the live turn did', async () => {
    const poison: Effect = {
      id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: eachTurn('owner.stats.Nerve.value -= args.minutes / 60;'),
    };
    await useThenPlay(worldOf(poison, { scripts: [fourHours] }));
    expect(nerve()).toBe(46);
    await rerollStats();
    expect(nerve()).toBe(46);
    expect(endTimes()).toEqual([undefined]);
  });

  it('runs the Each Turn script of a copy the replayed Before the AI script applies, as the live turn did', async () => {
    const poison: Effect = {
      id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: eachTurn('owner.stats.Nerve.value -= args.minutes / 60;'),
    };
    const world = worldOf(poison, { scripts: [script('rest', 'before', 'effects.Bleed.apply(persona); clock.advance(240);')] });
    await useThenPlay(world, 0);
    expect(nerve()).toBe(46);
    await rerollStats();
    expect(nerve()).toBe(46);
    expect(endTimes()).toEqual([undefined]);
  });

  it.each([['stack'], ['extend']] as const)(
    'matches the live turn when After the AI applies a %s copy again: stats, end times and log lines',
    async (stackMode) => {
      const again = script('again', 'after', 'effects.Bleed.apply(persona);');
      const { before } = await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [fourHours, again] }));
      expect(endTimes()).toEqual([6]);
      const liveTurn = { nerve: nerve(), ends: endTimes(), lines: effectLines(before) };
      expect(liveTurn).toEqual({
        nerve: 45, ends: [6], lines: ['Bleed ended', 'Bleed: Nerve +5', 'Bleed started', 'Bleed: Nerve -5'],
      });
      const from = await rerollStats();
      expect({ nerve: nerve(), ends: endTimes(), lines: effectLines(from) }).toEqual(liveTurn);
    },
  );

  // After the AI sets the turn to four hours once the copy already landed; it ends six hours after that (R32).
  const sixHourStack = bleed({ stackMode: 'stack', duration: { kind: 'time', hours: 6 } });
  const copies = () => ({ nerve: nerve(), ends: endTimes(), started: gameplay().modifiers.ash?.map((copy) => copy.startedAt) });

  it('ends an After the AI copy relative to the final end time when that script changes the minutes, as the re-roll does', async () => {
    await useThenPlay(worldOf(sixHourStack, { scripts: [script('apply', 'after', 'effects.Bleed.apply(persona); clock.advance(240);')] }), 0);
    expect(gameplay().gameTime).toBe(4);
    expect(endTimes()).toEqual([10]);
    const liveTurn = copies();
    expect(liveTurn).toEqual({ nerve: 45, ends: [10], started: [4] });
    await rerollStats();
    expect(copies()).toEqual(liveTurn);
  });

  // The copy ends at 2, between the first end at 1 and the final end at 4.
  it.each([
    ['Refresh', undefined, { nerve: 45, ends: [6], started: [0], lines: [] }],
    ['Stack', 'stack', { nerve: 45, ends: [6], started: [4], lines: ['Bleed started', 'Bleed: Nerve -5', 'Bleed ended', 'Bleed: Nerve +5'] }],
    // An Extend adds two hours to the held end, so the copy ends with the turn.
    ['Extend', 'extend', { nerve: 50, ends: [], started: undefined, lines: ['Bleed ended', 'Bleed: Nerve +5'] }],
  ] as const)(
    'matches the live turn when After the AI advances the clock past the end of the %s copy it applies again',
    async (_name, stackMode, expected) => {
      const again = script('again', 'after', 'effects.Bleed.apply(persona); clock.advance(240);');
      const { before } = await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [again] }));
      expect(gameplay().gameTime).toBe(4);
      const liveTurn = { ...copies(), lines: effectLines(before) };
      expect(liveTurn).toEqual(expected);
      const from = await rerollStats();
      expect(gameplay().gameTime).toBe(4);
      expect({ ...copies(), lines: effectLines(from) }).toEqual(liveTurn);
    },
  );

  it('ticks regen before and after the script that advanced the clock, as the live turn did', async () => {
    // The script caps the first hour's regen at 55, so the other three hours land on it: 55 + 3 * 10 = 85.
    const world = worldOf(bleed(), { scripts: [script('cap', 'after', 'stats.Vigor.value = Math.min(stats.Vigor.value, 55); clock.advance(240);')] });
    await useThenPlay({ ...world, stats: [{ ...stat('vigor', 'Vigor'), regen: 10 }] }, 0);
    const vigor = () => gameplay().globalStats.find((s) => s.id === 'vigor')?.value;
    expect(vigor()).toBe(85);
    await rerollStats();
    expect(vigor()).toBe(85);
  });

  it('ends a During AI Output copy relative to the final end time and never ticks it that turn, in the re-roll as in the turn', async () => {
    const scripts = [script('apply', 'output', 'effects.Bleed.apply(persona);'), script('rest', 'after', 'clock.advance(240);')];
    const ticking = { ...sixHourStack, scripts: eachTurn('owner.stats.Nerve.value -= 1;') };
    const { before } = await useThenPlay(worldOf(ticking, { scripts }), 0);
    expect(gameplay().gameTime).toBe(4);
    const liveTurn = { nerve: 45, ends: [10], started: [4] };
    expect(copies()).toEqual(liveTurn);
    const liveLines = effectLines(before);
    for (let again = 0; again < 2; again += 1) {
      const from = await rerollStats();
      expect(copies()).toEqual(liveTurn);
      expect(effectLines(from)).toEqual(liveLines);
    }
  });

  it('keeps a copy that a During AI Output script removed removed', async () => {
    const scripts = [script('cure', 'output', 'effects.Bleed.remove(persona);')];
    await useThenPlay(worldOf(bleed({ duration: { kind: 'permanent' } }), { scripts }));
    expect(gameplay().modifiers).toEqual({});
    expect(nerve()).toBe(50);
    await rerollStats();
    expect(gameplay().modifiers).toEqual({});
    expect(nerve()).toBe(50);
  });
});
