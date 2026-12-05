# 05: The Turn Landing Calls The Script Landing

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: clear scope, and the Turn Landing's order tests check the whole result. Prior art: the Turn Landing's recording fake port.

## What to build

The Turn Landing reaches script runs through the Script Landing, not through its own port. The game plays exactly as before.

- The Turn Landing takes the Script Landing as an injected value and calls it for the stat changes with stat code, the stat code with no stat response, the landing of the output run, the Effect ticks and the item events.
- The Turn Landing's port loses those keys. The per-turn settle and the Inventory pass stay port keys.
- The Turn Landing's tests pass a fake Script Landing that answers with a canned landing and records the wait. The order assertions keep their meaning.
- ADR-0019's amendment line and the glossary's Turn Landing entry stay true; correct either if this ticket makes it stale.

## Acceptance criteria

- [x] The Turn Landing's port holds no key that runs or lands a script; the game view fills none. `TurnLandingPort` lost the five keys; the view's `turnLandingPort` fills none, and typecheck passes.
- [x] Every existing Turn Landing order test passes with only the fake and the call names changed; the diff shows no changed order assertion. The diff touches `landTurn(...)` arguments, the fake's receiver (`fake.scripts`) and the `StatCodeLanding` import; 101 Turn Landing tests pass.
- [x] One Turn Landing test lands a turn with the real Script Landing and the real sandbox, and shows a script's stat write in the landed result. `turnLanding.scripts.test.ts`: Strength 9 on the fake Script Landing port's stats and in the gate stats handed to `settle`. It fails when the After batch reads the pre-response stats.
- [x] No import cycle: the Script Landing imports nothing from the Turn Landing. grep of `scriptLanding*.ts` and `turnEffects.ts` finds no `turnLanding` import.
- [x] World and save `.json` shape unchanged. No type in `@/types` or the save envelope changed.
- [x] No changelog fragment: nothing a player can see changed.

## Landed

The Script Landing's Turn Landing calls live in `src/lib/turnPipeline/scriptLandingTurn.ts`: the `TurnScripts` interface and the `turnScripts` factory (Q-A to Q-C, ruled by the spec session on 2026-12-05). Notes for the spec session:

- `TurnScriptsPort` adds four entries, not two: the commits `statDiagnostics` and `showStatDeltas`, and the reads `readStats` and `readEntityStats`, which keep the stat response's read point.
- The shows, the tells and the before-box undo reach the view through `LiveOutputSource`, an injected object beside the port, in today's order. The re-roll's output replay comes in as `ReplayedOutputSource`.
- The view builds its `ScriptLandingPort` once per render (`scriptLandingPort`), not once per run. Every caller of `prepareStatCode` lands through it; its contents are unchanged.
- A live output run with no On Call state now lands through the landing render's port, not the port of the render that opened the run. Both ports hold refs and stable setters only.
- Pre-existing, unchanged: the re-roll's replayed output landing checks the re-roll signal but not the mounted check or the play signal before it lands. A fix needs a ruling (Q6, Q10).

**Not verified:** none.

**For you:** none. Play is unchanged; the mounted game-view tests, the output-script and re-roll tests among them, ran unedited in prepare's gates.
