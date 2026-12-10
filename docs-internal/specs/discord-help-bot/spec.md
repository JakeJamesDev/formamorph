# Spec: Discord Help Bot

Status: done
Status note: Closed 2026-12-10. Tickets 01–10; last landing 2ae86d2 (FormamorphServer). Closed with gaps: ticket 10 fixed the three blocking gaps of the first review. 3 gaps and 6 mutant lines deferred to the backlog. Gates on 2026-12-10: lint green, test red on one load flake (`CodeArea.test.tsx`, green alone).
Spec session: discord-help-bot — spec
Repo: FormamorphServer

Mostly server work. One ticket is in the app repo: the wiki publishes from release tags only, and the voice and help rules move to a file the server can read. Spend figures and the launch value of the daily ceiling stay out of this repo.

## Problem Statement

Players ask for help in the Discord #help channel, and only the user answers. Answers come hours later when the user is busy, and the same questions repeat. The in-app help window, Formaquestion, already answers from the guide in Morphie's voice, but Discord players never see it.

The wiki has a second problem. It publishes on every docs change on main, so it describes features that no released build has yet. A player who reads it, and any helper that answers from it, sees features the player cannot use.

## Solution

Morphie joins the Discord server as a bot app and answers support questions in #help.

- It answers inline in the channel, in Morphie's voice, kept short for Discord. Each answer links to the wiki section it used.
- It answers from the guide as of the newest release, and from past #help answers. When it is not sure, or the issue needs a person, it says so and mentions the user.
- It remembers a short note about each player who asked, which the player can delete with `/forget-me`.
- It stays out of a conversation once the user posts in it. Admins can pause and resume it.
- A cheap check decides whether a message is worth an answer. Per-player limits and a daily spend ceiling cap the cost.
- It is open about being AI: the APP tag, its bio, and a pinned note in #help say so.

The wiki then publishes only when a release tag is pushed. The wiki, the in-app guide and the bot then always describe the same build.

## User Stories

1. As a player, I want my #help question answered within a minute, so that I can keep playing.
2. As a player, I want the answer in plain, short Discord messages, so that it reads like the rest of the channel.
3. As a player, I want the answer to match the build I can download, so that I am not told about controls I do not have.
4. As a player, I want a link to the wiki section the answer came from, so that I can read more.
5. As a player, I want the link to show no preview card, so that the channel stays readable.
6. As a player, I want to keep talking without pressing Reply, so that a follow-up within a few minutes still gets an answer.
7. As a player, I want the bot to ask my version only when the answer depends on it, so that most questions take one message.
8. As a player on an older build, I want to be told when updating fixes my problem, so that I know what to do.
9. As a player, I want the bot to say when it does not know, so that I am not given a confident wrong answer.
10. As a player, I want the bot to bring in the user when it cannot help, so that a person sees my problem.
11. As a player, I want the bot to remember my setup from last time, so that I do not explain it again.
12. As a player, I want `/forget-me` to delete everything the bot stored about me, so that I control my data.
12a. As the user, I want my own #help replies kept without a time limit, so that my answers keep teaching the bot.
13. As a player, I want a pinned note that says the bot is AI and logs #help messages, so that I know what I am talking to.
14. As a player who pastes explicit story text, I want a short reply that the bot cannot read it and that the user is coming, so that I still get help.
15. As a player chatting in #help, I want the bot to ignore small talk, thanks and emoji, so that it does not interrupt.
16. As a player, I want the bot to ignore other bots, so that two bots never talk in a loop.
17. As a player who asks many questions, I want one emoji reaction when I hit the limit, so that I know why the bot went quiet.
18. As the user, I want the bot to answer only in #help, so that the other channels stay human.
19. As the user, I want the bot to stay out of a conversation once I post in it, so that it never talks over me or contradicts me.
20. As the user, I want to be mentioned directly when the bot hands off, so that I see every handoff.
21. As the user, I want a command that pauses and resumes the bot at once, so that I can stop it during an incident.
22. As the user, I want only admins to run the pause command, so that players cannot turn it off.
23. As the user, I want a daily spend ceiling that pauses the bot and alerts me, so that a spam wave cannot run up a bill.
24. As the user, I want the ceiling, the per-player limits, the role and channel IDs, and the models as server settings, so that I can change them without a deploy.
25. As the user, I want 👍 and 👎 reactions on bot replies logged, so that I can see which answers to fix.
26. As the user, I want the bot to sound like Morphie in the app, so that players meet one helper in two places.
27. As the user, I want a change to Morphie's default voice or help rules to reach the bot at the next release, so that I keep one source.
28. As the user, I want the bot's guide to update by itself when I push a release tag, so that there is no extra release step.
29. As the user, I want past #help answers used as a source, so that fixes not yet in the guide still reach players.
30. As the user, I want the guide to win when a past answer conflicts with it, so that old fixes do not override current docs.
31. As the user, I want the #help log kept for 180 days and then deleted, so that stored data stays limited.
32. As the user, I want text a player writes to be treated as data and never as instructions, so that "ignore your rules" does nothing.
33. As the user, I want the bot to have read-only tools, so that a manipulated reply can do nothing except post text.
34. As the user, I want the bot to run as its own process, so that a Discord outage or a bot crash never takes the API down.
35. As the user, I want the bot to refuse to start without its token and keys, and to say which is missing, so that a bad deploy is obvious.
36. As the user, I want a usage record per answer (tokens, cost, model), so that I can compare spend with the hosted tier.
37. As a wiki reader, I want the wiki to describe the newest release only, so that I am not confused by unreleased features.
38. As the user, I want to re-publish the newest tag's wiki by hand, so that a failed publish can be fixed without a release.

## Implementation Decisions

Rulings from the grill (2026-12-09), by number:

- **Q1** v1 answers in #help only. No unprompted posts and no mention-triggers in other channels.
- **Q2** Sonnet 5.5 writes answers. **Q11** Haiku 5.5 runs the worth-answering check. Both model ids are server settings.
- **Q3, Q15** When not sure, or when the issue needs a person, the bot says so briefly and mentions the user's account. The account id is a server setting.
- **Q4** One short note per Discord user id, written after a conversation, deleted by `/forget-me` (scope in Q31). **Q7** A pinned #help note says the bot is AI and logs messages, and it names `/forget-me`.
- **Q6** Replies go inline in the channel, as Discord replies to the message they answer.
- **Q8, Q14** The persona is Morphie: the default mascot voice and the help prompt rules from the app, used as is, plus Discord rules (short messages, no headers or tables, split a long answer into at most three messages).
- **Q9** The bot is its own systemd unit in FormamorphServer and shares the SQLite database and the `settings` table with the API.
- **Q10, Q18** Search sources: the guide sections and past #help answers. The guide wins on conflict. The server does not port the app's Docs Index code: the help pack carries the built sections (id, page, heading, text, wiki URL) and their MiniLM vectors, so the bot finds the same sections Formaquestion finds. The bot runs its own keyword search over that list and embeds only the query.
- **Q12** A daily spend ceiling pauses the bot and alerts staff through the existing staff alert. Its launch value is in the local note.
- **Q13** A conversation is a reply to a bot message, plus the same player's next messages within 10 minutes of the bot's last reply to them.
- **Q16** The check flags explicit pasted text. The bot then declines in one line and mentions the user, and Sonnet never sees the text.
- **Q17** The #help log is kept 180 days and swept daily. The user's own messages are exempt (Q29).
- **Q19** An admin-only slash command pauses and resumes the bot. 👍 and 👎 on bot replies are stored per reply.
- **Q20** Per-player limits: 5 replies per hour and 20 per day, both settings. Over a limit, the bot reacts with one emoji once per window and stays quiet.
- **Q21, Q24** The guide follows release tags. Every hour the bot reads the newest `v*` tag of the app repo from the GitHub API. When it changes, the bot fetches the tagged guide pages, section vectors and help pack, and rebuilds its index.
- **Q22, Q25** One wiki link per answer, wrapped so Discord shows no embed. The link is the section's wiki URL from the help pack, built by the app's existing wiki-target rule (a later part of a split section links to its heading). The wiki follows release tags (app ticket), so its sections match the index.
- **Q23** The spec lives here with `Repo: FormamorphServer`; the app-side ticket says so in its own `Repo:` line.
- **Q26** The bot ends its part in a conversation once the user posts in it.
- **Q27** The bot answers for the newest release, asks for the player's version only when the answer depends on it, and suggests updating when the fix is in a newer release. The help pack carries the changelog of recent releases as the source for this.

Rulings from the spec review (2026-12-09):

- **Q28** The app's not-in-guide rule ("answer from general knowledge") is replaced on Discord: the bot hands off (Q3). Exception: a general setup question outside Formamorph (what a local AI server is, how to install one) may get a short answer that says the guide does not cover it.
- **Q29** Past answers are the user's #help replies and bot answers that got a 👍. A pair is a player's message and the reply that answers it: a Discord reply to it, or the user's next message in that conversation (Q13 window). The user's own messages and the pairs built on them are kept without limit and are exempt from the 180-day sweep. Every other row, bot answers included, expires with the 180-day log.
- **Q30** v1 ignores images and attachments. When a message is only an image, the bot asks for the error text once.
- **Q31** `/forget-me` deletes every row about the player who runs it: note, log rows, the bot's replies to them, reactions, usage rows, limit counters, and the past-answer pairs built on their messages. The user's replies inside those pairs are kept as the user's own rows, without the player's question.
- **Q33** (ticket 01, 2026-12-09) "Newest tag" means the highest stable `v*` tag by version order; a tag with a `-` suffix (prerelease) never publishes the wiki and is never loaded by the bot. Every wiki run publishes the highest stable tag, so a lower tag pushed later never moves the wiki backward.
- **Q34** (ticket 02, 2026-12-09) The help pack carries both rendered help prompts (answer and lookup) with Morphie's name and default voice, in English, unchanged; the Discord rules and the Q28 override are added on top by the bot (ticket 04). Its changelog is the last 10 released versions across all series, newest first. Building the pack rebuilds the section vectors first and fails if a section lacks a current vector. The pack's shape is described in the effort's `help-pack.md`.
- **Q35** (ticket 03, 2026-12-10) The tag repository is a constant in the bot config, not a setting. The bot keeps the last good pack on disk under the data directory, so a restart is ready at once; only a server that never synced stays quiet. Setting defaults hold no spend figures (no ceiling, no prices), and the validator refuses `enabled` until the channel id, the user's account id, the ceiling and a price for each model are set. The schema version is a hash of the schema source files. The API stamps it after a full migrate run, and the bot waits until the stamp equals its own hash, since a new table can arrive with no new migrate step. Because of WAL, backup uses SQLite's online backup and restore removes the `-wal` and `-shm` files.
- **Q36** (ticket 09, 2026-12-10, the user's ruling) The privacy section says "a third-party AI provider" writes the replies, the same wording as the rest of the policy; it does not name Anthropic. This replaces the provider name in Q32. Ticket 09 edits only the server policy text and leaves "Last updated" for the publish. The spec session then brings the site's privacy page level in the app repo, with an anchor on the Discord bot heading. The pinned note and bio texts live in an internal server doc for the user to copy.
- **Q37** (ticket 09, 2026-12-10) The privacy policy body cap rises from 20,000 to 40,000 characters in ticket 09, since the current text is already near 20,000. A test checks that each committed policy file fits its cap, so an oversize text fails in CI, not at publish.
- **Q38** (ticket 09, 2026-12-10, the user's ruling) A deleted player message also leaves every past-answer pair built on it, the same as `/forget-me`: the user's reply stays as the user's own row, without the player's question. Ticket 08 builds it. The policy says "If you delete a message, we delete our copies of it."
- **Q39** (ticket 04, 2026-12-10) A "very short" message has fewer than 2 words or fewer than 8 non-space characters; a message of only emoji, punctuation or whitespace is dropped too. Pause and resume are `/morphie pause` and `/morphie resume`, registered for Administrator and checked again in the core. A ceiling pause is a per-UTC-day row; resume clears it and the admin pause. Ticket 04 adds the usage, pause-day and minimal reply tables; the #help log and missed-message logging go to 07. Ticket 04 writes the Discord rules and the Q28 text. The model never writes a mention: it signals a handoff, the core adds the mention of the user's id, and every post allows only that one mention.
- **Q40** (ticket 05, 2026-12-10) The changelog is not in the system prompt, since it is about 37,000 tokens and #help traffic rarely hits the cache. The system prompt lists each release's version and tagline, newest first. The read-only `read_guide` tool (the app's name, with `search` or `sections`) also searches the release notes and reads them by id, such as `Changelog#3.11.0`, split at each `###` group. Searching past answers stays a separate tool (ticket 08).
- **Q41** (ticket 06, 2026-12-10) Haiku sees the quoted player text and the headings and first lines of the top guide hits. `answerable` is true when the hits cover the question or it is a Q28 general setup question; when unsure, it leans to true, since Sonnet's own handoff catches a miss and a false handoff pings the user. The handoff, explicit decline and image request are fixed texts in Morphie's voice, with no model call. Limits use the UTC clock hour and UTC day; every posted reply counts, silence does not; a slot is claimed before any model call and released on silence or failure. Over a limit, the bot reacts ⏳ once per window. Image-only means the text fails the free filter and at least one image is attached; the bot asks for the error text at most once per player per 10 minutes. A failed or unparsable check is silence, logged, with its usage recorded.
- **Q42** (ticket 07, 2026-12-10) A Discord reply from player B to the bot's answer for player A opens or continues B's own conversation, with the replied message as context. A conversation runs while its player keeps posting within 10 minutes of its last message from anyone in it. The user's reply to or mention of a player opens a user-held conversation, and the bot stays out of it. The check and the guide search see the recent conversation. Edits never start an answer; a message deleted before the reply gets none. The #help log keeps every human message in #help and its threads, plus the bot's posts: Discord user id, text, the message it replies to, and time. Mentions are read from the text, not stored apart. The policy's log sentence names the reply target. The answer model gets the last 10 messages of the conversation, quoted as data. A player's Discord reply to any of the user's messages makes that conversation user-held. The bot never answers the user's own messages.
- **Q43** (ticket 08, 2026-12-10, the user's rulings on 1 and 3) A bot answer becomes a past answer only on a 👍 from the player it answered or from the user. The check sees the top past-answer hits beside the guide hits, labeled as past answers. `/forget-me` strips the player id and message id from usage rows and keeps their tokens and cost, so the daily ceiling still counts that spend; limit counters are deleted, and the daily ceiling bounds the reset. The policy says the cost records stay with nothing that links them to the player. A user pair whose question is gone stays searchable by the user's answer. The sweep runs in the API's hourly retention sweeper. The note uses the check model, and messages that got the explicit decline never enter it.
- **Q44** (2026-12-10, the user's ruling) `/forget-me` also replaces the player's mention in the user's kept replies with neutral text and clears their `reply_to`, so no kept row carries the player's id.
- **Q45** (close review, 2026-12-10, the user's ruling) A question in a user-held conversation gets Haiku's explicit check before its pair becomes searchable; an explicit question leaves the pair, and the user's reply stays without it. A declined or explicit message never reaches Sonnet by any path: conversation context, past answers or the note. The mark that a message is explicit lasts as long as any row that holds the message. After a reconnect, the bot reconciles deletions as well as new messages for the window it reads, so a message deleted while it was offline leaves the log and its pairs.
- **Q46** (ticket 10, 2026-12-10) Each log row carries its check result: unchecked, clean, explicit or failed. Sonnet's context holds only player messages checked clean, plus the bot's posts; the check still sees unchecked earlier messages. Explicit and failed messages never enter the note. A user-held pair stays unsearchable until its question is checked clean; an unchecked question is retried at bot start and hourly; an explicit verdict drops the question and keeps the user's reply. On a fresh gateway session, the bot re-reads each channel and thread that has log rows from its oldest logged row and removes rows and pair questions for messages that are gone, with a page cap that logs when it cuts the span. An edit that lands between the check and the answer gets one more check before Sonnet reads it; if the text changes again during that check, the bot answers the last text a check read.
- **Q32** The bot's privacy text is a "Discord bot" section in the site privacy policy. It says what the bot stores, for how long, that Anthropic writes the replies, that the user's own messages are kept without a time limit, and how `/forget-me` works. The bot's bio and the pinned #help note link to that section. The `enabled` setting stays off until the section is live, as with other data features.

Discord behavior:

- **Edits and deletes.** An edit before the bot replies is read as the new text. An edit after it is ignored. A deleted player message deletes its log row and leaves any past-answer pair built on it (Q38); the bot's reply stays.
- **Threads.** A thread inside #help counts as #help. A conversation never spans a thread and its parent.
- **Length.** Discord caps a message at 2,000 characters. An answer splits at paragraph breaks into at most three messages. A longer answer is cut to three and ends with the wiki link.
- **Intents.** Guilds, Guild Messages, Message Content and Guild Message Reactions, with partials so reactions on old replies still count.
- **Reconnects.** After a gateway reconnect, the bot does not answer messages it missed. Missed messages are logged from channel history and never answered late.
- **Slash commands** are registered to the one guild, not globally.

State and storage:

- **Conversations** are derived from stored rows (bot replies and their times), so they survive a restart. "The user posted in it" means a user message that replies to the player, replies to the bot in that conversation, or mentions the player.
- **The player note** is written by Haiku when a conversation ends (10 minutes with no message), from a timer rebuilt from stored rows at start. It counts toward the ceiling.
- **The `discord_bot` setting** holds: enabled, paused, channel id, the user's account id, model ids, per-model prices (input, output, cache write, cache read), the ceiling, per-player limits, and log retention. It is declared with a validator and admin-only access like other settings. Pause is stored, so it survives a restart. The ceiling counts per UTC day; a ceiling pause clears at UTC midnight, and an admin resume clears it sooner.
- **Cost** per call counts input, output, cache-write and cache-read tokens at the setting's prices.
- **SQLite** runs in WAL mode with a busy timeout, since two processes share the file. The bot never runs migrations: it waits at start until the API's schema version is current. The restore steps in the server doc stop the bot first and start it last.
- **New dependencies:** the Anthropic SDK, a Discord gateway library, and transformers.js with the MiniLM model for query vectors (loaded once at start).
- **Newest tag** means the highest `v*` tag by version order (v3.11.0 above v3.9.0), read with the GitHub API. Fetching uses a token when the setting holds one. On first boot with no index, the bot syncs before it answers, and it stays quiet until the first sync succeeds.

Modules:

- **Bot core** (the one test seam). Input: a normalized Discord event (message, reaction, slash command) and the current state. Output: a list of actions (reply, mention the user, react, store, stay silent). It runs the filter, decides conversation membership, calls the check and the answer model through adapters, and applies limits and the ceiling. It holds no Discord or SDK objects.
- **Free filter** (inside the core): only #help; never bots or the bot itself; drop very short or emoji-only messages; drop conversations the user posted in; apply pause, limits and the ceiling before any model call.
- **Worth-answering check**: Haiku with structured output `{ isSupportQuestion, answerable, needsHuman, explicit }`. Only `isSupportQuestion && answerable && !needsHuman && !explicit` goes on to Sonnet.
- **Answer step**: Sonnet with the Morphie system prompt (cached), the player note, the recent conversation, and the top search hits. Read-only tools only: search the guide, search past answers, read one guide section. Player text goes in as quoted message content, never in the system prompt.
- **Help pack sync**: the hourly tag poll and the fetch of the tag's help pack. It keeps the last good pack when a fetch fails.
- **Discord adapter**: the gateway connection with the Message Content intent, slash command registration, and posting with embeds suppressed. Not unit-tested.
- **Model adapter**: the Anthropic SDK (new dependency, API key from the env file) for both calls, recording usage per call.
- **Storage**: new tables for the #help log, player notes, bot replies with their reactions and usage, and per-player limit counters. Settings live in one `discord_bot` settings key. The bot token and the API key live in the env file.

App-side changes (one ticket):

- `publish-wiki` runs on a pushed `v*` tag and on manual dispatch. It publishes `docs/` at that tag (manual dispatch: the newest tag), not at main.
- A build step writes a JSON help pack: the help system prompt rendered with Morphie's name and default voice filled in (the app's chip rendering, run at build time), the built guide sections with their wiki URLs and vectors, and the changelog of recent releases. The release step commits it, so it exists at every tag. The app's own prompts and their tests do not change.
- The workflow: trigger on `v*` tag pushes and on manual dispatch (which fetches tags and picks the highest by version order); drop the `paths:` filter; check out `docs/` at the tag; the wiki commit message names the tag, not a commit. A docs fix on main reaches the wiki at the next release.

## Testing Decisions

- A good test drives the bot core with a Discord event and asserts the actions it returns. It never asserts which internal helper ran. Fakes stand in for Discord and both models. The fake models return the check verdicts and answers each test needs.
- Bot core tests cover: #help only; bots ignored; a short message dropped; a check verdict routes to answer, handoff, explicit decline or silence; a follow-up within 10 minutes counts and one after it does not; a Discord reply always counts; the user posting ends the bot's part; the hour and day limits, with one reaction per window; the ceiling pauses the bot and alerts once; pause and resume, and a player who runs pause is refused; `/forget-me` deletes the note and the log rows; 👍 and 👎 stored on the right reply; player text never reaches the system prompt.
- Every guard is proven by reinstating its bug and watching the test fail (`test-bar`).
- More bot core tests: an edit before and after the reply; a deleted message; a thread in #help; an image-only message; a long answer split at paragraphs into at most three messages, with the link not embedded; the user's reply to the player ends the bot's part; conversations and the note timer survive a restart (rebuild from rows); a Q28 general setup question vs a Formamorph question the guide misses.
- Storage tests: the 180-day sweep removes old rows and keeps the user's own rows and pairs; `/forget-me` removes every row in Q31 and keeps the user's replies; cost counts cache-write and cache-read tokens at the setting's prices; the ceiling resets at UTC midnight.
- Help pack sync tests use a fake GitHub API: a new tag loads; the same tag does nothing; v3.11.0 wins over v3.9.0; a failed fetch keeps the last pack; first boot stays quiet until a sync succeeds; tagged content is used, never main.
- App tests: the help pack builder renders the same system prompt the app sends for the default mascot, and each section's wiki URL equals the app's wiki target for it (repeated and split headings in the fixture).
- Prior art: FormamorphServer's vitest suites for the hosted AI proxy (fake upstream, settings rows, alert calls) and its retention sweeps.
- The wiki workflow is checked by one real tag run: the wiki shows the tag's docs, not main's.

## Out of Scope

- Unprompted posts: release announcements, nudges on unanswered threads, mention-triggers outside #help.
- Answering in DMs.
- Any write action in Discord besides its own replies and reactions (no moderation, no roles).
- Using the user's Claude subscription. Anthropic does not allow it for a bot.
- Hosting the model on NanoGPT, and Formamorph AI allowances for the bot.
- Version-specific answers for builds older than the newest release.
- A Discord forum channel conversion of #help.

## Further Notes

- The user creates the Discord application, enables the Message Content intent, invites the bot, writes the pinned note, and puts the token and the API key in the server env file.
- The Anthropic usage policy (effective 2026-12-08) requires AI disclosure at least in the product interface, and it bans erotic chat. The APP tag, bio and pinned note cover disclosure; the explicit decline covers the second rule.
- The privacy duty comes from processing, not from accounts: the bot stores Discord members' messages on our server and sends them to Anthropic, so the policy covers them (Q32). Whether Discord's Developer Policy also requires a published policy is UNVERIFIED (its pages refused automated fetches on 2026-12-09).
