# 13: Items and Locations Read Single Values

Status: ready-for-agent
Blocked by: 07, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** Typing in Items or Locations redraws only what shows the change. Slots, bodies, currencies, placements, connections, weather and routines are part of this (spec, D8).

- [ ] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8).
- [ ] A file that only writes uses the stable actions context.
- [ ] The inside of the Locations canvas keeps its own redraw rules (spec, Out of Scope).
- [ ] Rows for the two tabs in both layouts: type one letter in a field, and write to a list that the tab does not show.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.
