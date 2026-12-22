# 07: The Openings Tab Reads the Schedule

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The badge and the dash exist, one view function builds them, and its tests check the result.

**What to build:** in the editor's Openings tab, the **No Starting Location** badge and the chances follow the schedule at each Opening's start hour (Q10; spec, The Openings tab).

- [x] For each Others Opening of an entity, the view asks whether the entity can be at a starting location at that row's hour, over every Routine and every Start. The hour is the row's, else the Default Time, else 8 AM, from the same rule as ticket 04. *Verified: "at each row’s start hour" in `openings.test.ts`; `startMinute` is shared with the start.*
- [x] A Wander row whose list holds the Start's place counts for that place alone, because the entity stays there at the start. Any other Wander row counts for each place it can pick. A Generic entity counts for each of its Starts. An entity that follows from the start counts as at the start. For a Unique entity, a Start with weight 0 counts only when no Start in its Routine has weight. *Verified: the same cases, and "agrees with the game" in `startPlacement.test.ts`.*
- [x] The badge's hint on an entity is true when only the hour is wrong. The badge name and the hint on a location do not change. *Verified: `useWorldOpeningsEditor.test.tsx` and a preview DOM read.*
- [x] The badge shows on an entity only when none of its Others Openings can pass. The patron who starts at the loft and comes to the harbor at night has no badge with a Night Opening, and has one with only a Morning Opening. *Verified: "shows no badge for a patron" and the preview.*
- [x] With one starting location, a row that cannot pass shows a dash and leaves the pool. The other chances add up to 100%. *Verified: the same case and the preview.*
- [x] With several starting locations, every Others row shows a dash, as today. No badge per row is added. *Verified: "judges every start when there are several".*
- [x] The note that a start plays the default Opening uses the same pool at each row's hour. *Verified: the same case, on `defaultStarts`.*
- [x] Enabled gates change nothing in this tab. Location Openings and Self Openings show as before. *Verified: the view reads no gate; the earlier location and Self cases pass unchanged.*
- [x] Changing a Time, a schedule or the Default Time in the editor updates the badge and the chances. Checked in the preview with DOM reads. *Verified: all three changed the badge in the preview.*
- [x] A world with no schedule and no set time shows the same tab as before. *Verified: the earlier editor view cases pass unchanged. A weight-0 Start beside a weighted one no longer counts.*
- [x] Docs in this ticket: the World Editor Openings page's section on chances and starting locations. One changelog fragment. *Verified: the page and `opening-setup-07.md`.*

Ticket 06 can run at the same time. This ticket edits the World Editor Openings page, and ticket 06 edits the Test Bench page.

## Landed

The Openings tab judges each entity's Others row at that row's start hour, over every Routine and every Start a game can roll. No change to the export shape.

**Shared with the game:** `startMinute` (`openings.ts`) and `rollable` (`positionEngine.ts`). `placesAtStart` and `canStartAt` are new. A test compares `canStartAt` with `startPlacement`.

**Rulings added during the build** (spec session): a weight-0 Start does not count beside a weighted one. The entity hint names the Openings' start.

**Review:** two reviewer agents (standards and spec). Fixed: a Generic entity with a leftover Follows the Player flag counted as a follower; the Entity Places agreement test still asked the old rule.

**Not verified:**

- The review fixes had no reviewer.
- The de, es and ru hints are drafts that no native reader checked.

**For you:** nothing.
