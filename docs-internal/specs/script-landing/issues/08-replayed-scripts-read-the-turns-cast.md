# 08: Replayed Scripts Read The Turn's Cast

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix that a test at the module's interface checks. Prior art: Turn Landing ticket 08, replayed scripts read the turn's cast.

## What to build

A script replayed by a re-roll reads the discovered cast the turn started with (Q15). A character the narration introduced on that turn is not in the script's entity map.

- The fix covers the runs before the Turn Landing's discoveries step.
- The pre-turn state holds the list. The run takes the pre-turn membership with the live records, so a player's later edit of a character survives. No saved field is added.
- The ticket checks the listed-action replay path, which the spec marks unverified, and fixes it the same way if it has the fault.
- The ticket starts with a test that reproduces the fault. If it does not reproduce, the ticket closes with that finding.
- If the fix needs a new saved-turn field after all, stop and ask the spec session; that is an export-shape change for the user.

## Acceptance criteria

- [x] A test first fails: a before-box script that counts entities counts one more on the re-roll of a turn whose narration introduced a character. Verified: `GameViewer.rerollCast.test.tsx`, all five cases red before the fix (`expected 1 to be +0`, `Cast 1` in place of `Cast 0`).
- [x] After the fix the replayed script counts the cast the first run counted, in both re-rolls. Verified: same file, the stat re-roll's before box and the choices re-roll's After batch.
- [x] A test shows a discovered character the player edited after the turn reads with the edit in the replay. Verified: "reads an earlier character with the player's edit, …"; the module test "reads the discovered cast the turn started with, …" covers it at the seam.
- [x] The character stays in the playthrough after the re-roll. Verified: the stat and choices re-roll cases assert the discovered list after the re-roll.
- [x] The Landed section says what the listed-action path does, with the test.
- [x] The spec's live-only table marks the discovered-cast row fixed. Also the read-point table's `discovered` row.
- [x] A changelog fragment in the Fixed bucket for players. Verified: `docs-internal/changelog.d/script-landing-08.md`.
- [x] World and save `.json` shape unchanged. Verified: the diff adds no saved field; the pre-turn ids come from the page's stored state.

## Landed

**The fix.** A replay's frame takes the discovered ids from the pre-turn state. `replayViewOf` hands every run that reads it (start, before, On Call, output, the After batch) the live records with those ids, through `castAtStart` in the Script Landing and a new `discovered` key on `ReplayView`. Each Turn ticks and item events take no replay view, so they read the landed cast, as live. No saved field.

**The listed-action path.** It had the fault and takes the same fix. A re-roll of a turn sent with a listed action reads `preTurnStateOf`, which is the state at send (the sent record's `after`). Test: "reads the cast at send for a turn sent with a listed action" asserts the sent record exists, and the re-roll counts the cast at send. The intersection with the live list means that branch and the page snapshot give the same count unless a character joined between the turn before and the send; no test separates the two.

**Player-caused difference (Q29).** A character discovered before the turn and deleted by the player since is absent from the replay, though the first run counted it. Test: "leaves out an earlier character the player deleted since the turn". A character the turn discovered is absent whether or not the player edited it (same file, the edit case edits both).

**Keep-list (ticket 09).** `src/views/GameViewer.rerollCast.test.tsx` belongs on the keep-list: the fault was in the view's wiring of the replay read, which only a mounted re-roll reaches (Q29).

**Guards.** Reinstating the live cast (`castAtStart` returning every live record) turns all five mounted cases and the module test red.

**Findings**

- The deletion test copies the Characters panel's delete (both setters in one `act`) instead of clicking it; the panel's delete needs the character met. Split into two acts, the background queue describes the character again between them.
- `replayViewOf` reads the cast of the render that started the re-roll, so a character edit made while a re-roll runs is not seen.

**Not verified**

- Nothing was played in the running game.

**For you**

- In a world with a Before the AI script that counts `entities`, play a turn whose story introduces a new character, then Regenerate Stats and check the script's result matches the turn.
