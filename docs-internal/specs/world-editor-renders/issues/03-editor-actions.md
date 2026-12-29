# 03: Editor Actions

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical change with an in-repo example, the Game Actions context.

**What to build:** The editor's calls (show a tab, select, navigate to a finding or a hit, open Find, leave) read the stores when they run. One context gives them out as one object that is stable for the editor's life (spec, D4).

- [ ] The actions object keeps one identity across a tab change, a selection, a typed letter and an undo.
- [ ] Find, Take Me There, a Bench finding's Open, the tour and undo all go through these actions, and land where they land today.
- [ ] A call that pairs the world lists with the world's id, load or saved copy reads all of them from the last commit (D4). A test loads a second world and saves at once: no save holds one world's lists under the other's id.
- [ ] An action that runs in the same event as a write reads the new value.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
