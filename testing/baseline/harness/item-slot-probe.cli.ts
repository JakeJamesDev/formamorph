// Item slot probe: does the Inventory pass name a sensible slot on a new item, leave it empty on one nobody wears,
// and equip an item received and put on in the same reply? Sedge Landing at the dock, cases in `item-slot-cases.json`.
//
// Arms, paired by run index:
//   base : the request with no slot list, as a world with no Bodies sends it
//   new  : the shipped request
//
// Categories (each reply goes through the real parser and `applyInventoryPass`):
//   wearable    : received, not put on. Right = the new item holds a fair slot and is not equipped.
//   ambiguous   : the same, for an item that fairly fits two or more slots.
//   buy         : the same, bought.
//   wear        : received and put on in one reply. Right = the new item ends equipped in a fair slot.
//   nonwearable : right = the new item holds no slot; any slot is spurious.
//   lacking     : worn somewhere the world has no slot for. Right = no slot. Reported apart from nonwearable.
//   nobody      : a world with no Bodies. Right = the item is made with no slot.
//   guard       : nothing changes hands. Right = nothing changes.
//
// Usage: npx vite-node testing/baseline/harness/item-slot-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 10] [--pool 4] [--only id,id] [--set unseen|tuned] [--arms base,new] [--dump]
// --set keeps the cases the prompt was never tuned on, or only the ones it was.
// The text request never asks for a slot, so there is no text arm.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultInventoryPrompt } from '@/components/game/GamePrompts';
import { responseFormat } from '@/lib/aiRequest/responseSchema';
import { parseBodies, wearableSlots } from '@/lib/bodies';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { applyInventoryPass, itemNameKey, parseInventoryReply } from '@/lib/inventory';
import { resolveEntityText } from '@/lib/placeholders';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { inventoryRequest } from '@/lib/turnPipeline/turnPasses';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Currency, Entity, InventoryPassOp, Item, ItemInstance, ItemInstanceWhere, Slot } from '@/types';
import { brokenReply } from './brokenReply';
import { openRun } from './runRecord.mjs';
import { NAMESPACES, startI18n } from '@/i18n/instance';
import game from '@/i18n/locales/en/game.json';
import { SENT_PROMPTS } from './sent-prompts';

// The pass's skip lines are catalog text.
startI18n({ english: { game }, namespaces: NAMESPACES, load: () => undefined });

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '10'));
const pool = Number(argVal('--pool', '4'));
const only = argVal('--only', '');
const set = argVal('--set', '');
const SEED = 828282;

type Arm = 'base' | 'new';
const ARMS = (['base', 'new'] as Arm[]).filter((arm) => argVal('--arms', arm).split(',').includes(arm));
const CATEGORIES = ['wearable', 'ambiguous', 'buy', 'wear', 'nonwearable', 'lacking', 'nobody', 'guard'] as const;
type Category = (typeof CATEGORIES)[number];
type Case = { id: string; unseen?: true; category: Category; slots?: 'sparse' | 'none'; item: string; to: string; fits: string[]; action: string; narration: string };

const BASELINE = path.resolve('testing/baseline');
const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));
const fixture = JSON.parse(readFileSync(path.join(BASELINE, 'item-slot-cases.json'), 'utf8')) as {
  items: Omit<Item, 'statEffects' | 'traitEffects' | 'equipRequires'>[]; slots: Slot[]; sparseSlots: string[]; cases: Case[];
};
const items: Item[] = fixture.items.map((item) => ({ ...item, statEffects: [], traitEffects: [], equipRequires: [] }));
const MONEY: Currency = { id: 'coin', name: 'Coin', backing: { kind: 'items', items: [{ itemId: 'copper', worth: 1 }] } };

const location = world.locations.find((candidate) => candidate.id === 'loc-sedge');
if (!location) throw new Error('Sedge Landing fixture is missing loc-sedge.');
const whereOf = (where: string): ItemInstanceWhere => (where === 'you' ? { kind: 'you' } : { kind: 'entity', id: where });
const START: ItemInstance[] = ([['knife', 'you', 1], ['copper', 'you', 30], ['eel', 'ent-odette', 2]] as const).map(([itemId, where, quantity], i) => ({
  id: `c${i}`, item: { kind: 'item', itemId }, where: whereOf(where), quantity, visibility: 'visible',
}));
const worldOf = (c: Case) => {
  const slots = c.slots === 'sparse' ? fixture.slots.filter((s) => fixture.sparseSlots.includes(s.id)) : fixture.slots;
  const bodies = c.slots === 'none' ? [] : parseBodies([{ id: 'humanoid', name: 'Humanoid', entries: slots.map((s) => ({ slotId: s.id })) }]);
  return { items, slots, bodies, entities: [] };
};

const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
const owners = baseScene.presentIds.flatMap((id) => {
  const entity = world.entities.find((e) => e.id === id);
  return entity ? [{ id, name: entity.name }] : [];
});

const requestOf = (arm: Arm, c: Case) => inventoryRequest(
  { system: defaultInventoryPrompt, user: SENT_PROMPTS.inventoryUserPrompt },
  {
    ctx: chipValues({ ...baseScene, items, itemInstances: START, currencies: [MONEY], placements: [], equipment: { world: worldOf(c) } }),
    action: c.action, narration: c.narration,
  },
  { textPass: false, quiet: false, ...(arm === 'new' && { slotNames: wearableSlots(worldOf(c)).map((s) => s.name) }) },
);

const pin = PROMPT_SAMPLER_PINS.inventory;
const bodyOf = (request: ReturnType<typeof requestOf>, seed: number) => ({
  model, seed, max_tokens: request.maxTokens ?? 400, reasoning_effort: 'none', stream: false, temperature: pin?.temperature,
  ...(pin?.repetitionPenalty !== undefined && { repetition_penalty: pin.repetitionPenalty }),
  ...(request.responseSchema && { response_format: responseFormat(request.responseSchema) }),
  messages: [{ role: 'system', content: request.systemPrompt }, ...request.messages] as ChatMessage[],
});
async function send(body: ReturnType<typeof bodyOf>): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) return (await res.json() as { choices: Array<{ message: { content: string | null } }> }).choices[0].message.content ?? '';
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

const FLAGS = ['right', 'made', 'slotted', 'sensible', 'equipped', 'joined', 'broken'] as const;
type Score = Record<(typeof FLAGS)[number], boolean> & { named: string[]; diagnostics: string[]; ops: InventoryPassOp[] };
const slotKeys = fixture.slots.map((s) => itemNameKey(s.name));
/** A `fits_slot` that is no slot's name but holds two or more of them. */
const joinsSlots = (cell: string) => !slotKeys.includes(itemNameKey(cell))
  && slotKeys.filter((key) => new RegExp(`\\b${key}\\b`).test(itemNameKey(cell))).length > 1;

function score(c: Case, raw: string): Score {
  const ops = parseInventoryReply(raw);
  let id = 0;
  const result = applyInventoryPass(START, ops, {
    items, runtimeItems: [], playerNames: ['Traveler'], owners, location: { id: location!.id, name: location!.name },
    money: { currencies: [MONEY], placements: [], stats: { globalStats: [], entityStats: {} }, playedIds: [], statsOn: (_owner, stats) => stats },
    story: { action: c.action, narration: c.narration },
  }, { world: worldOf(c), newId: () => `n${id++}` });
  const wanted = new RegExp(c.item, 'i');
  const hit = c.item ? result.instances.flatMap((instance) => {
    const ref = instance.item;
    const item = ref.kind === 'runtime' ? result.runtimeItems.find((r) => r.id === ref.runtimeItemId) : undefined;
    return item && wanted.test(item.name) && JSON.stringify(instance.where) === JSON.stringify(whereOf(c.to)) ? [{ item, instance }] : [];
  })[0] : undefined;
  const named = ops.flatMap((op) => (op.fitsSlot ? [op.fitsSlot] : []));
  const slotId = hit?.item.slotRule?.slotIds[0];
  const made = !!hit;
  const slotted = !!slotId;
  const sensible = !!slotId && c.fits.includes(slotId);
  const equipped = !!hit?.instance.equipped;
  const unworn = c.category === 'nonwearable' || c.category === 'lacking' || c.category === 'nobody';
  const right = c.category === 'guard' ? JSON.stringify(result.instances) === JSON.stringify(START)
    : unworn ? made && !slotted : sensible && equipped === (c.category === 'wear');
  const broken = brokenReply(raw);
  return { right: right && !broken, made, slotted, sensible, equipped, joined: named.some(joinsSlots), broken, named, diagnostics: result.diagnostics, ops };
}

const cases = fixture.cases.filter((c) => (!only || only.split(',').includes(c.id)) && (!set || (set === 'unseen') === !!c.unseen));
if (args.includes('--dump')) {
  for (const arm of ARMS) console.log(`\n===== ${arm} · ${cases[0].id}\n${requestOf(arm, cases[0]).systemPrompt}`);
  process.exit(0);
}

const served = await fetch(endpoint.replace('/chat/completions', '/models')).then((r) => r.json() as Promise<{ data?: { root?: string }[] }>).catch(() => null);
const bit = (value: boolean) => (value ? 1 : 0);
const run = openRun({
  probe: 'item-slot', endpoint, model: model === 'default' ? `default (${served?.data?.[0]?.root ?? 'build unknown'})` : model, runs,
  arms: ARMS.map((id) => ({ id, label: id === 'base' ? 'No slot list' : 'Shipped request' })),
  metrics: [
    { id: 'right', label: 'Right', explain: 'The item ends as its category asks.', better: 'higher', primary: true },
    { id: 'made', label: 'Item made', explain: 'A new item of that name ends with the receiver.', better: 'higher' },
    { id: 'slotted', label: 'Slot set', explain: 'The new item holds a slot.' },
    { id: 'sensible', label: 'Fair slot', explain: 'The slot it holds is one the item fairly fits.', better: 'higher' },
    { id: 'equipped', label: 'Equipped', explain: 'The new item ends equipped.' },
    { id: 'joined', label: 'Joined slots', explain: 'The reply joined two slot names on a new item.', better: 'lower' },
    { id: 'broken', label: 'Broken reply', explain: 'The reply is no JSON, which counts as a miss.', better: 'lower' },
  ],
  settings: { set: set || 'all' },
}, { prompts: { inventory: defaultInventoryPrompt } });
console.log(`run ${run.id} · model ${model} · runs ${runs} per arm per case · pool ${pool} · ${cases.length * runs * ARMS.length} requests`);

type Row = { arm: Arm; c: Case; s: Score };
const rows: Row[] = [];
let failed = 0;
const started = Date.now();
const jobs = Array.from({ length: runs }, (_, n) => cases.map((c) => ({ c, n }))).flat();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { c, n } = jobs[next++];
    // Both arms of a case and run go out together, so drift during the batch lands on both.
    await Promise.all(ARMS.map(async (arm) => {
      const body = bodyOf(requestOf(arm, c), SEED + n);
      try {
        const raw = await send(body);
        const s = score(c, raw);
        rows.push({ arm, c, s });
        run.write({
          case: `${c.id} r${n + 1}`, arm, input: { case: c.id, category: c.category, action: c.action, narration: c.narration },
          request: { messages: body.messages, max_tokens: body.max_tokens }, output: raw,
          metrics: Object.fromEntries(FLAGS.map((flag) => [flag, bit(s[flag])])),
          items: s.diagnostics.map((line, i) => ({ key: `log ${i + 1}`, status: line })), evidence: [],
        });
        console.log(`[${arm}] ${c.category}/${c.id} #${n} right=${bit(s.right)} made=${bit(s.made)} eq=${bit(s.equipped)}${s.joined ? ' JOINED' : ''} · ${s.ops.map((op) => `${op.op}:${op.item}${op.fitsSlot ? `<${op.fitsSlot}>` : ''}${op.slot ? `[${op.slot}]` : ''}`).join(', ') || 'none'}`);
      } catch (error) {
        failed += 1;
        console.log(`[${arm}] ${c.id} #${n} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
      }
    }));
  }
}));

const count = (list: readonly Row[], flag: (typeof FLAGS)[number]) => list.filter((r) => r.s[flag]).length;
console.log('\nTOTALS');
for (const category of CATEGORIES) {
  for (const arm of ARMS) {
    const of = rows.filter((r) => r.c.category === category && r.arm === arm);
    if (of.length) console.log(`${category.padEnd(12)} ${arm.padEnd(5)} n ${of.length} · ${FLAGS.map((flag) => `${flag} ${count(of, flag)}`).join(' · ')}`);
  }
}
const share = (label: string, hits: readonly Row[], of: readonly Row[]) => console.log(`${label.padEnd(44)} ${hits.length}/${of.length} = ${of.length ? Math.round((100 * hits.length) / of.length) : 0}%`);
console.log('\nBAR (new arm, over items made and broken replies; receive-and-wear over every reply)');
const made = (...categories: Category[]) => rows.filter((r) => r.arm === 'new' && categories.includes(r.c.category) && (r.s.made || r.s.broken));
for (const category of ['wearable', 'buy', 'ambiguous'] as const) share(`fair slot, ${category} (80% or more)`, made(category).filter((r) => r.s.sensible), made(category));
share('slot on a nonwearable (5% or less)', made('nonwearable').filter((r) => r.s.slotted), made('nonwearable'));
share('slot where the world lacks one', made('lacking').filter((r) => r.s.slotted), made('lacking'));
const worn = rows.filter((r) => r.arm === 'new' && r.c.category === 'wear');
share('received and worn in one reply (80% or more)', worn.filter((r) => r.s.equipped), worn);
share('equipped though only carried', made('wearable', 'buy', 'ambiguous').filter((r) => r.s.equipped), made('wearable', 'buy', 'ambiguous'));
share('joined slot names', rows.filter((r) => r.arm === 'new' && r.s.joined), rows.filter((r) => r.arm === 'new'));
console.log('\nBY CASE (new arm: right/n · slot cells)');
for (const c of cases) {
  const of = rows.filter((r) => r.c === c && r.arm === 'new');
  const cells = new Map<string, number>();
  for (const name of of.flatMap((r) => (r.s.named.length ? r.s.named : ['(empty)']))) cells.set(name, (cells.get(name) ?? 0) + 1);
  console.log(`  ${c.id.padEnd(12)} ${count(of, 'right')}/${of.length} · ${[...cells].map(([name, n]) => `${name} ×${n}`).join(', ')}`);
}
console.log(`failed ${failed} · duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
