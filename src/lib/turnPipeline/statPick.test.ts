import { describe, it, expect } from 'vitest';
import { planTurn } from './planTurn';
import { runTurn, type TurnRequestAdapter } from './turnRunner';
import { readStatPick, statsAfterPick } from './turnPasses';
import { testInput, TEST_PROMPTS } from './turnTestInputs';
import { emptyTurnMaterial, type TurnMaterial, type TurnPassRequest, type TurnSettings } from './turnPlan';
import { createStatRequest, keyedScene, readStatResponse, statAddress, type StatRequestSnapshot, type StatRequestTarget } from '@/lib/statRequest';
import { SchemaRefused, withTextFallback } from '@/lib/aiRequest/responseSchema';
import { chipValues } from '@/lib/chipValues/chipValues';
import { ownerStatParts } from '@/lib/statContext';
import { testScene } from '@/lib/storyPlanning/testScene';
import { toolsOfferedTo } from '@/lib/tools/toolOffer';
import { defaultStatUpdatesPrompt } from '@/components/game/GamePrompts';
import type { Entity, PlayerStat, Tool } from '@/types';

/**
 * The Stat Pick through the turn runner: a fake request adapter stands in for the model, and the real pass records
 * build, parse and gate. The stat request snapshot joins at the post-narration stage, as the view supplies it.
 */

const stat = (over: Partial<PlayerStat> = {}): PlayerStat => ({
  id: 'health', name: 'Health', type: 'number', description: 'Physical condition.', min: 0, max: 100,
  value: 100, regen: 0, descriptors: [], ...over,
});

const STATS = [stat(), stat({ id: 'gold', name: 'Gold', description: 'Coins carried.' })];

/** Settings with only the narration, the choices and the stat passes around them. */
const SETTINGS: Partial<TurnSettings> = {
  thinkingMode: 'off', locationChangeEnabled: false, memoryDigests: false, characterDiaries: false,
  describeCharacters: false, aiClock: false, statCount: STATS.length,
};

const STATS_REPLY = '{"Global Stats":{"Health":-5,"Health max":0,"Gold":0,"Gold max":0}}';

/** The view's narrowing over `stats`: the same request again, holding only the picked stats. */
const narrowedOver = (stats: readonly PlayerStat[], omit?: ReadonlySet<string>) =>
  (picked: readonly StatRequestTarget[]) => ({ statRequest: createStatRequest(stats, { omit, keep: new Set(picked.map(statAddress)) }) });

interface Options {
  pick: string | (() => never);
  concurrent?: boolean;
  settings?: Partial<TurnSettings>;
  snapshot?: StatRequestSnapshot;
  narrow?: TurnMaterial['pickedStatRequest'];
}

async function run({ pick, concurrent = true, settings = {}, snapshot = createStatRequest(STATS), narrow = narrowedOver(STATS) }: Options) {
  const sent: TurnPassRequest[] = [];
  const adapter: TurnRequestAdapter = async (request) => {
    sent.push(request);
    await Promise.resolve();
    switch (request.type) {
      case 'narration': return 'You trip on the stairs and bark your shin.';
      case 'statPick': return typeof pick === 'function' ? pick() : pick;
      case 'statUpdates': return STATS_REPLY;
      default: return request.type;
    }
  };
  const plan = planTurn(testInput({}, { ...SETTINGS, concurrentTurnRequests: concurrent, ...settings }));
  const result = await runTurn({
    plan,
    material: emptyTurnMaterial({ action: 'I climb.', effectiveAction: 'I climb.', turnId: 't', baseCtx: {}, destinations: [] }),
    request: adapter,
    signal: new AbortController().signal,
    advance: (event) => (event.at === 'stage' && event.stage === 'postNarration'
      ? { statRequest: snapshot, pickedStatRequest: narrow } : undefined),
  });
  expect(result.status).toBe('ok');
  return { sent, types: sent.map((request) => request.type), statRequest: sent.find((request) => request.type === 'statUpdates') };
}

describe.each([true, false])('the Stat Pick, concurrent requests %s', (concurrent) => {
  it('sends no stat request when it picks no stat', async () => {
    expect((await run({ pick: '{"stats":[]}', concurrent })).types).not.toContain('statUpdates');
  });

  it('sends a stat request whose schema holds only the stat it picks', async () => {
    const { types, statRequest } = await run({ pick: '{"stats":["Global Stats/Health"]}', concurrent });
    expect(types.indexOf('statPick')).toBeLessThan(types.indexOf('statUpdates'));
    expect(statRequest?.statRequest?.targets.map((target) => target.id)).toEqual(['health']);
    expect(statRequest?.responseSchema?.schema).toMatchObject({ properties: { 'Global Stats': { required: ['Health', 'Health max'] } } });
  });

  it('sends no pick and the full stat request where the world runs its own stat prompt', async () => {
    const { types, statRequest } = await run({ pick: '{"stats":[]}', concurrent, settings: { worldStatPrompt: true } });
    expect(types).not.toContain('statPick');
    expect(statRequest?.statRequest?.targets.map((target) => target.id)).toEqual(['health', 'gold']);
  });

  it('sends no pick and the full stat request where the stat pass runs as text', async () => {
    const { types, statRequest } = await run({ pick: '{"stats":[]}', concurrent, snapshot: createStatRequest(STATS, { textPass: true }) });
    expect(types).not.toContain('statPick');
    expect(statRequest?.statRequest?.targets.map((target) => target.id)).toEqual(['health', 'gold']);
  });

  it('sends the full stat request when it cannot read the reply', async () => {
    for (const pick of ['The player got hurt.', 'NONE', 'Global Stats/Health', '{"stats":"Health"}', '{"stats":["Global Stats/Mana"]}', '']) {
      expect((await run({ pick, concurrent })).types).toContain('statUpdates');
    }
  });

  it('sends the full stat request when the pick call fails, and the turn goes on', async () => {
    const { types } = await run({ pick: () => { throw new Error('502 Bad Gateway'); }, concurrent });
    expect(types).toContain('statUpdates');
  });

  it('sends no pick when stat updates are off', async () => {
    const { types } = await run({ pick: '{"stats":[]}', concurrent, settings: { statUpdatesEnabled: false } });
    expect(types).not.toContain('statPick');
    expect(types).not.toContain('statUpdates');
  });

  it('still sends the stat request when the pick names only a stat the AI may not change', async () => {
    const locked = stat({ id: 'oath', name: 'Oath', noIncrease: true, noDecrease: true, noIncreaseMax: true, noDecreaseMax: true });
    const snapshot = createStatRequest([stat(), locked]);
    const { statRequest } = await run({ pick: '{"stats":["Global Stats/Oath"]}', concurrent, snapshot, narrow: narrowedOver([stat(), locked]) });
    expect(statRequest?.statRequest?.targets.map((target) => target.id)).toEqual(['oath']);
  });
});

describe('the stat request after a pick across owners', () => {
  // Wren and Dunn share one blueprint stat id, so only the owner tells their Moods apart.
  const mood = (owner: string, value: number) => stat({ id: 'mood', name: 'Mood', description: `${owner} mood.`, value });
  const mira: Entity = { id: 'mira', name: 'Mira', persona: true };
  const [wren, dunn] = testScene().entities;
  const owned = { mira: [mood('Mira', 55)], wren: [mood('Wren', 30)], dunn: [mood('Dunn', 70)] };
  const scene = testScene({
    stats: STATS, entities: [mira, wren, dunn], presentIds: ['mira', 'wren', 'dunn'], inSceneIds: ['wren', 'dunn'],
    persona: { entity: mira, source: 'library' }, ownedStats: owned, playedStats: ownerStatParts([mira], owned),
  });
  const owners = {
    persona: { id: 'mira', name: 'Mira', stats: owned.mira },
    entities: [{ id: 'wren', name: wren.name, stats: owned.wren }, { id: 'dunn', name: dunn.name, stats: owned.dunn }],
    inSceneIds: ['wren', 'dunn'],
  };
  const narrow = (picked: readonly StatRequestTarget[]) => {
    const statRequest = createStatRequest(STATS, { ...owners, keep: new Set(picked.map(statAddress)) });
    return { statRequest, statCtx: chipValues(keyedScene(scene, statRequest)) };
  };

  async function runAcross(pick: string[], concurrent: boolean) {
    const sent: TurnPassRequest[] = [];
    const adapter: TurnRequestAdapter = async (request) => {
      sent.push(request);
      if (request.type === 'statPick') return JSON.stringify({ stats: pick });
      return request.type === 'narration' ? 'Wren scowls at you; you wince at your bruised ribs.' : '{}';
    };
    const plan = planTurn(testInput(
      { prompts: { ...TEST_PROMPTS, statUpdates: defaultStatUpdatesPrompt } },
      { ...SETTINGS, concurrentTurnRequests: concurrent, statCount: 5 },
    ));
    const snapshot = createStatRequest(STATS, owners);
    await runTurn({
      plan,
      material: emptyTurnMaterial({ action: 'I climb.', effectiveAction: 'I climb.', turnId: 't', baseCtx: {}, destinations: [] }),
      request: adapter,
      signal: new AbortController().signal,
      advance: (event) => (event.at === 'stage' && event.stage === 'postNarration'
        ? { statRequest: snapshot, statCtx: chipValues(keyedScene(scene, snapshot)), pickedStatRequest: narrow } : undefined),
    });
    return sent.find((request) => request.type === 'statUpdates')!;
  }

  it.each([true, false])('keeps each owner\'s picked stat under its owner key, and reads only those (concurrent %s)', async (concurrent) => {
    const request = await runAcross(['Global Stats/Health', `${wren.name}/Mood`], concurrent);
    expect(request.statRequest?.targets.map((target) => `${target.ownerKey}/${target.key}`)).toEqual(['Global Stats/Health', `${wren.name}/Mood`]);
    expect(Object.keys((request.responseSchema?.schema as { properties: object }).properties)).toEqual(['Global Stats', wren.name]);
    expect(request.systemPrompt).toContain('Physical condition.');
    expect(request.systemPrompt).toContain('Wren mood.');
    for (const unpicked of ['Coins carried.', 'Dunn mood.', 'Mira mood.']) expect(request.systemPrompt).not.toContain(unpicked);
  });

  /** The endpoint refuses the stat schema, and answers the text fallback with `answer`. */
  const refused = async (request: TurnPassRequest, answer: string) => {
    const sent: TurnPassRequest[] = [];
    const refusals: string[] = [];
    const raw = await withTextFallback<TurnPassRequest>(request, async (args) => {
      sent.push(args);
      if (args.responseSchema) throw new SchemaRefused({ url: 'http://endpoint', model: 'm' }, new Error('400'));
      return answer;
    }, (target) => refusals.push(target.model));
    return { retry: sent[1], refusals, response: readStatResponse(raw, request.statRequest!) };
  };

  it.each([true, false])('falls back to the full text pass when it picks only entity stats and the schema is refused (concurrent %s)', async (concurrent) => {
    const request = await runAcross([`${wren.name}/Mood`], concurrent);
    expect(request.statRequest?.targets.map((target) => target.ownerId)).toEqual(['wren']);
    const { retry, refusals, response } = await refused(request, 'Health: -5\nGold: +3');
    for (const reading of ['Physical condition.', 'Coins carried.', 'Mira mood.']) expect(retry.systemPrompt).toContain(reading);
    expect(response.updates.map(({ ownerId, id, value }) => [ownerId, id, value])).toEqual([[null, 'health', -5], [null, 'gold', 3]]);
    expect(response.requestId).toBe(request.statRequest?.id);
    // The endpoint is remembered, so later turns go straight to the text pass.
    expect(refusals).toEqual(['m']);
  });

  it('keeps the fallback to the picked stats when one of them is the player\'s', async () => {
    const { retry } = await refused(await runAcross(['Global Stats/Health', `${wren.name}/Mood`], true), '');
    expect(retry.systemPrompt).toContain('Physical condition.');
    expect(retry.systemPrompt).not.toContain('Coins carried.');
  });

  it('still reads a schema reply to an entity pick, and never gives the player a line that may be the entity\'s', async () => {
    const { statRequest } = await runAcross([`${wren.name}/Mood`], true);
    const read = (raw: string) => readStatResponse(raw, statRequest!).updates.map(({ ownerId, value }) => [ownerId, value]);
    expect(read(JSON.stringify({ [wren.name]: { Mood: -4, 'Mood max': 0 } }))).toEqual([['wren', -4]]);
    expect(read('Mood: -4')).toEqual([]);
  });

  it('keeps the full readings when the pick cannot be read', async () => {
    const request = await runAcross([`${wren.name}/Mana`], true);
    for (const reading of ['Coins carried.', 'Dunn mood.', 'Mira mood.', 'Wren mood.']) expect(request.systemPrompt).toContain(reading);
  });
});

describe('a narrowed stat request', () => {
  it('still leaves out a stat the Inventory pass settles, whatever the pick names', () => {
    const omit = new Set(['gold']);
    const keep = new Set(createStatRequest(STATS).targets.map(statAddress));
    expect(createStatRequest(STATS, { omit, keep }).targets.map((target) => target.id)).toEqual(['health']);
  });

  it('is the stat request a world\'s stat Tools are offered to', async () => {
    const tool: Tool = {
      id: 'roll', name: 'roll_check', description: 'Rolls a check.', params: [], handler: { kind: 'template', body: '1' },
      emptyResult: '', offeredTo: ['statUpdates'],
    };
    const { statRequest } = await run({ pick: '{"stats":["Global Stats/Health"]}' });
    expect(statRequest?.statRequest?.targets).toHaveLength(1);
    expect(toolsOfferedTo(statRequest!.type, [], {}, true, [tool])).toEqual([tool]);
  });
});

describe('the Stat Pick in a batch', () => {
  it('holds back only the stat request', async () => {
    const { types } = await run({ pick: '{"stats":["Global Stats/Health"]}' });
    // The choices go out with the pick; the stat request waits for its answer.
    expect(types.slice(0, 3)).toEqual(['narration', 'choices', 'statPick']);
    expect(types.at(-1)).toBe('statUpdates');
  });
});

describe('the Stat Pick request', () => {
  it('sends the stats as a schema of ids, with no text fallback', async () => {
    const pick = (await run({ pick: '{"stats":[]}' })).sent.find((request) => request.type === 'statPick')!;
    expect(pick.responseSchema?.schema).toMatchObject({ properties: { stats: { items: { enum: ['Global Stats/Health', 'Global Stats/Gold'] } } } });
    expect(pick.textFallback).toBeUndefined();
  });

  it('reads the owner and stat across a slash, a spaced dash or a colon', () => {
    for (const id of ['Global Stats / Gold', 'Global Stats - Gold', 'Global Stats: Gold']) {
      expect(readStatPick(JSON.stringify({ stats: [id] }), createStatRequest(STATS))?.map((target) => target.id)).toEqual(['gold']);
    }
  });

  it('renders the preset prompts it is given', async () => {
    const { sent } = await run({ pick: '{"stats":[]}' });
    const pick = sent.find((request) => request.type === 'statPick')!;
    expect(pick.systemPrompt.startsWith('PICK ')).toBe(true);
    expect(pick.messages.at(-1)?.content).toBe('Pick: You trip on the stairs and bark your shin.');
  });
});

describe('a stat request sent outside a turn', () => {
  const snapshot = createStatRequest(STATS);
  const stats = async () => STATS_REPLY;

  it('is not sent after a pick of none', async () => {
    expect(await statsAfterPick(snapshot, async () => '{"stats":[]}', stats)).toBeNull();
  });

  it('is sent without a pick where the stat pass runs as text', async () => {
    let picked = false;
    const sendPick = async () => { picked = true; return '{"stats":[]}'; };
    expect(await statsAfterPick(createStatRequest(STATS, { textPass: true }), sendPick, stats)).toBe(STATS_REPLY);
    expect(picked).toBe(false);
  });

  it('is sent for the picked stats after a pick', async () => {
    const picked = await statsAfterPick(snapshot, async () => '{"stats":["Global Stats/Health"]}', async (targets) => targets);
    expect(picked?.map((target) => target.id)).toEqual(['health']);
  });

  it('is sent in full after an unreadable reply or a failed pick', async () => {
    const full = async (targets: readonly StatRequestTarget[] | null) => (targets === null ? STATS_REPLY : 'narrowed');
    expect(await statsAfterPick(snapshot, async () => 'Hm.', full)).toBe(STATS_REPLY);
    expect(await statsAfterPick(snapshot, () => Promise.reject(new Error('timeout')), full)).toBe(STATS_REPLY);
  });

  it('is not sent when a stop ends the pick', async () => {
    const stop = new AbortController();
    stop.abort();
    let sent = false;
    const pick = statsAfterPick(snapshot, () => Promise.reject(new Error('aborted')), async () => { sent = true; return STATS_REPLY; }, stop.signal);
    await expect(pick).rejects.toThrow('aborted');
    expect(sent).toBe(false);
  });
});
