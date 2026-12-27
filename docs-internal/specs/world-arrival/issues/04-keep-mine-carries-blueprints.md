# 04: Keep Mine Carries Blueprints

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk, migration and world content: it converts the previous world and writes carried parts into worlds players already have. A wrong folder gives a part to the author's whole cast (the review's blocker).

**What to build:** an entity kept or unlinked in a world update keeps its linked traits and stats, and the placeholder values it copies (spec: "What a Keep carries", D3, D4, and the World update caller). The author's entities do not change because of it.

**Shared pieces this ticket owns:** the Keep arrival and the walk that follows references. Ticket 05 extends the walk.

- [ ] The failing tests come first for the spec's Reproduce first items 5 (linked traits and stats) and 6. If one does not reproduce, the ticket records it and drops that fix.
- [ ] The world update calls the module with one Keep for each protected copy. The media tests from commit 853160000 move to the table with the same assertions.
- [ ] The previous world is converted to its current form on a copy first. A world stored with the old trait shape keeps its links, and the conversion does not change the stored original.
- [ ] A kept entity keeps its linked Blueprint traits, stats and groups, with everything inside a linked group, and the Blueprint of each Copy.
- [ ] The walk follows Blueprint and shared placeholders in text, group text, values and pins, on the entity, its own traits and stats, Link Overrides and each carried Blueprint. A kept dictionary brings its shared placeholders, as today.
- [ ] When the new version has a part with the same id, that part stands, stays in its place, and the walk stops there.
- [ ] A carried Blueprint keeps its folder only when that folder is carried too. Otherwise it goes to the top of Blueprints. No author entity that links a folder gains a carried part.
- [ ] A linked trait whose old folder left Blueprints is still a Blueprint after the update. The Link survives a load, and the player is not offered the trait.
- [ ] A new version with no Blueprints folder of a kind gets the previous one. One with a folder under another id uses that one.
- [ ] A carried shared placeholder keeps its folder only when the new version has it outside Blueprints.
- [ ] Conditions, scripts, Global Stats, Global Traits, items and locations are not followed.
- [ ] The kept text does not change. Nothing that no kept copy uses comes back.
- [ ] The same update applied twice, with the first result as the previous world, gives the same world. Two kept entities that use one Blueprint bring it once.
- [ ] Unlink gives the same result as Keep Mine, without the link record.
- [ ] The Linked Content help page says what a kept copy brings. A changelog fragment covers it.

Out of this ticket: Skills, Effects and Bodies. A carried row that names one keeps its raw id until ticket 05.
