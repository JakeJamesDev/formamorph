# Spec: Viewed Gates

Status: done
Status note: Closed 2026-12-25. Tickets 01–04, last landing e7fd3691a. Review: two gaps on past pages fixed before the close (f0a749c25), spec text corrected. 2 gaps deferred to the backlog. Gates on 2026-12-25: lint green; test red only in `src/App.screenFocus.shell.test.tsx`, which passed 3 of 3 runs alone.
Spec session: viewed-gates — spec

One module answers what the gates read for the turn on the page the player is viewing. Pictures, the Traits tab, the Skills list and the Location tab all ask it, so they agree with each other and with that turn.

This spec comes from the architecture review of 2026-12-24, candidate 1. It takes the item that the Setup Gates spec left out of scope.

## Problem Statement

Three places build the gate read for the turn on screen by hand: the pictures, the Traits tab and the Skills list. The stat gates of a past page are a fourth build. The lists of inputs differ. A mounted throwaway test reproduced each case below on 2026-12-24, at 812f2e245.

- **A picture on a past page reads today's items.** A backdrop shows while the player owns the Lantern. On page 1 the player held it. The player has since lost it. Page 1 shows the plain backdrop. This breaks Image Visibility Rules Q34, which says that the picture follows the viewed turn.
- **A picture still counts a stat that is switched off.** A backdrop shows while Mana is above 50. Mana holds 80, but its own Enabled gate has switched it off. The backdrop still shows. The Traits tab treats the same Condition as failed. This happens on the latest page too.
- **A past page forgets a character who is off now.** Bram was on at page 1 and held a trait. Bram's Enabled gate has since failed. A backdrop on page 1 that needs Bram's trait does not show.
- **A past page reads the wrong stat gates for a character met in play.** Wren's Trust was off on page 1 and is on now. Page 1 treats Trust as on. The reverse is wrong too. Library characters have the same fault. When no world stat has a gate, page 1 copies today's answer. When one has, page 1 always treats Trust as on.
- **A past page in a place that is off now shows today's place.** Page 1 was in the Mill. The Mill's Enabled gate has since failed. Page 1 paints the backdrop of the Yard, where the player stands now. Its Sheltered flag, its weather mask and its ambient sound are the Yard's too. The Location tab names the Yard.
- **The Location tab of a past page shows today's exits and locks.** A place was open at page 1 and is locked now. Page 1 shows it as locked.

The source of the v3.12.0 release has all of these faults. The Sheltered flag and the mask were read in the source, not run.

The Traits tab and the Skills list already read the viewed turn's items and stat gates. They share the faults with characters, because all readers take the cast that is on now.

## Solution

The player sees one answer on every page.

- A past page shows the place, the pictures, the trait lines, the Skills, the exits and the locks that its own turn had.
- A Condition on a switched-off stat fails for a picture, as it does for a trait.
- The next input that a gate can read is added in one place, and every reader gets it.

## Rulings

| # | Ruling |
|---|---|
| Q1 | A picture ruled on a switched-off stat hides. This holds on every page. It applies Image Visibility Rules Q21 to a stat that its Enabled gate turned off. |
| Q2 | A past page's gates read the characters who were on at that turn. This is for gates only. Who the panels list does not change. |
| Q3 | A "playing as" Condition on a past page reads today's persona, as now. A save does not record the persona of each turn, and this spec does not add it. |
| Q4 | One effort. The first ticket builds the module and moves the pictures to it, which fixes the picture faults. Later tickets move the Traits tab and the Skills list. There is no separate patch first. |
| Q5 | The module and the concept are called **Viewed Gates**. |
| Q6 | Backdrops, the Map Background, entity galleries, item pictures, the Traits tab and the Skills list take the one read. Mention cards keep the current turn on every page (Character Mentions Q46), and they follow Q1. No save or world shape changes. Panels do not render more often than today. |
| Q7 | The tests use one seam that exists: the real panels, mounted over a staged playthrough. |
| Q8 | The whole Location tab of a past page follows its turn: the place, the exits and the locks. Travel stays off there. The user then chose to move it in one ticket with the backdrop's place and the ambient sound, so that a past page never shows two places. |

Q8 comes from the review of this spec on 2026-12-24. An adversarial pass and a check of its claims also corrected the derived items and the module's description.

**Derived, not asked.** These follow from the rulings or from what the code does today.

- **D1.** The weather mask follows the backdrop picture, so it follows Q1 and Q2 through it.
- **D2.** Each saved turn holds the list of characters met or added in play. A past page reads its own turn's list. An absent list is empty. A character deleted since then still counts on the pages that hold them.
- **D3.** The Drawn Opening and the hour the story opened at belong to the playthrough, not to a turn. Every page reads the same ones.
- **D4.** A turn saved before a field existed reads that field's empty value, as today. On such a page "owns the Lantern" fails. A turn with no recorded location reads the current one. A page with no snapshot shows the current turn. Both are as today.
- **D5.** The stat rows of the panels use the same stat gates as today's Traits tab. On a past page, the stat rows of a met or library character therefore follow that turn's gates.
- **D6.** A script's picture still wins over the Visibility rules, and it already follows the viewed turn.
- **D7.** The place of a past page is that turn's place, also when it is off now. The backdrop, the Sheltered flag, the weather mask and the ambient sound read it (Weather Q28). An ambience that a script set follows too: a past page reads that turn's override for its own place. The world's music stays live (ticket 04 question, 2026-12-25).
- **D8.** A character who is listed on a past page but was off at that turn keeps the locks on their own rows, as today. The Conditions of others that read this character fail (Q2). The same holds for their own Skills: a Condition on a holder's own Skill reads that holder. Each such character is added alone, so no other row reads them (ticket 03 question, 2026-12-25). Their traits stay out of the player's stat breakdown on that page (close review, 2026-12-25).
- **D9.** The Enabled and Lock gates still read a switched-off stat by its value. Q1 is about pictures, and it brings them into line with trait gates and Skills.
- **D10.** The Local Map of a past page still shows no characters (Local Map Q8). A place that the world no longer has cannot be shown, so that page reads the current place, as today.
- **D11.** A location's lock line shows resolved names on every page, with today's pins. The latest page shows a raw chip today when a gate names something by a placeholder. One change to the shared lock line fixes both (ticket 04 question, 2026-12-25).
- **D12.** A lock line or a Skill's reason line on a past page names a character who was off at that turn but is on today. The line also names their traits and trait groups, and leaves out a Hidden trait, as the latest page does (close review, 2026-12-25). Only the words are known: the Condition still fails (Q2). A character who is off at that turn and today keeps the wording of the latest page, "a missing entity" (ticket 03 finding, 2026-12-25).

## User Stories

1. As a player, I want a past page to show the backdrop that its turn had, so that history looks as it did.
2. As a player, I want a past page's backdrop to read the items I held then, so that losing an item does not repaint old pages.
3. As a player, I want a past page's Map Background to follow the same turn, so that the map agrees with the backdrop.
4. As a player, I want a past page to show the character pictures of that turn, so that a picture agrees with the stat bars beside it.
5. As a player, I want a past page to show the item pictures of that turn, so that worn and carried items look as they did.
6. As a player, I want the weather mask, the shelter and the ambient sound to match the backdrop on show, so that a past page is one place.
7. As a player, I want a picture to ignore a stat that is switched off, so that I do not see a state my character is not in.
8. As a player, I want the picture to return when the stat switches on again, so that nothing is lost.
9. As a player, I want a picture that needs a character's trait to show on a past page where that character was on, so that a later change does not alter the story.
10. As a player, I want the lock lines on the Traits tab of a past page to match that turn, so that I can see why a trait was closed.
11. As a player, I want lock lines to name a character who is off now but was on then, so that no line has a blank or a raw chip.
12. As a player, I want the Skills list on a past page to show what each holder could use then, so that it agrees with the Traits tab.
13. As a player, I want the stat rows of a character I met to follow the page I view, so that a stat that was off then does not appear.
14. As a player with a library character in my game, I want that character's stat gates to follow the page too, so that it acts like the world's own characters.
15. As a player, I want the latest page to stay as it is, except for pictures on switched-off stats, so that the update brings no surprise.
16. As a player, I want paging back and forward to feel as fast as today, so that history stays easy to read.
17. As a player, I want a mention card to show the character as I know them now, so that cards act as they do today.
18. As a player, I want a mention card's picture to ignore a switched-off stat, so that it agrees with the character panel on the latest page.
19. As a player, I want an old save to open and page back without errors, so that my history stays readable.
20. As a player who changed persona, I want past pages to act as they do today, so that nothing changes without a word.
21. As a player, I want a picture that I paged to in a gallery to stay my pick while it is visible, so that the new read does not reset it.
22. As a world author, I want one rule for a Condition on a switched-off stat, so that I can predict pictures and traits alike.
23. As a world author, I want the changelog to say that pictures on switched-off stats now hide, so that I can check my world.
24. As a world author, I want a script's picture to stay on top of the rules, so that my scripts work as they do today.
25. As a developer, I want one module to say what gates read for a turn, so that a new kind of Condition needs one change.
26. As a developer, I want a reader that leaves out an input to fail the typecheck, so that the reads cannot drift again.
27. As a developer, I want a past page to reach its gates through the same pure read as the live turn, so that the two cannot differ.
28. As a developer, I want each panel to keep its own subscriptions, so that a write renders only the panels that show it.
29. As a player, I want a past page to show the place where its turn happened, so that a place that closed later does not turn into the place where I stand now.
30. As a player, I want the Location tab of a past page to list the exits and locks of that turn, so that I see where I could go then.
31. As a player, I want travel to stay off on a past page, so that reading history never moves me.
32. As a player who deleted a character, I want old pages to keep that character's pictures and lines, so that history stays whole.
33. As a player, I want a character who was off at a past turn to keep the locks on their own rows, so that no closed trait looks open.
34. As a world author, I want Enabled and Lock gates to read a switched-off stat as they do today, so that my characters and places do not change.

## Implementation Decisions

### The module

- Viewed Gates is one module. It gives a reader the gate input, the trait world and the switched-off stats for the turn on the page the player is viewing. On the latest page that turn is the current one.
- It also gives the same answer for the current turn on every page. Only the mention cards use it.
- It is built on the pure play reads that already evaluate gates from a state. It does not add a second evaluation. A past page is a state like any other: its own traits, stats, Item Instances, clock, weather, World Option values, location and met characters, plus the values that belong to the playthrough (D3) and today's persona (Q3).
- It works in two steps. The evaluation says who is on, which places are on and which stats are off. The module then builds the readers' gate input from that answer, as the play reads do for the current turn. The gate held in the memo ignores switched-off stats and keeps characters who are off, so no reader takes it.
- It also gives the page's In-Play World, for the page's place, exits and locks.
- The viewed state that the Avatar look uses gains the page's location and its met characters. The module reads the same state, so a page has one evaluation. The Avatar look and the ambient sound follow the page through it.
- The switched-off stats of a page come from that evaluation. They cover the player, the world's entities, library characters and characters met in play. The separate past-page build of the stat gates is deleted. So is its shortcut that returns today's answer when no world stat has a gate.
- The cast that the gates read on a past page is the one that was on at that turn (Q2). "On" means the same as on the latest page: a stranded character is left out. The cast that the panels list still comes from the In-Play World of the current turn, and D8 applies to it.
- A line can name a character who is off or deleted today. The module supplies the names of the page's own cast, resolved with today's pins, as the Avatar look does. The Traits tab ticket adds them, and the Skills list uses the same ones. A character who was off at that turn but is on today is known through a list of names that no gate reads (D12).
- Every input that a gate can read is a required key of the state that the module takes. A caller that leaves one out fails the typecheck.
- The evaluation goes through the gate memo that each mounted game already has. A past page adds its own entries, and it must not push out the live state's.
- A world with no gates and no ruled pictures keeps its cheap path.

### The readers

- **Pictures:** the location backdrop, the Map Background, the entity gallery, the worn items of an entity and the item pictures of the Inventory tab move first. This fixes the faults with items, switched-off stats and characters.
- **Mention cards** move with them, to the current-turn answer. Only Q1 changes for them.
- **The Traits tab** takes the gate input, the trait world and the switched-off stats from the module, and stops building them. Its stat rows use the same answer. D8 is part of this move.
- **The Skills list** takes the trait world and the switched-off stats from the module. It still puts together its own play: cooldowns, grants, holders and who is present.
- **The page's place** comes from the page's own In-Play World. The backdrop, the Sheltered flag, the weather mask, the ambient sound and the Location tab take it in one ticket.
- **The Location tab** also takes the exits and locks from the page's In-Play World. The Local Map and the list below it read the same one.
- **The stat breakdowns** build a smaller trait world to look up names. Ticket 02 left them on it, because the module's trait world would remove no code. A breakdown line for an owner who is off today takes its name from the page's world.
- The Traits tab and the Skills list each add the listed characters who were off at that turn, one at a time (D8). Each builds its own list of today's owners.
- The old entry points are deleted with their last reader. No pass-through stays behind.

### Order of work

- The module and the pictures land first. This ticket also holds the test harness.
- The Traits tab lands second and the Skills list third. The Skills ticket deletes the old past-page build of the stat gates.
- The page's place and the Location tab land after the Traits tab, because both edit the same file. This ticket can run beside the Skills list. Until it lands, a past page in a place that is off now shows the current place, as today.
- A reader that has not moved yet keeps its behavior exactly.
- No world or save file changes shape. The version does not change.
- The changelog line for the first ticket tells authors about Q1. No bundled world has a picture ruled on a gated stat or on an item, so none of them changes.

## Testing Decisions

- A good test here stages a playthrough, opens a page and checks what the player sees: which picture, which lock line, which Skill, which stat row. It does not check which hook was called or what a gate input object holds.
- **The one seam is the harness that renders in a staged game.** It mounts the real panel, or the real view layer for the backdrop and the mention cards. One table of cases holds a world, two turns and the expected answer for each page. Each case runs against every reader that has moved. A case covers one input that differs between the two turns:
  - an owned item and a worn item;
  - a player stat and an entity stat;
  - a stat that its Enabled gate switched off, on the latest page and on a past page, in both directions;
  - a trait of a character who was on then and is off now, and the reverse;
  - a gated stat of a character met in play and of a library character, in a world that has no gated stat of its own and in one that has;
  - the time of day, the weather and a World Option;
  - a place that is off now: the backdrop, the Sheltered flag, the mask, the ambient sound and the Location tab;
  - a library character deleted since then;
  - a character who is listed on the page but was off at that turn: their own lock stays, and a picture that needs their trait hides;
  - a script's picture on a past page;
  - a place that was open then and is locked now, and the reverse, for the Location tab.
- Cases on a trait use a world or a library character. The trait of a character met in play is in no reader's gates today, on any page.
- Each fault in the Problem Statement gets a case that was seen to fail before its fix. Each case has a control that shows the other answer.
- Mention cards get two cases on a past page: the picture follows the current turn, and a switched-off stat hides it.
- A trait's lock line and a Skill's reason line that name a character who is off today get one case each, with a name that holds a placeholder.
- A past page of a turn with no recorded items gets one case (D4).
- The harness stages stats, traits, items and time per turn. It gains the weather, World Option values, switched-off traits, script pictures and met characters.
- Two existing guards stay, and their present cases pass unchanged. The first ticket records the counts before its first change.
  - The count of panel renders per write gains writes for items, weather, a World Option and entity stats, and one run on a past page in a world with gates.
  - The count of gate evaluations for many readers of one state gains a past page. All readers of that page, the Avatar look included, share one evaluation, and the live state keeps its entry.
- The gallery and backdrop tests that replace the gate read with a mock keep their paging cases. Their cases on Visibility rules move to the seam when the seam covers them. The table of ticket 01 does not cover them fully, so they all stayed.
- Prior art: the panel tests for Visibility rules, which already page back once, and the panel tests for stat gates.

## Out of Scope

- Recording the persona for each turn (Q3).
- Who the panels list on a past page (Q2).
- Mention cards that follow the page (Character Mentions Q46).
- The gates of a turn while it lands, and those of a re-roll. The Turn Landing and the Turn Replay own them.
- The Conditions that read a trait of a character met in play. They fail on every page today, and this spec does not change that.
- The Conditions that read a stat of a character who is off. They read the character's stored value on every page, for pictures and for trait gates (found by ticket 01). A trait of that character fails instead. Triaged on 2026-12-25: it stays as it was before this spec.
- The gates before turn one. Setup Gates own them.
- The Test Bench and World Doctor.
- An editor warning for a picture ruled on a stat that has its own Enabled gate.
- The other candidates of the review of 2026-12-24.

## Further Notes

- The full map window keeps the current place. A past page cannot open it from the Location tab.
- A location's lock line resolves chips with the world's pins. It can differ from the Traits tab when a character's own Pin sets the name. Read from the source, not run.
- The panel render guard failed once during ticket 03, and the error text was not kept. It passed 3 of 3 runs on 2026-12-25.
- `GLOSSARY.md` holds the term **Viewed Gates**.
- Community worlds were not checked. One with a picture ruled on a gated stat will look different after the first ticket (Q1).
- The Game View Renders work set the render counts that Q6 protects. A ticket that moves the Traits tab reads that spec first.
