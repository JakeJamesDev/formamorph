// Turn-cost bench: how much longer does the player wait for a turn when Measured Clock is on?
//
// It plays a short script in the real app with the clock on and captures every chat request. Then it replays the
// captured turns against the endpoint, with the clock's requests (arm `on`) and without them (arm `off`). A replayed
// turn sends the narration request cut to a few tokens, then times the requests that follow it, dispatched the way
// the turn runner batches them. Each replay carries its own tag at the start of every prompt, so no replay reads
// another's prompt cache, while turns inside one replay share it as they do in play. The arms alternate their order.
//
// `alone` times the clock request by itself: what it adds with Concurrent Requests off.
//
// Usage: node testing/baseline/harness/turn-cost-bench.mjs [--endpoint URL] [--model ID] [--rounds 4]
//          [--capture file.json]  (reuse a capture; written there when the file is missing)
//          [--capture-endpoint URL] [--capture-model ID] [--world path]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { act, enterWorld, playOpening, startDevServer } from "./appDriver.mjs";
import { openRun } from "./runRecord.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const args = process.argv.slice(2);
const argVal = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : fallback; };
const CLOUD = "https://api.lyonade.net/v1/chat/completions";
const endpoint = argVal("--endpoint", CLOUD);
const model = argVal("--model", "default");
const rounds = Number(argVal("--rounds", "4"));
const captureFile = argVal("--capture", "");
const captureEndpoint = argVal("--capture-endpoint", endpoint);
const captureModel = argVal("--capture-model", model);
const world = path.resolve(REPO_ROOT, argVal("--world", "src/defaultworlds/emberwatch.json"));
const ACTIONS = [
  "I look around and greet whoever is closest.",
  "I ask them what trouble they have seen here lately.",
  "I walk on to have a look for myself.",
];

const systemOf = (body) => (typeof body.messages[0]?.content === "string" ? body.messages[0].content : "");
const post = async (url, body) => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, type: res.headers.get("content-type") ?? "application/json", text };
};

/** Play the script in the app and return its turns: the narration body, then each later request with its timing. */
async function capture() {
  const { chromium } = await import("playwright");
  const { baseUrl, stop } = await startDevServer(REPO_ROOT);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.addInitScript((seed) => { for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); }, {
      FORMAMORPH_aiClock: "true",
      FORMAMORPH_introSeen: "true",
      FORMAMORPH_engineIsPresetMigrated: "1",
      FORMAMORPH_textEndpointPresets: JSON.stringify({
        activeId: "harness", presets: [{ id: "harness", name: "Harness", values: { endpoint: captureEndpoint, apiToken: "", model: captureModel } }],
      }),
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const seen = [];
    await page.route("**/chat/completions", async (route) => {
      const entry = { body: route.request().postDataJSON(), start: Date.now(), end: 0, status: 0 };
      seen.push(entry);
      const answer = await post(captureEndpoint, entry.body);
      Object.assign(entry, { end: Date.now(), status: answer.status });
      await route.fulfill({ status: answer.status, contentType: answer.type, headers: { "access-control-allow-origin": "*" }, body: answer.text }).catch(() => {});
    });
    await page.goto(baseUrl);
    await enterWorld(page, world, "turn-cost");
    const turns = [];
    const play = async (name, run) => {
      const from = seen.length;
      await run();
      const settled = Date.now();
      turns.push({ name, requests: seen.slice(from).filter((entry) => entry.end && entry.end <= settled) });
    };
    await play("opening", () => playOpening(page, { graceMs: 8000, timeoutMs: 180000 }));
    for (const action of ACTIONS) await play(action, () => act(page, action, 180000));
    return turns;
  } finally {
    await browser.close();
    stop();
  }
}

const CLOCK = /story time|time of day the (story|scene)|how much .*time/i;
/** A captured turn as replay jobs: its narration request, then the batch that follows it. */
function plan(turn) {
  const narrationAt = turn.requests.findIndex((entry) => systemOf(entry.body).startsWith("You are the narrator stage"));
  if (narrationAt < 0) throw new Error(`no narration request in the turn "${turn.name}"`);
  const narration = turn.requests[narrationAt];
  const batch = turn.requests.filter((entry) => entry !== narration && entry.start >= narration.end);
  const first = Math.min(...batch.map((entry) => entry.start));
  return {
    name: turn.name,
    narration: narration.body,
    batch: batch.map((entry, i) => ({
      body: entry.body,
      clock: CLOCK.test(systemOf(entry.body)),
      label: systemOf(entry.body).replace(/\s+/g, " ").slice(0, 70),
      // A request that left well after the batch did waited for the last answer before it.
      after: entry.start - first > 400
        ? batch.reduce((best, other, j) => (j !== i && other.end <= entry.start && (best < 0 || other.end > batch[best].end) ? j : best), -1)
        : -1,
    })),
  };
}

const tagged = (body, tag, over = {}) => ({
  ...body, model, reasoning_effort: "none", ...over,
  messages: body.messages.map((m, i) => (i === 0 && typeof m.content === "string" ? { ...m, content: `[session ${tag}]\n${m.content}` } : m)),
});
async function timed(body) {
  const start = performance.now();
  const answer = await post(endpoint, body);
  if (answer.status !== 200) console.log(`    HTTP ${answer.status} ${answer.text.slice(0, 160)}`);
  return { seconds: (performance.now() - start) / 1000, ok: answer.status === 200 };
}

const cached = captureFile && existsSync(captureFile);
const turns = cached ? JSON.parse(readFileSync(captureFile, "utf8")) : await capture();
if (captureFile && !cached) writeFileSync(captureFile, JSON.stringify(turns));
const plans = turns.map(plan);
for (const turn of plans) {
  console.log(`${turn.name}: ${turn.batch.length} requests after the narration`);
  for (const job of turn.batch) console.log(`  ${job.clock ? "CLOCK" : "     "} ${job.after >= 0 ? `after #${job.after} ` : ""}cap ${job.body.max_tokens} · ${job.label}`);
}
if (plans.some((turn) => turn.batch.filter((job) => job.clock).length === 0)) throw new Error("a turn has no clock request; the capture or the CLOCK pattern is wrong");
if (args.includes("--capture-only")) process.exit(0);

const run = openRun({
  probe: "turn-cost", description: "Wait after the narration, with and without Measured Clock's requests", model, endpoint, runs: rounds,
  arms: [{ id: "off", label: "Clock off" }, { id: "on", label: "Clock on" }],
  metrics: [
    { id: "wait", label: "Seconds after the narration", better: "lower", primary: true },
    { id: "clock", label: "Clock request seconds", better: "lower" }, { id: "alone", label: "Clock request alone, seconds", better: "lower" },
  ],
});
const rows = [];
let failed = 0;
for (let round = 0; round < rounds; round++) {
  for (const arm of round % 2 ? ["on", "off"] : ["off", "on"]) {
    const tag = `${Date.now().toString(36)}-${round}-${arm}`;
    for (const turn of plans) {
      const told = await timed(tagged(turn.narration, tag, { max_tokens: 8, stream: false }));
      const start = performance.now();
      const answers = [];
      const send = (i) => (answers[i] ??= (async () => {
        const job = turn.batch[i];
        if (job.after >= 0 && !(job.clock && arm === "off")) await send(job.after);
        return job.clock && arm === "off" ? null : timed(tagged(job.body, tag, { stream: false }));
      })());
      const done = await Promise.all(turn.batch.map((_, i) => send(i)));
      const wait = (performance.now() - start) / 1000;
      const sent = done.filter(Boolean);
      if (!told.ok || sent.some((answer) => !answer.ok)) { failed++; continue; }
      const clock = arm === "on" ? Math.max(...done.filter((_, i) => turn.batch[i].clock).map((answer) => answer.seconds)) : null;
      // A first-sight system prompt, as the clock's is on its first turn, then its cached one on the later turns.
      let alone = null;
      if (arm === "off") {
        alone = 0;
        for (const job of turn.batch.filter((entry) => entry.clock)) alone += (await timed(tagged(job.body, tag, { stream: false }))).seconds;
      }
      const row = { turn: turn.name, arm, round, wait, clock, alone, requests: sent.length };
      rows.push(row);
      run.write({
        case: turn.name, arm, run: round, messages: turn.batch.find((job) => job.clock).body.messages,
        output: `${sent.length} requests, ${wait.toFixed(2)} s`, metrics: { wait, ...(clock !== null && { clock }), ...(alone !== null && { alone }) }, items: [], evidence: [],
      });
      console.log(`r${round + 1} ${arm.padEnd(3)} ${turn.name.slice(0, 28).padEnd(28)} ${sent.length} requests  wait ${wait.toFixed(2)}s${clock === null ? "" : `  clock ${clock.toFixed(2)}s`}${alone === null ? "" : `  alone ${alone.toFixed(2)}s`}`);
    }
  }
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
const of = (key, test) => rows.filter(test).map((row) => row[key]).filter((v) => v !== null);
console.log(`\n${model} · ${rounds} rounds · ${failed} turns dropped on a failed request · run ${run.id}`);
for (const turn of plans) {
  const off = median(of("wait", (row) => row.turn === turn.name && row.arm === "off"));
  const on = median(of("wait", (row) => row.turn === turn.name && row.arm === "on"));
  console.log(`${turn.name.slice(0, 44).padEnd(44)} off ${off.toFixed(2)}s  on ${on.toFixed(2)}s  added ${(on - off).toFixed(2)}s  alone ${median(of("alone", (row) => row.turn === turn.name)).toFixed(2)}s`);
}
const later = (row) => row.turn !== "opening";
const pairs = rows.filter((row) => row.arm === "on" && later(row)).flatMap((on) => {
  const off = rows.find((row) => row.arm === "off" && row.turn === on.turn && row.round === on.round);
  return off ? [on.wait - off.wait] : [];
});
console.log(`later turns: added median ${median(pairs).toFixed(2)}s, range ${Math.min(...pairs).toFixed(2)}..${Math.max(...pairs).toFixed(2)}s over ${pairs.length} pairs; alone median ${median(of("alone", later)).toFixed(2)}s`);
