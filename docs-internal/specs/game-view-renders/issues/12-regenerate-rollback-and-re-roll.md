# 12: Regenerate, Rollback and Re-Roll

Status: ready-for-agent
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and the landing hooks. The stat re-roll holds a draft and the Turn Replay port reads render state today.

**What to build:** regenerate, rollback, regenerate choices and regenerate stats move into the turn actions module (spec, Game Actions; Q16, Q25). The re-send after a regenerate and the start of a drawn Opening become direct calls inside the action. The Turn Replay port reads the stores.

- [ ] Each action reads the stores when it runs; no Turn Replay port member reads a render value.
- [ ] After a regenerate and a rollback, the snapshot holds the same state as before this ticket.
- [ ] Unmounted tests cover each action's main path and Stop (seam 2).
- [ ] ADR-0023's Turn Replay port line is updated.

For you: Regenerate, roll back and re-roll stats in play, with a Stop during a re-roll; nothing a player sees changes.
