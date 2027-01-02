import { beforeAll, describe, expect, it, vi } from 'vitest';
import { planDirective } from '../sent-prompts';
import { matchNames } from '@/lib/entityMatch';
import { sanitizePlanForReveal } from '@/lib/stagedPlanning';
import { planTurn } from '@/lib/turnPipeline/planTurn';
import { runTurn, type TurnRequestAdapter } from '@/lib/turnPipeline/turnRunner';
import { worldContext } from '../capturedTurns';
import { ACTION_ALONE, offeredNarration, plannerRequest, readDirection, readPlanned, readScene, recordsOf, runArm, requestProblems, sceneRequest, turnInput, turnMaterial, type Call } from './arms';
import { storyCases, type PlanningCase, type Story } from './cases';
import type { HostedReply } from './hosted';
import { DIRECTION_CLOSING, SCENE_CLOSING, indexBlock, NEW_CLOSING, REWRITTEN_CLOSING } from './prompts';
import { readText } from './records';

const story: Story = {
  id: 'test', world: 'vane-hollow', part: 'main',
  turns: [
    { place: 'The Upper Market', here: ['Moth', 'Bracken'], narration: 'You reach the market. Moth pours you a cup of tea.', digest: 'You meet Moth.' },
    { action: 'I ask Moth about the blackdamp.', mood: 'slow', here: ['Moth', 'Bracken'] },
  ],
};
let c: PlanningCase;
beforeAll(async () => { [c] = storyCases(await worldContext('vane-hollow', [], null), story); });

const CAST = 'Cast:\n- Player Character - at the stall\n- Moth - pouring tea\n- Bracken - at the scales';
const PLAN = `${CAST}\nBeats: Moth names the price, and Bracken laughs.`;
const reply = (text: string, over: Partial<HostedReply> = {}): HostedReply => ({ text, finish: 'stop', promptTokens: 100, replyTokens: 20, ms: 5, ...over });
const last = (request: { messages: readonly { content: unknown }[] }) => String(request.messages.at(-1)?.content);
const bodies = (messages: readonly { role: string; content: unknown }[]) => messages.map(({ role, content }) => ({ role, content }));

/** The planner and narration requests the app's own turn runner sends for this turn, with Planning's narration under ACTION_ALONE. */
async function appTurn(mode: 'off' | 'precall', planned = '') {
  const sent: Record<string, { role: string; content: unknown }[]> = {};
  const request: TurnRequestAdapter = async (r) => {
    sent[r.type] = bodies([{ role: 'system', content: r.systemPrompt }, ...r.messages]);
    return r.type === 'thinking' ? planned : 'Moth nods.';
  };
  // GameViewer adds this after the planning pass, inline. Neither probe world has a Stranger Name, so its lookup of those is left out.
  const reveal = (raw: string) => sanitizePlanForReveal(raw, (name) => matchNames(readText(c.turn.past), [name]).length > 0, { otherNames: c.scene.entities.map((e) => e.name) });
  await runTurn({
    plan: planTurn(turnInput(c, mode, mode === 'precall' ? ACTION_ALONE : {})), material: turnMaterial(c), request, signal: new AbortController().signal,
    advance: (event) => (event.at === 'pass' && event.outcomes[0].id === 'thinking' && event.outcomes[0].raw ? { turnPlan: reveal(event.outcomes[0].raw) } : undefined),
  });
  return sent;
}

/** The emberwatch tavern, where the story has named neither of the two who are there. */
const tavernCase = async (action = 'I wait.') => storyCases(await worldContext('emberwatch', [], null), {
  id: 'test', world: 'emberwatch', part: 'main', rolls: { 'Class Garb': 'blue robes', Heritage: 'a quick frame', 'Lost Sentry': 'Tam Harrow' },
  turns: [
    { place: 'The Cinder and Crown', here: ['Corvin Vale', 'Wenna Tallow'], narration: 'You sit down by the hearth.', digest: 'You sit down.' },
    { action, mood: 'slow', here: ['Corvin Vale', 'Wenna Tallow'] },
  ],
})[0];

const run = (arm: Parameters<typeof runArm>[1], planned: string | Error = '') => {
  const call = vi.fn<Call>(async () => {
    if (arm === 'off' || arm === 'code-picked' || call.mock.calls.length > 1) return reply('Moth nods.');
    if (planned instanceof Error) throw planned;
    return reply(planned);
  });
  return runArm(c, arm, 1, call, async () => 60);
};

describe('arms 1 and 2', () => {
  it('Off sends what the app sends', async () => {
    const app = await appTurn('off');
    const { request, planner, picked } = await run('off');
    expect(bodies(request.messages)).toEqual(app.narration);
    expect(app.thinking).toBeUndefined();
    expect([planner, picked]).toEqual([[], []]);
    expect(requestProblems(c)).toEqual([]);
  });

  it("today's Planning sends what the app sends around the action alone, the plan filter included", async () => {
    const app = await appTurn('precall', PLAN);
    const { request, planner: [step] } = await run('planning-today', PLAN);
    expect(bodies(step.request.messages)).toEqual(app.thinking);
    expect(step.request.max_tokens).toBe(256);
    expect(bodies(request.messages)).toEqual(app.narration);
    expect(last(request)).toContain('Moth names the price');
    expect(last(request)).not.toContain('Bracken');
  });

  it("an empty planner reply sends the app's narration without a plan", async () => {
    expect(bodies((await run('planning-today', '')).request.messages)).toEqual((await appTurn('precall', '')).narration);
  });
});

describe('arm 3', () => {
  it('differs from Off only by the offered records after the action', () => {
    const { request, picked } = offeredNarration(c);
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.every((p) => p.by === 'code' && c.turn.records.find((r) => r.key === p.key)?.status === 'unused')).toBe(true);
    expect(request.messages.slice(0, -1)).toEqual(c.off.slice(0, -1));
    expect(last(request).startsWith(`${last({ messages: c.off })}\n\nWorld records this turn may draw on`)).toBe(true);
  });

  it('is the Off request when nothing is offered', () => {
    const used = { ...c, turn: { ...c.turn, past: [...c.turn.past, { ...c.turn.past[0], narration: c.turn.records.map((r) => r.key.slice(2)).join('. ') }] } };
    expect(offeredNarration(used)).toMatchObject({ picked: [], request: { messages: c.off } });
  });
});

describe('arm 4', () => {
  it("differs from today's Planning only by the index in the planner call", () => {
    const today = plannerRequest(c, 'planning-today').request;
    const { request, dropped } = plannerRequest(c, 'planning-index');
    const [system, withIndex] = [today, request].map((r) => String(r.messages[0].content));
    const at = withIndex.indexOf('## World Records');
    const end = withIndex.indexOf('Respond in exactly this format:');
    expect(withIndex.slice(0, at) + withIndex.slice(end)).toBe(system);
    expect({ ...request, messages: request.messages.slice(1) }).toEqual({ ...today, messages: today.messages.slice(1) });
    expect(withIndex.slice(at, end)).toContain('- **Bracken** [Here]');
    expect(dropped).toEqual([]);
  });

  it('narrates a plan as today does', () => {
    expect(readPlanned(c, 'planning-index', reply(PLAN)).request).toEqual(readPlanned(c, 'planning-today', reply(PLAN)).request);
  });
});

describe('the prompt-only arms', () => {
  it("leave today's planner request alone for the first-beat arm, and change only its prompt and closing line for the rewrite", () => {
    const today = plannerRequest(c, 'planning-today').request;
    expect(plannerRequest(c, 'planning-first-beat').request).toEqual(today);
    const { request } = plannerRequest(c, 'planning-rewrite');
    const [system, todaySystem] = [request, today].map((r) => String(r.messages[0].content));
    const blocks = (text: string) => text.slice(text.indexOf('## Game World'), text.indexOf('Respond in exactly this format:'));
    expect(blocks(todaySystem)).toContain('Moth');
    expect(blocks(system)).toBe(blocks(todaySystem));
    expect(system).not.toContain('World Records');
    expect(last(request)).toBe(last(today).replace('List the cast and lay out the beats now. Do not narrate.', REWRITTEN_CLOSING));
    expect(plannerRequest(c, 'planning-rewrite-beat').request).toEqual(request);
  });

  it("puts Off's own words after the action between the action and the plan, in the two first-beat arms only", () => {
    const today = readPlanned(c, 'planning-today', reply(PLAN)).request;
    const offWords = last({ messages: c.off }).slice(c.turn.action.length);
    expect(offWords).toContain("the turn's first beat");
    for (const arm of ['planning-first-beat', 'planning-rewrite-beat'] as const) {
      const { request } = readPlanned(c, arm, reply(PLAN));
      expect(request.messages.slice(0, -1)).toEqual(today.messages.slice(0, -1));
      expect(last(request)).toBe(c.turn.action + offWords + last(today).slice(c.turn.action.length));
    }
    expect(readPlanned(c, 'planning-rewrite', reply(PLAN)).request).toEqual(today);
  });

  it('hide an unheard name in numbered beats', () => {
    const { request, reading } = readPlanned(c, 'planning-rewrite', reply(`${CAST}\nBeats:\n1. Moth names the price.\n2. Bracken laughs.`));
    expect(reading.unreadable).toBeNull();
    expect(last(request)).toContain('1. Moth names the price.');
    expect(last(request)).not.toContain('Bracken');
  });
});

describe('arm 5, by the rows of the reply table', () => {
  const read = (text: string, over: Partial<HostedReply> = {}) => readPlanned(c, 'planner-new', reply(text, over));
  const why = (p: ReturnType<typeof read>) => Object.fromEntries(p.picked.map(({ key, by }) => [key, by]));

  it('reads today\'s context blocks and the index under its own prompt and cap', () => {
    const { request } = plannerRequest(c, 'planner-new');
    const system = String(request.messages[0].content);
    expect(system).toContain('You are the story planner');
    expect(system).toContain('## Current Location');
    expect(system).toContain('- **Bracken** [Here]');
    expect(system).not.toContain(indexBlock(''));
    expect(request.max_tokens).toBe(1024);
    expect(last(request)).toContain(NEW_CLOSING);
    expect(last(request)).not.toContain('List the cast and lay out the beats now');
  });

  it('records named: puts them in full between the action and the plan, with the cast and what the action names', () => {
    const read5 = read(`Moment: settled\nRecords: The Switchbacks; The Moon Gate\n${PLAN}`);
    expect(why(read5)).toMatchObject({ 'l:The Switchbacks': 'planner', 'e:Moth': 'cast', 'e:Bracken': 'cast', 'd:Blackdamp': 'action' });
    expect(read5.reading).toMatchObject({ unreadable: null, cut: false, named: [{ name: 'The Switchbacks' }, { name: 'The Moon Gate', keys: [] }] });
    const message = last(read5.request);
    expect(message.startsWith(`${c.turn.action}\n\nWorld records behind this turn`)).toBe(true);
    expect(message.endsWith(planDirective(read5.reading.plan!))).toBe(true);
    expect(message.indexOf('The Switchbacks')).toBeLessThan(message.indexOf('Beats:'));
    expect(read5.reading.plan).not.toContain('Records:');
    expect(read5.request.messages.slice(0, -1)).toEqual(c.off.slice(0, -1));
  });

  it('gives an unheard character one label in the plan and the records', () => {
    const { request } = read(`Records: none\n${CAST.replace('- Bracken', '- Bracken (the foreman)')}\nBeats: Bracken laughs.`);
    expect(last(request)).toContain('Beats: the foreman laughs.');
    expect(last(request)).toContain('- **the foreman**');
    expect(last(request)).not.toContain('Bracken');
  });

  it('gives an unheard character that label in its own record and in the others', async () => {
    const tavern = await tavernCase();
    const { request } = readPlanned(tavern, 'planner-new', reply('Records: none\nCast:\n- Corvin Vale (the gambler) - at the dice table\n- Wenna Tallow (the keeper) - by the hearth\nBeats: They argue.'));
    expect(last(request)).toContain('- **the gambler**\n  - **pronouns:**');
    expect(last(request)).toContain("the keeper is the gambler's creditor");
    expect(last(request)).not.toMatch(/Corvin|Wenna/);
    const { reading } = readPlanned(tavern, 'planner-new', reply('Records: none\nCast:\n- Grave Hounds - outside\nBeats: They growl.'));
    expect(reading.hidden).toEqual([{ name: 'Grave Hounds', creatureOrGroup: true }]);
  });

  it('an explicit "none": keeps the cast and what the action names', () => {
    expect(Object.values(why(read(`Records: none\n${PLAN}`))).sort()).toEqual(expect.arrayContaining(['action', 'cast']));
    expect(Object.values(why(read(`Records: none\n${PLAN}`)))).not.toContain('planner');
  });

  it('no record line: gives the plan with no records, and counts as a format failure', () => {
    const { request, picked, reading } = read(PLAN);
    expect(picked).toEqual([]);
    expect(last(request)).toBe(c.turn.action + planDirective(reading.plan!));
    expect(reading.unreadable).toBe('no record line');
  });

  it('a record line where no name matches: keeps the cast and what the action names', () => {
    const none = read(`Records: none\n${PLAN}`);
    const { request, picked, reading } = read(`Records: The Moon Gate\n${PLAN}`);
    expect(picked).toEqual(none.picked);
    expect(request).toEqual(none.request);
    expect(reading.unreadable).toBe('a record line where no name matches');
  });

  it('a reply cut off at the cap: gives the plan up to its last complete line, and its records by the same rows', () => {
    const cut = { finish: 'length' };
    const none = read(`Records: none\n${PLAN}`, cut);
    expect(none.reading).toMatchObject({ cut: true, unreadable: 'cut off at the cap, no Beats label' });
    expect(none.reading.plan).not.toContain('names the price');
    expect(none.picked.length).toBeGreaterThan(0);
    expect(read(`Records: The Moon Gate\n${PLAN}`, cut).picked).toEqual(none.picked);
    expect(read(PLAN, cut).picked).toEqual([]);
  });

  it('lists the names its plan and today\'s plan hide, creatures and groups marked', () => {
    const reply5 = 'Records: none\nCast:\n- Moth - here\n- Bracken - at the scales\n- Osric Pell - outside\n- Grey Runner 1 - in the road\nBeats: They wait.';
    const person = { creatureOrGroup: false };
    expect(read(reply5).reading.hidden).toEqual([{ name: 'Bracken', ...person }, { name: 'Osric Pell', ...person }]);
    expect(readPlanned(c, 'planning-today', reply(reply5)).reading.hidden).toEqual([{ name: 'Bracken', ...person }, { name: 'Osric Pell', ...person }, { name: 'Grey Runner 1', creatureOrGroup: true }]);
  });

  it('an empty reply, or one with neither cast nor beats: sends the Off request', () => {
    for (const [text, cause] of [['', 'empty reply'], ['Moment: tense\nRecords: none', 'neither cast nor beats']]) {
      const { request, picked, reading } = read(text);
      expect(request.messages).toEqual(c.off);
      expect(picked).toEqual([]);
      expect(reading).toMatchObject({ unreadable: cause, plan: null });
    }
  });

  it('a failed call: sends the Off request and keeps the cause', async () => {
    const { request, planner: [step], narration } = await run('planner-new', new Error('503 busy'));
    expect(request.messages).toEqual(c.off);
    expect(step).toMatchObject({ unreadable: '503 busy', plan: null, promptTokens: null });
    expect(narration).toBe('Moth nods.');
  });
});

describe('arm 6, the direction call', () => {
  const read = (text: string, over: Partial<HostedReply> = {}) => readDirection(c, reply(text, over));
  const idOf = (key: string) => c.turn.records.find((r) => r.key === key)!.id;
  /** The road and the lore entry share their name, so it brings both. */
  const SWITCHBACKS = ['l:The Switchbacks', 'd:The Switchbacks'];
  const DIRECTION = 'Moth answers about the blackdamp. She names the Switchbacks.';

  it('reads the story, the action, the place and the index, and no other block', () => {
    const [two, one] = (['planner-two', 'planner-new'] as const).map((arm) => plannerRequest(c, arm).request);
    const system = String(two.messages[0].content);
    expect(system).toContain('The Upper Market');
    const index = (text: string) => text.slice(text.indexOf('## World Records'), text.indexOf('Respond in exactly this format:'));
    expect(index(system)).toBe(index(String(one.messages[0].content)));
    for (const block of ['## Game World', '## Player Character', '## Current Location', '## Entities in', '## Entities Known', '**description:**']) {
      expect([block, system.includes(block)]).toEqual([block, false]);
    }
    const story5 = last(one).slice(0, last(one).indexOf(NEW_CLOSING));
    expect(last(two)).toBe(story5 + DIRECTION_CLOSING);
    expect(story5).toContain('Moth pours you a cup of tea.');
    expect(two.max_tokens).toBe(1024);
  });

  it('gives the direction without its label, and the records its line names', () => {
    const { reading, ids } = read(`**Direction:** ${DIRECTION}\nRecords: The Switchbacks; The Moon Gate`);
    expect(reading).toMatchObject({ plan: DIRECTION, unreadable: null, cut: false, named: [{ name: 'The Switchbacks', keys: SWITCHBACKS }, { name: 'The Moon Gate', keys: [] }] });
    expect(ids).toEqual(SWITCHBACKS.map(idOf));
    expect(read(`Direction: ${DIRECTION}\nRecords: none`)).toMatchObject({ ids: [], reading: { unreadable: null, named: [] } });
  });

  it('keeps a direction with no record line, or no name that matches, as a fault', () => {
    expect(read(`Direction: ${DIRECTION}`)).toMatchObject({ ids: [], reading: { plan: DIRECTION, named: null, unreadable: 'no record line' } });
    expect(read(`Direction: ${DIRECTION}\nRecords: The Moon Gate`)).toMatchObject({ ids: [], reading: { plan: DIRECTION, unreadable: 'a record line where no name matches' } });
  });

  it('keeps a reply cut at the cap up to its last complete sentence', () => {
    const cut = { finish: 'length' };
    expect(read('Direction: Moth says "It kills." Then she tur', cut).reading).toMatchObject({ plan: 'Moth says "It kills."', cut: true, unreadable: 'cut off at the cap, no record line' });
    expect(read(`Direction: ${DIRECTION}\nRecords: The Switchbacks; The Up`, cut)).toMatchObject({ ids: [], reading: { plan: DIRECTION, unreadable: 'cut off at the cap, no record line' } });
    // The period of a title in the cut line ends no sentence.
    expect(read(`Direction: ${DIRECTION}\nRecords: The Switchbacks; Mrs. Oa`, cut)).toMatchObject({ ids: [], reading: { plan: DIRECTION, unreadable: 'cut off at the cap, no record line' } });
    expect(read('Direction: Moth turns to the', cut).reading).toMatchObject({ plan: null, unreadable: 'no direction' });
    expect(read('Direction: Moth turns to Mrs. Oa', cut).reading.plan).toBeNull();
    expect(read('Direction: Moth pays. Then Mr. Bl', cut).reading.plan).toBe('Moth pays.');
  });

  it('has no direction in an empty reply or in a record line alone', () => {
    expect(read(' ').reading).toMatchObject({ plan: null, unreadable: 'empty reply' });
    for (const none of ['', ' none', ' N/A']) expect(read(`Direction:${none}\nRecords: none`).reading, none).toMatchObject({ plan: null, unreadable: 'no direction' });
  });
});

describe('arm 6, the scene call', () => {
  const blockOf = (message: string) => message.slice(message.indexOf('World records behind this scene'), message.indexOf(SCENE_CLOSING));
  const idsOf = (p: PlanningCase, ...names: string[]) => recordsOf(p).filter((r) => names.includes(r.name) && r.kind === 'entity').map((r) => r.id);
  const SCENE = 'Cast:\n- Corvin Vale (the gambler) - at the dice table\nBeats:\n1. Corvin Vale deals.';

  it("reads the one-call planner's blocks, the direction, and the records in full under their real names", async () => {
    const tavern = await tavernCase('I ask Corvin Vale for a game.');
    const { request, bare } = sceneRequest(tavern, 'Corvin Vale deals.', idsOf(tavern, 'Wenna Tallow'));
    const system = String(request.messages[0].content);
    const one = String(plannerRequest(tavern, 'planner-new').request.messages[0].content);
    const context = (text: string, end: string) => text.slice(text.indexOf('## Game World'), text.indexOf(end));
    expect(context(system, 'Respond in exactly this format:').trim()).toBe(context(one, '## World Records').trim());
    expect(system).not.toContain('## World Records');
    const message = last(request);
    expect(blockOf(message)).toContain('She has poured beer under the keep');
    expect(blockOf(message)).toContain('He believes the king');
    expect(blockOf(message)).toMatch(/- \*\*Corvin Vale\*\*[^]*- \*\*Wenna Tallow\*\*/);
    expect(message.indexOf('What happens next: Corvin Vale deals.')).toBeLessThan(message.indexOf('World records behind this scene'));
    expect(message).toContain('What happens next: Corvin Vale deals.');
    expect(request.max_tokens).toBe(1024);
    expect(last(bare!)).toBe(message.replace(blockOf(message), ''));
  });

  it('holds no record block when neither the direction nor the action names one', async () => {
    const { request, bare } = sceneRequest(await tavernCase(), 'A horn sounds.', []);
    expect(last(request)).not.toContain('World records behind this scene');
    expect(bare).toBeNull();
  });

  it('gives narration the records of the direction, the cast and the action, with unheard names hidden', async () => {
    const tavern = await tavernCase('I ask about Mara Venn.');
    const { request, picked, reading } = readScene(tavern, reply(SCENE), idsOf(tavern, 'Wenna Tallow'));
    expect(Object.fromEntries(picked.map(({ key, by }) => [key, by]))).toMatchObject({ 'e:Wenna Tallow': 'planner', 'e:Corvin Vale': 'cast', 'e:Mara Venn': 'action' });
    expect(last(request)).toContain('the gambler deals.');
    expect(last(request)).not.toContain('Corvin');
    expect(reading).toMatchObject({ unreadable: null, named: null });
  });

  it('narrates a plan and its records as the one-call planner does', () => {
    const one = readPlanned(c, 'planner-new', reply(`Records: The Switchbacks\n${PLAN}`));
    const two = readScene(c, reply(PLAN), recordsOf(c).filter((r) => r.name === 'The Switchbacks').map((r) => r.id));
    expect([two.request, two.picked, two.reading.plan]).toEqual([one.request, one.picked, one.reading.plan]);
  });

  it('keeps a reply cut at the cap up to its last complete line', () => {
    const { reading } = readScene(c, reply(`${CAST}\nBeats:\n1. Moth names the price.\n2. Bracken lau`, { finish: 'length' }), []);
    expect(reading).toMatchObject({ cut: true, unreadable: 'cut off at the cap' });
    expect(reading.plan).toContain('1. Moth names the price.');
    expect(reading.plan).not.toContain('2.');
  });
});

describe('arm 6, both calls', () => {
  const DIRECTION = 'Direction: Moth answers.\nRecords: The Switchbacks';
  /** The requests sent, and the turn they leave, when the two planner calls give these replies. */
  const runTwo = async (direction: string | Error, scene: string | Error = PLAN, count: (m: unknown) => Promise<number | null> = async () => 60) => {
    const replies = [direction, scene];
    const sent: string[] = [];
    const call: Call = async (request) => {
      const system = String(request.messages[0].content);
      const at = system.includes('You are the story planner') ? 0 : system.includes('You are the scene planner') ? 1 : 2;
      sent.push(['direction', 'scene', 'narration'][at]);
      const text = at === 2 ? 'Moth nods.' : replies[at];
      if (text instanceof Error) throw text;
      return reply(text);
    };
    return { sent, planned: await runArm(c, 'planner-two', 1, call, count) };
  };

  it('sends the direction to the scene call and not to narration', async () => {
    const { sent, planned } = await runTwo(DIRECTION);
    expect(sent).toEqual(['direction', 'scene', 'narration']);
    expect(planned.planner.map((s) => [s.step, s.unreadable])).toEqual([['direction', null], ['scene', null]]);
    expect(last(planned.planner[1].request)).toContain('What happens next: Moth answers.');
    expect(last(planned.planner[1].request)).toContain('forty-one hairpins cut into the valley wall');
    expect(last(planned.request)).toContain('Moth names the price');
    expect(JSON.stringify(planned.request)).not.toContain('Moth answers.');
    expect(planned.picked).toContainEqual({ key: 'l:The Switchbacks', by: 'planner' });
    expect(planned.repeatedTokens).toBe(40);
  });

  it('counts the prompt tokens the records add to the scene call', async () => {
    expect((await runTwo(DIRECTION)).planned.planner[1].recordTokens).toBe(40);
    expect((await runTwo(DIRECTION, PLAN, async () => null)).planned.planner[1].recordTokens).toBeNull();
  });

  it.each([['a failed call', new Error('503 busy'), '503 busy'], ['an empty reply', '', 'empty reply'], ['no direction', 'Records: Moth', 'no direction']])('runs the turn as Off after %s in the direction, with no scene call', async (_, direction, cause) => {
    const { sent, planned } = await runTwo(direction);
    expect(sent).toEqual(['direction', 'narration']);
    expect(planned.planner).toMatchObject([{ step: 'direction', plan: null, unreadable: cause }]);
    expect(planned.request.messages).toEqual(c.off);
    expect(planned.picked).toEqual([]);
  });

  it.each([['a failed call', new Error('503 busy'), '503 busy'], ['an empty reply', '', 'empty reply'], ['empty labels', 'Records: none\nCast:\nBeats:', 'neither cast nor beats']])('runs the turn as Off after %s in the scene, and keeps the direction', async (_, scene, cause) => {
    const { sent, planned } = await runTwo(DIRECTION, scene);
    expect(sent).toEqual(['direction', 'scene', 'narration']);
    expect(planned.planner).toMatchObject([{ step: 'direction', plan: 'Moth answers.', unreadable: null }, { step: 'scene', plan: null, unreadable: cause }]);
    expect(planned.request.messages).toEqual(c.off);
    expect(planned.picked).toEqual([]);
  });

  it('goes on after a direction with no record line, with the records the action names', async () => {
    const { planned } = await runTwo('Direction: Moth answers.');
    expect(planned.planner.map((s) => s.unreadable)).toEqual(['no record line', null]);
    expect(planned.picked).toContainEqual({ key: 'd:Blackdamp', by: 'action' });
    expect(planned.picked.some((p) => p.by === 'planner')).toBe(false);
    expect(last(planned.request)).toContain('Moth names the price');
  });
});

describe('runArm', () => {
  it('counts the tokens of the records the system prompt already holds', async () => {
    expect((await run('planner-new', `Records: none\n${PLAN}`)).repeatedTokens).toBe(40);
    expect((await run('planning-today', PLAN)).repeatedTokens).toBeNull();
    const uncounted = await runArm(c, 'planner-new', 1, async () => reply(`Records: none\n${PLAN}`), async () => null);
    expect(uncounted.repeatedTokens).toBeNull();
  });

  it('counts the place the player stands in as already held', async () => {
    const count = vi.fn(async (_: { content: unknown; role: string }[]) => 60);
    const alone = { ...c, turn: { ...c.turn, action: 'I wait.' } };
    const call = vi.fn<Call>(async (): Promise<HostedReply> => reply(call.mock.calls.length > 1 ? 'You wait.' : 'Records: The Upper Market; The Switchbacks\nBeats: A horn sounds.'));
    const planned = await runArm(alone, 'planner-new', 1, call, count);
    expect(planned.repeatedTokens).toBe(40);
    const [sent, counted] = [last(planned.request), last({ messages: count.mock.calls[0][0] })];
    expect(sent).toContain('**name:** The Upper Market');
    expect(counted).not.toContain('**name:** The Upper Market');
    expect(counted).toContain('**name:** The Switchbacks');
  });

  it('counts no repeated tokens when every picked record is new to the prompt', async () => {
    const far = recordsOf(c).find((r) => r.reach === 'far' && r.kind === 'location')!;
    const alone = { ...c, turn: { ...c.turn, action: 'I wait.' } };
    const call = vi.fn<Call>(async (): Promise<HostedReply> => reply(call.mock.calls.length > 1 ? 'You wait.' : `Records: ${far.name}\nBeats: A horn sounds.`));
    const count = vi.fn(async () => 60);
    const planned = await runArm(alone, 'planner-new', 1, call, count);
    expect(planned.picked).toEqual([{ key: `l:${far.name}`, by: 'planner' }]);
    expect(planned.repeatedTokens).toBe(0);
    expect(count).not.toHaveBeenCalled();
  });
});
