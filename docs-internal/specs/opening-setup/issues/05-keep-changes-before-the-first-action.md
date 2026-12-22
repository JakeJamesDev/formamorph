# 05: Keep Changes Made Before the First Action

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec says how to find the player's switches and which existing rule applies them, and each kind of change has its own case.

**What to build:** what the player changes before the first send stays on every page-one regenerate: a trait, the persona, a World Option and the location. The changes count for the list too (Q7, D3; spec, The regenerate).

- [ ] The player's trait switches are found by comparing `before` with the start under the save's Drawn Opening. A disabled trait counts as switched off, and a held trait that the start did not give counts as switched on. Global and owned traits both work.
- [ ] When that Opening is gone from the world, the start under no Opening stands in, and the regenerate gives no error.
- [ ] A trait that a gate turned off is not a switch. The gates decide it again under the new row.
- [ ] The switches apply to the new start by the trait panel's own rule. No script runs for them, and no log line is written for them.
- [ ] A trait switched off before the first send stays off after a regenerate. One switched on stays on. An owner gated on that trait joins or leaves the list to match.
- [ ] A persona switched before the first send stays, and the start is settled for that persona. Its Self Openings make the list.
- [ ] A World Option changed before the first send stays, and the list follows it.
- [ ] A location changed before the first send stays, and the list is still the one of the starting location.
- [ ] Send, regenerate, switch a trait, send, regenerate: the switch stays, and so does a log line from between.
- [ ] Each case runs live, and through a save and a load.
- [ ] A stat that a When a Trait Switches script wrote before the first send is settled again, as today. A case records it, since the spec leaves it out of scope.
- [ ] Docs in this ticket: the Entities page's section on regenerating page one says what stays. One changelog fragment.

Ticket 04 can run at the same time. This ticket puts its cases in the suite that ticket 01 made, and leaves the setup table to ticket 04.

For you: start a game, switch a trait off, send, and regenerate page one twice. The trait stays off.
