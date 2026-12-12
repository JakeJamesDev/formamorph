# 01: Fixed Turns and Unused Records

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket has a `For you:` line, and every later ticket measures on this sample. A wrong tag or a wrong "unused" list passes the gates unseen.

## What to build

The planning probe's base: a fixed set of turns, what each story has already used, and the Thinking off request for each turn.

- **Sample.** About 40 turns plus about 10 held out, fixed in a committed file that the tool never overwrites. Reuse the narration A/B captures (two worlds, 60 turns per script) where they fit. Write scripted cases for what they lack.
- **Tags.** Every turn is `slow` or `tense`, and may also be `named`. Tense means that the latest narration leaves danger, conflict or something urgent unresolved. Slow means that it does not. Named means that the player's action names a record. Balance the three groups in both parts.
- **No Q24 material.** No turn has item actions, active effects or an out-of-character note.
- **Records used so far.** For each turn, list every place, entity and lore record of the world as used or unused. Used means that past narration names it, by name or alias (spec, "The index"). Every turn has at least one unused record.
- **Off request.** Build arm 1's request for each turn. The captures hold the old entity layout and a plan, so use the current layout and drop the plan, as the narration A/B probe does. Reuse its code.
- **Run records.** Runs open in the Probe Viewer. This ticket owns the shapes that tickets 02 and 03 share: the turn, the arm id, and the record of one planned and narrated turn. That record has room for planner replies, the records picked, the scene, tokens and time.
- **One probe entry.** Add one npm script whose modes each live in their own file, so later tickets add a mode without editing a shared file.

## Acceptance criteria

- [x] The sample file holds about 40 turns and about 10 held-out turns. The report prints the count per tag for both parts. *`npm run probe:planning -- sample`: main 40 (20 slow, 20 tense, 20 named), held out 10 (5, 5, 5 named).*
- [x] Each turn lists its used and unused records, and no turn has zero unused records. *The sample file lists them. The lowest count is 16 unused, without the ones the action names. The `sample` mode stops on a turn with none.*
- [x] Each Off request has no plan directive, and its entity block equals the shipped chip's render for the same scene. *`requests` checks all 50 with `offProblems` and stops on a miss. It caught four captured turns before the fix.*
- [x] A requests-only run writes the Off request of every turn and opens in the Probe Viewer. *Run `planning/2026-12-12T02-11-04-874Z`, 50 cases. Two builds gave the same file hash.*
- [x] Tests cover the used-record match (name, alias, no match) and the guard against overwriting the sample. Each guard is proved to bite. *39 tests, 1.1 s. 21 bugs put back one at a time, and each turned its test red.*
- [x] The harness README describes the new probe. *Section "Planning probe".*

For you: skim the sample's slow and tense tags in the Probe Viewer, and say which ones are wrong.

## Landed

**Result.** The probe holds 40 main turns and 10 held-out turns, with every world record marked used, unused or off. `npm run probe:planning -- requests` writes each turn's Off request as a run for the Probe Viewer.

**Where the turns come from**

| Part | Tag | Captured | Scripted |
|---|---|---|---|
| main | slow | 14 | 6 |
| main | tense | 0 | 20 |
| held out | slow | 2 | 3 |
| held out | tense | 0 | 5 |

- The captures hold no tense turn whose place and people match the story, so nine scripted stories supply every tense turn. The report gives each turn's source.

**For tickets 02 and 03**

- The shapes are in `planning/shapes.ts`. A new mode is a new file in `planning/modes/`.
- `openPlanningRun` in `planning/run.ts` writes a run. Beside the viewer records it keeps `planned.jsonl`, each planned turn whole; `readPlanned` reads it back.
- `PlanningCase.scene` is the scene every arm renders. Its traits and stats are a new game's. A captured turn's Off request keeps the stats its prompt recorded.

**Choices to know**

- Captured turns get today's 10750-token window and 1024-token reply limit. Their captures ran at 8192 and 512, which said "at most 6 short paragraphs" where today's prompt says 12. The probe writes both values out, because `.env.local` moves the app's own.
- Vane Hollow's lore record *The Surveyor* describes the player, so the probe does not list it. The index that ticket 02's arms send should leave it out too.
- The match counts every lore key, as the app does. "Cinder and Crown" marks *The Broken Crown* as used, and "barrow dead" marks *The Barrow*.
- No script line feeds both parts, because both playthroughs of a world answer the same script.
- Emberwatch's captured turns are recorded at Emberwatch Keep while their scenes play in the Captain's Hall inside it. They count as a match.

**Not verified**

- No narration was requested, so the Off request is checked as text and not against the model.

**For you:** skim the sample's slow and tense tags in the Probe Viewer, and say which ones are wrong.
