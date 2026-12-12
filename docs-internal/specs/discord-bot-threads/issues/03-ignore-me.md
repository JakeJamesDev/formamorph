# 03: The /ignore-me Command

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q32 to Q35; section "Ignored players")

Model rationale: medium by rule: clear scope that the tests check. It copies the shape of `/forget-me`.

## What to build

A player who wants only human help runs `/ignore-me`. Morphie stops replying to them, and the same command turns her back on.

- The command is open to every member, works while the bot is paused, and replies privately with the new state.
- While it is on, their posts are logged but get no check, no image read, no hand-off and no limit slot. This covers the channel and every thread, also ones she is already in.
- A call (02) still gets one answer under the normal rules. They stay ignored.
- Turning it on deletes the player's note, and none is written while it is on.
- `/forget-me` keeps the setting, and its reply says so.
- She still answers other members who call her in a thread the ignored player started.

Docs: the privacy policy's Discord section says what the command stops, that posts are still logged and can be used, and that the setting stays after `/forget-me`. The pinned note and the server doc name the command.

## Acceptance criteria

- [ ] Running it twice turns it on and then off, and each private reply names the new state.
- [ ] An ignored player's question makes no model call and no post, in the channel and in a thread.
- [ ] A mention from an ignored player gets one answer, and their next plain post gets none.
- [ ] Turning it on deletes their note, and a finished conversation writes none.
- [ ] `/forget-me` leaves them ignored and says so. For a player who is not ignored, its reply is unchanged.
- [ ] The setting survives a restart and the retention sweep.
- [ ] The operator still makes a pair by answering an ignored player.
- [ ] The privacy policy fits its size cap, and its Discord section covers the command.
