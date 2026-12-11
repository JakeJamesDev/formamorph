# 03: Narration A/B Probe

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it measures prompt output and carries a For you line. The retrieval probe and its run records are the example.

## What to build

The narration A/B probe that decides whether selection moves into the app (Q4, Q7, Q13, Q19, Q20).

- **Replay.** It replays the captured narration request bodies of both worlds. The control arm sends today's context. The selected arm sends the same request with its context rendered by the real `selected` chips and the selection. Both arms drop the plan directive.
- **Run records** in the Probe Viewer format, one arm each: request, output, token counts, evidence spans, and each selected record with its keys. The run header records the selection settings and the module hash.
- **Cheap checks on every captured turn,** with no narration call: needed-record coverage and prompt tokens per arm.
- **The sample.** A fixed, pre-registered 40-turn sample over Emberwatch and Vane Hollow, mixing named, role-word and choice turns. It is committed before the first A/B run.
- **Fact errors.** A blind subagent labels each sample narration against the turn's needed records. It never sees the arm.
- **A switch** to run without the embedder (Q14).
- **The first A/B** on the cloud default model, 5 runs per arm, reported against the bar: coverage not lower, tokens lower, fact errors not higher. Star the cases the user should read.
- An npm script, a probe-skill table row (the skill file is outside git: the spec session applies it), and a changelog fragment (🛠️).

## Acceptance criteria

- [x] The viewer opens a run of both arms side by side, with prompt diff, token counts, and the selected records with their keys. (DOM read of `narration-ab/2026-12-11T12-21-44-222Z`: three arms per case, each section marked same or changed, with its token count. Selected records show as evidence spans labeled with tier, here mark and keys.)
- [x] The run header names the selection settings and module hash. (`run.json` `selection` and `settings`: thresholds, caps, keys, no-embed keys, module hash. The viewer prints a Settings line; `page.test.ts` "names the run header's settings".)
- [x] Coverage and token numbers cover every captured turn of both worlds. (Cheap run `narration-ab/2026-12-11T12-33-54-270Z`: 240 turns × 3 arms. Tokens cover all 240. Coverage covers the 161 labeled turns: 100 scripted, 61 choice.)
- [x] The 40-turn sample is a committed file that the probe reads. ([narration-ab-sample.json](testing/baseline/narration-ab-sample.json), committed before the first A/B run; `--ab` reads it.)
- [x] The first cloud A/B reports the three bar checks per arm, with in-batch control numbers. (Run `narration-ab/2026-12-11T12-22-58-274Z`; see First A/B below.)
- [x] A no-embedder run reports the same three checks. (The `selected-no-embed` arm in the same batch, per Q36.)

## Landed

**First A/B** (cloud `default`, 40 turns × 5 runs × 3 arms, one batch). Coverage is summed over the sample; tokens are the mean per request.

| Arm | Coverage | Prompt tokens | Fact errors | Coverage not lower | Tokens lower | Errors not higher |
|---|---|---|---|---|---|---|
| control | 290/440 (0.659) | 4213 | 46 | — | — | — |
| selected | 305/440 (0.693) | 3407 (−19%) | 50 | ✅ | ✅ | ❌ (+4) |
| selected-no-embed | 280/440 (0.636) | 3382 (−20%) | 45 | ❌ | ✅ | ✅ |

- Fact errors per run, control / selected / no-embed: 6/7/5, 7/12/10, 10/10/8, 9/12/14, 14/9/8. The selected arm is higher in 3 runs, lower in 1 and level in 1.
- Only 1 of the selected arm's 50 errors falls on a needed record that its prompt dropped and control's held. For the no-embed arm it is 10 of 45.
- Cheap checks on all 240 captured turns: coverage is 231/353 for control, 256/353 for selected and 224/353 for no-embed. Mean tokens are 4211, 3372 and 3347.
- The re-render check matched the here block and the current location on 240 of 240 turns.
- 22 stars over 18 cases, 8 of them on the selected arm.

**Notes**

- Replay source: the prototype captures `retrieval/2026-12-10T22-03-55-469Z` (Emberwatch) and `…22-04-01-499Z` (Vane Hollow). `retrieval-choice-labels.json` was written against these, so the choice turns reuse it (Q37). All 12 choice turns come from the names script; the roles script's choice turns carry no labels.
- An authored scene shows opening stats and trait picks. Each entity's `traits` and `stats` fields therefore come from its captured block at the same detail. An entity with no captured twin keeps its authored fields, and its record lists it under `authoredState`.
- Recall picks are recorded but render nowhere: no chip carries them, and both arms keep the captured history messages.
- `SELECTED_ENTITIES_PRE` is the prompt text this A/B ran. The standards review noted that "stays out of the scene" is a prohibition in positive form and that the line carries a carve-out. Rewording it is ticket 04's draft step, and it needs its own probe numbers.
- Probe-skill table row for the spec session to apply: `| Narration A/B (Context Selection) | npm run probe:narration-ab -- --cheap, then --ab --runs 5, --blind <run>, --score <run> | coverage, prompt tokens, blind fact errors vs in-batch control |`

**Not verified**

- None.

**For you**

- For you: read the starred cases of the first A/B in the viewer and say whether the bar is met (Q7). Run `npm run probe-viewer`, open `narration-ab/2026-12-11T12-22-58-274Z`, and choose "★ Starred only".
- For you: agree a window for the MeroMero confirmation run (Q8).
