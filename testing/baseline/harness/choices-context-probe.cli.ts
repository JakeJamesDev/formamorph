// Choices context probe — does the choices prompt send less of the world without worse choices? Renders the shipped
// prompt and the fuller one it replaced (choicesContextArms.ts) over captured Emberwatch and Vane Hollow turns, then sends each.
//
// Per reply: the output contract, options that talk, options that only gesture, options that name someone present, options that name another place, people named
// who are elsewhere and not in the passage, and names found nowhere in the world or the story. Every reply goes to a run
// record, which the Probe Viewer shows.
//
// Usage: npx vite-node testing/baseline/harness/choices-context-probe.cli.ts -- [--turns 11,13] [--arms A,A2,D] [--runs 3]
//          [--concurrency 3] [--endpoint URL] [--model default] [--dry] [--show]
//   --dry   Renders the prompts and prints their size. Sends nothing.
import path from 'node:path';
import { defaultChoicesUserPrompt } from '@/components/game/GamePrompts';
import { chipValues, sceneEntityChipValues } from '@/lib/chipValues/chipValues';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues } from '@/lib/promptValues';
import { choicesSystemPrompt, TURN_PASS_CAPS } from '@/lib/turnPipeline/turnPasses';
import { caseOf, loadWorlds, turnScene } from './capturedTurns';
import { CHOICES_ARMS, choicesArmTemplate, openChoicesRun, scoreChoices, type ChoicesArm, type ChoicesFacts, type ChoicesScore } from './choicesContextArms';

const args = process.argv.slice(2);
const opt = (flag: string, fallback: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
const turnsWanted = new Set(opt('--turns', '11,13,17,21,27,35,41,47').split(',').map(Number));
const arms = opt('--arms', CHOICES_ARMS.join(',')).split(',') as ChoicesArm[];
const runs = Number(opt('--runs', '3'));
const endpoint = opt('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = opt('--model', 'default');
const RUNS = path.resolve('testing/baseline/runs');

type Case = { id: string; system: Record<ChoicesArm, string>; user: string; narration: string; facts: ChoicesFacts };
const cases: Case[] = [];
for (const { ctx, turns } of (await loadWorlds(RUNS, null)).values()) {
  for (const turn of turns.filter((t) => t.script === 'names' && turnsWanted.has(t.turn))) {
    const narration = turns.find((t) => t.script === turn.script && t.narrations.has(turn.turn))?.narrations.get(turn.turn);
    if (!narration) throw new Error(`${caseOf(turn)} has no captured reply`);
    const { scene, state } = turnScene(ctx, turn);
    // As the game assembles it: the scene's cast, and the names in this turn's action and passage.
    const values = layerValues(chipValues(scene), sceneEntityChipValues({ ...scene, mention: { action: turn.action, narration } }, scene.presentIds));
    const here = new Set(state.hereIds);
    const hereNames = ctx.data.entities.filter((e) => here.has(e.id)).map((e) => e.name).join(' ');
    cases.push({
      id: caseOf(turn), narration,
      system: Object.fromEntries(CHOICES_ARMS.map((arm) => [arm, choicesSystemPrompt(choicesArmTemplate(arm), 'English', values)])) as Case['system'],
      user: renderPromptTemplate(defaultChoicesUserPrompt, { '<NARRATION>': narration }),
      facts: {
        here: ctx.data.entities.filter((e) => here.has(e.id)).map((e) => e.name),
        elsewhere: ctx.data.entities.filter((e) => !here.has(e.id) && !e.name.split(/\s+/).some((w) => /^[A-Z]/.test(w) && (narration.includes(w) || hereNames.includes(w)))).map((e) => e.name),
        places: ctx.data.locations.filter((l) => l.id !== state.location?.id).map((l) => l.name),
        text: JSON.stringify(ctx.data) + narration,
      },
    });
  }
}
if (args.includes('--dry')) {
  for (const c of cases) console.log(`${c.id.padEnd(22)} ${arms.map((a) => `${a} ${c.system[a].length + c.user.length}`).join(' · ')} chars`);
  if (args.includes('--show')) for (const a of arms) console.log(`\n######## ${a}\n${cases[0].system[a]}\n---- user\n${cases[0].user}`);
  process.exit(0);
}

type Row = { id: string; arm: ChoicesArm; run: number; reply: string; ms: number; input: number; output: number; score: ChoicesScore };
const run = openChoicesRun({ endpoint, model, runs }, arms, Object.fromEntries([...arms.map((a) => [a, choicesArmTemplate(a)]), ['user', defaultChoicesUserPrompt]]));
const rows: Row[] = [];
const failed: string[] = [];
const started = Date.now();
// The endpoint drifts between batches, so the arms of one case and run go out together.
const jobs = Array.from({ length: runs }, (_, n) => cases.flatMap((c) => arms.map((arm) => ({ c, arm, n })))).flat();
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { c, arm, n } = job;
    const at = Date.now();
    try {
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({ model, max_tokens: TURN_PASS_CAPS.choices, reasoning_effort: 'none', stream: false, messages: [{ role: 'system', content: c.system[arm] }, { role: 'user', content: c.user }] }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
      const body = await res.json() as { choices: { message: { content: string | null } }[]; usage: { prompt_tokens: number; completion_tokens: number } };
      const reply = (body.choices[0]?.message.content ?? '').trim();
      const score = scoreChoices(reply, c.facts);
      const row = { id: c.id, arm, run: n, reply, ms: Date.now() - at, input: body.usage.prompt_tokens, output: body.usage.completion_tokens, score };
      rows.push(row);
      run.write({ ...row, system: c.system[arm], user: c.user });
      console.log(`${c.id} ${arm}#${n + 1} in ${body.usage.prompt_tokens} · ${score.options.length} opts${score.ok ? '' : ' CONTRACT'} · here ${score.here} · travel ${score.travel}${score.elsewhere.length ? ` · elsewhere ${score.elsewhere}` : ''}${score.unknown.length ? ` · unknown ${score.unknown}` : ''}`);
      if (args.includes('--show')) console.log(reply.replace(/^/gm, '    '));
    } catch (error) {
      failed.push(`${c.id} ${arm}#${n + 1}: ${error instanceof Error ? error.message : String(error)}`);
      console.log(`FAILED ${failed.at(-1)}`);
    }
  }
}
await Promise.all(Array.from({ length: Number(opt('--concurrency', '3')) }, worker));

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
console.log(`\n${cases.length} turns · ${runs} runs · ${rows.length} replies · ${failed.length} failed · ${Math.round((Date.now() - started) / 1000)}s`);
for (const world of [...new Set(cases.map((c) => c.id.split('/')[0]))]) {
  for (const arm of arms) {
    const of = rows.filter((r) => r.arm === arm && r.id.startsWith(`${world}/`));
    const sum = (read: (s: ChoicesScore) => number) => of.reduce((n, r) => n + read(r.score), 0);
    const options = sum((s) => s.options.length);
    const share = (read: (s: ChoicesScore) => number) => `${((100 * sum(read)) / (options || 1)).toFixed(0)}%`;
    console.log(`${world} ${arm.padEnd(2)} in ${mean(of.map((r) => r.input)).toFixed(0)} · out ${mean(of.map((r) => r.output)).toFixed(0)} · contract ${sum((s) => Number(s.ok))}/${of.length} · options ${options} · words ${mean(of.map((r) => r.score.words)).toFixed(1)} · talk ${share((s) => s.talk)} · idle ${share((s) => s.idle)} · name someone here ${sum((s) => s.here)} · name another place ${sum((s) => s.travel)} · elsewhere people ${sum((s) => s.elsewhere.length)} · unknown names ${sum((s) => s.unknown.length)}`);
  }
}
console.log(`run ${run.id}`);
