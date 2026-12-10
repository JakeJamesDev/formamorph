# 04: Answers in #help

Status: ready-for-human
Base: 00bdb7c
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q1, Q2, Q6, Q7, Q8, Q12, Q14, Q19, Q32, Discord behavior)

Model rationale: it builds the bot core seam every later ticket extends, spends real money per call, and carries a `For you:` line.

## What to build

A player's message in #help gets an inline Discord reply from Sonnet in Morphie's voice, from the help pack's system prompt. This ticket owns the bot core (Discord event in, actions out) with fake Discord and model adapters, the Discord gateway adapter, and the Anthropic model adapter. Each call records tokens and cost. The daily ceiling pauses the bot and alerts staff once. An admin slash command pauses and resumes it. Nothing answers while `enabled` is off.

## Acceptance criteria

- [x] The core answers a #help message and stays silent outside #help, for bots, for itself, for very short or emoji-only messages, while paused, and while disabled. *(`discordBotCore.test.js` › which messages the core answers; short bar per Q39)*
- [x] Player text reaches the model only as quoted message content, never in the system prompt. *(`discordBotCore.test.js` › what reaches the model, incl. a closing tag in player text)*
- [x] An answer over 2,000 characters splits at paragraph breaks into at most three messages; longer is cut to three. *(`discordBotCore.test.js` › a long answer; the handoff mention always fits the last message)*
- [x] Each model call stores a usage row with input, output, cache-write and cache-read tokens and a cost from the setting's prices. *(`discordBotCore.test.js` › usage and cost; SDK usage mapping on a fake client)*
- [x] At the daily ceiling the bot pauses, the staff alert fires once, and the pause clears at UTC midnight or on an admin resume. *(`discordBotCore.test.js` › the daily ceiling; the alert goes to the admins through `alertAdmins`)*
- [x] Pause and resume are an admin-only guild slash command; a player who runs it is refused; pause survives a restart. *(`discordBotCore.test.js` › the /morphie command; command JSON built with real discord.js: `default_member_permissions` 8, guild context)*
- [ ] The gateway uses the Guilds, Guild Messages, Message Content and Guild Message Reactions intents, registers commands to the one guild, and never answers messages missed during a reconnect. *(core half tested: `discordBotCore.test.js` › never answers what a resume replays, in Discord's order; the gateway has not connected)*

For you: with the bot enabled in a test channel, ask three real questions and judge whether the replies read like Morphie on Discord.

## Landed

**Not verified**

- Gateway criterion: no bot token exists locally, so `gateway.js` has never connected to Discord. The intents, guild registration and the `ShardReconnecting` → not-live wiring are read against discord.js 14.28.1 source, not run. The core's replay guard is tested.
- No live Anthropic call: no `ANTHROPIC_API_KEY` locally. Structured output (`output_config.format`) and prompt caching on `claude-sonnet-5-5` are untested; the adapter is tested on a fake client only.

**For you**

- with the bot enabled in a test channel, ask three real questions and judge whether the replies read like Morphie on Discord.
- Expect mostly handoffs until ticket 05: 04 sends no guide sections, so the not-in-guide rule fires on most questions and pings you.
- Deploy runs `npm ci`, which installs the two new dependencies (`@anthropic-ai/sdk`, `discord.js`). This branch only changed `package.json` and the lockfile; your local `node_modules` lacks them until you run `npm install`.
- Run `/morphie pause` as a non-admin account and as an admin, then `journalctl -u formamorph-discord-bot` for the `/morphie registered` line.

**Notes for later tickets**

- Handoff path (Q39.5): the answer model returns `{ reply, handoff }`; the core appends `<@userId>` and `perform` sets `allowedMentions` to that one id, `repliedUser: false`. 06 reuses it for its handoff and explicit decline.
- `discord_usage.kind` already allows `check` and `note`. Record through `DiscordUsage.record({ ..., tokens, price })`; it prices the call.
- `discord_replies` holds one row per posted part (bot message id → player message id, player id). 07 and 08 build conversations and reactions on it.
- `src/models/DiscordCeilingPause.js` and `src/utils/hostedPause.js` repeat the same per-day pause shape. A shared day-pause model is a possible follow-up; 04 left it apart.
