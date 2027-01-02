import { describe, it, expect } from 'vitest';
import { planTurn } from './planTurn';
import { runTurn, type TurnRequestAdapter } from './turnRunner';
import { readItemPick } from './turnPasses';
import { testInput, TEST_PROMPTS } from './turnTestInputs';
import { emptyTurnMaterial, type TurnPassRequest, type TurnPlan, type TurnSettings } from './turnPlan';
import { ITEM_PICK_DEEDS, ITEM_PICK_FORMAT } from '@/components/game/GamePrompts';

/**
 * The Item Pick through the turn runner: a fake request adapter stands in for the model, and the real pass records
 * build, parse and gate the Inventory pass.
 */

/** Settings with only the narration, the choices and the Inventory pass around them. */
const SETTINGS: Partial<TurnSettings> = {
  thinkingMode: 'off', locationChangeEnabled: false, memoryDigests: false, characterDiaries: false,
  describeCharacters: false, aiClock: false, statUpdatesEnabled: false, inventoryDue: true,
};

const NARRATION = 'Brannoc slides the iron key across the counter, and you pocket it.';
const INVENTORY_REPLY = '{"ops":[]}';

interface Options {
  pick: string | (() => never);
  concurrent?: boolean;
  settings?: Partial<TurnSettings>;
  prompts?: Partial<typeof TEST_PROMPTS>;
  /** The plan as it stood before the pick: the same turn with no Item Pick pass. */
  withoutPick?: boolean;
}

async function run({ pick, concurrent = true, settings = {}, prompts = {}, withoutPick = false }: Options) {
  const sent: TurnPassRequest[] = [];
  const adapter: TurnRequestAdapter = async (request) => {
    sent.push(request);
    await Promise.resolve();
    switch (request.type) {
      case 'narration': return NARRATION;
      case 'itemPick': return typeof pick === 'function' ? pick() : pick;
      case 'inventory': return INVENTORY_REPLY;
      default: return request.type;
    }
  };
  const planned = planTurn(testInput({ prompts: { ...TEST_PROMPTS, ...prompts } }, { ...SETTINGS, concurrentTurnRequests: concurrent, ...settings }));
  const plan: TurnPlan = withoutPick ? { ...planned, passes: planned.passes.filter((pass) => pass.id !== 'itemPick') } : planned;
  const result = await runTurn({
    plan,
    material: emptyTurnMaterial({ action: 'I buy the key.', effectiveAction: 'I buy the key.', turnId: 't', baseCtx: {}, destinations: [] }),
    request: adapter,
    signal: new AbortController().signal,
  });
  expect(result.status).toBe('ok');
  const find = (type: string) => sent.find((request) => request.type === type);
  return { sent, types: sent.map((request) => request.type), inventory: find('inventory'), pick: find('itemPick') };
}

const GAVE = '{"changes":[{"who":"Brannoc","did":"gave","item":"iron key"}]}';

describe.each([true, false])('the Item Pick, concurrent requests %s', (concurrent) => {
  it('sends no Inventory request when it names no change', async () => {
    const { types } = await run({ pick: '{"changes":[]}', concurrent });
    expect(types).toContain('itemPick');
    expect(types).not.toContain('inventory');
  });

  it('sends the shipped Inventory request after a pick that names a change', async () => {
    const { types, inventory } = await run({ pick: GAVE, concurrent });
    const shipped = (await run({ pick: GAVE, concurrent, withoutPick: true })).inventory;
    expect(types.indexOf('itemPick')).toBeLessThan(types.indexOf('inventory'));
    expect(inventory).toEqual(shipped);
  });

  it('sends the shipped Inventory request when it cannot read the reply', async () => {
    const shipped = (await run({ pick: GAVE, concurrent, withoutPick: true })).inventory;
    for (const pick of ['Nothing changed.', 'NONE', '[]', '{"changes":"none"}', '{"items":[]}', '']) {
      expect((await run({ pick, concurrent })).inventory, pick).toEqual(shipped);
    }
  });

  it('sends the shipped Inventory request when the pick call fails, and the turn goes on', async () => {
    const shipped = (await run({ pick: GAVE, concurrent, withoutPick: true })).inventory;
    const { inventory } = await run({ pick: () => { throw new Error('502 Bad Gateway'); }, concurrent });
    expect(inventory).toEqual(shipped);
  });

  it('sends no pick when the Inventory pass is not due', async () => {
    for (const not of [{ settings: { inventoryDue: false } }, { prompts: { inventory: '' } }]) {
      const { types } = await run({ pick: GAVE, concurrent, ...not });
      expect(types).not.toContain('itemPick');
      expect(types).not.toContain('inventory');
    }
  });

  it('sends no pick and the text Inventory request where the Inventory pass runs as text', async () => {
    const { types, inventory } = await run({ pick: '{"changes":[]}', concurrent, settings: { inventoryTextPass: true } });
    expect(types).not.toContain('itemPick');
    expect(inventory?.responseSchema).toBeUndefined();
  });
});

describe('the Item Pick in a batch', () => {
  it('holds back only the Inventory request', async () => {
    let answerPick: (reply: string) => void = () => {};
    const sent: string[] = [];
    const adapter: TurnRequestAdapter = (request) => {
      sent.push(request.type);
      if (request.type === 'narration') return Promise.resolve(NARRATION);
      if (request.type === 'itemPick') return new Promise((resolve) => { answerPick = resolve; });
      return Promise.resolve(request.type === 'inventory' ? INVENTORY_REPLY : request.type);
    };
    const turn = runTurn({
      plan: planTurn(testInput({}, { ...SETTINGS, concurrentTurnRequests: true, aiClock: true })),
      material: emptyTurnMaterial({ action: 'I buy the key.', effectiveAction: 'I buy the key.', turnId: 't', baseCtx: {}, destinations: [] }),
      request: adapter,
      signal: new AbortController().signal,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The pick is out and unanswered: the batch's other passes went out with it, the Inventory request did not.
    expect(sent).toEqual(expect.arrayContaining(['narration', 'choices', 'itemPick', 'timePassed']));
    expect(sent).not.toContain('inventory');
    answerPick(GAVE);
    expect((await turn).status).toBe('ok');
    expect(sent.at(-1)).toBe('inventory');
  });
});

describe('the Item Pick request', () => {
  it('sends the deed list as a schema, with no text fallback', async () => {
    const { pick } = await run({ pick: '{"changes":[]}' });
    expect(pick?.responseSchema?.schema).toMatchObject({
      properties: { changes: { maxItems: 8, items: { properties: { did: { enum: [...ITEM_PICK_DEEDS] } } } } },
    });
    expect(pick?.textFallback).toBeUndefined();
  });

  it('renders the preset prompts it is given, with the action and the narration, and the format where its chip sits', async () => {
    const { pick } = await run({ pick: '{"changes":[]}', prompts: { itemPick: 'MY SPOTTER\n\n<REPLY FORMAT>\nBe brief.', itemPickUser: 'Did: <PLAYER ACTION> / Saw: <NARRATION>' } });
    expect(pick?.systemPrompt).toBe(`MY SPOTTER\n\n${ITEM_PICK_FORMAT}\nBe brief.`);
    expect(pick?.messages.at(-1)?.content).toBe(`Did: I buy the key. / Saw: ${NARRATION}`);
  });
});

describe('an Item Pick reply', () => {
  it('reads inside a code fence', () => {
    expect(readItemPick('```json\n{"changes":[]}\n```')).toEqual([]);
  });
});
