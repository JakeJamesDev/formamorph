# 01: Small Redraw Fixes

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec fixes the form of each change (D1, D2), and the Translation Notice test is the in-repo example for the held clock.

**What to build:** A click into a field, the end of a mount and the tour offer's anchor no longer redraw the whole World Editor (spec, D1). The two slow tour test files hold the clock instead of waiting out the real tip delay (D2). The author sees no change.

- [ ] The opened world's id is set while the editor renders; no second full redraw follows a mount.
- [ ] The tour offer's anchor state lives in a small part around the offer.
- [ ] The focused field and the history place live in a small part of their own, with React state and a passive effect and no delay (D1).
- [ ] A test shows that a click into another field does not run the editor root's function again.
- [ ] A test types in one field, clicks into another so the first one writes on blur, then undoes: the undo returns to the field that was left. It passes before the move and after it.
- [ ] The two tour test files fake the timers and the date, show that no tip is there one millisecond early, then let it appear. The product's delay is unchanged.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
