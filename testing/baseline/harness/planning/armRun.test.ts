import { describe, expect, it } from 'vitest';
import { worldContext } from '../capturedTurns';
import { armsFrom, checkCases, remaining } from './armRun';
import { storyCases } from './cases';
import { PLANNING_ARMS, type PlanningTurn } from './shapes';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('remaining', () => {
  it('gives every turn once per run, run by run, in an order that differs between runs', () => {
    const all = remaining(IDS, 3, 5, []);
    expect(all.map((x) => x.run)).toEqual([1, 2, 3].flatMap((run) => IDS.map(() => run)));
    const orders = [1, 2, 3].map((run) => all.filter((x) => x.run === run).map((x) => x.turn));
    for (const order of orders) expect([...order].sort()).toEqual(IDS);
    expect(new Set(orders.map((o) => o.join())).size).toBe(3);
  });

  it('goes on where the written turns end, in the same order', () => {
    const all = remaining(IDS, 2, 5, []);
    const written = all.slice(0, 7).map(({ turn, run }) => ({ turn: { id: turn } as PlanningTurn, run }));
    expect(remaining(IDS, 2, 5, written)).toEqual(all.slice(7));
  });
});

describe('checkCases', () => {
  it('stops on a turn whose request or records differ from the sample, and names it', async () => {
    const [c] = storyCases(await worldContext('vane-hollow', [], null), {
      id: 'test', world: 'vane-hollow', part: 'main',
      turns: [
        { place: 'The Upper Market', here: ['Moth', 'Bracken'], narration: 'You reach the market. Moth pours you a cup of tea.', digest: 'You meet Moth.' },
        { action: 'I ask Moth about the blackdamp.', mood: 'slow', here: ['Moth', 'Bracken'] },
      ],
    });
    expect(() => checkCases([c])).not.toThrow();
    expect(() => checkCases([c, { ...c, off: c.off.slice(0, -1) }])).toThrow(`${c.turn.id} sends another Off request than the app`);
    expect(() => checkCases([{ ...c, off: c.off.filter((m) => m.content !== c.turn.past.at(-1)?.narration) }])).toThrow(`${c.turn.id} leaves out the latest narration`);
  });
});

describe('armsFrom', () => {
  it('keeps the arm table\'s order, and stops on a name it does not hold', () => {
    expect(armsFrom('planner-new,off')).toEqual(['off', 'planner-new']);
    expect(armsFrom()).toEqual(PLANNING_ARMS.map((a) => a.id));
    expect(() => armsFrom('off,planner')).toThrow('no arm is called planner');
  });
});
