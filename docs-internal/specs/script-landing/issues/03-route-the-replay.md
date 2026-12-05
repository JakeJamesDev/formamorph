# 03: Route The Replay

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency and a replay that reads refs its callers set between runs. A drifted read passes the gates unseen. Prior art: Turn Landing ticket 02.

## What to build

A stat re-roll and a choices re-roll replay their scripts through the Script Landing. The re-rolls behave exactly as before.

- Replay is a second mode. The module names each step the mode skips, as the Turn Landing does.
- The quiet form lands nothing and returns what the run left. The landing form lands as the live turn does.
- A replay run takes the pre-turn read with a base from the replay run before it. The values replay callers set between runs today (location, scene, Effect clock, turn number, memories, met ids, generic media) become fields of that run's read.
- The run inputs that exist today carry over: the silent prompt host, replayed answers, choices only, replayed, triggers only, and the replay of a saved During AI Output run.
- The quiet replay's own settle moves into the mode.
- Every difference between live and replay is kept as a named mode difference. This ticket fixes none; tickets 07 and 08 do.

## Acceptance criteria

- [ ] Both re-rolls replay through the module; the game view holds no hand-kept set-up for a replay run.
- [ ] An interface test lands one run in the live and the replay mode and compares the port calls; the differences are exactly the named ones.
- [ ] An interface test shows a quiet replay makes no port commit and returns what the run left.
- [ ] An interface test shows a choices-only run returns the scripts' choices and lands nothing.
- [ ] The existing re-roll tests pass unedited.
- [ ] The text-pin read is checked: whether a replayed script's text can resolve under the live code pins with a visible effect. The finding, with an example or the reason it cannot differ, goes in the Landed section for the spec session's triage.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment: nothing a player can see changed.

For you: re-roll the stats of a turn in a world with a before box and an After the AI script, then re-roll its choices, and check both read as before.
