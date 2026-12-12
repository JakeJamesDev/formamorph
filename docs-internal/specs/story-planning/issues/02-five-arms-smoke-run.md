# 02: Five Arms, Smoke Run

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket writes prompt text, which the gates cannot judge.

## What to build

All five arms of the spec's arm table run end to end on five turns, from planner call to scene. Read `docs-internal/notes/prompt-writing-guide/notes.md` before you write prompt text.

- **Shared code.** The index, the record line reader and the record picker are app library code, so that the probe measures what ships (user story 36). The app does not call them yet.
  - **Index:** one line per record, grouped, with here or nearby, and Presence. Lore that is turned off is left out. When it does not fit, records drop in the Q14 order.
  - **Record line reader:** follows the spec's "The plan's records" text and its reply table. It takes the line out before the cast is read.
  - **Picker for arm 3:** one or two unused records linked to the place or the people present. The same input always gives the same picks. It accepts a list of recently offered records to skip, which ticket 05 uses.
- **Planner prompts.** Arm 4 adds only the index to today's Planning. Arm 5 is the new prompt. Both stay beside the probe until an arm wins; the app's prompts do not change.
- **Narration.** Every arm uses context (c): today's context without selection. Arm 5 adds its planned records in full, beside the plan in the last message. Arm 3 offers its records as optional, beside the action. The records named in the action and the cast are always full in arm 5 (Q13).
- **Unheard names.** Arm 5's plan and records follow the spec's "Hidden names" text. Arms 2 and 4 keep today's filter.
- **Settings.** The app's own planner and narration settings. The target is the cloud default model.
- **Smoke run.** Five turns that include slow, tense and named ones, one run per arm. Read every request and every scene. Fix the prompts and repeat until each arm does what the table says.

## Acceptance criteria

- [x] The smoke run holds 25 scenes and opens in the Probe Viewer, with each arm's requests, planner reply, picked records, tokens and time. *Run `planning/2026-12-12T10-20-25-247Z`, 25 planned turns in `planned.jsonl`, opened in the Probe Viewer.*
- [x] Arm 1 and arm 2 requests equal what the app sends for the same turn. *`arms.test.ts` compares both with the requests of the app's own `runTurn`. It writes out GameViewer's plan filter call, which is inline there.*
- [x] Arms 1 and 3 differ only by the offered records. Arms 2 and 4 differ only by the index in the planner call and what its plan then changes. *`arms.test.ts`, "arm 3" and "arm 4".*
- [x] The report lists every planner reply that could not be read, with its cause. It also gives the longest reply, for the cap (Q10). *`report.json`, `smokeReport.test.ts`. The final run has none. Longest reply: 214 tokens.*
- [x] Tests cover the index (one line per record, disabled lore, Q14 order), each row of the reply table that the reader decides, and the picker. Each guard is proved to bite. *59 tests in `src/lib/storyPlanning`, 100% of lines. I put in 85 bugs one at a time, and each turned a test red.*
- [x] The app's own requests are unchanged. *The diff to existing app code adds one function no app code calls, and exports one constant.*
- [x] The Landed section says what the five turns showed per arm, with one example each. *Below.*

## Landed

**Result.** All five arms run end to end on five turns. `npm run probe:planning -- smoke` plans and narrates them in about a minute. The final run is `planning/2026-12-12T10-20-25-247Z`: 25 scenes, every planner reply readable, none cut.

**Cost per turn, means of the five turns**

| Arm | Planner prompt | Planner reply | Planner time | Narration prompt | Scene tokens |
|---|---|---|---|---|---|
| Off | | | | 3829 | 208 |
| Today's Planning | 2372 | 92 | 4.6 s | 3952 | 226 |
| Code-picked | | | | 4220 | 224 |
| Planning with index | 3713 | 100 | 4.7 s | 3959 | 176 |
| New planner | 3783 | 156 | 5.5 s | 4567 | 250 |

- **For the cap (Q10):** the longest new planner reply was 214 tokens in the final run and 240 over the last four smoke runs. 256 is close to that.
- The new planner's records repeat 354 tokens per turn that the system prompt already holds.

**What the five turns showed, one example each.** One run per arm proves no difference between arms.

| Arm | What it did | Example |
|---|---|---|
| Off | Answers the player, and brings in little from the world | `loaded-dice#1`: the player buys a round, and Corvin calls it "a generous offer" |
| Today's Planning | Often restates the action, or waits for the player | `names#33`: "Bracken waits patiently for the player to press further" |
| Code-picked | The offered records rarely reach the scene | `loaded-dice#1`: Mara Venn and Albus were offered, and the scene names neither |
| Planning with index | The plans read like today's. No plan in this run used an index record | `treeline#2`: the runners shift their weight and stay still |
| New planner | Gives concrete beats with spoken words, and lists unused records | `names#33`: Bracken says "The word is backed by the ore itself", and The Hollow Council is the arbiter. The scene keeps the line, and mentions the council only in passing |

**Weak points of the new planner**

- **It lists records that its beats do not use.** Over the 20 slow main turns, twice per wording, the beats named the first listed record in 18 to 26 of 40 plans. Five wordings were tried, and the same wording scored 26 and then 21, so none is better. `loaded-dice#1` in the final run lists three records and uses none.
- **On a tense turn it still lists unused records**, although the prompt says not to. In the last pass over the 20 tense main turns, 17 replies did.
- **It can hide a group's name.** In an earlier smoke run "the Cold Lights" became "someone the player has not yet identified". The spec session ruled to keep the rule and count it. In the final run the new planner hid no name, and today's Planning hid three wolves.

**Choices to know**

- The planner calls each moment tense or settled before it picks records. The word matched the sample's tag on 38 of the 40 main turns in the last pass. The line leaves the plan with the record line, so the narrator does not see it.
- In the prompt the index is called "World Records", because the glossary gives "World Index" to Formaquestion.
- A reply with no record line gets no records. A line where no name matches keeps the records of the action and the cast.
- The hidden-name rules come from the spec session, and the user has not confirmed them:
  - A name the plan says aloud, of someone outside its cast, counts as heard.
  - A planned record hides only the characters that the plan shows under a label.
- A lore name, and a group or role word that the turn also writes in lower case, is never hidden. A capitalized role that appears nowhere in lower case, such as "Innkeeper", still is.
- The picker offers nothing on `vane-hollow/names#32` to `#34`, because every record nearby is already used. Those turns equal Off.
- The report marks a label as a creature or a group from the entity's type and a short list of lore names in `cases.ts`. A name the plan made up counts as neither, so the report lists every name.

**Not verified**

- Whether any arm writes better scenes. That is ticket 04's scored run.
- Any model but the cloud default.
- The typecheck gate does not cover `testing/`. I checked the probe's types once by hand.

**For you**

- Open the run in the Probe Viewer and read the new planner's scenes against Off.
- Confirm or change the two hidden-name rules above.
