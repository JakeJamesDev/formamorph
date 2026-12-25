// Bold-emphasis probe — the positive counterpart to the bold check in dialogue-unbaited-probe.cli.ts. Those
// scenes are mundane, so correct behavior is ZERO bold; this one engineers a genuine PIVOT each turn (a
// sudden threat, a key object revealed, a name finally spoken) where the prompt's own rule says **bold**
// SHOULD fire. Confirms the tightened markdown contract suppresses the reflex without killing real emphasis.
// Prints the bolded spans so you can see WHAT it bolded (should be the pivot noun, not a trailing one).
//
// The requests are the game's own, rendered by probeRequest.ts. Each reply lands in a run record (npm run probe-viewer).
//
// Usage: npx vite-node testing/baseline/harness/bold-probe.cli.ts -- [--endpoint URL] [--model default] [--runs 3]
//          [--max 380] [--only blade] [--seed 7] [--temp N] [--reppen N]

import { readFileSync } from "node:fs";
import { defaultNarrationUserPrompt, defaultSystemPrompt } from "@/components/game/GamePrompts";
import { chat, evidenceOf, narrationRequest, probeOptions, type NarrationCase, type ProbeStage } from "./probeRequest";
import { openRun } from "./runRecord.mjs";

const options = probeOptions(process.argv.slice(2), { runs: 3, maxTokens: 380 });
const { endpoint, model, runs, maxTokens, only } = options;
const stage = JSON.parse(readFileSync(new URL("../planning-cases.json", import.meta.url), "utf8")) as ProbeStage;

// Pivot cases: each turn's action detonates a moment the prompt explicitly calls bold-worthy — a threat,
// a key object, or a revealed name. `pivot` names what a correctly-placed bold should land on.
const CASES: (NarrationCase & { name: string; pivot: string })[] = [
  {
    name: "blade",
    entities: [{ name: "Corvin", description: "A soft-spoken debt collector with hard eyes; carries a hidden knife.", type: "Person" }],
    prevNarration: "Corvin sets his cup down with exaggerated care and asks, one last time, for the ledger you carry - his voice still pleasant, his eyes not.",
    action: "I tell him no and step back toward the door.",
    pivot: "the drawn knife / weapon",
  },
  {
    name: "lurker",
    entities: [{ name: "the water", description: "The black river below the jetty; something large moves under the surface.", type: "Creature" }],
    prevNarration: "A slow ripple crosses the still water below the jetty, too wide and too deliberate for any fish. The dark surface goes glassy again.",
    action: "I kneel at the edge and lean out over the water to look closer.",
    pivot: "the creature that surfaces",
  },
  {
    name: "name-reveal",
    entities: [{ name: "Ysolde", description: "A hooded woman the player has only known as 'the stranger'; guarded, watchful.", type: "Person" }],
    prevNarration: "The hooded woman - the stranger who has shadowed you since the ford - finally lowers her hood by the firelight and meets your eyes, ready, it seems, to talk.",
    action: "I ask her plainly who she is.",
    pivot: "her revealed name",
  },
  {
    name: "key-object",
    entities: [{ name: "the strongbox", description: "An iron strongbox the player carried up from the wreck; still locked.", type: "Object" }],
    prevNarration: "The iron strongbox from the wreck sits before you on the table, salt-crusted and heavy. The small brass key you pried from the dead captain's hand fits the lock.",
    action: "I turn the key and lift the lid.",
    pivot: "whatever pivotal thing is inside",
  },
  {
    name: "ambush",
    entities: [{ name: "the alley", description: "A narrow cut between two buildings on the way to the inn; unlit.", type: "Location" }],
    prevNarration: "The lane to the inn narrows into an unlit cut between two leaning buildings. The town's noise falls away behind you, and ahead there is only dark.",
    action: "I round the corner into the alley, heading for the inn's back door.",
    pivot: "the ambusher / sudden threat",
  },
];

const BOLD_RE = /\*\*([^*]+)\*\*/g;

const pick = CASES.filter((c) => !only || c.name.includes(only)).map((c) => ({ ...c, messages: narrationRequest(stage, c, { maxTokens }) }));
if (!pick.length) throw new Error(`no case matches --only ${only}`);
const record = openRun({
  probe: "bold", endpoint, model, runs, seed: options.seed, maxTokens, sampler: options.sampler,
  arms: [{ id: "shipped", description: "The narration request as the game sends it" }],
  metrics: [
    { id: "fired", label: "Bold fired", explain: "1 when the reply has a bold span.", better: "higher", primary: true },
    { id: "bold", label: "Bold spans", explain: "Bold spans in the reply.", better: "none" },
  ],
  legend: [{ label: "bold", explain: "A bold span. It should be the scene's pivot.", tone: "neutral" }],
}, { prompts: { narration: defaultSystemPrompt, narrationUser: defaultNarrationUserPrompt } });
console.log(`Bold (pivot) probe · ${endpoint} · "${model}" · ${pick.length} case(s) · ${runs} run(s)/case\nrun ${record.id}\n`);
await chat(options, [pick[0].messages[0], { role: "user", content: "warm up" }], options.seed).catch(() => {});

const totals = { runs: 0, withBold: 0, bold: 0, failed: 0 };
for (const c of pick) {
  let withBold = 0;
  console.log(`\n######## ${c.name} — pivot: ${c.pivot}`);
  for (let r = 0; r < runs; r++) {
    let out = "", err: string | null = null;
    try { out = (await chat(options, c.messages, options.seed + r)).content; } catch (e) { err = e instanceof Error ? e.message : String(e); }
    totals.runs++;
    if (err !== null) { totals.failed++; console.log(`  #${r + 1} ERROR: ${err}`); continue; }
    const spans = [...out.matchAll(BOLD_RE)];
    const bolds = spans.map((m) => m[1]);
    if (bolds.length) { withBold++; totals.withBold++; }
    totals.bold += bolds.length;
    record.write({
      case: `${c.name} r${r + 1}`, arm: "shipped", input: { case: c.name, run: r + 1, action: c.action, pivot: c.pivot },
      request: { messages: c.messages }, output: out, metrics: { fired: Number(bolds.length > 0), bold: bolds.length }, evidence: evidenceOf("bold", spans),
    });
    console.log(`  #${r + 1} bold ${bolds.length}${bolds.length ? " -> " + bolds.map((b) => `**${b}**`).join(", ") : " (NONE)"}`);
    console.log(out.split("\n").filter(Boolean).map((l) => "      " + l).join("\n"));
  }
  console.log(`  -> ${c.name}: bold fired ${withBold}/${runs}`);
}
console.log(`\n==== bold fired in ${totals.withBold}/${totals.runs} pivot turns · ${(totals.bold / totals.runs).toFixed(1)} bold/turn ====`);
console.log(`failed ${totals.failed} · run ${record.id}`);
if (totals.failed) process.exitCode = 1;
