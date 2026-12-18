# 12: Regenerate, Rollback and Re-Roll

Status: ready-for-human
Blocked by: 16
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and the landing hooks. The stat re-roll holds a draft and the Turn Replay port reads render state today.

**What to build:** regenerate, rollback, regenerate choices and regenerate stats move into the turn actions module (spec, Game Actions; Q16, Q25). The re-send after a regenerate and the start of a drawn Opening become direct calls inside the action. The Turn Replay port reads the stores.

- [x] Each action reads the stores when it runs; no Turn Replay port member reads a render value.
  - The rollback test writes `gameStates` after the actions are bound. `rerolledAction` lost its draw fallback: the save decode fills a missing `openingAction` (ruling below).
- [ ] After a regenerate and a rollback, the snapshot holds the same state as before this ticket.
  - Tests assert the fields each action writes, and the review compared each path to the old code. No test compares the whole snapshot with the build before this ticket.
- [x] Unmounted tests cover each action's main path and Stop (seam 2).
  - `turnRerollActions.test.tsx`: 12 tests, including the list reopen, both page-one redraws and both deferred re-sends.
- [x] ADR-0023's Turn Replay port line is updated.

For you: Regenerate, roll back and re-roll stats in play, with a Stop during a re-roll; nothing a player sees changes.

## Landed

- Rollback and regenerate call `cleanupBetweenTurns` directly (ruling 1). A regenerate re-sends in the same call. It waits one render when the restore changes the persona (ruling 3) or the redraw changes `startWeatherSet` (review, item 1).
- A save without `openingAction` whose history holds the opening turn loads it as `OPENING_STAND_IN`. A save with no history keeps null (review, item 2; the user's call). The export shape does not change. A resaved pre-3.10.0 save now writes the stand-in.
- The stat re-roll takes its page snapshot only once its draft commits. Before, a deferred snapshot could also run after a load abandoned the draft.
- `useDeferredSnapshot` is gone; it had no other users.
- Reviewed by two agents (Standards, Spec). Their findings are folded in.

**Not verified**

- Not played in the live app.
- `redrawOpening` on the send port still reads the view's opening session. It is not a Turn Replay port member.
- The ruling-3 test fires the deferred send by hand. It does not refresh `play.read()`, so it shows the restored `personaRef` only.

**For you:** Regenerate, roll back and re-roll stats in play, with a Stop during a re-roll; nothing a player sees changes.
