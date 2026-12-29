# 12: Entities, Stats, Traits and Skills Read Single Values

Status: ready-for-agent
Blocked by: 07, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** Typing in Entities, Stats, Traits or Skills redraws only what shows the change (spec, D8).

- [ ] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8).
- [ ] A file that only writes uses the stable actions context.
- [ ] The Entities and Skills toolbars no longer run the list half a second time (spec, D11).
- [ ] This covers the shared field sections that these tabs own, such as descriptors, modifiers, an entity's traits, stats and skills, and avatars.
- [ ] A rename shows at once in every open part that prints the name.
- [ ] Rows for the four tabs in both layouts: type one letter in a field, and write to a list that the tab does not show.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.

For you: In a large world, type in an entity's description and rename a stat. Both should feel quick, and the new name should show everywhere.
