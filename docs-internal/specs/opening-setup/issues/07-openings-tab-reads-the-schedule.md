# 07: The Openings Tab Reads the Schedule

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The badge and the dash exist, one view function builds them, and its tests check the result.

**What to build:** in the editor's Openings tab, the **No Starting Location** badge and the chances follow the schedule at each Opening's start hour (Q10; spec, The Openings tab).

- [ ] For each Others Opening of an entity, the view asks whether the entity can be at a starting location at that row's hour, over every Routine and every Start. The hour is the row's, else the Default Time, else 8 AM, from the same rule as ticket 04.
- [ ] A Wander row whose list holds the Start's place counts for that place alone, because the entity stays there at the start. Any other Wander row counts for each place it can pick. A Generic entity counts for each of its Starts. An entity that follows from the start counts as at the start.
- [ ] The badge shows on an entity only when none of its Others Openings can pass. The patron who starts at the loft and comes to the harbor at night has no badge with a Night Opening, and has one with only a Morning Opening.
- [ ] With one starting location, a row that cannot pass shows a dash and leaves the pool. The other chances add up to 100%.
- [ ] With several starting locations, every Others row shows a dash, as today. No badge per row is added.
- [ ] The note that a start plays the default Opening uses the same pool at each row's hour.
- [ ] Enabled gates change nothing in this tab. Location Openings and Self Openings show as before.
- [ ] Changing a Time, a schedule or the Default Time in the editor updates the badge and the chances. Checked in the preview with DOM reads.
- [ ] A world with no schedule and no set time shows the same tab as before.
- [ ] Docs in this ticket: the World Editor Openings page's section on chances and starting locations. One changelog fragment.

Ticket 06 can run at the same time. This ticket edits the World Editor Openings page, and ticket 06 edits the Test Bench page.
