# 11: Drop Avatars From Every File

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes what worlds, cards, backups and saves store.
Spec: `docs-internal/specs/steam-build/spec.md` ("Avatars"; Q8)

## What to build

A file with a 3D Avatar inside loads in the Steam build with its pictures, and the Avatar never reaches storage.

- Every way in drops the Avatar before anything is stored: world files, character cards, and backups. One shared step does it, so ticket 16 can use it for Workshop worlds.
- The player gets no message.
- A save that names an Avatar plays without one.
- Exports from the Steam build hold no Avatar.
- The shared step also works on a world that is about to leave the app, for ticket 18.

## Acceptance criteria

- [ ] Real files with an Avatar inside go through each way in, and a test reads back what was stored. No Avatar data is there, and everything else is.
- [ ] A save that names an Avatar loads and plays a turn.
- [ ] A world, a card and a backup exported from a Steam build hold no Avatar.
- [ ] A test walks the list of import types, so a new way in can't skip the step.
- [ ] Other builds keep Avatars in all of these.
