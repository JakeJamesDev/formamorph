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

**Not verified**

- None.

**For you**

- For you: read the starred cases and pick A, C or neither; then decide the chip form for the winner. Run `npm run probe-viewer`, open `presence-layout/2026-12-11T17-22-39-017Z`, and choose "★ Starred only".
