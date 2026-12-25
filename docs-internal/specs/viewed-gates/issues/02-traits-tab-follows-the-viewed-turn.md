# 02: Traits Tab Follows the Viewed Turn

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Ticket 01 supplies the module and the case table, and the spec settles each result (Q2, D5, D8).

**What to build:** On a past page, the Traits tab shows the locks, the lock lines and the stat rows of that turn. It agrees with the pictures beside it.

The tab takes the gate input, the trait world and the switched-off stats from Viewed Gates, and stops building them. Read the Game View Renders spec first: it set the render counts that Q6 protects.

**Names.** A lock line can name a character who is off or deleted today. Today's names cover only the characters who are on now. Viewed Gates gains the names of the page's own cast, resolved with today's pins, as the Avatar look does. Ticket 03 uses the same names.

**Listed, but off at that turn (D8).** The panels list today's cast, and a past page's gates read the cast of that turn (Q2). A listed character who was off then would have no gates of their own, and the tab shows a trait with no gate as open. Such a character's own rows keep their locks, as today.

- [x] The Traits tab joins the case table from ticket 01 as a reader, for each case where a trait gate or a stat row can show the answer. (the Traits tab and stat rows readers in `viewedGates.pictures.test.tsx`)
- [x] A trait gate that reads another character's trait follows whether that character was on at that turn, in both directions. ("a trait of a character on then, off now" and "off then, on now", same file)
- [x] The stat rows of a met character and of a library character follow that turn's stat gates (D5). The cases run in a world with no gated stat of its own and in one that has one. (the four "gated stat of a library character" and "met in play" cases)
- [x] A character who is listed on the page but was off at that turn keeps the locks on their own rows (D8). ("keeps the locks on the own rows of a character who was off then")
- [x] A lock line that names a character who is off today shows the resolved name. The case uses a name that holds a placeholder. ("names a character off today, by a name that holds a placeholder in a lock line")
- [x] A lock line that names a library character deleted since then shows the name. ("names a library character deleted since in a lock line")
- [x] The latest page shows the same locks, lines and rows as before. (the latest-page answer of every case in the table)
- [x] Who the panels list does not change on any page (Q2). ("lists no character who is off today, whoever was on then")
- [x] The panel render guard shows no higher count. The gate evaluation guard shows one evaluation for a past page with the Traits tab mounted. (`GameViewer.panelRenders.test.tsx` passes unchanged; `gateMemo.readers.test.tsx` mounts the Traits tab)
- [x] The stat breakdowns take the module's trait world only if that removes code and adds no render. The `## Landed` section says which was chosen. (not moved, see below)
- [x] A changelog fragment covers the Traits tab. It folds into ticket 01's entry when that entry is still unreleased. (own fragment under **In Game**: the fragment format cannot grow ticket 01's entry)

For you: page back to a turn where a character was on who is off now. The trait locks read as they did then, and each line names the character.

## Landed

Two review agents (Standards, Spec) ran on the branch. Their findings are folded in. No save or world shape changes.

The stat breakdowns did **not** take the module's trait world. Their world names today's owners, and the move would remove no code. A breakdown line for an owner who is off today takes its name from the page's world.

**Not verified**
- The running app: no frame or live DOM read. The evidence is the mounted view tests.

**For you**
- For you: page back to a turn where a character was on who is off now. The trait locks read as they did then, and each line names the character.
- Page back to a turn where a character was already off. A lock line that reads their trait says "a missing entity". The latest page words an off character the same way. Decide whether that is good enough.
