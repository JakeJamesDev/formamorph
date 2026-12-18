# 16: Send and Abort

Status: ready-for-agent
Blocked by: 15
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency and the landing hooks. The send drives the Turn Landing and the Action List Runner, and its snapshot and autosave steps must keep the saved bytes.

**What to build:** the send and abort bodies move into the turn actions module, over the reads, transport and landing of tickets 11, 14 and 15 (spec, Game Actions; Q12, Q16, Q25, Q34). The deferred turn snapshot, the committed-turn count, the autosave after a turn and the between-turns cleanup become steps of the action. The named-hides re-send is a direct call. The dev probe hook drives the bound send and reads the run-control holder.

- [ ] Send and abort read the stores when they run and take run control from the run-control holder.
- [ ] A send keeps the settings it started with for every build in its turn, as before ticket 11 (ticket 11 left the reads following a Settings change mid-turn).
- [ ] A send also keeps its start values for four transport reads that ticket 14 left at request time: the can't-fit landing's location, the scene-list cast, the streaming read-aloud gate, and the reveal mode (a Fade-in toggle mid-turn must not skip the drain wait).
- [ ] After a turn, the snapshot holds the same state and the autosave the same bytes as before this ticket.
- [ ] The probe hook no longer waits for a render to refresh a closure.
- [ ] Unmounted tests cover the main path, Stop, and the snapshot parity (seam 2).
- [ ] ADR-0023's run-control line and the Action List Runner port line are updated.

For you: Play several turns with a Stop in the middle; nothing a player sees changes. Run a baseline probe smoke to confirm the probe hook.
