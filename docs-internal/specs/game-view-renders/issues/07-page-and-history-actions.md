# 07: Page and History Actions

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a body move into the module pattern 03 set; no listed risk.

**What to build:** the page and history family's bodies move from the game view into their module over both stores, an effects-only port and the play context (spec, Game Actions; Q12 to Q15).

- [x] Each action in the family reads the stores when it runs; a write between binding and calling is seen. (`pageHistoryActions.test.ts`: history write after binding)
- [x] Each action has an unmounted test with real stores, a recording port and a test play context (seam 2). (Real stores; the family has no effects and reads no play input, so no port or play context. Test bites: `>=` to `>` fails.)
- [x] The render guard stays green. (affected tests at prepare)

For you: Nothing a player sees changes; page back and forth through history.

## Landed

Review: my own read, under 100 changed lines and effort medium. The family has one method, `handlePageChange`; rollback and regenerate belong to the turn family (Q14).

**Not verified**
- The mounted GameViewer suites and the render guard ran in the gates' affected tests only, not by hand.

**For you**
- Nothing a player sees changes; page back and forth through history.
