# Sedge Landing — automated baseline harness

Drives the **real** Formamorph app (dev build) through the fixed [`../sedge-landing.json`](../sedge-landing.json)
script for each **model × profile** and writes the AI-context dump to `../runs/`. No hand-clicking, no hand-typing,
no manual export — one command fills the whole matrix.

> It talks to the same client pipeline you play by hand, so the dumps are identical in shape to a manual Export
> and gradable against [`../BASELINE-TEST.md`](../BASELINE-TEST.md).

## How it works

1. Spawns the Vite **dev** server (`:5180`) — the dev build is required because it exposes the `window.__baseline`
   hook (`src/lib/baselineTestHook.ts`), which is dead-code-eliminated from production builds.
2. Per run: seeds the profile's settings into `localStorage` *before boot* (endpoint, model, all toggles),
   imports the world via the hidden file input, enters it, then calls `window.__baseline.runScript(script)` and
   reads `getDebugTurns()`.
3. Saves `../runs/<profile>-<model>-<timestamp>.json`.

## One-time setup

```bash
# from the repo root:
npm install                                    # pulls in playwright (root devDep)
npx playwright install chromium
cp testing/baseline/harness/profiles.example.json testing/baseline/harness/profiles.json   # then edit (gitignored)
```

In **`profiles.json`** set:
- `endpointUrl` / `apiToken` — your local OpenAI-compatible server (koboldcpp, LM Studio, tabbyAPI, …). Use the
  full chat-completions URL, e.g. `http://127.0.0.1:1234/v1/chat/completions`.
- each model's `modelName` — the id your server expects.

Start your local model server (the harness does **not** launch it).

## Run

```bash
# from the repo root:
npm run baseline                       # every model × every profile
npm run baseline -- --profile A        # just Profile A, all models
npm run baseline -- --model meromero    # just the model whose label contains "meromero"

# also record the Turn Pipeline parity fixture (one profile × one model):
npm run baseline -- --profile parity --model gemma4-e4b-cloud --parity testing/parity/turn-pipeline-parity.json
```

Output lands in `testing/baseline/runs/` (gitignored). Each line reports `<turns>/<expected>` so an empty/short
run is obvious. `--parity <file>` additionally writes the ordered AI request sequence to `<file>` (relative to
the repo root) — see [../../parity/README.md](../../parity/README.md) before re-recording the tracked fixture.

## Narration tool-call probe

Prepare the two exact cloud requests offline:

```bash
npm run probe:narration-tools
```

The command writes a review artifact under `testing/baseline/runs/narration-tool-call-probe/` and makes no
network requests. After the request is approved, `npm run probe:narration-tools -- --cloud` runs the four-trial
cloud batch. Set `FORMAMORPH_PROBE_TOKEN` only when the endpoint requires a bearer token; credentials are never
written to the evidence file.

Run the same bounded batch against the local GPU server's loaded model with a fixed seed:

```bash
npm run probe:narration-tools -- --local <model-id>
```

This targets the local probe endpoint (`localEndpoint.mjs`; set `PROBE_LOCAL_BASE` to point it elsewhere), records the
selected model and seed in every request, and writes a separate `local-batch-*.json` evidence file.

## World probe

Plays a bundled world against an older revision of itself, in the real dev build, on the cloud endpoint.
Each world ticket of the bundled-worlds refresh uses it for its evidence.

```bash
npx vite-node testing/baseline/harness/world-probe.cli.ts -- --worlds drone --runs 5
```

🎮 **What a run is.** The probe imports one arm's world file, enters it with the default picks, plays the
opening, then plays the world's scripted actions (`world-probe-worlds.ts`). The app does the rest, exactly as
in play: prompts, sampler pins, the stat pass, choices, and every world, trait and entity script at its
timing. The probe only adds `reasoning_effort: "none"` to each request.

### Arms

| Flag | Meaning | Default |
|---|---|---|
| `--arms A,B` | Two or more arms. `worktree` is the file on disk; anything else is a git revision (`HEAD`, `HEAD~2`, a sha). | `worktree,2f45261a5` |
| `--worlds` | `all`, or world ids (file names in `src/defaultworlds/`). | `all` |
| `--runs` | Runs per arm. | `5` |
| `--endpoint` / `--model` | Where requests go. | the cloud default |
| `--out` | Output folder. | `testing/baseline/runs/world-probe/<time>/` |
| `--port` | The probe's own dev-server port. `WORLD_PROBE_PORT` sets it too. | a free port |

- 🔌 The probe always starts its own dev server from the checkout it runs in, so several worktrees can probe
  at once. A port already in use stops the run; it never attaches to another server. Port 5180 is refused:
  the launch config owns it.

- `2f45261a5` is the last commit before the expansion, so the default compares the new world with the old one. Pass `--arms worktree,ace2e0204` to compare against the world before the refresh.
- An old revision loads through the app's own import, so legacy fields migrate as they do for a player.
- Arms alternate run by run (A B, then B A), so each batch carries its own control. The cloud model drifts
  between batches, so compare arms only within one batch.
- Open Chat has no cast of its own. Both arms get the lead from `../open-chat-cards.json` at the starting
  location.
- Set `FORMAMORPH_PROBE_TOKEN` when the endpoint needs a bearer token. It is never written to the output.

### Output

- **Summary table** (printed, and `summary.md`): per world and arm, the turns played, empty narrations,
  turns with chat-template token leaks, reasoning leaks, unresolved placeholders, choices that parse, stat
  passes the app could apply, turns with a world red flag, and runs that errored.
- **Transcripts** (`transcripts/`): one file per run under a blind label (A, B). `key.json` maps the labels
  to arms. Score them against the [baseline rubric](../BASELINE-TEST.md) before you open the key.
- **Raw results** (`<world>.json`): every turn's requests, replies and scores.

### ✅ The Q8 pass bar

A refreshed world passes when all three hold in **one batch**:

1. **No structural regression.** No metric is worse on the new arm than on the old one.
2. **Rubric win.** The new arm's blind transcripts score higher on the baseline rubric.
3. **Five or more runs per arm** on the cloud endpoint.

Post the arms, run counts, summary table and rubric result in the ticket.

## Tool spill probe

Replays captured requests of one bundled world through the app's own tool loop, with the world's judgment Tool
offered or withheld. It counts native-reasoning spills, Tool calls and usable replies per arm.

```bash
npx vite-node testing/baseline/harness/world-probe.cli.ts -- --worlds rampage,emberwatch --arms worktree,HEAD --runs 1 --out .scratch/capture
npx vite-node testing/baseline/harness/tool-spill-probe.cli.ts -- --capture .scratch/capture/rampage.json --runs 10
npx vite-node testing/baseline/harness/tool-spill-probe.cli.ts -- --world emberwatch --capture .scratch/capture/emberwatch.json --runs 10
```

| World | Tool | Trigger |
|---|---|---|
| `rampage` | `log_landmark` | Spire Tower torn down (`tower`) |
| `emberwatch` | `offer_prayer` | a prayer at the chapel's brazier (`prayer`) |

| Flag | Meaning | Default |
|---|---|---|
| `--capture` | A world-probe `<world>.json`. Its first run's turns 1 and 2 supply the requests. | required |
| `--world` | The world whose Tool is offered, read from `src/defaultworlds/<world>.json`. | `rampage` |
| `--cases` | `vague`, `opening`, `<trigger>` (narration), `roar`, `<trigger>-choices` (choices), `vague-stat`, `opening-stat`, `<trigger>-stat` (stat pass). `opening-stat` is turn 1's stat request as captured. | Rampage `vague-stat,tower-stat`; Emberwatch `vague-stat,prayer-stat` |
| `--arms` | `none`, `tool`, `kwargs` (adds `chat_template_kwargs.enable_thinking: false`), `joint` (Tool and schema in one plain request). | `none,tool` |
| `--tool-file` | A JSON file whose `description` replaces the Tool's. | the world's wording |
| `--runs` / `--endpoint` / `--model` / `--out` | As in the world probe. | 5, the cloud default |

- 🧠 A **spill** is a `<|channel>thought` block or a known reasoning opener in any round's raw reply. A **leak**
  is one left in the final reply after the app strips reasoning.
- ✅ **Accepted** counts calls whose arguments the app's World Tool turn accepts, so the handler would run. A
  rejected call gets the app's own error back and writes nothing.
- Arms alternate run by run, so each batch carries its own control.

## Planning probe

Measures what the planner does to a scene: the [Story Planning spec](../../../docs-internal/specs/story-planning/spec.md)
compares six arms on one fixed set of turns. The probe holds the turns, the records each story has used, the
**Thinking off** request of every turn, and the blind scoring.

```bash
npm run probe:planning                  # lists the modes
npm run probe:planning -- sample        # the count per tag, and the used and unused records per turn
npm run probe:planning -- requests      # writes every Off request as a run for the Probe Viewer, no network
npm run probe:planning -- smoke         # plans and narrates five turns under every arm, on the cloud default model
npm run probe:planning -- arms          # the scored run: every arm three times on every main turn
```

The modes read the narration captures under `testing/baseline/runs/`, which git ignores. Pass
`--runs-root <dir>` when they sit in another checkout. New runs go to the same folder.

### The sample

[`planning-sample.json`](../planning-sample.json) holds 40 main turns and 10 held-out turns.

| Tag | Meaning |
|---|---|
| `slow` / `tense` | Tense: the latest narration leaves danger, conflict or something urgent unresolved. Slow: it does not. |
| `named` | The player's action names a world record. |
| `captured` / `scripted` | Where the story came from. Every tense turn is scripted, so split a score by this before you compare moods. |

- 🔒 **The sample is written once.** `sample --make` stops when the file exists. Every run rebuilds the turns and
  stops when one differs from the file, so a changed world or story cannot pass unseen.
- ✍️ **The scripted stories** are in [`planning-stories.json`](../planning-stories.json). A narration there names
  every record it touches and never hints at one it does not name.

### Used and unused records

A record is **used** when an earlier narration names it by name, alias or lore key. The match is the app's own.

- The digest counts only where the capture did not keep the narration. The player's own actions never count.
- Lore the author turned off is listed as `off`. The played persona is not listed, and neither is Vane Hollow's
  *The Surveyor*, which describes the player.
- The **unused** metric leaves out the records the current action names. Every turn has at least one.
- ⚠️ A common word that is a lore key counts too. In Emberwatch, "Cinder and Crown" marks *The Broken Crown* as used.

### The Off request

Captured turns keep their recorded prompt, with today's roster, window and reply limit. Scripted turns come from the
app's own prompt code, with the traits and stats a new game starts with. Both use the shipped 10750-token window and 1024-token reply limit, whatever `.env.local` says.
The `requests` mode stops when a request carries a plan directive, has an entity block the shipped chip does not
render, or leaves out the latest narration.

A run folder also holds `planned.jsonl`: every planned turn whole, with its past, place, cast and records. The scorer
reads it with `readPlanned` from [`planning/run.ts`](planning/run.ts).

### The six arms

[`planning/arms.ts`](planning/arms.ts) builds each arm's requests and reads the planner's reply.

| Arm | Planner call | What narration gets |
|---|---|---|
| `off` | none | What the app sends with Thinking off |
| `planning-today` | What the app sends in Planning mode | The action alone, then the plan. The app also sends its other messages |
| `code-picked` | none | The `off` request, with up to two unused records offered after the action |
| `planning-index` | Today's, with the index of the world's records | The same as `planning-today` |
| `planner-new` | Its own prompt, over today's context blocks and the index | The action, the planned records in full, then the plan |
| `planner-two` | Two: the **direction** call, then the **scene** call | The same as `planner-new` |

- 📚 **The index, the record reader, the picker and the name filter** are app code, in
  [`src/lib/storyPlanning/`](../../../src/lib/storyPlanning/). The app does not call them yet.
- ✍️ **The new prompt** is in [`planning/prompts.ts`](planning/prompts.ts). The app's prompts do not change.
- 🔀 **The two calls of `planner-two`**: the direction call reads the recent story, the action and the index. It returns
  what happens next and the records that uses. The scene call reads the direction, those records in full, and the
  blocks `planner-new` reads. It returns the cast and the beats.
- 🙈 **Narration never gets the direction.** It gets the records of both calls and the scene's plan.
- 🚪 **A failed call, or a reply with nothing to go on**, sends the `off` request. It counts as a **failure** of that
  step. A reply that only lacks a part counts as a **fault**, and the turn keeps its plan.
- ✂️ **A reply cut at the cap** is a fault. The direction keeps its last complete sentence, the scene its last complete line.
- 📝 **A `planner-new` reply with no record line** sends its plan and no records. When the line names nothing the world
  holds, or says "none", the records of the action and the cast still go in full.
- ➖ **The picker offers nothing** when no unused record links to the place or the people present. The turn then
  equals `off`.

### The smoke run

`smoke` runs five main turns once per arm: slow, tense and named ones. Read every plan and scene before a scored run.

- `--turns a,b` and `--arms a,b` narrow it. Held-out turns are refused, because prompts are changed on what it shows.
- The mode stops when a turn's `off` request or record list differs from the sample's.
- The run folder holds `report.json`: the mean cost per arm and per call, every reply with a missing part or a cut end
  and its cause, the record names that match nothing, and the longest reply of each call.
- **Extra prompt** is what the second call of `planner-two` adds: the prompt of its direction call, and the full records
  its scene call reads.
- 🏷️ **Labels**: the report counts the plans that show a label in place of a name the player has not heard, and how many
  of those labels stand for a creature or a group. It lists every name, because a name the plan made up counts as
  neither.
- **Repeated tokens** are the prompt tokens of planned records that the system prompt already holds in full.

### The scored run

`arms` runs all 40 main turns under every arm, three times. The arms of one turn go out together.

- `--stop-after 5` stops after five turns, so that you can read them. `--run <run folder>` then goes on in the same
  folder. It stops when a prompt, the arms, the part, `--runs` or the served model changed in between.
- `--part heldout --arms off,planning-today,<best arm>` runs the held-out turns, in a folder of their own. Change no
  prompt after that run starts.
- `--runs` sets the runs per arm. The folder holds the same `report.json` as a smoke run.

### Score a run

A run with narration is scored blind: nobody who labels a text can see which arm wrote it.

```bash
npm run probe:planning -- noise                        # Thinking off twice per main turn, to score against itself
npm run probe:planning -- blind --run <run folder>     # writes the blind batches, no network
npm run probe:planning -- score --run <run folder>     # joins the labels and prints the report, no network
npm run probe:planning -- page --run <run folder>      # the blind sample page for a person, until Ctrl+C
```

`<run folder>` is a path, or the folder's name under `runs/planning/`.

1. 🗂️ **Write the batches.** They go to `blind/` in the run folder, beside a `HOW-TO` sheet per kind. `blind-key.json`
   says what each id stands for and stays outside that folder.
2. 🏷️ **Label them.** Give each batch to one blind labeler with its `HOW-TO` sheet and nothing else. Copy `blind/` away
   from the key first. Labels go to `labels/<judge>/<batch>.json`, one folder per judge model. Name several with
   `--judges opus,sonnet`.
3. 📊 **Score.** The report prints once per judge, then says how far two judges agree. `score.json` holds all of it.

| Batch | The labeler answers |
|---|---|
| `pairs` | Which of two scenes is the better next scene. Every pair comes in both orders, in different batches. |
| `scenes` | Which unused records the scene takes a fact from, and what it gets wrong. |
| `plans` | Whether the direction follows the action, the beats follow it and are concrete, and which facts they break. |
| `directions` | Whether a direction of `planner-two` follows the action. Its batches are apart, because a direction shows the arm. |

How the report counts:

- **The turn is the unit.** Runs of one turn are averaged first. `±` is half the 95% range over turns.
- **A pair** is a win when both orders agree, and half a win each when they do not.
- **Similar length** means that the shorter scene has at least 85% of the longer one's words.
- **A record is used** when its label quotes the scene and the record, both quotes are really there, and they say more
  than the name.
- **One sentence counts as one used record**, also when it fits several: a person's own record and the lore about them,
  for example. Records the action names are a count of their own, so a sentence that fits both kinds counts in each.
- **Records the action names** and records that a scene **only names** are counted apart.
- Scores are split by slow and tense, and slow turns again by source.
- **Listed records**: how many unused records each new planner lists that its beats do not name, and whether the scene uses
  them anyway.
- **Good and weak plans**: each new planner's preference against Thinking off, split by what the labels say of its plan.
- **Where a record error starts**: in the plan, or in narration, and whether narration had that record in full.
- **Turns with nothing on offer**: the turns where `code-picked` equals `off`, and its win rate with and without them.

Useful options:

- `blind --pairs code-picked:planner-new` adds a comparison to a run that is already labeled. It reads the stored scenes.
  The default sets every arm against Thinking off and against today's
  Planning, and `planner-two` against `planner-new`.
- `page --pairs a:b --count 20` picks what the page shows. It saves each choice in `page-choices.json`, and the next
  `score` sets the choices beside the judges'. "No Difference" is counted and leaves the agreement rate.
- `noise --turns 2` is a smoke run, and `--runs` sets the narrations per side. `blind --pairs-per-batch` and
  `--scenes-per-batch` set the batch sizes, both 20 by default. `--seed` changes the order of `blind` and `page`.
- ⚠️ A noise run shows chance for Thinking off only. A planner arm also varies by its plan, so read its runs per arm as
  a minimum.

### Add a mode

Put a file in [`planning/modes/`](planning/modes/) that exports `summary` and `run`. Its file name is the mode's name.
The turn, arm and run-record shapes are in [`planning/shapes.ts`](planning/shapes.ts).

## Notes

- **Nondeterministic** by design — the script is fixed, the model output isn't. That's fine; runs are comparable.
- `settleMs` (in `profiles.json`) pads time after the last turn so Profile B's async digest/diary drainers flush
  before the snapshot.
- Model turns are slow; per-run wall time is minutes. The browser is headless.
- If `window.__baseline never registered` appears, the trait modal didn't advance to the game screen — check the
  world still loads by hand.
