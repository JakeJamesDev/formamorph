# 11: Turn Reads

Status: ready-for-human
Blocked by: 06, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: the history trim and the prompt build decide what the model sees; a changed read changes every request body.

**What to build:** the turn's pure reads become module functions over the stores, a settings getter, the run-control holder and the play context (spec, Game Actions; Q12, Q34, Q35). These are the context and scene values, the live scene, the turn lore, the world position, the history trim with its embed and relevance reads, the turn prompts and settings, the stat request and the present entities. The game view's call sites call the module functions; the send body stays for ticket 16.

- [x] Each moved read takes its inputs at call time; none closes over a render value. (`turnReads.test.ts`: settings, store and play world read when a read runs)
- [x] The game view keeps no copy of a moved read; its call sites call the module. (both reviews; the last copy, the world stats prompt check, went in the fold-in)
- [x] A request body built after this ticket is byte-equal to one built before it, for the same state (parity suites and the request-body tests). (node parity suites in the gate; 12 mounted request suites by hand, 87 tests; the spec review compared each body)
- [x] Unmounted tests cover the history trim and the prompt build over real stores (seam 2). (8 tests; three guards proved by putting their bug back)

For you: Nothing a player sees changes; play a few turns in a long save.

## Landed

Rebase: the one allowed `git rebase main` moved the branch onto ticket 08's landing (f030634c6); the review ran against that commit.
Prepare's rebase met ticket 09's landing in the game view: its scene image port's two reads now call the module.

Review: both agents ran (Opus). Folded in:
- The scene and lore caches reset when a play input changes (a persona load, a placeholder roll, a switch); a test guards it.
- The Settings prompt preview reads again when its inputs change, as before.
- The world stats prompt check moved to the module; the start-state trim test now fails when the trim reads the store.
- A rename (`TurnReadBook`), shorter comments, a stale comment, a duplicate dep, and comments on the test casts.

Kept:
- The opening cue rides the port beside the settings getter (Q15); the port is set from each committed render.
- The memory bar stays a game view effect over the trim's inputs, the same form as before.
- The source-scan rows in `personaReaders.test.ts` and `useResolvedWorld.playerName.test.tsx` now match the module and the port.

**Not verified**
- Settings are read when a read runs, so a Settings change during a running turn reaches that turn's later builds. Before, the turn kept the settings of its send. No test pins either way.
- The game view passes its render state as `at` until tickets 12 and 16, so `scriptPlacesNow` and the cast placement effect rebind on every store write. The render guard stays green.
- 12 mounted game view suites ran by hand; the other mounted suites run at prepare.

**For you**
- Nothing a player sees changes; play a few turns in a long save.
