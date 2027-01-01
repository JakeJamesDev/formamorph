# 01: Build the App From One Steam Switch

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The tests and the build scan check the whole result.
Spec: `docs-internal/specs/steam-build/spec.md` ("One Steam switch" and "Testing Decisions")

## What to build

One build switch makes the Steam build. Every Steam difference reads it, or a named capability that it sets.

- Today one community check also decides Formamorph AI. Split it into separate capabilities: Formamorph AI, community, Patreon offers and usage reports. Add one for the Avatar feature, one for self-update and one for the Demo AI. The Steam build has only Formamorph AI.
- List every reader of the old check in the landing message, each with its Steam value.
- The switch also sets no bundled Avatars, the safe tag list and full-quality world images. Nobody sets the older switches by hand for Steam. They keep working for the other builds.
- The Demo AI is in no list, preset or default. A first start with no AI chosen leads to setup, not to an error.
- The app never looks for updates and shows no update message.
- Community Creations stays hidden until ticket 16 gives it a target.
- One command builds and packages the Windows Steam app.
- A scan reads the packaged app and fails on a forbidden item. Each forbidden item is its own small file in one folder, so later tickets add theirs without conflicts. This ticket adds Avatar files, the explicit tag list and the Demo AI address. Ticket 02 adds Patreon addresses. Ticket 13 adds Valentines Survival.
- A short list of allowed addresses, each with a reason, covers license notices and engine downloads.
- The dev router can show the Steam build's screens, so later tickets can check them.

This ticket owns every capability name. Other tickets only read them.

## Acceptance criteria

- [ ] One command makes a packaged Windows Steam app, and the scan passes on it.
- [ ] The scan fails when one forbidden file or address is put back.
- [ ] A Steam build with Formamorph AI on sends no usage report and no community request. A test proves it at the network level.
- [ ] No Demo AI, updater or community control appears in a Steam build.
- [ ] The other builds keep today's values for every capability.
