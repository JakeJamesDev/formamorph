# 05: One Write, One Render

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: effect rewrites with a parity net; the handshake rows are excluded and belong to 11 and 12.

**What to build:** the effects in the spec's Q21 table that are not handshakes stop setting state after a write's render (Q21): the look stats and stat switches become one derived read, the page's messages a derived read in Middle, the ambient sound a store subscription, the like prompt a read of the committed-turn count, and the Settings preview a getter plus a subscription while it is on show (Q10).

- [ ] A globalStats or gameTime write causes one game view render, not two.
- [ ] Each non-handshake row of the Q21 table takes its target form; the settle after a loaded save and the ambient sound rows are confirmed against the code first and the Landed section records what was found.
- [ ] The Settings preview values update live while the preview is on show, as today.

For you: Nothing a player sees changes; open Settings with the preview showing and play a turn.
