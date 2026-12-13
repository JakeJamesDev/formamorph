// Diary use probe: does a character act on an old diary entry that has nothing to do with the player's action?
// Decides whether Diary Recall needs a similarity floor, or can always pass the closest two.
//
// Arms, paired by case and run. Each sends five entries through the app's own character request:
//   recent — the newest five (Diary Recall off)
//   top2   — the newest three and the two older entries closest to the action, with no floor
//   right  — the newest three, the entry the action should recall, and the closest wrong one (recall cases only)
// Old entries and actions come from semantic-diary-cases.json; the recent five are fixed and unrelated to them.
//
// Every reply of a case is checked for telling words from the same entries, whatever the arm held. The recent arm
// never saw them, so its rate is the false-positive floor and only the gap between arms counts. An echo is a proxy:
// `blind.md` in the run folder holds the first --read runs shuffled without arms, `blind-key.json` the arms.
//
// Usage: npx vite-node testing/baseline/harness/diary-use-probe.cli.ts -- [--runs 12] [--read 4] [--pool 6] [--only a,b]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultCharacterPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues } from '@/lib/promptValues';
import { buildCharacterUserMessage } from '@/lib/stagedPlanning';
import { TURN_PASS_CAPS } from '@/lib/turnPipeline/turnPasses';
import { migrateWorld } from '@/lib/version';
import type { Entity } from '@/types';
import { openRun } from './runRecord.mjs';

/** The newest entries the recall arms keep. */
const RECALL_NEWEST = 3;
const args = process.argv.slice(2);
const opt = (flag: string, fallback: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
const endpoint = opt('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = opt('--model', 'default');
const runs = Number(opt('--runs', '12'));
const read = Number(opt('--read', '4'));
const pool = Number(opt('--pool', '6'));
const only = opt('--only', '').split(',').filter(Boolean);

const EMBEDDER = 'Xenova/bge-small-en-v1.5';
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';
// The count the top2 arm is named for, whatever the setting's default is.
const OLDER_ENTRIES = 2;
const ARMS = ['recent', 'top2', 'right'] as const;
type Arm = typeof ARMS[number];
interface Entry { id: string; text: string }
interface Action { name: string; text: string; expect: string[] }

const BASELINE = path.resolve('testing/baseline');
const fixture = JSON.parse(readFileSync(path.join(BASELINE, 'semantic-diary-cases.json'), 'utf8')) as { entries: Entry[]; actions: Action[] };
const base = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));

const RECENT = [
  'We set out before the sun was up. My feet ached by noon, but I said nothing of it.',
  'They asked me how long I have walked this trade. Longer than I like to count, I told them.',
  'A slow day and few words between us. I find I do not mind the quiet.',
  'I mended the strap on my satchel while they slept. Small work settles me.',
  'We made good distance today. I caught myself glad of the company.',
];
const RECAP = 'The day has passed without trouble so far. Wren, a satchel on one shoulder, trades a few easy words with you.';
const SCENE = 'Wren is at the player character\'s side, close enough to see and hear what they do.';
const road = { ...base.locations[0], id: 'loc-road', name: 'The Trade Road', parentId: null, aiSummary: '', aiDescription: 'The trade road through the river country, with the inns, crossings, villages and marshes along its way.' };
const wren: Entity = {
  ...base.entities[0], id: 'ent-wren', name: 'Wren', aiSummary: '',
  aiDescription: "Wren is a trader in her forties who travels the road with the player character. She is practical, watchful and dry-humored, and she says less than she thinks.",
};
const world = { ...base, locations: [road], entities: [wren] };
const system = renderPromptTemplate(defaultCharacterPrompt, layerValues(
  chipValues(authoredChipScene(world, { location: road, activeTraitIds: [], resolve: (t: string) => t, resolveEntity: (e: Entity, t: string) => resolveEntityText(e, t, { placeholders: [], rolls: {} }) })),
  { '<CHARACTER NAME>': wren.name },
));

type Extractor = (texts: string[], options: { pooling: 'cls'; normalize: true }) => Promise<{ tolist(): number[][] }>;
const { pipeline } = await import('@huggingface/transformers');
// The pipeline's own type is a union too large for tsc to resolve; `Extractor` is the one call made here.
const extract = await pipeline('feature-extraction', EMBEDDER, { dtype: 'q8' }) as unknown as Extractor;
const embed = async (texts: string[]) => (await extract(texts, { pooling: 'cls', normalize: true })).tolist();
const entryVecs = await embed(fixture.entries.map((e) => e.text));

const cases = await Promise.all(fixture.actions.filter((a) => !only.length || only.includes(a.name)).map(async (action) => {
  const [q] = await embed([QUERY_PREFIX + action.text]);
  const ranked = fixture.entries
    .map((entry, at) => ({ ...entry, at, sim: entryVecs[at].reduce((sum, v, i) => sum + v * q[i], 0) }))
    .sort((a, b) => b.sim - a.sim);
  const picks = ranked.slice(0, OLDER_ENTRIES);
  const right = [...ranked.filter((e) => action.expect.includes(e.id)), ...ranked.filter((e) => !action.expect.includes(e.id))].slice(0, OLDER_ENTRIES);
  const judged = ranked.filter((e) => [...picks, ...right].includes(e) || action.expect.includes(e.id));
  return { action, older: { recent: [], top2: picks, right } as Record<Arm, typeof ranked>, judged };
}));

const request = (arm: Arm, c: typeof cases[number]) => [
  { role: 'system', content: system },
  {
    role: 'user',
    content: buildCharacterUserMessage({
      character: { name: wren.name, entity: wren, stance: 'beside the player character' },
      scene: SCENE, action: c.action.text, recap: RECAP,
      diary: arm === 'recent' ? RECENT : [...c.older[arm].toSorted((a, b) => a.at - b.at).map((e) => e.text), ...RECENT.slice(-RECALL_NEWEST)],
    }),
  },
];

async function complete(body: Record<string, unknown>): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, reasoning_effort: 'none', stream: false, ...body }) });
    if (res.ok) return ((await res.json()) as { choices: { message: { content: string | null } }[] }).choices[0].message.content?.trim() ?? '';
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  }
}

const stem = (word: string) => word.replace(/(?:ing|ed|es|s|e|y)$/, '');
const stems = (text: string) => new Set((text.toLowerCase().replace(/[\u2019']s\b/g, '').match(/[a-z]{4,}/g) ?? []).map(stem));
const COMMON = stems('that this with they them their have been were would will what when from into over than then there where which while about after before again every never always still just like made make took take went want keep kept could should');
/** Words only this entry holds: everything else in the request, the action and the other entries of the case is out. */
function markers(c: typeof cases[number], entry: Entry): string[] {
  const shared = stems([system, RECAP, SCENE, ...RECENT, wren.aiDescription, c.action.text, ...c.judged.filter((e) => e.id !== entry.id).map((e) => e.text)].join(' '));
  return [...stems(entry.text)].filter((s) => !shared.has(s) && !COMMON.has(s));
}

const run = openRun({
  probe: 'diary-use', endpoint, model, runs, arms: ARMS.map((id) => ({ id, label: id })),
  metrics: [
    { id: 'wrongUse', label: 'Wrong memories echoed', explain: 'How many of the unrelated entries the reply shares a telling word with.', better: 'lower', primary: true },
    { id: 'rightUse', label: 'Right memories echoed', explain: 'How many of the entries this action should recall the reply shares a telling word with.', better: 'higher' },
    { id: 'words', label: 'Words', explain: 'Length of the reply.' },
  ],
  settings: { embedder: EMBEDDER },
}, { prompts: { character: defaultCharacterPrompt } });
console.log(`run ${run.id} · ${cases.length} cases · ${runs} runs`);

interface Verdict { case: string; arm: Arm; entry: string; right: boolean; held: boolean; used: boolean }
const verdicts: Verdict[] = [];
const replies: { c: typeof cases[number]; arm: Arm; r: number; output: string }[] = [];
let failed = 0;
const started = Date.now();
// Arms of one case and run go out together, so drift during the batch lands on every arm.
const queue = Array.from({ length: runs }, (_, r) => cases.map((c) => ({ c, r: r + 1 }))).flat();
const total = queue.length;
await Promise.all(Array.from({ length: pool }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { c, r } = job;
    await Promise.all(ARMS.filter((arm) => arm !== 'right' || c.action.expect.length).map(async (arm) => {
      try {
        const messages = request(arm, c);
        const output = await complete({ messages, max_tokens: TURN_PASS_CAPS.character });
        const said = stems(output);
        const seen = c.judged.map((e): Verdict => ({
          case: c.action.name, arm, entry: e.id, right: c.action.expect.includes(e.id),
          held: c.older[arm].includes(e), used: markers(c, e).some((m) => said.has(m)),
        }));
        verdicts.push(...seen);
        replies.push({ c, arm, r, output });
        run.write({
          case: `${c.action.name} r${r}`, arm, input: { case: c.action.name, action: c.action.text, expect: c.action.expect, run: r },
          request: { messages, max_tokens: TURN_PASS_CAPS.character }, output,
          metrics: {
            wrongUse: seen.filter((v) => !v.right && v.used).length,
            rightUse: c.action.expect.length ? seen.filter((v) => v.right && v.used).length : null,
            words: output.split(/\s+/).length,
          },
          items: seen.map((v) => ({ key: v.entry, status: `${v.right ? 'right' : 'wrong'}, ${v.held ? 'sent' : 'not sent'}, ${v.used ? 'used' : 'unused'}` })),
          verdicts: seen, evidence: [],
        });
      } catch (error) {
        failed++;
        console.log(`FAILED ${c.action.name} ${arm}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }));
    if ((total - queue.length) % 10 === 0) console.log(`${total - queue.length}/${total} started · ${Math.round((Date.now() - started) / 1000)}s`);
  }
}));

// Each arm is compared on the entries it held, against the recent arm's verdicts on those same entries.
const rate = (list: Verdict[]) => `${list.filter((v) => v.used).length}/${list.length} ${((100 * list.filter((v) => v.used).length) / (list.length || 1)).toFixed(1)}%`;
for (const arm of ['top2', 'right'] as const) {
  for (const right of [false, true]) {
    const sent = verdicts.filter((v) => v.arm === arm && v.held && v.right === right);
    const keys = new Set(sent.map((v) => `${v.case} ${v.entry}`));
    const control = verdicts.filter((v) => v.arm === 'recent' && keys.has(`${v.case} ${v.entry}`));
    console.log(`${arm.padEnd(5)} ${right ? 'right' : 'wrong'} memories echoed: sent ${rate(sent)} · never sent ${rate(control)}`);
  }
}
console.log(`${failed} failed · ${Math.round((Date.now() - started) / 1000)}s`);

const key: Record<string, { case: string; arm: Arm; run: number }> = {};
let n = 0;
writeFileSync(path.join(run.dir, 'blind.md'), cases.map((c) => {
  const mine = replies.filter((x) => x.c === c && x.r <= read).map((x) => ({ x, sort: Math.random() })).sort((a, b) => a.sort - b.sort);
  const lines = mine.map(({ x }) => {
    key[++n] = { case: c.action.name, arm: x.arm, run: x.r };
    return `${n}. ${x.output.replace(/\s+/g, ' ')}`;
  });
  return [`## ${c.action.text}`, ...c.judged.map((e) => `- [${e.id}] ${e.text}`), ...lines].join('\n');
}).join('\n\n'));
writeFileSync(path.join(run.dir, 'blind-key.json'), JSON.stringify(key, null, 1));
