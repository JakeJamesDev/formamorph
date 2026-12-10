# 03: Bot Process and Help Pack Sync

Status: ready-for-human
Base: b8e2096
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q9, Q21, Q24, state and storage)

Model rationale: two processes share one SQLite file (WAL, busy timeout, schema wait) and a new settings key with admin-only access.

## What to build

The Discord bot runs as its own systemd unit beside the API and shares its database and settings. At start it waits for the API's schema, then loads the help pack from the newest `v*` tag of the app repo and checks for a newer tag every hour. Until a first sync succeeds it stays quiet. This ticket owns the `discord_bot` setting and the bot's config module; later tickets add fields to them.

## Acceptance criteria

- [x] A `discord_bot` setting is declared with a validator and admin-only access, holding at least enabled, paused, channel id, the user's account id, model ids, per-model prices, the ceiling, per-player limits, log retention and an optional GitHub token. *(`discordBot.test.js` › the discord_bot setting: validator cases, mod 403 on read and write)*
- [x] SQLite runs in WAL mode with a busy timeout for both processes. *(› the shared database file: a child process opens `config/db` read-write and read-only, reads `wal` and 5000 ms)*
- [x] The bot never runs migrations and waits at start until the schema version is current. *(› the schema version: hash stamp, wait tests, and the spawned bot left an old file unmigrated)*
- [x] Missing env keys (Discord token, Anthropic key) stop the bot at start with a message naming each. *(› the bot process: both missing, one blank; exits before the database opens)*
- [x] Sync picks the highest `v*` tag by version order and loads that tag's help pack; the same tag does nothing; a failed fetch keeps the last pack (fake GitHub API tests). *(`discordBotSync.test.js`; one live run against GitHub picked v3.11.0 by version order)*
- [x] On first boot with no pack, the bot reports not-ready until a sync succeeds. *(› is not ready on first boot; live run logged `Help pack: none yet` and a 404 at v3.11.0)*
- [x] The server doc covers the new unit, its env keys, and restore steps that stop the bot first and start it last. *(`docs-internal/server.md` › Discord bot, Restoring; read back)*

For you: create the Discord application, turn on the Message Content intent, invite the bot, and add its env keys on the server.

## Landed

**Not verified**

- The systemd unit has not run on the server. The unit text in the server doc is untested there.

**For you**

- create the Discord application, turn on the Message Content intent, invite the bot, and add its env keys on the server.
- Create `formamorph-discord-bot.service` from the server doc's Discord bot section, then `systemctl enable --now` it. Expect `Help pack: none yet` and a 404 sync failure until a release tag carries `helpPack.json`.

**Notes for later tickets**

- The setting validator requires every field. `Setting.get` does not merge defaults into a stored row, so a ticket that adds a field must read it with a fallback, or older rows break its reads.
- The schema version is a hash of `src/schema/` (amended Q35). A new table in `tables.js` changes it, so later tickets need no extra step for the bot to wait on.
- WAL exposed a race in `bootSchema.test.js`: its `runScript` resolved before the killed server exited. It now resolves on exit.
- WAL also changed backup and restore: `npm run backup` now uses the online backup API, and `npm run restore` removes stale `-wal` and `-shm` files (Q35).
