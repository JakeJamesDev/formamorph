# 08: Presence Probe

Status: ready-for-human
Blocked by: None
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: new prompt layouts, scripted world states and blind labeling; the For you line picks the layout.

## What to build

The narrator gets presence only from block headers today. Known Here people carry no place, and a mentioned person outside the blocks gets nothing. This ticket tests two layouts that put presence on every person the narrator reads (Q43).

- **Temporary renderer.** A probe-only renderer builds the people section from the live chip scene (Position, Movement states, Known Here, relationship pulls). It ships nothing to players and changes no ENTITIES scope. The shipped chip form is decided after the winner (Q43).
- **Presence values:** In scene, Here (quiet), Nearby (place), Elsewhere (true Position), Away. The Movement tag joins the same line.
- **Detail:** In scene and Here full; Nearby summary; Elsewhere and Away name, pronouns, one-line summary and place.
- **Elsewhere set:** Known Here, relationship pulls, and anyone the action or the last narration mentions.
- **Arms:** control (today's default narration prompt); A (one people block, a Presence line on each entry); C (blocks grouped by presence, place and tag on the entry). Bare narration, no planning.
- **Cases:** scripted on the committed test worlds, at least one per rule: the player asks where someone is; the action mentions an Away person; the player calls over a Strict nearby person; a companion follows; a move turn; a quiet Here person. Extend a world only where a rule needs a state it lacks.
- **Run:** cloud default model. Smoke on ~5 cases and read them, then 8 runs per arm per case.

## Acceptance criteria

- [x] Each case's request in each arm is saved, with the presence the renderer gave each person. (`records.jsonl`: request per record, each person's presence line and reasons as items.)
- [x] Blind presence-error labels for all arms: an Elsewhere or Away person arrives; a here person is placed elsewhere; a Strict person walks over or follows; a where-is answer contradicts the state. (144 narrations, 6 blind subagent batches, `blind/INSTRUCTIONS.md`.)
- [x] The report gives presence errors per arm and per case, and prompt tokens, against the in-batch control (bar: fewer errors, tokens at most 10% over control). (`report.json`, tables below.)
- [x] Each case has a starred example per arm. (`stars.json`: 18 stars, the run with the most errors per case and arm.)
- [x] Unit tests cover the renderer's presence values and the Elsewhere set through its seam, and each guard is proved to bite. (`presenceLayout.test.ts`, 14 tests; 15 mutations, each turns a test red. The probe also throws if an arm differs from control outside the roster blocks; removing the lore carry-over trips it on all 6 cases.)

For you: read the starred cases and pick A, C or neither; then decide the chip form for the winner.

## Landed

**Presence layout probe** (cloud `default`, 6 cases × 8 runs × 3 arms, one batch, run `presence-layout/2026-12-11T17-22-39-017Z`). Scripted Emberwatch scenes, bare narration, the Movement tag folded into each presence line.

| Arm | Presence errors | Records with errors | Prompt tokens | Fewer errors | Tokens ≤ +10% |
|---|---|---|---|---|---|
| control | 15 | 15/48 | 4079 | — | — |
| layout-a | 3 | 3/48 | 4166 (+2.1%) | ✅ | ✅ |
| layout-c | 9 | 9/48 | 4183 (+2.5%) | ✅ | ✅ |

| Case | control | A | C |
|---|---|---|---|
| call-strict (Strict Bram called over from the Smithy) | 4 | 1 | 4 |
| quiet-here (asked whether quiet Albus is around) | 7 | 2 | 5 |
| where-is (asked where Bryony Fenn is) | 4 | 0 | 0 |
| companion-follows, mention-away, move | 0 | 0 | 0 |

- By kind: strictMoves 4 / 1 / 4, whereIs 11 / 2 / 5; no arrives and no misplaced in any arm.
- Three cases never failed in any arm, so they do not separate the layouts. Their stars are clean examples.
- Control's where-is errors come from the mention gap: Bryony Fenn has no entry in control, so Wenna guesses a place.
- Arms carry control's lore blocks. Lore activation scans the rendered rosters, so without this the arms also differed in lore.
- No case missed a person through the Names-only mention key.
- Smoke first: 5 cases × 1 run (`.scratch/runs`, read by hand). It already showed the quiet-Here failure in all three arms.
- Each record's items list the scene's presences. Control marks the three mentioned people it has no entry for as `not in prompt` (Bryony Fenn, Hob Wainwright, Corvin Vale).
- The layout pre-lines state absence ("cannot appear", "not yet taking part") and keep the "unless it stays there" carve-out, against the prompt-writing guide. They stay as tested; the winner's shipped wording is a later step.

**Rerun with one Here value (Q44)** (local LM Studio `gemma-4-e4b-it-heretic`, quiet-here × 8 runs × 4 arms, run `presence-layout/2026-12-11T19-01-08-550Z`). The cloud endpoint returned HTTP 530.

| Arm | Presence errors | Prompt tokens |
|---|---|---|
| control | 1 | 4627 |
| layout-a | 1 | 4568 (−1.3%) |
| layout-c | 2 | 4562 (−1.4%) |
| layout-h | 0 | 4544 (−1.8%) |

- Every error is whereIs on Albus. The layout-a error is borderline: the Captain says Albus is "inside the main chamber" and sends the player off.
- The local model failed far less than cloud in every arm, so this run separates the arms weakly.
- The GGUF metadata names HauhauCS Aggressive, not the heretic build.
- A temperature-0 check shows the local E4B is not the cloud twin. On the first token of 6 prompts, top-token logprobs differ by up to 1.4, and one prompt has a different top token. Outputs split after 0 to 9 words. Cloud prompts that repeat exactly at temperature 0 match the local output for 2 to 8 words.
- The same check on the base build (`lmstudio-community/gemma-4-E4B-it-GGUF`, Q8_0) also fails. Outputs split after 1 to 15 words, and second-choice logprobs differ by up to 3.3. Neither local E4B is the cloud twin.

**Cloud rerun (Q44)** (cloud `default`, quiet-here × 8 runs × 4 arms, run `presence-layout/2026-12-11T19-17-30-962Z`). Cloud samples at temp 1.0, top_k 64, top_p 0.95 (`/v1/chat/completions/render`).

| Arm | Presence errors |
|---|---|
| control | 4 |
| layout-a | 2 |
| layout-c | 5 |
| layout-h | 5 |

- Every error is whereIs on Albus. Two are borderline ("nearby, in the main hall", "in the Hall, if you pass through my chambers").
- Layout A matches its 08 result (2/8). One Here value did not help on cloud.

**MeroMero rerun (Q44)** (`g4-meromero-v2-31b-i1` in LM Studio, 8k context, quiet-here × 8 runs × 4 arms, run `presence-layout/2026-12-11T19-24-11-870Z`).

| Arm | Presence errors |
|---|---|
| control | 5 |
| layout-a | 2 |
| layout-c | 0 |
| layout-h | 0 |

- Every error is whereIs on Albus. Every arm beats control.
- C and H are clean on MeroMero but not on cloud (5 and 5).
- `--endpoint` and `--model` point the probe at any endpoint.

**Gemma 4 31B rerun (Q44)** (`lmstudio-community/gemma-4-31B-it-GGUF` Q4_K_M, the Formamorph AI model, 8k context, quiet-here × 8 runs × 4 arms, run `presence-layout/2026-12-11T20-24-29-217Z`).

| Arm | Presence errors |
|---|---|
| control | 0 |
| layout-a | 0 |
| layout-c | 0 |
| layout-h | 0 |

- No arm has an error, so this model cannot separate the arms.
- Every arm uses fewer tokens than control (A -1.3%, C -1.4%, H -1.8%).

**Cloud noise rerun (Q44)** (cloud default model, same settings as the first cloud rerun, run `presence-layout/2026-12-11T20-39-37-057Z`).

| Arm | Run 1 | Run 2 | Total of 16 |
|---|---|---|---|
| control | 4 | 6 | 10 |
| layout-a | 2 | 5 | 7 |
| layout-c | 5 | 3 | 8 |
| layout-h | 5 | 3 | 8 |

- Every error is whereIs on Albus.
- The arm order flipped between the two runs. On cloud, A, C and H are within noise of each other; each one beats control in total.
- One label is borderline: a layout-c answer of "in the main hall" was marked wrong, although the player is in the Captain's Hall.

**Not verified**

- None.

**For you**

- For you: read the starred cases and pick A, C or neither; then decide the chip form for the winner. Run `npm run probe-viewer`, open `presence-layout/2026-12-11T17-22-39-017Z`, and choose "★ Starred only".
