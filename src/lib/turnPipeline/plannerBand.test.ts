import { describe, it, expect } from 'vitest';
import { buildPlannerBand, type PlannerBandInput } from './plannerBand';
import { buildBandedHistory, type BandTurn } from '../turnBanding';

const turn = (i: number, summary?: string): BandTurn => ({
  index: i,
  turnId: `t${i}`,
  userMsg: { role: 'user', content: `action ${i}` },
  gameText: `Narration ${i}. `.repeat(40),
  ...(summary ? { summary } : {}),
});

const base = (over: Partial<PlannerBandInput> = {}): PlannerBandInput => ({
  turns: [turn(1, 'Digest one.'), turn(2, 'Digest two.'), turn(3, 'Digest three.'), turn(4)],
  template: '## Planning\nPlan the next beat.',
  ctx: {},
  contextWindow: 8192,
  verbatimFloor: 1,
  milestoneDrop: null,
  recapPrompt: 'What has happened so far:',
  relevanceScores: null,
  memoryLimit: null,
  memoryPriority: 0,
  memoryFloor: 1,
  stickyIds: null,
  notes: [],
  fallbackLastStory: 'NARRATION FROM THE WIDER WINDOW',
  ...over,
});

describe('buildPlannerBand', () => {
  it('takes its last story from the planner band, not narration s', () => {
    const { lastStory } = buildPlannerBand(base());
    expect(lastStory).not.toBe('NARRATION FROM THE WIDER WINDOW');
    expect(lastStory).toContain('Narration 4.');
  });

  it('falls back to narration s last story when the planner band holds no assistant message', () => {
    expect(buildPlannerBand(base({ turns: [] })).lastStory).toBe('NARRATION FROM THE WIDER WINDOW');
  });

  it('condenses everything past the floor into the recap', () => {
    const { recap } = buildPlannerBand(base());
    expect(recap).toContain('Digest one.');
    expect(recap).toContain('Digest three.');
    // The floor turn stays verbatim, so its narration is not in the recap.
    expect(recap).not.toContain('Narration 4.');
  });

  it('honors a wider floor by keeping more turns out of the recap', () => {
    const { recap } = buildPlannerBand(base({ verbatimFloor: 3 }));
    expect(recap).toContain('Digest one.');
    expect(recap).not.toContain('Digest three.');
  });

  it('drops the memories milestone selection removed', () => {
    const { recap } = buildPlannerBand(base({ milestoneDrop: new Set(['t2']) }));
    expect(recap).toContain('Digest one.');
    expect(recap).not.toContain('Digest two.');
  });

  it('shrinks the band when the planner s own endpoint is small', () => {
    // A long story, so a narrower window has something it must actually drop.
    const turns = Array.from({ length: 20 }, (_, i) => turn(i + 1, `Digest ${i + 1}: ${'detail '.repeat(20)}`));
    const wide = buildPlannerBand(base({ turns, contextWindow: 32000 }));
    const narrow = buildPlannerBand(base({ turns, contextWindow: 1000 }));
    const digests = ({ recap }: { recap: string }) => (recap.match(/Digest \d+:/g) ?? []).length;
    expect(digests(wide)).toBeGreaterThan(digests(narrow));
    // The opening and the recent tail stay, and the next oldest leave.
    expect(narrow.recap).toContain('Digest 19:');
    expect(narrow.recap).toContain('Digest 1:');
    expect(narrow.recap).not.toContain('Digest 2:');
  });

  it('holds the memories narration sends, then the summaries of the turns narration has word for word', () => {
    const turns = Array.from({ length: 20 }, (_, i) => ({ ...turn(i + 1, `Digest ${i + 1}:`), importance: 1 + (i % 3) }));
    const relevanceScores = new Map(turns.map((t) => [t.turnId!, ((t.index * 7) % 11) / 11]));
    const settings = { relevanceScores, memoryLimit: 8, memoryPriority: 0.6, recapPrompt: 'What has happened so far:' };
    const narration = buildBandedHistory({
      turns, contextWindow: 32000, promptTokens: 0, maxTokens: 0, verbatimFloor: 4, keywords: [], actionEntities: [], rehydrateCap: 0, ...settings,
    }).bandTurnIds;
    expect(narration).toHaveLength(8);
    // In play, Planning reads the memories narration just sent as last turn's.
    const { recap } = buildPlannerBand(base({ turns, contextWindow: 32000, memoryFloor: 4, stickyIds: new Set(narration), ...settings }));
    const digests = (text: string) => [...text.matchAll(/Digest (\d+):/g)].map((m) => `t${m[1]}`);
    expect(digests(recap)).toEqual([...narration, 't17', 't18', 't19']);
    // With more turns word for word than narration, the ones it has that way leave the recap and nothing takes their place.
    const wide = buildPlannerBand(base({ turns, contextWindow: 32000, memoryFloor: 4, verbatimFloor: 6, stickyIds: new Set(narration), ...settings }));
    expect(narration).toEqual(expect.arrayContaining(['t15', 't16']));
    expect(digests(wide.recap)).toEqual(narration.filter((id) => id !== 't15' && id !== 't16'));
  });

  it('plans from plain text when the world strips links and images', () => {
    const linked = (i: number): BandTurn => ({ ...turn(i, `Saw [gate ${i}](https://a.test/g) ![x](https://a.test/x.png).`), gameText: `Read [sign ${i}](https://a.test/s).` });
    const turns = [linked(1), linked(2), linked(3)];
    const stripped = buildPlannerBand(base({ turns, stripMedia: true }));
    expect(stripped.lastStory).toBe('Read sign 3.');
    expect(stripped.recap).toBe('Earlier events:\nSaw gate 1.\nSaw gate 2.');
    expect(buildPlannerBand(base({ turns })).lastStory).toBe('Read [sign 3](https://a.test/s).');
  });
});
