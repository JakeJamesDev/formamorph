# 14: The Other Tabs Read Single Values

Status: ready-for-agent
Blocked by: 09, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** World Details, Dictionaries, Placeholders, Media, Scripts, Tools, Openings and Options redraw only what shows a change (spec, D8). Placeholder and dictionary stores stay as they are until ticket 15.

- [ ] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8).
- [ ] A file that only writes uses the stable actions context.
- [ ] This covers the editor's own components that read the world, such as the code rename offer and the image rule controls.
- [ ] A delete confirm in Dictionaries or Placeholders opens without a redraw of the list (spec, D11). A row shows it.
- [ ] The Placeholders footer does not run the detail half a second time.
- [ ] The Scripts toolbar and list share one pass over the open view's groups. Today each builds them.
- [ ] A test covers Openings on mobile when the open Opening's owner disappears. The result matches the code before ticket 08 (`82a50d294`).
- [ ] Rows for these tabs in both layouts: type one letter in a field where the tab has one, and write to a list that the tab does not show.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.
