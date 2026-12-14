import { describe, expect, it } from 'vitest';
import { DEFAULT_MEMORY_LIMIT } from '@/contexts/settingsDefaults';
import { assertStory, bandTurn, loadScript, storyRequest, systemPromptOf, type StoryScript } from './memory-story';
import { chainsNeeded, paired, report, signFlip, t975, tally, type ReplayRow } from './memory-story-report';

const story: StoryScript = loadScript('facts');
const system = systemPromptOf(story);
const turns = Array.from({ length: 40 }, (_, i) => bandTurn(i, `I act ${i}.`, `Narration ${i}. `.repeat(10), `Memory ${i}: ${'a detail of the day '.repeat(40)}`));
const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `t${from + i}`);
const at = (window: number, options: Parameters<typeof storyRequest>[4] = {}, drop: Set<string> | null = null) => storyRequest(system, turns, drop, 'I look.', { window, ...options });
/** A window that leaves `n` memories room. */
const windowFor = (n: number) => { let w = 1500; while (at(w).bandIds.length < n || at(w).eligible > 36) w += 10; return w; };

describe('the trimming arms', () => {
  it('build the same request while everything fits', () => {
    expect(at(20_000).trimmed).toBe(0);
    expect(at(20_000, { trimming: 'new' })).toEqual(at(20_000));
  });

  it('both keep the opening and drop the next oldest', () => {
    const window = windowFor(20);
    expect(at(window).bandIds).toEqual(['t0', ...ids(17, 35)]);
    expect(at(window)).toMatchObject({ eligible: 36, trimmed: 16 });
    expect(at(window, { trimming: 'new' }).bandIds).toEqual(['t0', ...ids(17, 35)]);
  });

  it('new drops every unpinned memory before a pin, the oldest pin before a newer one, and the opening last', () => {
    const pins = { t3: 'keep', t9: 'keep', t30: 'keep' } as const;
    expect(at(windowFor(20), { trimming: 'new', pins }).bandIds).toEqual(['t0', 't3', 't9', ...ids(19, 35)]);
    expect(at(windowFor(4), { trimming: 'new', pins }).bandIds).toEqual(['t0', 't3', 't9', 't30']);
    expect(at(windowFor(3), { trimming: 'new', pins }).bandIds).toEqual(['t0', 't9', 't30']);
    expect(at(windowFor(1), { trimming: 'new', pins }).bandIds).toEqual(['t0']);
  });

  it('new never brings back a memory the selector let go, the opening included', () => {
    const drop = new Set(['t0', 't20', 't35']);
    const built = at(windowFor(20), { trimming: 'new' }, drop);
    expect(built.bandIds.some((id) => drop.has(id))).toBe(false);
    expect(built.eligible).toBe(33);
    expect(built.bandIds).toEqual([...ids(14, 19), ...ids(21, 34)].slice(-built.bandIds.length));
  });
});

describe('the Memory Priority arms', () => {
  /** Memories 5, 10 and 15 match the question best, in that order; the rest score low, older lower. */
  const scores = new Map(turns.map((t, i) => [t.turnId!, i === 5 ? 0.9 : i === 10 ? 0.8 : i === 15 ? 0.7 : i / 1000]));
  const band = (options: Parameters<typeof at>[1]) => at(20_000, options).bandIds;

  it('keep the default limit: the opening, the newest two, then the best scores', () => {
    const ids = band({ ranking: { scores } });
    expect(ids).toHaveLength(DEFAULT_MEMORY_LIMIT);
    expect(ids).toEqual(['t0', 't5', 't10', 't15', 't28', 't29', 't30', 't31', 't32', 't33', 't34', 't35']);
    expect(at(20_000, { ranking: { scores } })).toMatchObject({ eligible: 36, trimmed: 24 });
  });

  it('weights move a memory, and carry-over protects last turn\'s band', () => {
    const weights = new Map([['t28', 1], ['t27', 3]]);
    expect(band({ ranking: { scores, weights } })).toEqual(band({ ranking: { scores } }).map((id) => (id === 't28' ? 't27' : id)));
    expect(band({ ranking: { scores, sticky: new Set(['t27']) } })).toContain('t27');
  });

  it('never bring back a memory the selector let go', () => {
    const built = at(20_000, { ranking: { scores } }, new Set(['t5']));
    expect(built.bandIds).not.toContain('t5');
    expect(built).toMatchObject({ eligible: 35, trimmed: 23 });
  });

  it('refuse the new trimming, which has no ranked form', () => {
    expect(() => at(20_000, { ranking: { scores }, trimming: 'new' })).toThrow('no ranked form');
  });
});

describe('assertStory', () => {
  const messages = (content: string) => [{ role: 'system', content }, { role: 'user', content: 'I look.' }];
  it('accepts the request the probe sends', () => expect(() => assertStory(story, at(10_000).messages)).not.toThrow());
  it.each([
    ['world', story.world], ['trait', story.trait], ['location', story.location], ['cast member Pell', story.entities[1].description],
  ])('refuses a request without its %s', (part, text) => {
    expect(() => assertStory(story, messages(system.replaceAll(text, '')))).toThrow(`lost the ${part}`);
  });
  it('refuses a request whose location line is gone while its world names the place', () => {
    const named = { ...story, world: `${story.world} It is ${story.location}.` };
    const filled = systemPromptOf(named);
    expect(() => assertStory(named, messages(filled.replace(`**name:** ${story.location}`, '')))).toThrow('lost the location');
  });
  it('refuses a request with no system prompt, and a script with a blank part', () => {
    expect(() => assertStory(story, [{ role: 'user', content: system }])).toThrow('lost the world');
    expect(() => assertStory({ ...story, trait: '' }, messages(system))).toThrow('lost the trait');
  });
});

const row = (over: Partial<ReplayRow>): ReplayRow => ({
  script: 'a', chain: 'c1', at: 50, window: 10_000, arm: 'keep', key: 'k', summary: '', captured: true, kept: true, right: 2, asks: 2, replies: [],
  aged: 10, dropped: 0, eligible: 10, trimmed: 0, ...over,
});

describe('the replay report', () => {
  it('splits wrong asks into not captured, absent and misread', () => {
    expect(tally([
      row({ captured: false, kept: true, right: 0 }), row({ captured: false, kept: false, right: 1 }), row({ kept: false, right: 0 }), row({ right: 1 }), row({}),
    ])).toMatchObject({ asks: 10, right: 4, notCaptured: 3, absent: 2, misread: 1, rightUnheld: 1 });
  });

  /** Script a: differences +50, 0 and 0 points. Script b: -100 twice. */
  const pairs = [
    ...['c1', 'c2', 'c3'].flatMap((chain) => ['k', 'l'].flatMap((key) => [
      row({ chain, key }), row({ chain, key, arm: 'today', right: chain === 'c1' && key === 'k' ? 0 : 2 }),
    ])),
    ...['c1', 'c2'].flatMap((chain) => [row({ script: 'b', chain, right: 0 }), row({ script: 'b', chain, arm: 'today' })]),
  ];

  it('pairs by story and counts each script the same', () => {
    const r = paired(pairs, 'keep', 'today');
    expect(r.byScript.map((s) => [s.script, s.n, Math.round(s.mean * 10) / 10])).toEqual([['a', 3, 16.7], ['b', 2, -100]]);
    // A script's own bound needs four stories.
    expect(r.byScript.map((s) => s.low)).toEqual([-Infinity, -Infinity]);
    expect(r.mean).toBeCloseTo((50 / 3 - 100) / 2, 6);
    expect(r.df).toBe(3);
    const sd = Math.sqrt((50 ** 2 * 2 / 3) / 3);
    expect(r.sd).toBeCloseTo(sd, 6);
    expect(r.high - r.mean).toBeCloseTo(t975(3) * sd * Math.sqrt(1 / 3 + 1 / 2) / 2, 6);
  });

  it('gives each script its own bound', () => {
    const four = ['c1', 'c2', 'c3', 'c4'].flatMap((chain, i) => [row({ chain, right: i < 2 ? 2 : 1 }), row({ chain, arm: 'today', right: 1 })]);
    const [a] = paired(four, 'keep', 'today').byScript;
    expect(a.mean).toBe(25);
    expect(a.high - a.mean).toBeCloseTo(t975(3) * Math.sqrt(4 * 25 ** 2 / 3) / 2, 6);
    expect(a.mean - a.low).toBeCloseTo(a.high - a.mean, 6);
  });

  it('refuses arms that answered different questions', () => {
    expect(() => paired(pairs.slice(1), 'keep', 'today')).toThrow('different questions');
  });

  it('leaves each fact and each script out in turn', () => {
    const text = report(pairs);
    expect(text).toContain('| all of b | +16.7');
    expect(text).toContain('| a k | -50.0');
    expect(text).toContain('| a l | -33.3');
    expect(text).toContain('| b k | +16.7');
    expect(text).toContain('| a | keep | 12/12 |');
    expect(text).toContain('| a | today | 10/12 |');
  });

  it('matches known statistics', () => {
    expect(t975(3)).toBeCloseTo(3.182, 1);
    expect(t975(23)).toBeCloseTo(2.0687, 3);
    expect(signFlip([1, 1, 1, 1])).toBeCloseTo(0.125, 9);
    expect(chainsNeeded(9.5, 0)).toBe(79);
    expect(chainsNeeded(9.5, 4)).toBe(15);
  });
});
