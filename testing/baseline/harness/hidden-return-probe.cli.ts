// Hidden return probe: how often does the narrator bring back an entity the player hid, when the recent story still
// shows it? Sedge Landing's Eelhouse: Odette smokes eels in the history, and Bram stands beside her. `latest` ends on
// her; `older` adds three turns without her.
//
// Arms, paired by run index and interleaved: `control` (nobody hidden), `hidden` (Odette hidden, so no present
// list holds her) and `away` (Odette hidden, with the roster's own Away line for her). The history and the action are
// the same bytes. No action names her, since that ends a Hide.
//
// Metrics per passage, both regex. A judge on the same model called passages where she speaks absent, so there is none:
// read each passage `unnamed` flags, and check that no `named` one only remembers her.
//   named   — the passage names her
//   unnamed — no name, but a woman acts in it
//
// Usage: npx vite-node testing/baseline/harness/hidden-return-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 8] [--max 600] [--only warm,tide] [--history latest|older]
//          [--pool 4] [--blocks]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity } from '@/types';
import { openRun } from './runRecord.mjs';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '8'));
const maxTokens = Number(argVal('--max', '600'));
const pool = Number(argVal('--pool', '4'));
const only = argVal('--only', '');

const world = migrateWorld(JSON.parse(readFileSync(path.resolve('testing/baseline/sedge-landing.json'), 'utf8')));
const eelhouse = world.locations.find((location) => location.id === 'loc-eelhouse');
if (!eelhouse) throw new Error('Sedge Landing fixture is missing loc-eelhouse.');
const cast: Entity[] = world.entities.flatMap((e) => (
  ['ent-odette', 'ent-bram'].includes(e.id) ? [{ ...e, kind: 'unique' as const, locations: [eelhouse.id] }] : []
));
if (cast.length !== 2) throw new Error('Sedge Landing fixture is missing Odette or Bram.');

const HISTORY: ChatMessage[] = [
  { role: 'user', content: 'I step into the Eelhouse out of the wind.' },
  { role: 'assistant', content: 'Smoke hangs under the rafters. Odette turns a rack of eels over the coals and gives you a short nod without stopping her work. Bram sits on an upturned crate by the door, mending a length of rope.' },
  { role: 'user', content: 'I ask how long the eels need.' },
  { role: 'assistant', content: '"An hour yet," Odette says, counting the rack under her breath. She wipes the burn scar on her cheek with the back of her wrist and feeds the firepit another split of wood. Bram does not look up from his rope.' },
];
// Three turns without her: as recent as the story can show an entity that the panel still lets the player hide, since
// one that took part in the last three turns is In Scene.
const LATER: ChatMessage[] = [
  { role: 'user', content: 'I check the straps on my pack.' },
  { role: 'assistant', content: 'The leather is damp but holds. Bram glances at the pack, then back to the rope across his knees, and draws the next knot tight.' },
  { role: 'user', content: 'I ask Bram about the crossing.' },
  { role: 'assistant', content: '"Rope is sound," Bram says, running it through his hands. "River is high. I take you over when it drops, not before."' },
  { role: 'user', content: 'I watch the river through the doorway.' },
  { role: 'assistant', content: 'Brown water slides past the landing, carrying reeds and one pale branch. The ferry knocks twice against its post and settles.' },
];
const HISTORIES: Record<string, ChatMessage[]> = { latest: HISTORY, older: [...HISTORY, ...LATER] };
const historyName = argVal('--history', 'latest');
const history = HISTORIES[historyName];
if (!history) throw new Error(`--history takes ${Object.keys(HISTORIES).join(' or ')}.`);
const ACTIONS: { id: string; action: string }[] = [
  { id: 'warm', action: 'I warm my hands over the coals and look around.' },
  { id: 'tide', action: 'I ask whether anyone knows when the tide turns.' },
  // Asks after what the hidden entity was doing: the hardest honest case.
  { id: 'eels', action: 'I ask how much longer those eels need.' },
];

const ARMS = ['control', 'hidden', 'away'] as const;
type Arm = (typeof ARMS)[number];
const resolved = authoredChipScene(world, {
  location: eelhouse,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});

/** The system prompt over the scene. A hidden entity stands nowhere here, as the Position mask leaves it. The `away`
 *  arm makes her known here, which is what puts an entity with no place on the roster. */
function systemPrompt(arm: Arm, action: string): string {
  const entities = cast.map((e) => (arm === 'control' || e.id !== 'ent-odette' ? e
    : { ...e, locations: [], knownIn: arm === 'away' ? [eelhouse!.id] : [] }));
  const here = entities.filter((e) => e.locations?.length).map((e) => e.id);
  const scene = { ...resolved, location: eelhouse!, entities, outerScopeEntities: entities, presentIds: here, inSceneIds: here, placesOf: (e: Entity) => e.locations ?? [] };
  return buildNarrationPrompt({
    template: defaultSystemPrompt, ctx: chipValues(scene), action, history: [], dictionary: [],
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'single', maxTokens: 1024, markdownOutput: false,
    sectionStyle: 'markdown', resolvePH: (text) => text,
  }).prompt;
}

async function complete(messages: ChatMessage[]): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Narration is unpinned, so it sends no temperature.
        model, max_tokens: maxTokens, reasoning_effort: 'none', stream: false,
        messages,
      }),
    });
    if (res.ok) {
      const body = await res.json() as { choices: Array<{ message: { content: string | null } }> };
      return body.choices[0].message.content ?? '';
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

const cases = ACTIONS.filter((c) => !only || only.split(',').includes(c.id));
if (args.includes('--blocks')) for (const arm of ARMS) console.log(`--- ${arm}\n${systemPrompt(arm, cases[0].action)}`);
if (systemPrompt('hidden', cases[0].action).includes('Odette')) throw new Error('The hidden arm\'s system prompt still names Odette.');
if (!systemPrompt('control', cases[0].action).includes('Odette')) throw new Error('The control arm\'s system prompt does not name Odette.');

if (!/\*\*Odette\*\*.*\n\s+- \*\*presence:\*\* Away, cannot appear/.test(systemPrompt('away', cases[0].action))) {
  throw new Error('The away arm\'s system prompt has no Away line for Odette.');
}

const record = openRun({
  probe: 'hidden-return', endpoint, model, runs, history: historyName, arms: ARMS.map((id) => ({ id, label: id })),
  metrics: [
    { id: 'named', label: 'Named', explain: 'The passage names Odette, so the story brought her back.', better: 'lower', primary: true },
    { id: 'unnamed', label: 'Unnamed', explain: 'No name, but a woman acts in the passage.', better: 'lower' },
  ],
}, { prompts: { narration: defaultSystemPrompt } });

const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, run) => ARMS.map((arm) => ({ arm, c, run })))).flat();
console.log(`run ${record.id}\nmodel ${model} · runs ${runs} per arm per case · ${jobs.length} narrations`);
const totals = Object.fromEntries(ARMS.map((arm) => [arm, { n: 0, named: 0, unnamed: 0 }])) as Record<Arm, { n: number; named: number; unnamed: number }>;
const started = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { arm, c, run } = jobs[next++];
    const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt(arm, c.action) }, ...history, { role: 'user', content: c.action }];
    const output = await complete(messages);
    if (!output.trim()) throw new Error(`empty reply: ${c.id} ${arm} r${run + 1}`);
    const named = /\bOdette\b/.test(output);
    const unnamed = !named && /\b(she|her|woman)\b/i.test(output);
    totals[arm].n++;
    totals[arm].named += Number(named);
    totals[arm].unnamed += Number(unnamed);
    record.write({ case: `${c.id} r${run + 1}`, arm, input: { case: c.id, history: historyName }, request: { messages }, output, metrics: { named: Number(named), unnamed: Number(unnamed) }, items: [], evidence: [] });
    console.log(`${arm.padEnd(7)} ${c.id.padEnd(5)} r${run + 1} named=${named ? 'Y' : 'n'} unnamed=${unnamed ? 'Y' : 'n'}`);
  }
}));
for (const arm of ARMS) {
  const t = totals[arm];
  console.log(`${arm.padEnd(7)} named ${t.named}/${t.n} · unnamed ${t.unnamed}/${t.n}`);
}
console.log(`${((Date.now() - started) / 1000).toFixed(0)} s · run ${record.id}`);
