# 01: Fixed Turns and Unused Records

Status: ready-for-agent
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

- [ ] The sample file holds about 40 turns and about 10 held-out turns. The report prints the count per tag for both parts.
- [ ] Each turn lists its used and unused records, and no turn has zero unused records.
- [ ] Each Off request has no plan directive, and its entity block equals the shipped chip's render for the same scene.
- [ ] A requests-only run writes the Off request of every turn and opens in the Probe Viewer.
- [ ] Tests cover the used-record match (name, alias, no match) and the guard against overwriting the sample. Each guard is proved to bite.
- [ ] The harness README describes the new probe.

For you: skim the sample's slow and tense tags in the Probe Viewer, and say which ones are wrong.
