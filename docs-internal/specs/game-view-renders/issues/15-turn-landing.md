# 15: Turn Landing

Status: ready-for-agent
Blocked by: 09, 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: the landing hooks. The commit writes every slice a turn changes and starts the scene image job.

**What to build:** the turn's landing becomes module functions (spec, Game Actions; Q12, Q34, Q35). These are the Turn Landing builder, the turn commit, the before-AI step, the stat-code prepare and run, and the between-turns cleanup step. The commit starts the scene image job through ticket 09's module. The Action List Runner's port reads the stores and the play context.

- [ ] The Turn Landing builder and the commit read no render value.
- [ ] The Action List Runner's port reads no render value.
- [ ] The scene image port's temporary context-values and standalone-pass members (ticket 09) are gone; the module calls ticket 11's read functions.
- [ ] After a turn, every slice holds the same state as before this ticket (parity suites).
- [ ] Unmounted tests cover a commit, a stat-code run and the cleanup step over real stores (seam 2).

For you: Play turns that move the clock, change stats and start a scene image; nothing a player sees changes.
