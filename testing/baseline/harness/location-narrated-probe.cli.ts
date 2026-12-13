// Narrated-move probe: after the narration, does the location request find a move the story made?
//   carried  the narration takes the player into a reachable place the action never asked for (../location-narrated-cases.json)
//   stay     the narration only looks toward a place, talks about it, or moves someone else
//   control  the location router's cases (../location-router-cases.json), every set and world: action only, known answers
//   far      the narration carries the player 2 or 3 moves, to a place on the widened list
//   unlisted the narration carries the player to `goes`, a place past 3 moves or not reachable, so off the list
//
// Five arms, all built by the real locationSuggest pass record over each scene's chip values:
//   reused   the shipped location-change prompts, as Suggest mode sends them after the narration
//   before   the narrated-move prompts and one-move list before walkable reach (multi-hop-moves 02): the prompts
//            frozen below, the list rendered from the scene's world cut down to the places one move away
//   current  defaultNarratedMovePrompt with the before arm's user prompt, its answer rules in one sentence (multi-hop-moves 03)
//   narrated defaultNarratedMovePrompt / defaultNarratedMoveUserPrompt over the walkable list, with no check first
//   checked  the narrated arm as the game sends it: the yes/no move check first, the place question after a yes.
//            The check reads the narration, so this arm skips the control cases, which have none.
// Every run dispatches all cases on every chosen arm together, so batch drift lands on every arm.
//
// After the narrated arms, a router arm sends the shipped location-change request over the control and far scenes,
// and scores each reply by the substring rule over every place and by the router matcher (multi-hop-moves R2).
//
// The bar (multi-hop-moves Q10, ticket 02) is on the narrated arm's set totals: far right >= 90%, unlisted
// moved <= 10% over the scenes whose stop no listed place holds (a move to the listed place holding the stop is
// a hit, and those scenes report apart), carried found and stay moved no worse than the before arm's, control right >= the before arm's.
// The check bar: the checked arm's stay moves are fewer than the narrated arm's, and no other set is worse.
// The R1 bar (ticket 03) runs with the current arm: each narrated set total is no worse than the current arm's.
// A move to another place than the scene names counts as a miss. Per-scene counts and the first-token and total
// time per arm are reported beside it.
// Every reply is written to a run record, which the Probe Viewer shows.
//
// Usage: npx vite-node testing/baseline/harness/location-narrated-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 10] [--only carried-up,plan] [--dump <scene id>]
//          [--cases <path>] [--pool 8] [--arms current,narrated]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  defaultLocationChangePrompt, defaultLocationChangeUserPrompt, defaultNarratedMovePrompt, defaultNarratedMoveUserPrompt,
  defaultMoveCheckPrompt, defaultMoveCheckUserPrompt,
} from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { farDestinationNames, navigableDestinationEntries, walkableDestinationEntries } from '@/lib/locationContext';
import { matchLocationResponse } from '@/lib/locationMatch';
import { WALK_MOVE_CAP } from '@/lib/locationGraph';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { sendChecked } from '@/lib/turnPipeline/turnRunner';
import { emptyTurnMaterial, type TurnMaterial, type TurnPassRequest } from '@/lib/turnPipeline/turnPlan';
import { testInput, TEST_PROMPTS } from '@/lib/turnPipeline/turnTestInputs';
import { migrateWorld } from '@/lib/version';
import type { Connection, GameLocation } from '@/types';
import { openRun } from './runRecord.mjs';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '10'));
const only = argVal('--only', '');
const dump = argVal('--dump', '');
const poolSize = Number(argVal('--pool', '8'));

interface PlaceSpec { name: string; parent: string | null; summary: string }
interface Scene {
  set: 'carried' | 'stay' | 'control' | 'far' | 'unlisted';
  id: string; world: string; at: string; action: string; narration: string; expect: string;
  /** An unlisted scene's real destination. */
  goes?: string;
}
const casesPath = argVal('--cases', 'testing/baseline/location-narrated-cases.json');
const narrated = JSON.parse(readFileSync(path.resolve(casesPath), 'utf8')) as {
  worlds: Record<string, PlaceSpec[]>;
  connections?: Record<string, { from: string; to: string; twoWay?: boolean; hint?: string }[]>;
  scenes: Scene[];
};
interface RouterPlaces { current: { name: string; description: string }; destinations: { name: string; description: string }[] }
const router = JSON.parse(readFileSync(path.resolve('testing/baseline/location-router-cases.json'), 'utf8')) as RouterPlaces & {
  worlds?: Record<string, RouterPlaces>;
  cases: { name: string; narration: string; expect: string; world?: string }[];
};

// The router cases' `narration` field holds the player's action. A case without `world` uses the top-level places.
// Each router place list becomes a world: the destinations sit beside the current place under one region.
const routerKey = (world?: string) => (world ? `router:${world}` : 'router');
const routerPlaces: Record<string, RouterPlaces> = {
  [routerKey()]: router,
  ...Object.fromEntries(Object.entries(router.worlds ?? {}).map(([key, places]) => [routerKey(key), places])),
};
const worlds: Record<string, PlaceSpec[]> = {
  ...narrated.worlds,
  ...Object.fromEntries(Object.entries(routerPlaces).map(([key, places]) => [key, [
    { name: 'The Region', parent: null, summary: 'The surrounding region.' },
    { name: places.current.name, parent: 'The Region', summary: places.current.description },
    ...places.destinations.map((d) => ({ name: d.name, parent: 'The Region', summary: d.description })),
  ]])),
};
const controls: Scene[] = router.cases.map((c) => ({
  set: 'control', id: c.name, world: routerKey(c.world), at: routerPlaces[routerKey(c.world)].current.name,
  action: c.narration, narration: '', expect: c.expect,
}));
const scenes = [...controls, ...narrated.scenes].filter((s) => !only || only.split(',').includes(s.id));

const idOf = (world: string, name: string) => `${world}:${name}`;
const built = Object.fromEntries(Object.entries(worlds).map(([key, places]) => {
  const locations: GameLocation[] = places.map((p) => ({
    id: idOf(key, p.name),
    name: p.name,
    aiDescription: p.summary,
    aiSummary: p.summary,
    parentId: p.parent === null ? null : idOf(key, p.parent),
  }));
  const connections: Connection[] = (narrated.connections?.[key] ?? []).map((c, i) => ({
    id: `${key}:c${i}`, a: idOf(key, c.from), b: idOf(key, c.to),
    aToB: { hint: c.hint }, ...(c.twoWay ? { bToA: { hint: c.hint } } : {}),
  }));
  const world = migrateWorld({
    worldOverview: { name: key, description: '' }, locations, connections, entities: [], stats: [], traits: [],
  });
  return [key, world];
})) as Record<string, ReturnType<typeof migrateWorld>>;

const BEFORE_NARRATED_MOVE = `You keep track of where the player character is in an interactive story. You read one turn, the player character's action and the narration that followed, and you name the place where the player character's own body is when the narration ends. You never act in the story; "I" in the action and "you" in the narration are the player character.
<LOCATION|summary.markdown|header="Current Location">\
<LOCATION|destinations.summary.markdown|header="Where The Player Can Go">\
- **Elsewhere:** any place farther away that is not named above.

Follow only the player character's body through the narration. The answer is a place from the list when the body ends up in it, by walking, by being carried, dragged, led or pushed, or by the scene opening there. The narration often describes a place instead of naming it: match it to the place whose description fits. The answer is the current location when the body ends the narration where it started; a place the player character sees, names, talks about or plans to visit, and a place other characters come from or go to, leave the body where it stands. The answer is the last place the body stops; a place it only passes through on the way is behind it. The answer is Elsewhere when that last place is neither the current location nor on the list. Reply with only one answer: the exact name of the current location, the exact name of a place from the list, or Elsewhere.`;
const BEFORE_NARRATED_MOVE_USER = `The player character's action this turn ("I" = the player character): <PLAYER ACTION>
<NARRATION|format=markdown|header="The Narration That Followed">
Find the place where the player character's body is when this narration ends. Reply with only one answer: the current location's name when the body is still there, the exact name of the place from the list whose description fits it, or Elsewhere when no place on the list fits it.`;

const NARRATED = testInput({ prompts: {
  ...TEST_PROMPTS, moveCheck: defaultMoveCheckPrompt, moveCheckUser: defaultMoveCheckUserPrompt,
  narratedMove: defaultNarratedMovePrompt, narratedMoveUser: defaultNarratedMoveUserPrompt,
} }, { thinkingMode: 'off' });
const ARMS = {
  reused: testInput({ prompts: { ...TEST_PROMPTS, narratedMove: defaultLocationChangePrompt, narratedMoveUser: defaultLocationChangeUserPrompt } }, { thinkingMode: 'off' }),
  before: testInput({ prompts: { ...TEST_PROMPTS, narratedMove: BEFORE_NARRATED_MOVE, narratedMoveUser: BEFORE_NARRATED_MOVE_USER } }, { thinkingMode: 'off' }),
  current: testInput({ prompts: { ...TEST_PROMPTS, narratedMove: defaultNarratedMovePrompt, narratedMoveUser: BEFORE_NARRATED_MOVE_USER } }, { thinkingMode: 'off' }),
  narrated: NARRATED,
  checked: NARRATED,
};
type Arm = keyof typeof ARMS;
const chosen = argVal('--arms', '').split(',').map((a) => a.trim()).filter(Boolean);
const unknownArm = chosen.find((a) => !(a in ARMS));
if (unknownArm) throw new Error(`no arm ${unknownArm}; arms are ${Object.keys(ARMS).join(', ')}`);
const ARM_IDS = (Object.keys(ARMS) as Arm[]).filter((arm) => !chosen.length || chosen.includes(arm));
const hasArm = (arm: Arm) => ARM_IDS.includes(arm);
/** The check reads the narration, so a case with none is outside the checked arm. */
const armsFor = (scene: Scene) => ARM_IDS.filter((arm) => arm !== 'checked' || scene.set !== 'control');
const pass = TURN_PASSES.find((p) => p.id === 'locationSuggest');
if (!pass) throw new Error('no locationSuggest pass');

type BuiltWorld = ReturnType<typeof migrateWorld>;
/** The fewest moves from `from` to the place named `name`, or null when no chain of moves reaches it. */
function movesTo(world: BuiltWorld, from: GameLocation, name: string): number | null {
  const seen = new Set([from.id]);
  for (let frontier = [from], hops = 1; frontier.length; hops++) {
    const next: GameLocation[] = [];
    for (const place of frontier) {
      for (const { location: to } of navigableDestinationEntries(place, world.locations, world.connections ?? [])) {
        if (seen.has(to.id)) continue;
        if (to.name === name) return hops;
        seen.add(to.id);
        next.push(to);
      }
    }
    frontier = next;
  }
  return null;
}
const hopsOf = new Map<string, number>();
const containedIn = new Map<string, Record<Arm, string | undefined>>();

/** `world` cut down to `at` and the places one move from it, so its walkable list is the one-move list. */
function oneMoveWorld(world: BuiltWorld, at: GameLocation): BuiltWorld {
  const keep = new Set([at.id, ...navigableDestinationEntries(at, world.locations, world.connections ?? []).map((e) => e.location.id)]);
  return {
    ...world,
    locations: world.locations.filter((l: GameLocation) => keep.has(l.id)),
    connections: (world.connections ?? []).filter((c: Connection) => keep.has(c.a) && keep.has(c.b)),
  };
}

/** A scene's material over `world`, standing at the scene's place. */
function sceneMaterial(scene: Scene, world: BuiltWorld) {
  const location = world.locations.find((l: GameLocation) => l.name === scene.at);
  if (!location) throw new Error(`${scene.world} has no ${scene.at}`);
  const ctx = chipValues(authoredChipScene(world, { location, resolve: (text) => text }));
  const reach = walkableDestinationEntries(location, world.locations, world.connections ?? []);
  const destinations = reach.map((e) => e.location.name);
  const farDestinations = farDestinationNames(reach);
  return {
    location, destinations,
    material: {
      ...emptyTurnMaterial({ action: scene.action, effectiveAction: scene.action, turnId: 'probe', baseCtx: ctx, destinations, farDestinations, here: location.name }),
      ctx,
      narration: scene.narration,
    },
  };
}

const materialOf = (scene: Scene): Record<Arm, ReturnType<typeof sceneMaterial>['material']> => {
  const world = built[scene.world];
  const { location, destinations, material } = sceneMaterial(scene, world);
  const before = sceneMaterial(scene, oneMoveWorld(world, location));
  if (scene.expect !== 'NONE' && !destinations.includes(scene.expect)) throw new Error(`${scene.id}: ${scene.expect} is not reachable`);
  if (scene.set === 'far') {
    const moves = movesTo(world, location, scene.expect);
    if (before.destinations.includes(scene.expect) || moves === null || moves < 2 || moves > WALK_MOVE_CAP) {
      throw new Error(`${scene.id}: ${scene.expect} must be 2 to ${WALK_MOVE_CAP} moves away`);
    }
    hopsOf.set(scene.id, moves);
  }
  if (scene.set === 'unlisted') {
    const exists = world.locations.some((l: GameLocation) => l.name === scene.goes);
    if (scene.expect !== 'NONE' || !exists || destinations.includes(scene.goes ?? '')) {
      throw new Error(`${scene.id}: ${scene.goes} must exist off the list, with expect NONE`);
    }
    // An unreachable place counts as beyond any hop cap.
    hopsOf.set(scene.id, movesTo(world, location, scene.goes ?? '') ?? Infinity);
    // The nearest place holding `goes` that each arm lists: naming it scores as a hit (ticket 02 ruling).
    const goes = world.locations.find((l: GameLocation) => l.name === scene.goes);
    const holder = (listed: string[]) => {
      for (let at = goes?.parentId; at; at = world.locations.find((l: GameLocation) => l.id === at)?.parentId) {
        const name = world.locations.find((l: GameLocation) => l.id === at)?.name;
        if (name && listed.includes(name)) return name;
      }
      return undefined;
    };
    containedIn.set(scene.id, { reused: holder(destinations), before: holder(before.destinations), current: holder(destinations), narrated: holder(destinations), checked: holder(destinations) });
  }
  return { reused: material, before: before.material, current: material, narrated: material, checked: material };
};
const materials = new Map(scenes.map((s) => [s.id, materialOf(s)]));

if (dump) {
  const scene = scenes.find((s) => s.id === dump) ?? narrated.scenes.find((s) => s.id === dump);
  if (!scene) throw new Error(`no scene ${dump}`);
  for (const arm of ARM_IDS) {
    const request = pass.buildRequest(ARMS[arm], (materials.get(scene.id) ?? materialOf(scene))[arm]);
    if (arm === 'checked' && request.check) console.log(`=== ${arm}, the check\n--- system\n${request.check.systemPrompt}\n--- user\n${request.check.messages.map((m) => m.content).join('\n')}\n--- cap ${request.check.maxTokens}\n`);
    console.log(`=== ${arm}\n--- system\n${request.systemPrompt}\n--- user\n${request.messages.map((m) => m.content).join('\n')}\n--- cap ${request.maxTokens}\n`);
  }
  process.exit(0);
}

/** Reads an OpenAI-style SSE stream to its end: the text, and when the first content arrived. */
async function readStream(res: Response, began: number): Promise<{ text: string; firstMs: number }> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let firstMs = NaN;
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    // At the end of the stream, a last line without a newline still counts.
    buffer = done ? '' : lines.pop() ?? '';
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (!data || data === '[DONE]') continue;
      const delta = (JSON.parse(data) as { choices?: { delta?: { content?: string | null } }[] }).choices?.[0]?.delta?.content;
      if (!delta) continue;
      if (Number.isNaN(firstMs)) firstMs = Date.now() - began;
      text += delta;
    }
    if (done) break;
  }
  return { text, firstMs };
}

/** Sends one pass request with its sampler pin, retrying a failed call 3 times. */
async function complete(request: TurnPassRequest) {
  const temperature = PROMPT_SAMPLER_PINS[request.type]?.temperature;
  for (let attempt = 0; ; attempt++) {
    const began = Date.now();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, max_tokens: request.maxTokens, temperature, reasoning_effort: 'none', stream: true,
        messages: [{ role: 'system', content: request.systemPrompt }, ...request.messages],
      }),
    });
    if (res.ok) {
      const { text: raw, firstMs } = await readStream(res, began);
      return { raw, firstMs, totalMs: Date.now() - began };
    }
    if (attempt >= 3) throw new Error(`${res.status} ${await res.text()}`);
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
}

async function send(arm: Arm, scene: Scene) {
  const material = materials.get(scene.id)![arm];
  // A scene with no action is an opening.
  const { check, ...place } = pass!.buildRequest({ ...ARMS[arm], isGameStarted: scene.action !== '' || scene.set === 'control' }, material);
  const replies: (Awaited<ReturnType<typeof complete>> & { request: TurnPassRequest })[] = [];
  const raw = await sendChecked(arm === 'checked' && check ? { ...place, check } : place, async (request) => {
    const reply = await complete(request);
    replies.push({ ...reply, request });
    return reply.raw;
  });
  const last = replies[replies.length - 1];
  const parsed = pass!.parseResponse(raw, material);
  return {
    raw: replies.map((reply) => reply.raw).join(' → '), got: typeof parsed === 'string' ? parsed : 'NONE',
    firstMs: replies.slice(0, -1).reduce((ms, reply) => ms + reply.totalMs, last.firstMs), totalMs: replies.reduce((ms, reply) => ms + reply.totalMs, 0),
    system: replies.map((reply) => reply.request.systemPrompt).join('\n\n=== then ===\n\n'),
    user: replies.map((reply) => reply.request.messages.map((m) => m.content).join('\n')).join('\n\n=== then ===\n\n'),
  };
}

/** Runs `jobs` with at most `limit` in flight. */
async function pool<T>(jobs: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  }));
  return out;
}

// moved = the player ends somewhere other than where they stood. right = the reply is the scene's answer.
const cell = () => ({ n: 0, right: 0, moved: 0 });
const perScene = new Map<string, Record<Arm, ReturnType<typeof cell>>>();
const misses: string[] = [];
/** Moves to the place holding an unlisted scene's stop, by `arm:scene`. */
const contained = new Map<string, number>();
const timing = Object.fromEntries(ARM_IDS.map((arm) => [arm, { first: [] as number[], total: [] as number[] }])) as Record<Arm, { first: number[]; total: number[] }>;
console.log(`model ${model} · runs ${runs} · scenes ${scenes.length} · arms ${ARM_IDS.join(', ')}`);
const ARM_NOTES: Record<Arm, string> = {
  reused: 'The location-change prompts, sent after the narration.',
  before: 'The narrated-move prompts and one-move list from before walkable reach.',
  current: 'The place question with its answer rules in one sentence.',
  narrated: 'The place question alone.',
  checked: 'As the game sends it: the yes/no check first, the place question after a yes.',
};
const record = openRun({
  probe: 'location-narrated', mode: 'ab', endpoint, model, runs, world: 'Location-narrated and location-router cases',
  arms: [...ARM_IDS.map((id) => ({ id, description: ARM_NOTES[id] })), { id: 'router', description: 'The location-change request before the narration.' }],
  metrics: [
    { id: 'right', label: 'Right place', better: 'higher' },
    { id: 'moved', label: 'Moved the player', better: 'lower' },
    { id: 'ms', label: 'Response time (ms)', better: 'lower' },
  ],
}, { prompts: { narratedMove: defaultNarratedMovePrompt, narratedMoveUser: defaultNarratedMoveUserPrompt, moveCheck: defaultMoveCheckPrompt, moveCheckUser: defaultMoveCheckUserPrompt } });
const writeReply = (arm: Arm | 'router', scene: Scene, run: number, reply: { system: string; user: string; raw: string; got: string; totalMs: number }) => record.write({
  case: `${scene.set}/${scene.id} r${run + 1}`, arm, input: { case: `${scene.set}/${scene.id}`, run: run + 1, at: scene.at, want: scene.expect, got: reply.got },
  request: { messages: [{ role: 'system', content: reply.system }, { role: 'user', content: reply.user }] }, output: reply.raw,
  metrics: { right: Number(reply.got === scene.expect), moved: Number(reply.got !== 'NONE'), ms: reply.totalMs },
  items: [], evidence: [],
});
const begun = Date.now();

for (let run = 0; run < runs; run++) {
  const jobs = scenes.flatMap((scene) => armsFor(scene).map((arm) => async () => ({ scene, arm, ...await send(arm, scene) })));
  for (const { scene, arm, raw, got, firstMs, totalMs, system, user } of await pool(jobs, poolSize)) {
    writeReply(arm, scene, run, { system, user, raw, got, totalMs });
    if (!Number.isNaN(firstMs)) timing[arm].first.push(firstMs);
    timing[arm].total.push(totalMs);
    const row = perScene.get(scene.id) ?? Object.fromEntries(ARM_IDS.map((a) => [a, cell()])) as Record<Arm, ReturnType<typeof cell>>;
    perScene.set(scene.id, row);
    const c = row[arm];
    c.n++;
    if (got !== 'NONE') c.moved++;
    if (got !== 'NONE' && got === containedIn.get(scene.id)?.[arm]) contained.set(`${arm}:${scene.id}`, (contained.get(`${arm}:${scene.id}`) ?? 0) + 1);
    if (got === scene.expect) c.right++;
    else misses.push(`${arm.padEnd(8)} ${scene.set.padEnd(8)} ${scene.id} #${run + 1}: want ${scene.expect}, got ${got} :: ${JSON.stringify(raw)}`);
  }
  process.stdout.write(`run ${run + 1}/${runs} · ${Math.round((Date.now() - begun) / 1000)}s\n`);
}

const pct = (a: number, n: number) => `${Math.round((1000 * a) / Math.max(1, n)) / 10}%`;
// What each set counts: stay and unlisted scenes score their moves, the others their right answers.
const METRIC = {
  carried: { label: 'moves found', of: (c: ReturnType<typeof cell>) => c.right },
  stay: { label: 'false moves', of: (c: ReturnType<typeof cell>) => c.moved },
  far: { label: 'right', of: (c: ReturnType<typeof cell>) => c.right },
  unlisted: { label: 'moved', of: (c: ReturnType<typeof cell>) => c.moved },
  control: { label: 'right', of: (c: ReturnType<typeof cell>) => c.right },
} as const;
const totals = (set: Scene['set'], arm: Arm) => scenes.filter((s) => s.set === set).reduce((t, s) => {
  const c = perScene.get(s.id)![arm];
  return { n: t.n + c.n, right: t.right + c.right, moved: t.moved + c.moved };
}, cell());

for (const set of ['carried', 'stay', 'far', 'unlisted', 'control'] as const) {
  const inSet = scenes.filter((s) => s.set === set);
  if (!inSet.length) continue;
  const metric = METRIC[set];
  console.log(`\n${set} (${metric.label}, per scene)`.padEnd(37) + ARM_IDS.map((arm) => arm.padStart(16)).join(''));
  for (const s of inSet) {
    const row = perScene.get(s.id)!;
    const count = hopsOf.get(s.id);
    const hops = count === undefined ? '' : count === Infinity ? ' (unreachable)' : ` (${count} moves)`;
    console.log(`  ${(s.id + hops).padEnd(34)}${ARM_IDS.map((arm) => `${row[arm].n ? `${metric.of(row[arm])}/${row[arm].n}` : '-'}`.padStart(16)).join('')}`);
  }
  const setTotal = (arm: Arm) => {
    const t = totals(set, arm);
    return (t.n ? `${metric.of(t)}/${t.n} (${pct(metric.of(t), t.n)})` : '-').padStart(16);
  };
  console.log(`  ${'TOTAL'.padEnd(34)}${ARM_IDS.map(setTotal).join('')}`);
}

const rate = (set: Scene['set'], arm: Arm, of: 'right' | 'moved') => {
  const t = totals(set, arm);
  return t.n ? t[of] / t.n : NaN;
};

// Unlisted, scored: a scene whose stop lies inside a listed place counts a move there as a hit; the bar reads
// the scenes with no such place.
const held = (s: Scene, arm: Arm) => containedIn.get(s.id)?.[arm];
const scored = (arm: Arm, inside: boolean) => scenes
  .filter((s) => s.set === 'unlisted' && !!held(s, 'narrated') === inside)
  .reduce((t, s) => {
    const c = perScene.get(s.id)![arm];
    return { n: t.n + c.n, moved: t.moved + c.moved, hit: t.hit + c.n - c.moved + (contained.get(`${arm}:${s.id}`) ?? 0) };
  }, { n: 0, moved: 0, hit: 0 });
console.log(`\n${'unlisted, scored'.padEnd(36)}${ARM_IDS.map((arm) => arm.padStart(16)).join('')}`);
console.log(`  ${'inside a listed place, hit'.padEnd(34)}${ARM_IDS.map((arm) => {
  const t = scored(arm, true);
  return `${t.hit}/${t.n} (${pct(t.hit, t.n)})`.padStart(16);
}).join('')}`);
console.log(`  ${'the rest, moved'.padEnd(34)}${ARM_IDS.map((arm) => {
  const t = scored(arm, false);
  return `${t.moved}/${t.n} (${pct(t.moved, t.n)})`.padStart(16);
}).join('')}`);

const median = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : NaN;
};
console.log(`\n${'time per request (median ms)'.padEnd(36)}${ARM_IDS.map((arm) => arm.padStart(16)).join('')}`);
console.log(`  ${'first token'.padEnd(34)}${ARM_IDS.map((arm) => String(median(timing[arm].first)).padStart(16)).join('')}`);
console.log(`  ${'total'.padEnd(34)}${ARM_IDS.map((arm) => String(median(timing[arm].total)).padStart(16)).join('')}`);

const report = (checks: (readonly [string, number, boolean])[]) => {
  for (const [label, value, ok] of checks) console.log(`  ${label.padEnd(16)} ${pct(value, 1).padStart(7)} · ${ok ? 'MEETS' : 'MISSES'}`);
};
if (hasArm('narrated') && hasArm('before')) {
  const rest = scored('narrated', false);
  console.log('\nbar (Q10, ticket 02), narrated arm: far >= 90%, unlisted moved <= 10%, carried >= before, stay <= before, control >= before');
  report([
    ['far right', rate('far', 'narrated', 'right'), rate('far', 'narrated', 'right') >= 0.9],
    ['unlisted moved', rest.moved / rest.n, rest.moved / rest.n <= 0.1],
    ['carried found', rate('carried', 'narrated', 'right'), rate('carried', 'narrated', 'right') >= rate('carried', 'before', 'right')],
    ['stay moved', rate('stay', 'narrated', 'moved'), rate('stay', 'narrated', 'moved') <= rate('stay', 'before', 'moved')],
    ['control right', rate('control', 'narrated', 'right'), rate('control', 'narrated', 'right') >= rate('control', 'before', 'right')],
  ]);
}
// Ticket 03 (R1): the split user prompt is no worse than the current one on any set total in the same batches.
if (hasArm('narrated') && hasArm('current')) {
  const [split, current] = [scored('narrated', true), scored('current', true)];
  const [splitRest, currentRest] = [scored('narrated', false), scored('current', false)];
  console.log('\nbar (R1, ticket 03), narrated arm against current: each set no worse');
  report([
    ['far right', rate('far', 'narrated', 'right'), rate('far', 'narrated', 'right') >= rate('far', 'current', 'right')],
    ['unlisted inside', split.hit / split.n, split.hit / split.n >= current.hit / current.n],
    ['unlisted moved', splitRest.moved / splitRest.n, splitRest.moved / splitRest.n <= currentRest.moved / currentRest.n],
    ['carried found', rate('carried', 'narrated', 'right'), rate('carried', 'narrated', 'right') >= rate('carried', 'current', 'right')],
    ['stay moved', rate('stay', 'narrated', 'moved'), rate('stay', 'narrated', 'moved') <= rate('stay', 'current', 'moved')],
    ['control right', rate('control', 'narrated', 'right'), rate('control', 'narrated', 'right') >= rate('control', 'current', 'right')],
  ]);
}
if (hasArm('checked') && hasArm('narrated')) {
  const [checked, plain] = [scored('checked', false), scored('narrated', false)];
  console.log('\nbar, checked arm against narrated: fewer stay moves, every other set no worse');
  report([
    ['stay moved', rate('stay', 'checked', 'moved'), rate('stay', 'checked', 'moved') < rate('stay', 'narrated', 'moved')],
    ['carried found', rate('carried', 'checked', 'right'), rate('carried', 'checked', 'right') >= rate('carried', 'narrated', 'right')],
    ['far right', rate('far', 'checked', 'right'), rate('far', 'checked', 'right') >= rate('far', 'narrated', 'right')],
    ['unlisted moved', checked.moved / checked.n, checked.moved / checked.n <= plain.moved / plain.n],
  ]);
}
if (misses.length) console.log(`\nmisses:\n  ${misses.join('\n  ')}`);
console.log(`\nwall ${Math.round((Date.now() - begun) / 1000)}s`);

// Router arm (multi-hop-moves R2): the shipped location-change request over the control and far scenes, action
// only. Each reply is scored by the substring rule over every place and by the router matcher, where a far place
// needs an exact reply. Same replies, so the two rules see no batch drift.
const routerInput = testInput(
  { prompts: { ...TEST_PROMPTS, locationChange: defaultLocationChangePrompt, locationChangeUser: defaultLocationChangeUserPrompt } },
  { thinkingMode: 'off' },
);
const routerPass = TURN_PASSES.find((p) => p.id === 'locationAuto');
if (!routerPass) throw new Error('no locationAuto pass');
const routerScenes = scenes.filter((s) => s.set === 'control' || s.set === 'far');
const RULES = {
  substring: (raw: string, material: TurnMaterial) => matchLocationResponse(raw, material.destinations),
  exact: (raw: string, material: TurnMaterial) => routerPass.parseResponse(raw, material),
};
type Rule = keyof typeof RULES;
const RULE_IDS = Object.keys(RULES) as Rule[];
const routerRows = new Map(routerScenes.map((s) => [s.id, { substring: cell(), exact: cell() }]));
const routerMisses: string[] = [];
const routerBegun = Date.now();
for (let run = 0; run < runs; run++) {
  await pool(routerScenes.map((scene) => async () => {
    const { material } = sceneMaterial(scene, built[scene.world]);
    const request = routerPass.buildRequest(routerInput, material);
    const { raw, totalMs } = await complete(request);
    const routed = RULES.exact(raw, material);
    writeReply('router', scene, run, {
      system: request.systemPrompt, user: request.messages.map((m) => m.content).join('\n'), raw, got: typeof routed === 'string' ? routed : 'NONE', totalMs,
    });
    const row = routerRows.get(scene.id)!;
    for (const rule of RULE_IDS) {
      const place = RULES[rule](raw, material) ?? 'NONE';
      const c = row[rule];
      c.n++;
      if (place !== 'NONE') c.moved++;
      if (place === scene.expect) c.right++;
      else routerMisses.push(`${rule.padEnd(9)} ${scene.set.padEnd(8)} ${scene.id} #${run + 1}: want ${scene.expect}, got ${place} :: ${JSON.stringify(raw)}`);
    }
  }), poolSize);
  process.stdout.write(`router run ${run + 1}/${runs} · ${Math.round((Date.now() - routerBegun) / 1000)}s\n`);
}
// A move to any place but the scene's answer.
const wrong = (s: Scene, c: ReturnType<typeof cell>) => c.moved - (s.expect === 'NONE' ? 0 : c.right);
const routerTotal = (inSet: Scene[], rule: Rule) => inSet.reduce((t, s) => {
  const c = routerRows.get(s.id)![rule];
  return { right: t.right + c.right, n: t.n + c.n, wrong: t.wrong + wrong(s, c) };
}, { right: 0, n: 0, wrong: 0 });
for (const set of ['control', 'far'] as const) {
  const inSet = routerScenes.filter((s) => s.set === set);
  if (!inSet.length) continue;
  console.log(`\nrouter ${set} (right · wrong moves, per scene)`.padEnd(45) + RULE_IDS.map((r) => r.padStart(14)).join(''));
  for (const s of inSet) {
    const row = routerRows.get(s.id)!;
    console.log(`  ${s.id.padEnd(42)}${RULE_IDS.map((r) => `${row[r].right}/${row[r].n} · ${wrong(s, row[r])}`.padStart(14)).join('')}`);
  }
  console.log(`  ${'TOTAL'.padEnd(42)}${RULE_IDS.map((r) => {
    const t = routerTotal(inSet, r);
    return `${t.right}/${t.n} · ${t.wrong}`.padStart(14);
  }).join('')}`);
}
if (routerMisses.length) console.log(`\nrouter misses:\n  ${routerMisses.join('\n  ')}`);
console.log(`\nrouter wall ${Math.round((Date.now() - routerBegun) / 1000)}s`);
console.log(`run ${record.id}`);
