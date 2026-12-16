# 05: The Re-land Goes Through the Runner

Status: ready-for-agent
Status note: The stat re-roll's Running Turn work (running-turn spec) may still be landing; check its tickets before the first edit.
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the re-land runs inside a stat re-roll, waits on renders between steps, and stops on the re-roll's signal or unmount.

**What to build:** after a stat re-roll the **Action List Runner** lands the live list again through the same handlers the first land uses (Q5). The view's hand-kept copy of each kind's re-landing is gone. Players see no change.

The Runner lays the world from before the list, then lands each entry with the persona after it, and drops an unlanded entry with the log line. It waits for each landing's writes to render, and stops on the stop signal or when the view has left. The persona handler runs at once on a re-land, with no wait (Q9); the act-only extras never run on a re-land. Each kind keeps the re-land behavior in the spec's differences table. The two page reads (the stat re-roll's page without the list world, the choices re-roll's page without the live clock entries) move into the Runner. The Turn Replay's re-land callback becomes a call into the Runner; its interface does not change. A Stop during the re-land leaves the list unset, as today (ADR-0022).

- [ ] The view's per-kind re-land code and its latest-render ref are gone; the re-land is the Runner's.
- [ ] Module tests cover the re-land order, the persona after each entry, one log line per dropped entry, and a stop at the signal or when the view has left.
- [ ] A module test shows a list holding a library persona that is no longer live finishes re-landing.
- [ ] A module test shows act-only extras do not run on a re-land.
- [ ] Module tests cover the two page reads.
- [ ] The reroll list and stopped-turn list mounted tests pass, their protocol-only cases moved to the Runner's tests (Q7).
- [ ] The Turn Replay tests pass unchanged.
