import { describe, it, expect } from 'vitest';
import { planTurn } from './planTurn';
import { computeTurnCommit } from './computeTurnCommit';
import { runTurn, type TurnPassOutcome, type TurnRequestAdapter, type TurnResult } from './turnRunner';
import { TEST_PROMPTS, testInput } from './turnTestInputs';
import type { TurnMaterial, TurnPassId, TurnPassSubject, TurnPlanInput, TurnSettings } from './turnPlan';
import type { ParsedDirector } from '@/lib/stagedPlanning';
import { UNPARSEABLE_MESSAGE } from './turnErrors';
import { navigableDestinations } from '@/lib/locationContext';
import type { Connection, Entity, GameLocation, ImageAttachment, RequestMessage } from '@/types';

/**
 * The runner through its own interface: a fake request adapter stands in for the model, and the real pass
 * records do the building and parsing. Nothing here reaches past the seam.
 */

const DIRECTOR_ANSWER = 'Scene: the dock at dusk\nCast:\n- Maela — watching the water\n- Bram — coiling rope';

/** Canned answers by request type; anything unlisted answers with its own type name. */
const ANSWERS: Partial<Record<string, string>> = {
  locationChange: 'The Long Pier',
  moveCheck: 'Yes',
  director: DIRECTOR_ANSWER,
  character: 'I want to be left alone.',
  storyboard: 'Maela turns away.',
  narration: 'The gulls scatter as you step onto the boards.',
  choices: 'Wave at Maela\nWalk on',
  statUpdates: 'Stamina: -5',
  summary: 'The player reached the pier.',
  timePassed: '30m',
  openingTime: 'evening',
  diary: 'I watched him arrive.',
  discoverEntity: 'A weathered dockhand.',
};

const material = (over: Partial<TurnMaterial> = {}): TurnMaterial => ({
  action: 'I read the notices.',
  effectiveAction: 'I read the notices.',
  turnId: 'turn-1',
  ctx: { '<WORLD DESCRIPTION>': 'Sedge Landing' },
  baseCtx: { '<WORLD DESCRIPTION>': 'Sedge Landing' },
  sceneEntityTokens: {},
  destinations: ['The Long Pier'],
  narrationSystemPrompt: 'NARRATION SYSTEM',
  narrationSystemPromptRuns: [],
  historyRuns: [],
  trimmedHistory: [{ role: 'assistant', content: 'Previously…' }],
  narration: '',
  lastStory: 'Previously…',
  plannerRecap: '',
  turnPlan: '',
  activeCharacterGuidance: 'up to 3',
  directorScene: '',
  npcCastSize: 0,
  intents: [],
  overflow: [],
  sceneCast: [],
  ...over,
});

/** One dispatched request, as the fake adapter saw it. */
interface Seen {
  id: string;
  type: string;
  subject?: string;
  /** How many requests were in flight (this one included) when it was dispatched. */
  inFlight: number;
}

interface FakeOptions {
  /** Answer overrides by request type. A function may throw to simulate a failure. */
  answers?: Partial<Record<string, string | (() => string)>>;
  /** Called with each request type before it answers — where a test stops the turn mid-flight. */
  onDispatch?: (type: string) => void;
}

const makeFake = (options: FakeOptions = {}) => {
  const seen: Seen[] = [];
  let inFlight = 0;
  let peak = 0;
  const adapter: TurnRequestAdapter = async (request) => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    const { type } = request;
    seen.push({ id: type, type, inFlight });
    try {
      options.onDispatch?.(type);
      // Give every in-flight sibling a chance to start before the first answer lands, so a batched stage
      // genuinely overlaps rather than resolving in dispatch order by accident.
      await Promise.resolve();
      await Promise.resolve();
      const override = options.answers?.[type];
      if (typeof override === 'function') return override();
      return override ?? ANSWERS[type] ?? type;
    } finally {
      inFlight -= 1;
    }
  };
  return { adapter, seen, peakInFlight: () => peak };
};

/** The caller's derivations, as GameViewer supplies them: cast from the director, diarists after narration. */
const advanceLikeTheView = (subjects: Partial<Record<TurnPassId, TurnPassSubject[]>> = {}) => {
  const cast: TurnPassSubject[] = [];
  return (event: Parameters<NonNullable<Parameters<typeof runTurn>[0]['advance']>>[0]): Partial<TurnMaterial> | void => {
    if (event.at === 'stage' && event.stage === 'preNarration' && subjects.entityLocationAuto) {
      return { subjects: { entityLocationAuto: subjects.entityLocationAuto } };
    }
    if (event.at === 'stage' && event.stage === 'postNarration') {
      return {
        subjects: {
          diary: subjects.diary ?? cast.map((c) => ({ name: c.name })),
          discoverEntity: subjects.discoverEntity ?? [{ name: 'the dockhand' }],
          ...(subjects.entityLocationSuggest && { entityLocationSuggest: subjects.entityLocationSuggest }),
        },
      };
    }
    if (event.at !== 'pass' || event.outcomes.length === 0) return;
    const id = event.outcomes[0].id;
    if (id === 'director' || id === 'thinking') {
      const parsed = event.outcomes[0].parsed as ParsedDirector;
      cast.push(...parsed.cast.map((member) => ({ name: member.name, stance: member.stance })));
      return {
        directorScene: parsed.scene,
        npcCastSize: cast.length,
        subjects: { character: subjects.character ?? cast },
      };
    }
    if (id === 'character') {
      return {
        intents: event.outcomes.map((outcome) => ({
          name: outcome.subject?.name ?? '',
          text: outcome.parsed as string,
        })),
      };
    }
    if (id === 'storyboard') return { turnPlan: event.outcomes[0].parsed as string };
  };
};

interface RunOptions extends FakeOptions {
  input?: Partial<TurnPlanInput>;
  settings?: Partial<TurnSettings>;
  material?: Partial<TurnMaterial>;
  subjects?: Partial<Record<TurnPassId, TurnPassSubject[]>>;
  signal?: AbortSignal;
}

const run = async (options: RunOptions = {}) => {
  const fake = makeFake(options);
  const plan = planTurn(testInput(options.input, options.settings));
  // Each pass id in the order it settled, marked with whether it answered — how a caller waiting on one
  // pass inside a batch learns it can stop waiting.
  const settled: string[] = [];
  const result = await runTurn({
    plan,
    material: material(options.material),
    request: fake.adapter,
    signal: options.signal ?? new AbortController().signal,
    advance: advanceLikeTheView(options.subjects),
    onPassSettled: (id, outcome) => settled.push(`${id}:${outcome.ok ? 'ok' : 'failed'}`),
  });
  return { result, types: fake.seen.map((s) => s.type), peakInFlight: fake.peakInFlight(), seen: fake.seen, settled };
};

const ok = (result: TurnResult) => {
  expect(result.status, result.status === 'failed' ? `failed: ${result.kind}` : result.status).toBe('ok');
  return result.run;
};

const outcome = (run: { passes: TurnPassOutcome[] }, id: TurnPassId): TurnPassOutcome => {
  const found = run.passes.find((p) => p.id === id);
  if (!found) throw new Error(`no outcome for ${id}`);
  return found;
};

describe('runTurn dispatch order', () => {
  it('sends every due pass in plan order, fan-outs expanded', async () => {
    const { result, types } = await run();
    ok(result);
    expect(types).toEqual([
      'locationChange',
      'director',
      'character',
      'character',
      'storyboard',
      'narration',
      'choices',
      'statUpdates',
      'summary',
      'timePassed',
      'diary',
      'diary',
      'discoverEntity',
    ]);
  });

  it('sends the opening turn its own passes', async () => {
    // No move to resolve before the game has started, and the clock's opening reading runs here only.
    const { result, types } = await run({ input: { isGameStarted: false } });
    ok(result);
    expect(types).not.toContain('locationChange');
    expect(types).toContain('openingTime');
    expect(types.indexOf('openingTime')).toBeGreaterThan(types.indexOf('narration'));
  });

  it('skips a pass whose second gate says it has nothing to ask about', async () => {
    // An empty cast: the director named nobody, so there are no intents for the storyboard to reconcile.
    const { result, types } = await run({
      answers: { director: 'Scene: an empty room\nCast:\n- none' },
      subjects: { character: [], diary: [] },
    });
    ok(result);
    expect(types).not.toContain('storyboard');
    expect(types).not.toContain('character');
    expect(types).toContain('narration');
  });

  it('sends nothing for a due fan-out pass with no subjects', async () => {
    const { result, types } = await run({ subjects: { diary: [], discoverEntity: [] } });
    ok(result);
    expect(types.filter((t) => t === 'diary' || t === 'discoverEntity')).toEqual([]);
  });

  it('sends nothing for a due fan-out pass the caller named no subjects for', async () => {
    // No entry at all, rather than an empty one — the runner must not invent a subject to ask about.
    const fake = makeFake();
    const result = await runTurn({
      plan: planTurn(testInput()),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
    });
    ok(result);
    expect(fake.seen.map((s) => s.type)).toEqual([
      'locationChange',
      'director',
      'narration',
      'choices',
      'statUpdates',
      'summary',
      'timePassed',
    ]);
  });
});

describe('the concurrency knob', () => {
  it('dispatches the post-narration passes together when parallel', async () => {
    const { result, peakInFlight, seen } = await run();
    ok(result);
    const postNarration = seen.slice(seen.findIndex((s) => s.type === 'narration') + 1);
    // Each joins the ones already in flight: nothing in the batch waits for a sibling to answer.
    expect(postNarration.map((s) => s.inFlight)).toEqual(postNarration.map((_, i) => i + 1));
    expect(peakInFlight).toBe(postNarration.length);
  });

  it('dispatches the Inventory pass in the post-narration batch, and parses its reply', async () => {
    const reply = JSON.stringify({ operations: [{ op: 'gain', item: 'Rusty Key', quantity: 1, owner: '', to: 'you' }] });
    const pick = JSON.stringify({ changes: [{ who: 'you', did: 'found', item: 'Rusty Key' }] });
    const { result, seen } = await run({ settings: { inventoryDue: true }, answers: { itemPick: pick, inventory: reply } });
    ok(result);
    const postNarration = seen.slice(seen.findIndex((s) => s.type === 'narration') + 1);
    // The Item Pick goes out with the batch; the Inventory pass goes once it answers.
    const batch = postNarration.filter((s) => s.type !== 'inventory');
    expect(batch.map((s) => s.type)).toContain('itemPick');
    expect(batch.map((s) => s.inFlight)).toEqual(batch.map((_, i) => i + 1));
    expect(postNarration.at(-1)?.type).toBe('inventory');
    expect(result.run.passes.find((p) => p.id === 'inventory')?.parsed)
      .toEqual([{ op: 'gain', item: 'Rusty Key', quantity: 1, owner: '', to: 'you' }]);
  });

  it('dispatches one request at a time when serial, in the same order', async () => {
    const { result, types, peakInFlight } = await run({ settings: { concurrentTurnRequests: false } });
    ok(result);
    expect(peakInFlight).toBe(1);
    // The digest, diaries and discoveries are the Background Pass Queue's job outside the batch, so they are not due here.
    expect(types).toEqual([
      'locationChange',
      'director',
      'character',
      'character',
      'storyboard',
      'narration',
      'choices',
      'statUpdates',
      'timePassed',
    ]);
  });

  it('runs a fan-out pass one subject at a time when serial', async () => {
    const { result, seen } = await run({ settings: { concurrentTurnRequests: false } });
    ok(result);
    expect(seen.filter((s) => s.type === 'character').map((s) => s.inFlight)).toEqual([1, 1]);
  });

  it('runs a fan-out pass together when parallel', async () => {
    const { result, seen } = await run();
    ok(result);
    expect(seen.filter((s) => s.type === 'character').map((s) => s.inFlight)).toEqual([1, 2]);
  });
});

describe('the entity location requests', () => {
  const sylvie: Entity = { id: 'sylvie', name: 'Sylvie' };
  const albus: Entity = { id: 'albus', name: 'Albus' };
  const movers: TurnPassSubject[] = [
    { name: 'Sylvie', entity: sylvie, moves: ['stay', 'comeAlong'], moveClock: 12 * 60 },
    { name: 'Albus', entity: albus, moves: ['keepFollowing', 'waitHour', 'waitThisDaypart', 'waitNextDaypart', 'partWays'], moveClock: 12 * 60 },
  ];

  it('go out with the player router as one request for every entity, when parallel', async () => {
    const { result, seen } = await run({ subjects: { entityLocationAuto: movers } });
    const finished = ok(result);
    expect(seen.slice(0, 3).map((s) => [s.type, s.inFlight])).toEqual([
      ['locationChange', 1], ['entityLocation', 2], ['director', 1],
    ]);
    expect(finished.passes.filter((p) => p.id === 'entityLocationAuto')).toHaveLength(1);
  });

  it('go out right after the player router when serial', async () => {
    const { result, seen } = await run({ subjects: { entityLocationAuto: movers }, settings: { concurrentTurnRequests: false } });
    ok(result);
    expect(seen.slice(0, 3).map((s) => [s.type, s.inFlight])).toEqual([
      ['locationChange', 1], ['entityLocation', 1], ['director', 1],
    ]);
  });

  it('send nothing for a scene with no tracked entity', async () => {
    const { result, types } = await run();
    ok(result);
    expect(types).not.toContain('entityLocation');
  });

  it('read each entity’s reply against its own options', async () => {
    const { result } = await run({
      subjects: { entityLocationAuto: movers }, answers: { entityLocation: '{"Sylvie": "Stay", "Albus": "Part ways"}' },
    });
    const replies = ok(result).passes.filter((p) => p.id === 'entityLocationAuto').map((p) => p.parsed);
    expect(replies).toEqual([[{ entity: sylvie, move: 'stay' }, { entity: albus, move: 'partWays' }]]);
  });

  it.each([true, false])('drop a failed entity request and carry on with the turn (parallel: %s)', async (parallel) => {
    const { result, types } = await run({
      subjects: { entityLocationAuto: movers },
      settings: { concurrentTurnRequests: parallel },
      answers: { entityLocation: () => { throw new Error('network'); } },
    });
    const finished = ok(result);
    expect(types).toContain('narration');
    expect(finished.passes.filter((p) => p.id === 'entityLocationAuto').every((p) => p.error)).toBe(true);
  });

  it('still end the turn when the player router fails', async () => {
    const { result } = await run({
      subjects: { entityLocationAuto: movers },
      answers: { locationChange: () => { throw new Error('network'); } },
    });
    expect(result.status).toBe('failed');
  });

  it('ask right after the suggest router when serial, ahead of the passes after it', async () => {
    const { result, types } = await run({
      subjects: { entityLocationSuggest: movers }, settings: { locationAutoApply: false, concurrentTurnRequests: false },
    });
    ok(result);
    const after = types.slice(types.indexOf('narration') + 1);
    expect(after).toEqual(['choices', 'statUpdates', 'moveCheck', 'narratedMove', 'entityLocation', 'timePassed']);
  });

  it('ask after the narration in the suggest batch', async () => {
    const { result, seen } = await run({ subjects: { entityLocationSuggest: movers }, settings: { locationAutoApply: false } });
    ok(result);
    const after = seen.slice(seen.findIndex((s) => s.type === 'narration') + 1);
    expect(after.filter((s) => s.type === 'entityLocation')).toHaveLength(1);
    // The place question waits on its check; every other request goes out in one batch.
    const batch = after.filter((s) => s.type !== 'narratedMove');
    expect(batch).toHaveLength(after.length - 1);
    expect(batch.map((s) => s.inFlight)).toEqual(batch.map((_, i) => i + 1));
  });
});

describe('the material each pass renders against', () => {
  it('carries the narration into the passes that depend on it', async () => {
    const { result } = await run();
    const finished = ok(result);
    const choices = outcome(finished, 'choices');
    expect(choices.request.messages[0].content).toContain(ANSWERS.narration);
    expect(finished.material.narration).toBe(ANSWERS.narration);
  });

  it("carries the caller's derivations into the passes that follow them", async () => {
    const { result } = await run();
    const finished = ok(result);
    // The storyboarder is fed the intents the character passes produced, in cast order.
    expect(outcome(finished, 'storyboard').request.messages[0].content).toContain('- Maela: I want to be left alone.');
    // Each fan-out request is about its own subject.
    expect(finished.passes.filter((p) => p.id === 'character').map((p) => p.subject?.name)).toEqual(['Maela', 'Bram']);
  });

  it('parses each answer through the pass that asked for it', async () => {
    const { result } = await run();
    const finished = ok(result);
    expect(outcome(finished, 'choices').parsed).toEqual(['Wave at Maela', 'Walk on']);
    expect(outcome(finished, 'locationAuto').parsed).toBe('The Long Pier');
  });
});

describe('the effective navigation rule reaching the router', () => {
  // Hamlet > { Green, Cottage }, plus a one-way drop from the Green down to the Landing. The candidates
  // are derived exactly as GameViewer derives them, so this covers the whole path from the graph to a move.
  const hamlet: GameLocation = { id: 'hamlet', name: 'Hamlet' };
  const green: GameLocation = { id: 'green', name: 'The Green', parentId: 'hamlet' };
  const cottage: GameLocation = { id: 'cottage', name: 'The Cottage', parentId: 'hamlet' };
  const landing: GameLocation = { id: 'landing', name: 'The Landing' };
  const locations = [hamlet, green, cottage, landing];
  const drop: Connection = { id: 'c1', a: 'green', b: 'landing', aToB: {} };

  const routeFrom = async (from: GameLocation, reply: string, connections = [drop]) => {
    const destinations = navigableDestinations(from, locations, connections).map((l) => l.name);
    const { result, types } = await run({
      material: { destinations },
      input: { destinationCount: destinations.length },
      answers: { locationChange: reply },
    });
    return { destinations, types, run: ok(result) };
  };

  it('moves the player through the one-way drop from the end that has it', async () => {
    const { destinations, run: finished } = await routeFrom(green, 'The Landing');
    expect(destinations).toContain('The Landing');
    expect(outcome(finished, 'locationAuto').parsed).toBe('The Landing');
  });

  it('never even asks from the far end of a one-way Connection', async () => {
    // The drop left the Landing with nowhere to go, so the router has no candidate list to match against
    // and the pass is not sent at all — no prompt ever had to say the trip back was forbidden.
    const { destinations, types } = await routeFrom(landing, 'The Green');
    expect(destinations).toEqual([]);
    expect(types).not.toContain('locationChange');
  });

  it('discards a reply naming a sibling whose free travel a one-way Connection replaced', async () => {
    const oneWay: Connection = { id: 'c2', a: 'green', b: 'cottage', aToB: {} };
    const destinations = navigableDestinations(cottage, locations, [oneWay]).map((l) => l.name);
    expect(destinations).toEqual(['Hamlet']);
    const { result } = await run({
      material: { destinations },
      input: { destinationCount: destinations.length },
      answers: { locationChange: 'The Green' },
    });
    expect(outcome(ok(result), 'locationAuto').parsed).toBeNull();
  });
});

describe('what the caller is asked to derive from', () => {
  /** Every advance event the runner raised, as a readable label. */
  const traceOf = async (settings: Partial<TurnSettings>) => {
    const trace: string[] = [];
    const fake = makeFake();
    const result = await runTurn({
      plan: planTurn(testInput({}, settings)),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
      advance: (event) => {
        if (event.at === 'stage') trace.push(`stage:${event.stage}`);
        else if (event.at === 'pass') trace.push(`pass:${event.outcomes[0].id}`);
      },
    });
    ok(result);
    return trace;
  };

  it('raises the same events in both concurrency modes', async () => {
    // A pass that sent nothing has nothing to advance from — the knob decides dispatch, not what the
    // caller is asked. (Here the character and both fan-outs send nothing: no advance supplies subjects.)
    const parallel = await traceOf({ concurrentTurnRequests: true });
    const serial = await traceOf({ concurrentTurnRequests: false });
    expect(parallel.filter((e) => e.startsWith('pass:'))).toEqual(
      ['pass:locationAuto', 'pass:director', 'pass:narration', 'pass:choices', 'pass:statUpdates', 'pass:summary', 'pass:timePassed'],
    );
    expect(serial).toEqual(parallel.filter((e) => e !== 'pass:summary'));
  });

  it('waits for a derivation that holds the turn', async () => {
    // The read-aloud pass has to finish before the post-narration batch competes with it for the card.
    const order: string[] = [];
    const fake = makeFake({ onDispatch: (type) => order.push(`send:${type}`) });
    const result = await runTurn({
      plan: planTurn(testInput()),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
      advance: async (event) => {
        if (event.at !== 'stage' || event.stage !== 'postNarration') return;
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push('held');
      },
    });
    ok(result);
    expect(order.indexOf('held')).toBeGreaterThan(order.indexOf('send:narration'));
    expect(order.indexOf('held')).toBeLessThan(order.indexOf('send:choices'));
  });
});


describe('stopping the turn', () => {
  const abortOn = (type: string) => {
    const controller = new AbortController();
    return {
      signal: controller.signal,
      onDispatch: (dispatched: string) => {
        if (dispatched === type) controller.abort();
      },
    };
  };

  it('reports aborted when the player stops mid-narration', async () => {
    const { result, types } = await run({ ...abortOn('narration'), answers: { narration: '' } });
    expect(result.status).toBe('aborted');
    // Nothing after the narration was dispatched.
    expect(types[types.length - 1]).toBe('narration');
  });

  it('reports aborted rather than an empty narration when the player stops', async () => {
    // The stream ends gracefully carrying nothing, which must not read as the model answering with nothing.
    const { result } = await run({ ...abortOn('narration'), answers: { narration: '' } });
    expect(result.status).toBe('aborted');
  });

  it('reports aborted when the player stops mid-pass, and asks nothing further', async () => {
    const { result, types } = await run({ ...abortOn('choices'), settings: { concurrentTurnRequests: false } });
    expect(result.status).toBe('aborted');
    // The passes that would have followed choices are never sent.
    expect(types[types.length - 1]).toBe('choices');
    expect(types).not.toContain('statUpdates');
  });

  it('reports aborted when the player stops during the batch, and keeps none of its answers', async () => {
    // The batch is already in flight, so it still settles — but a stopped turn commits nothing, so nothing
    // it answered with is read.
    const { result } = await run(abortOn('summary'));
    expect(result.status).toBe('aborted');
    expect(result.run.passes.map((p) => p.id)).toEqual([
      'locationAuto',
      'director',
      'character',
      'character',
      'storyboard',
      'narration',
    ]);
  });

  it('reports aborted when the adapter raises the stop rather than returning', async () => {
    // An adapter that rejects on abort (rather than ending its stream gracefully) is still the player
    // stopping, not a failure to explain.
    const controller = new AbortController();
    const { result } = await run({
      signal: controller.signal,
      answers: {
        narration: () => {
          controller.abort();
          throw new DOMException('aborted', 'AbortError');
        },
      },
    });
    expect(result.status).toBe('aborted');
  });

  it('reports aborted before dispatching anything when the turn is already stopped', async () => {
    const controller = new AbortController();
    controller.abort();
    const { result, types } = await run({ signal: controller.signal });
    expect(result.status).toBe('aborted');
    expect(types).toEqual([]);
  });
});

describe('failure kinds', () => {
  const failing = (error: unknown) => () => {
    throw error;
  };

  const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

  it.each([
    ['connection', new TypeError('Failed to fetch')],
    ['notFound', httpError(404)],
    ['badRequest', httpError(400)],
    ['parse', new Error(UNPARSEABLE_MESSAGE)],
    ['unknown', new Error('something else')],
  ])('names a %s failure', async (kind, error) => {
    const { result } = await run({ answers: { narration: failing(error) } });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.kind).toBe(kind);
    expect(result.error).toBe(error);
  });

  it('names an empty narration', async () => {
    const { result, types } = await run({ answers: { narration: '' } });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.kind).toBe('emptyNarration');
    // The turn cannot advance, so nothing that depends on the narration was asked.
    expect(types[types.length - 1]).toBe('narration');
  });

  it('returns the partial run alongside the failure', async () => {
    const { result } = await run({ answers: { narration: failing(new Error('boom')) } });
    expect(result.status).toBe('failed');
    expect(result.run.passes.map((p) => p.id)).toEqual(['locationAuto', 'director', 'character', 'character', 'storyboard']);
  });
});

describe('what a failing post-narration pass costs', () => {
  it('absorbs one failure in the batch and keeps the rest of the turn', async () => {
    const { result } = await run({
      answers: {
        summary: () => {
          throw new Error('digest failed');
        },
      },
    });
    const finished = ok(result);
    expect(outcome(finished, 'summary').error).toBeInstanceOf(Error);
    expect(outcome(finished, 'summary').raw).toBe('');
    // Its siblings answered normally.
    expect(outcome(finished, 'choices').parsed).toEqual(['Wave at Maela', 'Walk on']);
  });

  it('ends the turn when a pass fails outside the batch', async () => {
    // Dispatched one at a time, an aux failure has always taken the turn down with it.
    const { result } = await run({
      settings: { concurrentTurnRequests: false },
      answers: {
        choices: () => {
          throw new TypeError('Failed to fetch');
        },
      },
    });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.kind).toBe('connection');
  });
});

describe('onPassSettled', () => {
  it('reports a batched pass the moment it answers, not when its stage finishes', async () => {
    // The choices pass unblocks the player's input. Batched, it must not wait on the diaries and the digest
    // beside it — so it has to be reported before the stage's own advance runs.
    const { result, settled } = await run({
      answers: {
        // Every sibling answers a tick later than choices, so a report tied to the stage would land after
        // all of them rather than first.
        summary: () => 'late',
        timePassed: () => 'late',
        diary: () => 'late',
        discoverEntity: () => 'late',
      },
    });
    ok(result);
    const batch = settled.slice(settled.indexOf('narration:ok') + 1);
    expect(batch[0]).toBe('choices:ok');
    expect(batch).toContain('summary:ok');
  });

  it('reports a pass that failed as failed', async () => {
    const { settled } = await run({
      answers: {
        diary: () => {
          throw new Error('nope');
        },
      },
    });
    expect(settled).toContain('diary:failed');
    expect(settled).toContain('choices:ok');
  });

  it('reports every dispatched request, fan-outs included', async () => {
    const { result, types, settled } = await run();
    ok(result);
    expect(settled).toHaveLength(types.length);
  });
});

describe('the request that ended the turn', () => {
  it('comes back with the failure, so nothing has to be read off the error', async () => {
    // The digest is silent — it shows nothing of its own when it fails, which is the difference the view
    // needs to know about and used to learn from a flag written onto the error object.
    const { result } = await run({
      settings: { concurrentTurnRequests: false, aiClock: true },
      answers: {
        timePassed: () => {
          throw new Error('nope');
        },
      },
    });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.request?.type).toBe('timePassed');
    expect(result.request?.silent).toBe(true);
  });

  it('is the foreground request when a foreground pass is what failed', async () => {
    const { result } = await run({
      settings: { concurrentTurnRequests: false },
      answers: {
        choices: () => {
          throw new TypeError('Failed to fetch');
        },
      },
    });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.request?.type).toBe('choices');
    expect(result.request?.silent).toBe(false);
  });

  it('is left unset when a batch absorbed the only failure', async () => {
    // A batched failure is backfilled by the Background Pass Queue; the turn finished, so nothing ended it.
    const { result } = await run({
      answers: {
        diary: () => {
          throw new Error('nope');
        },
      },
    });
    expect(result.status).toBe('ok');
  });

  it('is not a request the batch absorbed, when something after the batch is what threw', async () => {
    // The batch swallowed a diary failure and carried on; what actually ended the turn was the caller's own
    // derivation afterward. Naming the diary here would tell the view a silent pass failed when none did.
    const fake = makeFake({
      answers: {
        diary: () => {
          throw new Error('absorbed');
        },
      },
    });
    const inner = advanceLikeTheView();
    const result = await runTurn({
      plan: planTurn(testInput()),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
      advance: (event) => {
        if (event.at === 'pass' && event.outcomes[0]?.id === 'choices') throw new Error('the view blew up');
        return inner(event);
      },
    });
    expect(result.status).toBe('failed');
    if (result.status !== 'failed') return;
    expect(result.request).toBeUndefined();
  });
});

describe('the request each pass sends', () => {
  it("sends the pass record's own payload, unshaped by the runner", async () => {
    const { result } = await run();
    const finished = ok(result);
    const digest = outcome(finished, 'summary');
    expect(digest.request.silent).toBe(true);
    expect(digest.request.attachTurnId).toBe('turn-1');
    expect(outcome(finished, 'choices').request.systemPrompt).toContain(TEST_PROMPTS.choices.split(' ')[0]);
    expect(outcome(finished, 'narration').request.systemPrompt).toBe('NARRATION SYSTEM');
  });
});

describe('a written page one', () => {
  const WRITTEN = 'Rain drums on the ferry roof. Maela does not look up.';
  // The opening turn of a world whose draw was an Opening Narration, every feature on.
  const written = (over: RunOptions = {}) =>
    run({ ...over, input: { isGameStarted: false, action: 'START GAME', writtenNarration: WRITTEN, ...over.input } });

  it('sends no narration request, and nothing that only exists to shape one', async () => {
    const { types } = await written();
    for (const type of ['narration', 'locationChange', 'director', 'character', 'storyboard', 'thinking']) {
      expect(types, type).not.toContain(type);
    }
  });

  it('still sends every post-narration request an opening turn sends', async () => {
    // Diarists come from the narration parse in the view; this file's fake derives them from the director's
    // cast, which a written page never asks for. Both runs name them outright so the two are comparable.
    const subjects = { diary: [{ name: 'Maela' }, { name: 'Bram' }] };
    const asked = (await run({ subjects, input: { isGameStarted: false, action: 'START GAME' } })).types;
    const { types } = await written({ subjects });
    const upToNarration = ['locationChange', 'director', 'character', 'storyboard', 'narration'];
    const after = asked.filter((t) => !upToNarration.includes(t));
    // The fixture must really send these on a model-written opening, or the comparison proves nothing.
    for (const type of ['narratedMove', 'choices', 'statUpdates', 'summary', 'openingTime', 'diary', 'discoverEntity']) {
      expect(after, type).toContain(type);
    }
    expect([...types].sort()).toEqual([...after].sort());
  });

  it('feeds the authored text to the post-narration requests, exactly as written', async () => {
    const finished = ok((await written()).result);
    expect(finished.material.narration).toBe(WRITTEN);
    expect(outcome(finished, 'choices').request.messages[0].content).toContain(WRITTEN);
    expect(outcome(finished, 'openingTime').request.messages[0].content).toContain(WRITTEN);
  });

  it('tells the caller the narration is in, before the post-narration stage is built', async () => {
    const order: string[] = [];
    const fake = makeFake();
    await runTurn({
      plan: planTurn(testInput({ isGameStarted: false, action: 'START GAME', writtenNarration: WRITTEN })),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
      advance: (event, mat) => {
        if (event.at === 'written') order.push(`written:${event.narration === WRITTEN && mat.narration === WRITTEN}`);
        if (event.at === 'stage') order.push(event.stage);
      },
    });
    expect(order).toEqual(['preNarration', 'planning', 'narration', 'written:true', 'narratedMove', 'postNarration']);
  });

  it('never calls the adapter in the page\'s slot, so nothing can stream it', async () => {
    const order: string[] = [];
    const fake = makeFake({ onDispatch: (type) => order.push(`send:${type}`) });
    await runTurn({
      plan: planTurn(testInput({ isGameStarted: false, action: 'START GAME', writtenNarration: WRITTEN })),
      material: material(),
      request: fake.adapter,
      signal: new AbortController().signal,
      advance: (event) => {
        if (event.at === 'stage') order.push(event.stage);
        if (event.at === 'written') order.push('written');
      },
    });
    const slot = order.slice(order.indexOf('narration'), order.indexOf('written') + 1);
    expect(slot).toEqual(['narration', 'written']);
  });

  it('lands through the normal Turn Commit with the authored text as page one', async () => {
    const plan = planTurn(testInput({ isGameStarted: false, action: 'START GAME', writtenNarration: WRITTEN }));
    const result = await runTurn({
      plan,
      material: material(),
      request: makeFake().adapter,
      signal: new AbortController().signal,
      advance: advanceLikeTheView(),
    });
    const commit = computeTurnCommit({
      result,
      plan,
      context: { participants: [], cast: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 0 },
    });
    expect(commit?.turn.narration).toBe(WRITTEN);
    expect(commit?.isOpeningTurn).toBe(true);
    expect(commit?.turn.choices).toEqual(['Wave at Maela', 'Walk on']);
    expect(commit?.openingHour).not.toBeNull();
  });

  it('counts blank text as no written page, so the model writes it', async () => {
    const { types } = await written({ input: { writtenNarration: '  \n' } });
    expect(types).toContain('narration');
  });
});

describe('image attachments', () => {
  const IMAGES: ImageAttachment[] = [
    { id: 'first', mime: 'image/webp', dataUrl: 'data:image/webp;base64,Rmlyc3Q=' },
    { id: 'second', mime: 'image/webp', dataUrl: 'data:image/webp;base64,U2Vjb25k' },
  ];
  const attached = (over: RunOptions = {}) =>
    run({ ...over, input: { attachments: IMAGES, ...over.input }, settings: { imageAttachments: true, ...over.settings } });
  const hasParts = (request: { messages: RequestMessage[] }) =>
    request.messages.some((message) => typeof message.content !== 'string');

  it('ends the narration request with the action text, then each image in attach order', async () => {
    // The same turn with no images is the control: its last user message is the text the part must carry.
    const plain = outcome(ok((await run({ settings: { imageAttachments: true } })).result), 'narration').request;
    const narration = outcome(ok((await attached()).result), 'narration').request;
    expect(narration.messages.at(-1)).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: plain.messages.at(-1)?.content },
        { type: 'image_url', image_url: { url: IMAGES[0].dataUrl } },
        { type: 'image_url', image_url: { url: IMAGES[1].dataUrl } },
      ],
    });
  });

  it('leaves the earlier history messages as the same strings', async () => {
    // A real history holds earlier actions, which are user messages too.
    const history: Partial<TurnMaterial> = {
      trimmedHistory: [
        { role: 'user', content: 'I step off the ferry.' },
        { role: 'assistant', content: 'Previously…' },
      ],
    };
    const plain = outcome(ok((await run({ material: history })).result), 'narration').request;
    const narration = outcome(ok((await attached({ material: history })).result), 'narration').request;
    expect(narration.messages.length).toBe(3);
    expect(narration.messages.slice(0, -1)).toEqual(plain.messages.slice(0, -1));
    for (const message of narration.messages.slice(0, -1)) expect(typeof message.content).toBe('string');
  });

  it('keeps the images on a narration rebuilt for the Formamorph AI window', async () => {
    const material: Partial<TurnMaterial> = {
      trimmedHistory: [{ role: 'user', content: 'I step off the ferry.' }, { role: 'assistant', content: 'Previously…' }],
      refitHistory: () => ({ trimmedHistory: [], historyRuns: [] }),
    };
    const narration = outcome(ok((await attached({ material })).result), 'narration').request;
    const rebuilt = narration.fit?.({ estimate: 2, window: 1, ratio: 4, largerTier: false });
    expect(rebuilt?.messages).toEqual([narration.messages.at(-1)]);
    expect(hasParts(rebuilt!)).toBe(true);
  });

  it('sends the images to no pass but the narration by default', async () => {
    const finished = ok((await attached()).result);
    const others = finished.passes.filter((p) => p.id !== 'narration');
    expect(others.length).toBeGreaterThan(5);
    for (const pass of others) expect(hasParts(pass.request), pass.id).toBe(false);
  });

  it('sends the images to a pass whose flag is on, and to none whose flag is off', async () => {
    const finished = ok((await attached({ settings: { promptAttachments: { director: true, statUpdates: true, narration: false } } })).result);
    const withParts = finished.passes.filter((p) => hasParts(p.request)).map((p) => p.id);
    expect(withParts.sort()).toEqual(['director', 'statUpdates']);
  });

  it('puts the images after the final user text on a non-narration pass', async () => {
    const plain = outcome(ok((await run({ settings: { imageAttachments: true } })).result), 'director').request;
    const director = outcome(ok((await attached({ settings: { promptAttachments: { director: true } } })).result), 'director').request;
    expect(director.messages.at(-1)).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: plain.messages.at(-1)?.content },
        { type: 'image_url', image_url: { url: IMAGES[0].dataUrl } },
        { type: 'image_url', image_url: { url: IMAGES[1].dataUrl } },
      ],
    });
  });

  it('sends the images on every request of a fan-out pass', async () => {
    const cast = [{ name: 'Maela' }, { name: 'Bram' }];
    const finished = ok((await attached({
      subjects: { character: cast },
      settings: { promptAttachments: { character: true, narration: false } },
    })).result);
    const characters = finished.passes.filter((p) => p.id === 'character');
    expect(characters.length).toBe(2);
    for (const pass of characters) expect(hasParts(pass.request)).toBe(true);
    expect(finished.passes.filter((p) => hasParts(p.request)).map((p) => p.id).sort()).toEqual(['character', 'character']);
  });

  it('keeps the flags from sending anything while the setting is off', async () => {
    const finished = ok((await attached({ settings: { imageAttachments: false, promptAttachments: { director: true } } })).result);
    for (const pass of finished.passes) expect(hasParts(pass.request), pass.id).toBe(false);
  });

  it('sends no image anywhere with the setting off', async () => {
    const finished = ok((await attached({ settings: { imageAttachments: false } })).result);
    for (const pass of finished.passes) expect(hasParts(pass.request), pass.id).toBe(false);
  });

  it('sends no image on the opening turn', async () => {
    const finished = ok((await attached({ input: { isGameStarted: false, action: 'START GAME' } })).result);
    for (const pass of finished.passes) expect(hasParts(pass.request), pass.id).toBe(false);
  });

  it('keeps the narration text-only when the turn has no images', async () => {
    const finished = ok((await run({ settings: { imageAttachments: true } })).result);
    expect(hasParts(outcome(finished, 'narration').request)).toBe(false);
  });
});

describe('the narrated move', () => {
  const NONE = { locationChange: 'NONE', narratedMove: 'The Long Pier' };
  const afterNarration = (types: string[]) => types.slice(types.indexOf('narration') + 1, types.indexOf('narration') + 4);

  it('follows the narration in Auto mode when the router found no move, before the passes after it', async () => {
    const { result, types } = await run({ answers: NONE });
    const finished = ok(result);
    expect(afterNarration(types)).toEqual(['moveCheck', 'narratedMove', 'choices']);
    const move = outcome(finished, 'narratedMove');
    expect(move.request.messages[0].content).toBe(`Carried: I read the notices. | ${ANSWERS.narration}`);
    expect(move.parsed).toBe('The Long Pier');
  });

  it.each(['No', 'no.', '**No**', 'No, they stay at the desk.'])('asks for no place when the check says no (%s)', async (moveCheck) => {
    const { result, types } = await run({ answers: { ...NONE, moveCheck } });
    const finished = ok(result);
    expect(types).toContain('moveCheck');
    expect(types).not.toContain('narratedMove');
    expect(outcome(finished, 'narratedMove').parsed).toBeNull();
    expect(finished.material.moved).toBeFalsy();
  });

  it.each(['yes', '', 'Not sure', 'Now in the loft'])('asks for the place on any reply but a no (%j)', async (moveCheck) => {
    const { result } = await run({ answers: { ...NONE, moveCheck } });
    expect(outcome(ok(result), 'narratedMove').parsed).toBe('The Long Pier');
  });

  it('asks for the place at once when the check prompt is blank', async () => {
    const { result, types } = await run({ answers: { ...NONE, moveCheck: 'No' }, input: { prompts: { ...TEST_PROMPTS, moveCheck: '' } } });
    expect(outcome(ok(result), 'narratedMove').parsed).not.toBeNull();
    expect(types).not.toContain('moveCheck');
  });

  it('asks for no place once the player stops the turn at the check', async () => {
    const controller = new AbortController();
    const { result, types } = await run({
      answers: NONE, signal: controller.signal, onDispatch: (type) => { if (type === 'moveCheck') controller.abort(); },
    });
    expect(result.status).toBe('aborted');
    expect(types).not.toContain('narratedMove');
  });

  it('leaves the turn going when the check itself fails, and moves nobody', async () => {
    const { result, types } = await run({ answers: { ...NONE, moveCheck: () => { throw new Error('down'); } } });
    expect(outcome(ok(result), 'narratedMove').parsed).toBeNull();
    expect(types).toContain('choices');
  });

  it('runs alone before the passes after it when dispatching serially too', async () => {
    const { result, types } = await run({ answers: NONE, settings: { concurrentTurnRequests: false } });
    ok(result);
    expect(afterNarration(types)).toEqual(['moveCheck', 'narratedMove', 'choices']);
  });

  it('never runs after the router moved the player: one move per turn', async () => {
    const { result, types } = await run();
    ok(result);
    expect(types).toContain('locationChange');
    expect(types).not.toContain('narratedMove');
  });

  it('never runs with Location Changes off', async () => {
    const { result, types } = await run({ answers: NONE, settings: { locationChangeEnabled: false } });
    ok(result);
    expect(types).not.toContain('narratedMove');
  });

  it("follows the opening narration, with no action of the player's", async () => {
    const { result, types } = await run({ answers: NONE, input: { isGameStarted: false } });
    const finished = ok(result);
    expect(types).not.toContain('locationChange');
    expect(types.indexOf('moveCheck')).toBeGreaterThan(types.indexOf('narration'));
    expect(outcome(finished, 'narratedMove').request.messages[0].content).toBe(`Carried:  | ${ANSWERS.narration}`);
  });

  it('leaves the player at the authored start when the opening takes them nowhere', async () => {
    const { result, types } = await run({ answers: { ...NONE, moveCheck: 'No' }, input: { isGameStarted: false } });
    expect(outcome(ok(result), 'narratedMove').parsed).toBeNull();
    expect(types).not.toContain('narratedMove');
  });

  it('names no place when the story went Elsewhere, even past a listed one', async () => {
    const { result } = await run({ answers: { ...NONE, narratedMove: 'Elsewhere, beyond The Long Pier' } });
    expect(outcome(ok(result), 'narratedMove').parsed).toBeNull();
  });

  it('leaves the turn going when the place question fails', async () => {
    const { result, types } = await run({ answers: { ...NONE, narratedMove: () => { throw new Error('down'); } } });
    ok(result);
    expect(types).toContain('choices');
  });
});

describe('the Suggest mode offer', () => {
  it('reads the narration, and offers the move without taking it', async () => {
    const fake = makeFake({ answers: { narratedMove: 'The Long Pier' } });
    const plan = planTurn(testInput({}, { locationAutoApply: false }));
    const result = await runTurn({ plan, material: material(), request: fake.adapter, signal: new AbortController().signal, advance: advanceLikeTheView() });
    const finished = ok(result);
    expect(fake.seen.map((s) => s.type)).not.toContain('locationChange');
    expect(outcome(finished, 'locationSuggest').request.messages[0].content).toBe(`Carried: I read the notices. | ${ANSWERS.narration}`);
    const commit = computeTurnCommit({
      result,
      plan,
      context: {
        participants: [], cast: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 0,
        locationId: 'dock', currentLocationName: 'The Dock',
      },
    });
    expect(commit?.suggestedLocation).toBe('The Long Pier');
    expect(commit?.turn.locationId).toBe('dock');
  });

  it('offers no move when the check says no', async () => {
    const { result, types } = await run({ answers: { moveCheck: 'No', narratedMove: 'The Long Pier' }, settings: { locationAutoApply: false } });
    expect(outcome(ok(result), 'locationSuggest').parsed).toBeNull();
    expect(types).not.toContain('narratedMove');
  });

  it('offers no move when the story went Elsewhere', async () => {
    const fake = makeFake({ answers: { narratedMove: 'Elsewhere, beyond The Long Pier' } });
    const plan = planTurn(testInput({}, { locationAutoApply: false }));
    const result = await runTurn({ plan, material: material(), request: fake.adapter, signal: new AbortController().signal, advance: advanceLikeTheView() });
    ok(result);
    const commit = computeTurnCommit({
      result,
      plan,
      context: {
        participants: [], cast: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 0,
        locationId: 'dock', currentLocationName: 'The Dock',
      },
    });
    expect(commit?.suggestedLocation).toBeNull();
    expect(commit?.turn.locationId).toBe('dock');
  });
});
