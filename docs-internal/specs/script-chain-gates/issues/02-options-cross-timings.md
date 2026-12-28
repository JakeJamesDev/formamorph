# 02: Options Cross Timings

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Turn Landing ticket 18 reproduced the stale read, and Q8 and Q15 settle the rule. Prompt values change, but no prompt text does. The save shape does not change.

## What to build

An Option that a Script sets reaches every later part of the same turn (Q8, Q15).

Today Before the AI turns on Hard Mode, and After the AI still reads it off.

- Each Timing reads the Options that every earlier Timing of the turn left: At Game Start, Before the AI, On Call, During AI Output, After the AI, and the nested runs before the commit.
- The turn's later prompts, the placeholder pins they print, and Skill results read the latest Options too. Remove the rule that holds back the Options the turn was sent with. The player cannot change an Option while a turn runs.
- A stat re-roll and Regenerate Choices start from the pre-turn Options, then lay each replayed or saved write on in order. Live and replay land together here.
- A turn saved before the script memory record keeps its present Options rule (Turn Landing Q44).
- Enabled Gates and Lock Gates stay as they are (Q12), and so do placeholder pins in a replay (Turn Landing Q40).
- Options need no carrier between Timings: each Timing lands them in the playthrough state. Ticket 03 builds the carrier for weather, and ticket 04 adds time to it.

## Acceptance criteria

- [x] Tests at the Turn Landing's interface: an Option set in At Game Start, Before the AI, On Call and During AI Output each reads as set in After the AI.
  - Mounted: "reads as set in After the AI, from …" (four cases). The tests sit on the mounted view, which is the one place all four Timings run.
- [x] Before the AI sets an Option and turns on a trait that requires it. The trait stays on through the commit, with no extra switch run.
  - Mounted: "keeps on the trait Before the AI turned on with it, with one switch run". It also passes on the old source.
- [x] An Option that Before the AI sets reaches the narration prompt, a placeholder pin in it, and a Skill result.
  - Mounted: "reaches the narration prompt, its pin and a Skill result" (set and unset). "reaches a narration prompt built before a Planning Tool wrote it and nothing else" covers a fix from review.
- [x] Mounted tests: a Script that toggles an Option, and one that branches on it, give the turn's result in both re-rolls, after two re-rolls in a row.
  - The stat and choices re-roll tables, each now two re-rolls in a row.
- [x] A mounted test: a turn with no script memory record re-rolls its Options as today.
  - "leaves the Options of a turn saved before its record as they are".
- [x] Regenerate Choices, which lays saved writes on again, passes the item and Option rows of ticket 01's table. Ticket 01 left this path unverified: its replay cases change only the run mode.
  - "stays open for Regenerate Choices": item and Option writes from Before the AI, On Call and During AI Output, read through a trait requirement.
- [x] A stopped re-roll leaves the Options as the turn left them.
  - "a stopped stat re-roll leaves the Options as the turn left them".
- [x] Each present test expectation that stated the old rule of Turn Landing Q44 is listed in Landed, with its old and new value.
  - Listed below.
- [x] The Scripts Reference says that Options cross Timings, and that prompts read them.
  - World Options section of `docs/Scripts-Reference.md`.
- [x] A changelog fragment names both behavior changes: After the AI, and the prompts and Skill results.
  - `docs-internal/changelog.d/script-chain-gates-02.md`.
- [x] World and save `.json` shape unchanged.
  - No type, codec or world file changed.


## Landed

Changed old-rule expectations:

| Test | Old | New |
| --- | --- | --- |
| `runningTurn.test.ts`, "keeps the sent Options read through the turn's own Option write" | sent values | removed with the rule |
| `runningTurn.test.ts`, "reads the game's Options once a write from outside the turn moved them" | game values | removed with the rule |
| `runningTurn.test.ts`, reroll record | `{ over, sent }` | a getter of the draft's Options |
| `playReads.test.ts`, Options during a Running Turn | the sent values | the latest values |
| `turnReplay.statReroll.test.ts`, `record.reads.options` | `{ over: {}, sent: {} }` | `{}` from the getter |
| `GameViewer.rerollOptions.test.tsx`, Calm after Each Turn and the item script | 45011 | 67020 |

**Not verified**

- No run in a browser and no real model.
- Regenerate Choices: the item and Option rows are read through trait `available` only, not every reader of ticket 01's table.
- A During AI Output script that writes an Option mid-reply: no test that an On Call Tool in the same reply reads the old value.

**Known gaps**

- Lists of location and entity names are resolved at send. An Option that renames one shows from the next turn (spec session ruling).
- Turns saved before the script memory record: the replayed earlier Timings now read each other's Option writes (spec session ruling).

**For you:** in a world where Before the AI turns an Option on, play a turn and check that the narration follows it at once.
