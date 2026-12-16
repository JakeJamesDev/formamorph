# 05: The Script Landing Over the Store

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: detached and parallel runs land through their own short drafts in the order they finish (Q10b).

**What to build:** the **Script Landing** runs each script over a read of the store and lands the result through one short draft with no await inside it (Q10). Detached runs (switch runs, item event runs) and parallel runs each land through their own draft, onto the latest state, as today. The item, Effect and Body settle moves into the module over the store (Q9). The Script Landing no longer waits for a render.

This ticket defines the shared effect capabilities (Q13, Q14) once; tickets 06, 08 and 09 compose them. The Script Landing's port holds only effects outside the playthrough. Its ref mirrors and adapter state members go. Its mounted tests move to its entry (Q7). Players see no change.

- [ ] A run lands through one short draft with no await inside it.
- [ ] Tests show two runs between turns that finish in either order land as today.
- [ ] A test shows a detached run that finishes after its parent landed lands onto the latest state.
- [ ] The settle reads earlier writes in the same landing with no render wait; `useLandedWrites` has no caller from the Script Landing.
- [ ] The shared effect capabilities exist, and the Script Landing's port holds only effects.
- [ ] The Test Bench uses its own store and the same assembly as play.

For you: Nothing a player sees changes.
