# 03: Bot Process and Help Pack Sync

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q9, Q21, Q24, state and storage)

Model rationale: two processes share one SQLite file (WAL, busy timeout, schema wait) and a new settings key with admin-only access.

## What to build

The Discord bot runs as its own systemd unit beside the API and shares its database and settings. At start it waits for the API's schema, then loads the help pack from the newest `v*` tag of the app repo and checks for a newer tag every hour. Until a first sync succeeds it stays quiet. This ticket owns the `discord_bot` setting and the bot's config module; later tickets add fields to them.

## Acceptance criteria

- [ ] A `discord_bot` setting is declared with a validator and admin-only access, holding at least enabled, paused, channel id, the user's account id, model ids, per-model prices, the ceiling, per-player limits, log retention and an optional GitHub token.
- [ ] SQLite runs in WAL mode with a busy timeout for both processes.
- [ ] The bot never runs migrations and waits at start until the schema version is current.
- [ ] Missing env keys (Discord token, Anthropic key) stop the bot at start with a message naming each.
- [ ] Sync picks the highest `v*` tag by version order and loads that tag's help pack; the same tag does nothing; a failed fetch keeps the last pack (fake GitHub API tests).
- [ ] On first boot with no pack, the bot reports not-ready until a sync succeeds.
- [ ] The server doc covers the new unit, its env keys, and restore steps that stop the bot first and start it last.

For you: create the Discord application, turn on the Message Content intent, invite the bot, and add its env keys on the server.
