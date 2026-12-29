# 07: Fix Late Switch Scripts And Renamed Characters

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risks: concurrency (After the AI starts beside a running switch Script), and three faults that were read from code with no reproduction.

## What to build

Fix the gaps that the user chose in the triage (Q17): G1, G2, G4 and G5 in the spec's gap list. Reproduce each fault with a failing test first. If one does not reproduce, tell the spec session and change nothing for it.

**G1. After the AI waits for the switch Scripts that the story's item changes and Skill Uses fire.**

- Today those When a Trait Switches Scripts run beside the turn, and After the AI can start without their writes. Example: the story gives a ring, the ring grants a trait, and that trait's Script sets an Option and Storm.
- After the AI and its first settle start from the state those Scripts leave: Options, weather, stats and traits. Ticket 05 made the During AI Output landing wait in the same way.
- The Before the AI and On Call landings also run their switch Scripts beside the turn. Check whether the next Timing or prompt can start without their writes. If so, make it wait too.
- Only switch Scripts change. Item Scripts that the story's item changes start, and the Scripts of Skills that the story used, still run after After the AI, as the Scripts Reference says.
- A live Stop during the wait does not end the landing (Turn Landing Q30). A stat re-roll's Stop does, and puts the turn back. A Script that asks the player a question holds the turn, as in the During AI Output landing.
- Their `clock.advance` still moves no story time (G8 stays).

**G2. A character or place that an earlier Timing renames is found in the same turn.**

- The turn resolves its lists of names at send. Since ticket 02, prompts read an Option that Before the AI set. The prompt can hold the new name while the turn matches the old one.
- The lists follow the Options that Before the AI and On Call left, for the prompts after them and for every read of the reply: who took part, who is on screen, and the places a move can reach.
- Who is in the scene does not change. Only the names do. A placeholder pin that code sets works the same way and gets the same fix.

**G4. A re-roll keeps the time of a switch that a During AI Output Script makes.**

- A During AI Output Script switches a trait, and that trait's Script calls `clock.advance`. The live turn counts the time. A stat re-roll does not know of it, so an After the AI advance replaces it there for later Scripts, and does not add to it.
- Keep the live result. Make both re-rolls agree with it. The saved writes already have the optional minutes that Q14 approved. If the fix needs any other field, stop and ask.
- Do not count the minutes twice in the landed time.

**G5. The Scripts Reference is correct.**

- It says that a switch from During AI Output moves no story time. A switch that the Script makes itself does count. A switch from a trait that an item or Effect gives does not.
- It says that a requirement does not count an item's stat effects until the end of the turn. After a Script writes an item, equip requirements do count them. `stats` and trait `available` still wait. Name the case where an item comes off because another item's bonus is gone.

## Acceptance criteria

- [x] The story gives an item whose granted trait has a slow switch Script that writes an Option, the weather and a stat. The first After the AI Script reads all three, live and in a stat re-roll, and the turn lands them. The same test runs for a story Skill Use that switches a trait. *Verified: `GameViewer.lateSwitches.test.tsx`: item and Skill Use, live and in a stat re-roll. Red on the old source.*
- [x] A test covers the switch Scripts that the Before the AI and On Call landings fire: the next prompt and Timing read their writes. Landed says for each whether the fault existed. *Verified: `GameViewer.lateSwitches.test.tsx`. Both faults existed (see Landed).*
- [x] A live Stop during the wait closes any open Script question, the landing completes whole with After the AI, and the game then accepts the next turn. A Stop of a stat re-roll during the wait lands nothing from After the AI, puts the turn back, and the game accepts the next turn. *Verified: `GameViewer.lateSwitches.test.tsx`: the live Stop with an open question, and the re-roll Stop. `turnLanding.test.ts` covers the order.*
- [x] A turn that fires no switch Script takes no extra wait and gives the same landing order as before. *Verified: `turnLanding.test.ts`, "lands every step in the live order": unchanged and green.*
- [x] A mounted test: Before the AI sets an Option that renames a character, and the reply uses the new name. The character counts as a participant and is on screen. The same test runs for an On Call Tool, for a placeholder pin, and for a place that the player can move to. *Verified: `GameViewer.renames.test.tsx`: Option, On Call Tool, placeholder pin and place.*
- [x] In the turn of a rename, a reply that uses the old name still counts the character as a participant. An old name that now belongs to another character counts for that one only. *Verified: `GameViewer.renames.test.tsx` and `castNames.test.ts`.*
- [x] A turn with no rename sends byte-equal request bodies to those before this ticket. *Verified: `turnPlanParity.test.ts` and `turnRunnerParity.test.ts`: 30 of 30 pass.*
- [x] A During AI Output Script switches a trait whose Script advances 60 minutes, and After the AI advances 60. Later After the AI Scripts read two hours, and the turn lands two hours, live and in both re-rolls. *Verified: `GameViewer.scriptTime.test.tsx`: live and in both re-rolls.*
- [x] The Scripts Reference sentences of G5 match tests that pin each case. *Verified: `scriptLanding.gates.test.ts`, `scriptLandingTurn.test.ts` and `GameViewer.scriptTime.test.tsx`.*
- [x] A changelog fragment names the player or author effect of G1 and G2. *Verified: Two fragments: `script-chain-gates-07-late-switches.md` and `script-chain-gates-07-renames.md`.*
- [x] World and save `.json` shape unchanged. *Verified: The type closure shape tests pass. Only their file lists gained `castNames.ts`.*

For you: in a world where the story can give an item with a granted trait, get that item in play. Check that the trait's Script shows its effect in the same turn.
For you: in a world where Before the AI renames a character, play the turn of the rename. Check that the character stays in the scene.

## Landed

**Behavior**

- **Before the AI fault: existed.** The next prompt was sent before the switch Scripts of that landing ended. It now waits.
- **On Call fault: existed.** The Tool call's answer went to the model before they ended. It now waits.
- After the AI and its first settle start from what the switch Scripts of the story's item changes and Skill Uses leave.
- The names of the cast and the places follow Before the AI and each On Call landing. The turn matches the new name and the old one. An old name that another one took goes to that one.
- A re-roll keeps the minutes of a switch that a During AI Output Script makes. No save field was added.

**Fixed after the review**

- Regenerate Choices keeps a character that the turn renamed.
- A Stop that keeps the reply no longer shows the old name beside the new one. A turn that fails puts the old name back on screen.
- When two characters share a name and one is renamed, the shared name stays with the other one.
- A Stop during the On Call wait keeps the Tool's saved writes.
- A stat re-roll keeps a bar change of a switch Script that ends while the stats request runs.

**Limits**

- Regenerate Choices runs no switch Script that a landing fires (G3, Q17). The Scripts Reference says so.
- A During AI Output rename applies from the next turn.

**New gap, not fixed**

- With Describe Characters on, the discover pass looks up each stored name of earlier turns. After a rename nobody has the old name, so the pass adds a new character under it. That character then holds the old name, so later turns give the stored name to it. This ticket did not change that pass.

**Not verified**

- No play session in the app.
- No test for two parallel requests that each call an On Call Tool.

**For you**

- For you: in a world where the story can give an item with a granted trait, get that item in play. Check that the trait's Script shows its effect in the same turn.
- For you: in a world where Before the AI renames a character, play the turn of the rename. Check that the character stays in the scene.
