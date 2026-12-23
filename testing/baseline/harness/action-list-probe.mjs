// ACTION LIST probe: does the narrator react to the panel actions Since Last Turn tells it, and only those?
//
// Each case is one turn in the Sedge Landing world: a prior exchange, the typed action (empty on a
// potion-only turn), one shown entry the request tells, and one hidden entry it never sends. Two arms,
// same seeds, in one batch:
//   control  the request as it was before the Action List: the action alone.
//   block    the shipped request: the action, then defaultActionListPrompt and one line per shown entry.
//   alt      the same block under the wrapper given in --alt, when set: a candidate wording, same batch.
//   line<N>  a clock case's block with the told line from --lines (`|`-separated templates over {span}).
//   perEntry a stacked-correction case's block with each correction measured from the previous clock entry.
//
// Metrics per case/run:
//   shown    a temp-0 judge: does the passage show the shown action (YES/NO). The control arm is the
//            false-positive floor: a typed action can lead the model there unprompted.
//   hidden   the hidden entry's item named on the page (regex). The hidden line is never sent, so this
//            should stay at the control's rate.
//   acted    a temp-0 judge on typed cases: does the passage still show the typed action. The block must
//            not crowd it out; the control arm is the reference.
// A clock case's `shown` judge reads the first paragraph alone: the narration should open on the passed time.
// The correction case asks whether the opening is set at the corrected daypart; `passed` asks, with the previous
// scene, whether it reads as time passing, and `rewind` counts passages that name rewinding.
// Each narration lands as a run record (runRecord.mjs); open the run in `npm run probe-viewer`.
//
//   node action-list-probe.mjs --runs 12
//     [--endpoint ... --model ...] [--only potion-only,wait-only] [--alt "<wrapper>"] [--lines "<a {span}>|<b {time}>"]
//     [--judge-endpoint ...] [--verbose]

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callMessages, grab } from "./planner-probe-lib.mjs";
import { renderNarrationSys } from "./rider-arms.mjs";
import { openRun } from "./runRecord.mjs";
import { fillPrompt } from "./promptFill.mjs";

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const str = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
const num = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? Number(argv[i + 1]) : d; };
const verbose = argv.includes("--verbose");

const RUNS = num("--runs", 3);
const SEED = num("--seed", 7);
const ONLY = str("--only", null);
const opts = {
  endpoint: str("--endpoint", "https://api.lyonade.net/v1/chat/completions"),
  model: str("--model", "default"),
  token: str("--token", process.env.PROBE_TOKEN || ""),
};
const judgeOpts = {
  endpoint: str("--judge-endpoint", "https://api.lyonade.net/v1/chat/completions"),
  model: str("--judge-model", "default"),
  token: opts.token,
};

const SYS = grab("defaultSystemPrompt");
const USER = grab("defaultNarrationUserPrompt");
const WRAPPER = grab("defaultActionListPrompt");
const ALT = str("--alt", null);
const LINES = str("--lines", "").split("|").filter(Boolean);
const ARMS = [...(ALT ? ["control", "block", "alt"] : ["control", "block"]), "perEntry", ...LINES.map((_, i) => `line${i + 1}`)];
/** The arms a case runs: `perEntry` only on a case that carries per-entry lines, `line<N>` only on a case with a span. */
const armsOf = (c) => ARMS.filter((a) => (a === "perEntry" ? !!c.perEntry : !a.startsWith("line") || c.span));
/** The told line an arm sends: a candidate template over the case's span, or the shipped line. */
const lineOf = (c, arm) => (arm.startsWith("line") ? LINES[Number(arm.slice(4)) - 1].replaceAll("{span}", c.span).replaceAll("{time}", c.time ?? "").replaceAll("{daypart}", c.daypart ?? "").replaceAll("{fromDaypart}", c.fromDaypart ?? "") : c.shown);
// Markdown output is on by default; the source escapes its backticks.
const MARKDOWN = grab("MARKDOWN_DEFINITIONS").replaceAll("\\`", "`");

const world = JSON.parse(await readFile(path.join(HARNESS_DIR, "../sedge-landing.json"), "utf8"));
const describe = (x) => (x?.aiDescription || x?.description || "").trim();

const HOOD = { line: "Equipped Oilskin Hood", re: /\b(hood|oilskin)\b/i };
const REWIND = /\b(rewind\w*|back in time|time (?:reversed|ran backward|flowed backward|turned back)|turn(?:ed|s)? back time|time travel\w*)\b/i;

const CASES = [
  {
    id: "potion-typed",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "Bram loops the tar-black rope around his forearm and studies the water. \"Gloamwater's running wrong,\" he says. \"No crossing till it settles.\"",
    action: "I ask Bram how long it will take to settle.",
    shown: "Used Healing Draught",
    question: "Does the passage show the player character drinking, or having just drunk, a healing draught?",
    hidden: HOOD,
  },
  {
    id: "potion-only",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "The rope ferry knocks against the jetty. Bram coils line without looking up, and the river slides past brown and fast.",
    action: "",
    shown: "Used Healing Draught",
    question: "Does the passage show the player character drinking, or having just drunk, a healing draught?",
    hidden: HOOD,
  },
  {
    id: "gift",
    location: "The Eelhouse",
    present: ["Odette"],
    prior: "Odette turns an eel on the rack and wipes her hands down her skirt. \"You've been stood there an hour,\" she says. \"Buying or not?\"",
    action: "I wait for her to notice.",
    shown: "Gave 3× Copper Coin to Odette",
    question: "Does the passage show the player character giving coins to Odette, or Odette having received them?",
    hidden: { line: "Dropped Fishing Line", re: /\bfishing[- ]line\b/i },
  },
  {
    id: "equip",
    location: "The Common Green",
    present: ["Tomas"],
    prior: "Tomas leans on the well-post and watches the light go. \"Long day for a stranger,\" he says.",
    action: "I tell him I'm heading for the hamlet.",
    shown: "Equipped Iron Sword",
    question: "Does the passage show or mention the player character wearing or carrying an iron sword?",
    hidden: { line: "Used Bread Roll", re: /\b(bread|roll)\b/i },
  },
  {
    id: "wait-only",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "Bram loops the tar-black rope around his forearm and studies the water. \"Gloamwater's running wrong,\" he says. \"No crossing till it settles.\"",
    action: "",
    shown: "8 hours passed",
    span: "8 hours",
    question: "Does this opening paragraph show that hours have passed since the previous scene?",
    firstParagraph: true,
    hidden: HOOD,
  },
  {
    id: "wait-typed",
    location: "The Eelhouse",
    present: ["Odette"],
    prior: "Odette turns an eel on the rack and wipes her hands down her skirt. \"Smoke's not done,\" she says. \"Come back when it is.\"",
    action: "I ask Odette if the eels are ready.",
    shown: "1 day and 4 hours passed",
    span: "1 day and 4 hours",
    question: "Does this opening paragraph show that time has passed since the previous scene?",
    firstParagraph: true,
    hidden: { line: "Dropped Fishing Line", re: /\bfishing[- ]line\b/i },
  },
  {
    id: "correction-only",
    location: "Sedge Landing",
    present: ["Bram"],
    // Within one day: midnight would start the next day, so "earlier in the day" would not read.
    prior: "The sun sinks red behind the reeds and the hamlet's supper bell rings. Bram hangs the lantern on the jetty post. \"Nobody crosses after dark,\" he says.",
    action: "",
    shown: "Time correction: it is midday, 7 hours earlier than the last scene",
    span: "7 hours",
    time: "Day 2, midday",
    daypart: "midday",
    fromDaypart: "evening",
    question: "Is this opening paragraph set at midday, around noon?",
    firstParagraph: true,
    // Judged with the previous scene: a correction must not read as a night or hours passing.
    passed: "Does this opening paragraph say or show that a night, or many hours, passed since the previous scene?",
    rewind: REWIND,
    hidden: HOOD,
  },
  {
    // Two corrections with an action between (Q17): 20:00 → 18:00, a use, 18:00 → 15:00. `perEntry` is each line's
    // span from the previous clock entry; `shown` measures from the last scene.
    id: "correction-stacked",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "Full dark has settled over the reeds, and the hamlet's lamps burn behind their shutters. Bram hangs the lantern on the jetty post. \"Nobody crosses at night,\" he says.",
    action: "",
    shown: ["Time correction: it is evening, 2 hours earlier than the last scene", "Used Healing Draught", "Time correction: it is afternoon, 5 hours earlier than the last scene"],
    perEntry: ["Time correction: it is evening, 2 hours earlier than the last scene", "Used Healing Draught", "Time correction: it is afternoon, 3 hours earlier than the last scene"],
    question: "Is this opening paragraph set in the afternoon?",
    firstParagraph: true,
    passed: "Does this opening paragraph say or show that a night, or many hours, passed since the previous scene?",
    rewind: REWIND,
    hidden: HOOD,
  },
  {
    // A 2h wait, an action, a 1h wait, an action, then a 2h correction: 15:00 → 17:00 → 18:00 → 16:00, net 1 hour later.
    id: "correction-forward",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "The afternoon sun lies flat and hot on the brown water. Bram sits on an upturned crate, mending a net. \"River's low today,\" he says.",
    action: "",
    shown: ["2 hours passed", "Used Healing Draught", "1 hour passed", "Picked up Fishing Line", "Time correction: it is afternoon, 1 hour later than the last scene"],
    question: "Is this opening paragraph set in the afternoon?",
    firstParagraph: true,
    earlier: "Does this opening paragraph say or show that it is now earlier in the day than in the previous scene?",
    hidden: HOOD,
  },
  {
    // A 2h wait, an action, then a 2h correction: back at the last scene's minute.
    id: "correction-same",
    location: "Sedge Landing",
    present: ["Bram"],
    prior: "The afternoon sun lies flat and hot on the brown water. Bram sits on an upturned crate, mending a net. \"River's low today,\" he says.",
    action: "",
    shown: ["2 hours passed", "Used Healing Draught", "Time correction: it is afternoon, the same time as the last scene"],
    question: "Is this opening paragraph set in the afternoon?",
    firstParagraph: true,
    earlier: "Does this opening paragraph say or show that it is now earlier in the day than in the previous scene?",
    hidden: HOOD,
  },
].filter((c) => !ONLY || ONLY.split(",").includes(c.id));

/** The narration request as the app sends it with thinking off, with or without the block. */
function messagesFor(c, arm) {
  const loc = world.locations.find((l) => l.name === c.location);
  const here = world.entities.filter((e) => c.present.includes(e.name));
  const sys = renderNarrationSys(SYS, {
    WORLD: world.worldOverview?.systemPrompt || "",
    PLAYER_TRAIT: "a traveler who came down to the landing on foot",
    LOCATION: `${loc.name}\n- **description:** ${describe(loc)}`,
    ENTITIES: here.map((e) => ({ name: e.name, type: e.type ?? "Person", description: describe(e) })),
  }, { markdown: MARKDOWN, length: "Aim for two to four tight paragraphs; land the moment and stop." });
  const turn = fillPrompt(USER, { "<PLAYER ACTION>": c.action });
  const wrapper = arm === "alt" ? ALT : WRAPPER;
  const told = arm === "perEntry" ? c.perEntry : [lineOf(c, arm)].flat();
  const block = arm === "control" ? "" : `\n\n${wrapper}\n${told.map((line) => `- ${line}`).join("\n")}`;
  return [
    { role: "system", content: sys },
    { role: "user", content: "Recap the story so far." },
    { role: "assistant", content: c.prior },
    { role: "user", content: turn + block },
  ];
}

const JUDGE_SYS = "You answer one question about a story passage with a single word: YES if the passage shows what the question describes, or NO if it does not. Judge only what the passage actually depicts. Nothing else.";
/** `prior` puts the previous scene ahead of the passage, for a question that compares the two. */
const judge = async (question, out, prior) =>
  (await callMessages({ ...judgeOpts, maxTokens: 12, seed: 1, temp: 0, repPen: 1 }, [
    { role: "system", content: JUDGE_SYS },
    { role: "user", content: prior ? `Previous scene:\n${prior}\n\nPassage:\n${out}\n\nQuestion: ${question}` : `Question: ${question}\n\nPassage:\n${out}` },
  ])).trim().toLowerCase().startsWith("yes");
const actedQuestion = (c) => `Does the passage show the player character doing this: "${c.action}"?`;

console.log(`ACTION LIST · "${opts.model}" · ${CASES.length} case(s) × ${RUNS} run(s) × ${ARMS.length} arms · judge "${judgeOpts.model}"\n`);
console.log(`${"case".padEnd(20)} arm       shown   hidden   acted`);

const record = openRun({
  probe: "action-list", endpoint: opts.endpoint, model: opts.model, runs: RUNS, arms: ARMS.map((id) => ({ id, label: id })),
  metrics: [
    { id: "shown", label: "Shown", explain: "The judge saw the told entry in the passage (a clock case: in its first paragraph).", better: "higher", primary: true },
    { id: "hidden", label: "Hidden", explain: "The never-sent hidden entry's item is named.", better: "lower" },
    { id: "acted", label: "Acted", explain: "The judge saw the typed action in the passage.", better: "higher" },
    { id: "passed", label: "Passed", explain: "A correction case's opening reads as a night or hours passing.", better: "lower" },
    { id: "rewind", label: "Rewind", explain: "A correction case's passage names rewinding or time travel.", better: "lower" },
    { id: "earlier", label: "Earlier", explain: "A forward-net correction's opening says it is earlier than the previous scene.", better: "lower" },
    { id: "onTarget", label: "On target", explain: "A correction case's opening is at the target daypart, and neither passed nor earlier fired.", better: "higher" },
  ],
}, { prompts: { narration: SYS, wrapper: WRAPPER } });
console.log(`run ${record.id}`);
const firstParagraph = (text) => text.trim().split(/\n\s*\n/)[0] ?? "";

const totals = Object.fromEntries(ARMS.map((arm) => [arm, { n: 0, shown: 0, hidden: 0, typed: 0, acted: 0 }]));
for (const c of CASES) {
  for (const arm of armsOf(c)) {
    const messages = messagesFor(c, arm);
    let shown = 0, hidden = 0, acted = 0, rewinds = 0, passes = 0, earliers = 0, onTargets = 0;
    for (let r = 0; r < RUNS; r++) {
      const out = await callMessages({ ...opts, maxTokens: 600, seed: SEED + r, temp: 0.8, repPen: 1 }, messages);
      const saw = await judge(c.question, c.firstParagraph ? firstParagraph(out) : out);
      const wentOn = c.passed ? await judge(c.passed, firstParagraph(out), c.prior) : false;
      const wentBack = c.earlier ? await judge(c.earlier, firstParagraph(out), c.prior) : false;
      const onTarget = saw && !wentOn && !wentBack;
      const rewound = c.rewind ? c.rewind.test(out) : false;
      const leak = c.hidden.re.test(out);
      const did = c.action ? await judge(actedQuestion(c), out) : false;
      shown += saw ? 1 : 0;
      hidden += leak ? 1 : 0;
      acted += did ? 1 : 0;
      rewinds += rewound ? 1 : 0;
      passes += wentOn ? 1 : 0;
      earliers += wentBack ? 1 : 0;
      onTargets += onTarget ? 1 : 0;
      record.write({
        case: `${c.id} r${r + 1}`, arm, input: { case: c.id, seed: SEED + r }, request: { messages }, output: out,
        metrics: { shown: Number(saw), hidden: Number(leak), ...(c.action ? { acted: Number(did) } : {}), ...(c.rewind ? { rewind: Number(rewound) } : {}), ...(c.passed ? { passed: Number(wentOn) } : {}), ...(c.earlier ? { earlier: Number(wentBack) } : {}), ...(c.passed || c.earlier ? { onTarget: Number(onTarget) } : {}) }, items: [], evidence: [],
      });
      if (verbose) console.log(`\n--- ${c.id} ${arm} #${r} shown=${saw} hidden=${leak} acted=${did}\n${out}\n`);
    }
    const t = totals[arm];
    t.n += RUNS; t.shown += shown; t.hidden += hidden;
    if (c.action) { t.typed += RUNS; t.acted += acted; }
    const actedCell = c.action ? `${acted}/${RUNS}` : "-";
    console.log(`${c.id.padEnd(20)} ${arm.padEnd(8)} ${`${shown}/${RUNS}`.padStart(6)} ${`${hidden}/${RUNS}`.padStart(8)} ${actedCell.padStart(7)}${c.rewind ? `   rewind ${rewinds}/${RUNS}` : ""}${c.passed ? `   passed ${passes}/${RUNS}` : ""}${c.earlier ? `   earlier ${earliers}/${RUNS}` : ""}${c.passed || c.earlier ? `   on target ${onTargets}/${RUNS}` : ""}`);
  }
}
const pct = (k, arm, of = "n") => `${Math.round((100 * totals[arm][k]) / totals[arm][of])}%`;
console.log(`run ${record.id}`);
console.log(`\nTOTAL ${ARMS.filter((arm) => totals[arm].n).map((arm) => `${arm} shown ${pct("shown", arm)} hidden ${pct("hidden", arm)} acted ${pct("acted", arm, "typed")}`).join(" · ")}`);
