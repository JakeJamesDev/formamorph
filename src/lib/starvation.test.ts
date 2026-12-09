import { describe, it, expect } from 'vitest';
import { playedSideOf, starvationLoss } from './starvation';
import type { OwnerId } from '@/lib/scope';
import type { PlayerStat } from '@/types';

const stat = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });
const stats = (hunger: number) => [stat('h', 'Health', 80), stat('u', 'Hunger', hunger)];
const globalOnly = (global: PlayerStat[]) => ({ global, played: [] });
const allLive = () => true;
/** Live but for the stat ids in `off`, each read as `owner:id`. */
const liveBut = (...off: string[]) => (owner: OwnerId, statId: string) => !off.includes(`${owner}:${statId}`);

describe('starvationLoss', () => {
  it('costs 5 Health an hour while Hunger sits at 20 or less', () => {
    expect(starvationLoss(globalOnly(stats(20)), allLive, 2)).toEqual({ owner: null, statId: 'h', loss: 10 });
    expect(starvationLoss(globalOnly(stats(21)), allLive, 2)).toBeNull();
  });

  it('costs nothing while either stat is switched off or missing', () => {
    expect(starvationLoss(globalOnly(stats(5)), liveBut('null:u'), 1)).toBeNull();
    expect(starvationLoss(globalOnly(stats(5)), liveBut('null:h'), 1)).toBeNull();
    expect(starvationLoss(globalOnly([stat('u', 'Hunger', 5)]), allLive, 1)).toBeNull();
  });

  it('takes the Health of a persona that owns Hunger and Health', () => {
    const side = { global: [], played: [{ id: 'mira', stats: [stat('mh', 'Health', 60), stat('mu', 'Hunger', 0)] }] };
    expect(starvationLoss(side, allLive, 1)).toEqual({ owner: 'mira', statId: 'mh', loss: 5 });
  });

  it('reads the persona Hunger over a global one', () => {
    const side = (own: number, global: number) => ({
      global: stats(global), played: [{ id: 'mira', stats: [stat('mh', 'Health', 60), stat('mu', 'Hunger', own)] }],
    });
    expect(starvationLoss(side(50, 0), allLive, 1)).toBeNull();
    expect(starvationLoss(side(0, 50), allLive, 1)).toEqual({ owner: 'mira', statId: 'mh', loss: 5 });
  });

  it('takes the global Health when the persona owns only Hunger', () => {
    const side = { global: [stat('h', 'Health', 80)], played: [{ id: 'mira', stats: [stat('mu', 'Hunger', 0)] }] };
    expect(starvationLoss(side, allLive, 1)).toEqual({ owner: null, statId: 'h', loss: 5 });
  });

  it('reads the first played entity when two own the stat', () => {
    const side = {
      global: [],
      played: [
        { id: 'library', stats: [stat('lh', 'Health', 60), stat('lu', 'Hunger', 50)] },
        { id: 'custom', stats: [stat('ch', 'Health', 60), stat('cu', 'Hunger', 0)] },
      ],
    };
    expect(starvationLoss(side, allLive, 1)).toBeNull();
  });

  it('never falls back to the global stat while the persona one is switched off', () => {
    const side = { global: stats(0), played: [{ id: 'mira', stats: [stat('mh', 'Health', 60), stat('mu', 'Hunger', 0)] }] };
    expect(starvationLoss(side, liveBut('mira:mu'), 1)).toBeNull();
    expect(starvationLoss(side, liveBut('mira:mh'), 1)).toBeNull();
  });
});

describe('playedSideOf', () => {
  it('keeps the played order and skips a played entity with no stats', () => {
    const side = playedSideOf(stats(5), { custom: [stat('cu', 'Hunger', 0)], library: [stat('lu', 'Hunger', 9)] }, ['library', 'ghost', 'custom'], (_, stats) => stats);
    expect(side.played.map((p) => p.id)).toEqual(['library', 'custom']);
  });
});
