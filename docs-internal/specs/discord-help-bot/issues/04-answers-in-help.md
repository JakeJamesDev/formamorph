# 04: Answers in #help

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q1, Q2, Q6, Q7, Q8, Q12, Q14, Q19, Q32, Discord behavior)

Model rationale: it builds the bot core seam every later ticket extends, spends real money per call, and carries a `For you:` line.

## What to build

A player's message in #help gets an inline Discord reply from Sonnet in Morphie's voice, from the help pack's system prompt. This ticket owns the bot core (Discord event in, actions out) with fake Discord and model adapters, the Discord gateway adapter, and the Anthropic model adapter. Each call records tokens and cost. The daily ceiling pauses the bot and alerts staff once. An admin slash command pauses and resumes it. Nothing answers while `enabled` is off.

## Acceptance criteria

- [ ] The core answers a #help message and stays silent outside #help, for bots, for itself, for very short or emoji-only messages, while paused, and while disabled.
- [ ] Player text reaches the model only as quoted message content, never in the system prompt.
- [ ] An answer over 2,000 characters splits at paragraph breaks into at most three messages; longer is cut to three.
- [ ] Each model call stores a usage row with input, output, cache-write and cache-read tokens and a cost from the setting's prices.
- [ ] At the daily ceiling the bot pauses, the staff alert fires once, and the pause clears at UTC midnight or on an admin resume.
- [ ] Pause and resume are an admin-only guild slash command; a player who runs it is refused; pause survives a restart.
- [ ] The gateway uses the Guilds, Guild Messages, Message Content and Guild Message Reactions intents, registers commands to the one guild, and never answers messages missed during a reconnect.

For you: with the bot enabled in a test channel, ask three real questions and judge whether the replies read like Morphie on Discord.
