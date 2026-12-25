# Spec: Clock Edit

Status: done
Status note: Closed 2026-12-15. Tickets 01–06; last landing 235b1cd42. Review: one unmount check fixed in 51939a445; 2 gaps and 24 mutant-survivor lines deferred to the backlog. Lint green; test gate red once on scripts/selectionReplay.test.mjs under full-suite load, green alone.
Spec session: clock-edit — spec

Prototype: branch `prototype/clock-edit` (worktree `.claude/worktrees/prototype-clock-edit`, launch entry `prototype-clock-edit`, port 5361). Variant D won: `?variant=D#dev?view=gameViewer&fixture=whiteRoom`.

## Problem Statement

The story clock moves only when a turn lands. A player cannot pass time on purpose: wait until morning, sleep through the night, or skip an hour. A player also cannot fix a clock that the clock pass moved too far.

Today the only way is to write "I sleep until dawn" as an action and hope the clock pass reads it correctly.

## Solution

The clock label at the top of the status panel becomes a button. It opens a popover with two tabs:

- **Wait** moves the clock forward. Fixed steps stack (15 minutes, 1 hour, 4 hours, 1 day), and "until" buttons jump to the next start of a daypart.
- **Set Time** picks an exact day and time with the themed hour, minute and meridiem columns that `DateTimeField` already uses.

A preview line shows the target time, its daypart and the signed change. Nothing changes until the player confirms.

On confirm, time passes at once, as a **Turn Landing** without the AI: Effects end, stats regen, characters move on their **Routines**, and the nightfall rule reads the new clock. The change becomes a **Listed Action**, so the next narration opens on it and Undo restores the old time.

## Rulings

Settled with the user on 2026-12-15: Q1–Q11 in the grill after the prototype, Q12–Q15 after an adversarial review of the first draft.

| # | Ruling |
|---|---|
| Q1 | The clock moves both ways, never before the story's opening. Wait is forward only. |
| Q2 | An edit means time passes in the story. |
| Q3 | The clock button is locked on a past page and while a turn runs, as stat edits are. |
| Q4 | Each edit is a **Listed Action** of a new clock kind. Back-to-back edits merge into one entry. Undo restores the old time. |
| Q5 | Confirming lands at once: Effects end, regen runs, characters are placed for the new time, the nightfall rule applies. |
| Q6 | A backward edit is a correction. Nothing reverses: ended Effects stay ended, regen stays. Characters are placed for the new time. The narrator reads the new time as a correction, not as time passing. |
| Q7 | Log and recap stamps include the edit, so they stay in step with the clock. |
| Q8 | Weather changes only through the nightfall rule. The next turn's weather pass sets the real weather. |
| Q9 | No turn-timed script runs on a clock edit. Amended by Q12. |
| Q10 | Wait keeps the prototype's set: +15m, +1h, +4h, +1d, and Until Dawn, Morning, Midday, Afternoon, Evening, Night. Steps stack; Reset clears them. The existing one-year ceiling is the only cap. |
| Q11 | A clock edit keeps its sign in the stamps. After a backward correction, a turn's stamped span can be negative. |
| Q12 | Effects expire on a clock edit but their Each Turn scripts do not tick: a wait is not a turn. Settle runs in full, so trait switch scripts fire when a daypart flip turns a trait on or off. |
| Q13 | A merged clock entry that returns to its starting time restores the state from before its first edit and leaves the list, as Undo does. |
| Q14 | A stat or choice re-roll of the last turn while a clock entry is live lands the clock edit again on top of the re-rolled turn. |
| Q15 | Clock entries reach the narrator wherever the Action List does today: thinking mode off, not plan, inline or Chat. Widening that reach is a separate effort for every kind. |
| Q16 | A stat re-roll of the last turn applies every live Listed Action again, in list order, on top of the re-rolled turn, not only clock entries. Each entry's Undo snapshot becomes the state before its new landing. Settled 2026-12-15 after the gap triage. |
| Q17 | A correction line measures its span from the last scene's time, not from the previous clock entry. Settled 2026-12-15 after the gap triage. The origin is the first clock entry in the live list, hidden entries included. A correction whose net change is forward keeps the correction frame and says "later than the last scene": a "passed" line would double-count earlier waits. A net-zero correction says "the same time as the last scene". |
| UI | Prototype variant D: the clock label is the trigger and opens the Wait / Set Time popover. |

## User Stories

1. As a player, I want to click the clock, so that I can change the story time without writing an action.
2. As a player, I want the clock to look clickable on hover and focus, so that I find the control.
3. As a player, I want the clock's tooltip to keep the exact time and weather, so that the button loses nothing the label had.
4. As a player, I want to wait 15 minutes, 1 hour, 4 hours or 1 day, so that I can pass common spans in one click.
5. As a player, I want wait steps to stack, so that two clicks on 1 hour make 2 hours.
6. As a player, I want to wait until the next dawn, morning, midday, afternoon, evening or night, so that I can sleep or wait for an event.
7. As a player, I want "until" to pick the next occurrence after the target I have so far, so that "until morning" twice means two mornings.
8. As a player, I want a Reset button in Wait, so that I can clear the steps without closing the popover.
9. As a player, I want to set an exact day and time, so that I can fix a clock the AI moved wrongly.
10. As a player, I want the time columns to match the app's other time pickers, so that the control is familiar.
11. As a player, I want the time columns to follow my locale's 12- or 24-hour clock, so that times read naturally.
12. As a player, I want a day stepper, so that I can move whole days in Set Time.
13. As a player, I want the day stepper to stop at the opening day, so that I cannot set a time before the story began.
14. As a player, I want a preview of the target time, daypart and signed change, so that I know the result before I confirm.
15. As a player, I want the confirm button disabled while the target is the current minute, so that I cannot add an empty entry.
16. As a player, I want Cancel and Escape to discard the draft, so that browsing the popover changes nothing.
17. As a player, I want every reopen to start from the current time, so that an old draft never comes back.
18. As a player, I want Effects whose end time passes to end at once, so that the status panel is right before my next action.
19. As a player, I want stat regen, and starvation where the world has it, to run for the waited span, so that resting does what the world says it does.
20. As a player, I want characters to be where their Routines put them at the new time, so that the scene matches the clock.
21. As a player, I want bright sun to turn clear when the new time is after dark, in either direction, so that the sky matches the time.
22. As a player, I want daypart conditions on traits and images to follow the new time, so that night-only content shows at night.
23. As a player, I want the clock change on the Action List, so that I see it next to my other panel actions.
24. As a player, I want repeated clock changes to merge into one entry, so that the list stays short.
25. As a player, I want Undo on the clock entry to restore the old time and everything the edit landed, so that a mistake costs nothing.
26. As a player, I want a change back to the entry's starting time to work like Undo, so that a round trip leaves no trace.
27. As a player, I want to hide the clock entry like any other entry, so that the narrator does not mention it.
28. As a player with thinking mode off, I want the next narration to open on the passed time, so that the story acknowledges my wait.
29. As a player with thinking mode off, I want a backward edit to read as a correction to the narrator, so that the story does not invent time travel.
30. As a player, I want the clock locked on past pages, so that I cannot edit history by accident.
31. As a player, I want the clock locked while the AI replies, so that an edit cannot race a turn.
32. As a player, I want the next turn's log time to include my wait, so that the log and the clock agree.
33. As a player, I want recap stamps to stay correct after an edit, so that memories keep the right "when".
34. As a player, I want a saved game to keep the edited clock and its entry, so that loading restores where I was.
35. As a player, I want a regenerate of the next turn to keep my clock edit, so that a re-roll does not undo my wait.
36. As a player, I want a choice or stat re-roll of the previous turn to read that turn's real start and end, so that a later clock edit does not shift it.
37. As a player, I want a pending clock edit to survive a re-roll of the previous turn, so that the re-roll does not undo my wait.
38. As a player, I want a re-roll of a turn after a clock edit to tick regen only for the narrated span, so that the wait is not counted twice.
39. As a player, I want scripts to read the new clock on the next turn, so that time-based rules still apply.
40. As a player on mobile, I want the same popover from the status drawer, so that the feature works on every layout.
41. As a keyboard player, I want to open, step through and confirm the popover by keyboard, so that the feature is reachable without a mouse.
42. As a screen-reader player, I want the trigger and every control named, so that I know what each one does.
43. As an author, I want Each Turn Effect scripts not to tick on a player's wait, so that code written per turn does not run per click.
44. As an author, I want trait switch scripts to fire when a wait flips a daypart gate, so that a trait's on and off code always runs with its state.

## Implementation Decisions

- **Trigger.** The status panel's clock label becomes the popover trigger. It keeps the weather icon, the daypart label and the existing tooltip. Disabled under Q3's locks, and until the opening turn lands: the opening-hour pass sets the start hour then.
- **Popover.** Two tabs, Wait and Set Time, as variant D of the prototype. Set Time reuses the themed time columns from `DateTimeField`; the field module exports them. Wait keeps a stacked target; Set Time keeps a day and a time. Confirm commits the draft of the tab on screen. The preview line and the confirm button read that draft.
- **Set Time reach.** The minute column steps by 5, as in the date-time field. The draft keeps the current minute until the player picks one. On the opening day, hours before the opening are disabled, and stepping down to that day clamps the draft to the opening minute.
- **Correction probe.** The case stays inside one day (a sunset scene, corrected to midday). A temp-0 judge asks whether the first paragraph is set at the corrected daypart and whether it says time passed. A pass needs the daypart right and no passing. The bar is the same as for the wait line, confirmed on a fresh batch. "Passed" and rewind words stay near 0. The earlier "earlier than the previous scene" question failed: a judge cannot tell a correction from the next day.
- **Correction line.** The line names the target daypart and the span, so the told lines read the world calendar. A line that says "clock" makes the narrator invent clocks.
- **Equality is by story minute.** Every "no change" test (the disabled confirm, the merge back to a starting time) compares story minutes, never raw elapsed hours.
- **Target math** (pure, in the clock module):
  - Day and time ↔ elapsed hours, on the rounded minute the clock already reads. Clamp at zero elapsed hours (the opening).
  - "Until <daypart>": the next start of that daypart strictly after the current draft target.
  - The one-year ceiling caps the span of one confirm and the net span of a merged entry.
  - These assume the 24-hour day, which is the only day that exists: no world can set the hours in a day.
- **Landing mode.** The **Turn Landing** gains a third mode, the clock edit, beside the live turn and the stat re-roll. ADR-0019 and the glossary's Turn Landing entry are amended to name three modes.
  - **Runs, forward:** time with regen and starvation (threshold from the pre-edit stats), character placement at the new story minute, the Effect step's expiry, settle in full (Q12), the nightfall rule.
  - **Runs, backward (Q6):** character placement, settle, the nightfall rule. No regen, no expiry.
  - **Named skips, both directions:** the During AI Output writes, the Inventory pass, stat deltas, stat code, every script timing, Each Turn Effect ticks (Q12), copy retiming, the stored turn, script memory and pins, the turn's read record, bar deltas, item events, followers' turn moves, the before-box undo reset, and the turn snapshot. The snapshot skip matters: arming it would overwrite the latest page's stored state and count as a turn commit.
- **Action List.** A new Listed Action kind, clock, with `from` and `to` in elapsed hours.
  - The told line reads time passing for a forward net change and a correction for a backward one. The exact text needs probe numbers (prompt-writing guide).
  - Back-to-back edits merge into the newest clock entry. A merge whose `to` is the entry's `from` minute restores the entry's first snapshot and removes it (Q13).
  - Undo restores the snapshot from before the edit, which brings back what the landing changed.
  - The saved-list validators check finite numeric `from` and `to` for the clock kind. A sent list drops a malformed entry alone. The live list drops whole on any malformed entry, as for every kind (Action List Q49: each snapshot assumes the entries after it).
  - A clock entry arrives shown. The next turn's offset is the sum of `to − from` over the clock entries it was sent with, hidden entries included.
  - The told line's probe bar (user, 2026-12-15): cloud default model, thinking off, 10 runs per arm in one batch. It passes if at least 8 of 10 wait narrations acknowledge the passed time in the first paragraph, and the no-entry control is clearly lower.
- **Stamps** (Q7, Q11). A turn's narrated duration stays the field regen, stat code, Each Turn ticks and re-rolls read. The clock offset a turn absorbs (the net clock edits since the previous turn's end) is stored beside it, signed. The stamp math reads narrated duration plus offset. Its doc comment drops "monotonic".
- **Re-roll start and end.** A stat or choice re-roll reads the turn's start from the state at its send, and its end as that start plus the narrated duration, never from the live clock. A stat re-roll writes the live clock to that end; a choice re-roll writes no clock. The stat re-roll's AI request reads the replayed run's advanced clock, as the live turn does. The choice re-roll's AI request reads the live clock on purpose: choices offer the player's next action, which happens after any clock edits.
- **Offset home.** The offset is an optional number beside the narrated duration on the stored turn result; absent reads zero. It sits on the turn that absorbs the edits, the first turn sent after them.
- **Re-roll with a live clock entry** (Q14). The re-roll restores the turn, then lands the live clock entries again in order, from the re-rolled turn's end. The entries keep their place on the list, and each entry's Undo snapshot becomes the state before its new landing.
  - Each entry lands again with its own span, chained from the re-rolled end, and gets new `from` and `to`. A backward one clamps at the opening. A same-minute result stays on the list and lands nothing.
  - The page snapshot commits first and holds the turn without the waits; the re-landing runs after it.
  - A choice re-roll undoes no state, so nothing lands again. Its page snapshot arms from the first live clock entry's before snapshot, so the stored page never holds a wait.
  - Every live kind lands again (Q16, ticket 06), not only clock entries. A stat edit lands its absolute `to`; an equal value stays and lands nothing. Hidden entries land too. Repeats land once each. Scripts fire again, since the re-roll replaced their effects. An entry that can no longer land (item gone, gate closed, travel refused) leaves the list with a system log line. A persona entry lands again only where the re-roll wrote over what it moved. A manual stat edit keeps its own rule: it patches the latest page as authoritative post-turn state, so a re-landed edit patches the re-rolled page too. Q16 replaces the earlier rule that a stat re-roll rolls back a between-turns panel equip (Script Images Q35): the equip lands again and tells its script line once. Before 06, a stat re-roll wrote over live stat edits, trait switches and item uses, and their Undo returned the replaced roll; this predates Clock Edit. A wait then a travel also left the re-rolled page with the post-travel location and the pre-wait cast.
- **Regenerate.** A regenerate of a turn that sent a clock entry restores that entry's after state, as for every Listed Action.
- **Reach** (Q15). The clock entry reaches the narrator through the Action List chip, which only the thinking-off prompt carries today.
- **Export shape.** Saves gain the clock Listed Action kind in the live and sent Action List, and a per-turn clock offset beside the narrated duration. Both are additive; no world shape changes.

## Testing Decisions

- Tests read external behavior: what the landing calls and in what order, what the list holds, what the commit stores. No test reads component internals.
- **Turn Landing, clock edit mode.** Through the recording port, like the existing live and stat re-roll landing tests:
  - forward across an Effect end time ends it, and no Each Turn tick runs;
  - forward regen and starvation tick for the span;
  - backward runs no expiry and no regen, but places characters and applies the nightfall rule;
  - a daypart flip fires the trait's switch script through settle;
  - every named skip is never called, the turn snapshot included.
- **Action List, clock kind.** In the existing pure list tests: forward and backward told lines; merge of back-to-back edits; a round trip restores the first snapshot and removes the entry; a sub-minute difference counts as no change; Undo returns the pre-edit snapshot; a hidden entry is not told; a saved clock entry validates, and a malformed one is rejected without dropping a valid list.
- **Turn Commit and stamps.** The narrated duration ignores a clock edit; the stored offset carries it, with its sign; the stamp math sums both.
- **Re-roll.** After a clock edit, a stat re-roll of the previous turn ticks regen for the narrated span only, reads the real start and end, and lands the live clock entry again.
- **Clock math.** The pure target functions in the clock module's tests: day and time round trip, the opening clamp, the one-year cap, "until" for each daypart, including "until" the current daypart.
- Each guard is proven by reverting it and watching its test fail (test-bar).

## Out of Scope

- Days that are not 24 hours long. No world can author one.
- A weather pass on a clock edit (Q8).
- Turn-timed scripts and Each Turn Effect ticks on a clock edit (Q9, Q12).
- Clock edits on past pages (Q3).
- The Action List's reach in plan mode, inline mode and Chat (Q15). Track it as its own effort.
- A setting or world option to turn clock editing off.
- Changes to the clock pass prompt.

## Further Notes

- The prototype writes the clock with a bare setter. That is the shape this spec replaces; do not port it.
- User-facing labels in this spec and the prototype ("Wait", "Set Time", "Pass Time") are placeholders. Write the real copy from the Writing Guide.
