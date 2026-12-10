# 06: Worth-Answering Check and Handoff

Status: ready-for-human
Base: 97cf4b6
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q3, Q11, Q15, Q16, Q20, Q28, Q30)

Model rationale: new prompt text for the check and the handoff, and a policy guard (explicit text never reaches Sonnet).

## What to build

Before Sonnet runs, Haiku decides whether a message is a support question worth answering. Small talk gets silence. A question that needs a person, or one the guide does not cover, gets a short "not sure" reply that mentions the user. Explicit pasted story text gets a one-line decline that mentions the user, and Sonnet never sees it. A general setup question outside Formamorph may get a short answer that says the guide does not cover it. An image-only message gets one request for the error text. Each player gets 5 replies per hour and 20 per day; over a limit the bot reacts with one emoji once per window and stays quiet.

## Acceptance criteria

- [x] The check returns `{ isSupportQuestion, answerable, needsHuman, explicit }` as structured output, and only a support question that is answerable, needs no human and is not explicit reaches Sonnet. (`the worth-answering check` tests: small talk, handoff, decline and bad-verdict routing; 22 mutations each killed)
- [x] Handoff and explicit decline replies mention the user's account id from the setting. (`hands off a question that …`, `declines explicit text …`: `allowedMentions.users` is the setting's `userId`)
- [x] An explicit message is never sent to the answer model (fake adapter asserts it). (`declines explicit text …`: the check sees it, `model.answers` stays empty)
- [x] A Q28 general setup question and a Formamorph question the guide misses take different paths. (`takes a general setup question and a Formamorph question the guide misses down different paths`; the routing is tested, the Haiku judgment itself is the For-you check)
- [x] An image-only message gets one request for the error text. (`an image-only message` tests, with the 10-minute gap)
- [x] Hour and day limits hold, with one reaction per window; limits come from the setting. (`per-player limits` tests, with a concurrent burst)
- [x] Check calls count toward usage and the ceiling. (`stores a row per call …`, `counts the check call, and stops before the answer model …`, `alerts when the check reaches it …`)

For you: post a few small-talk lines, one explicit paste and one off-guide question in the test channel and judge the bot's choices.

## Landed

Rulings: Q41 (the spec session, 2026-12-10). Tests: `tests/discordBotCore.test.js` and `tests/discordBotGuide.test.js`, 93 pass in 0.7 s. Every new guard was mutation-tested (24 mutations, each one killed). Coverage: `core.js` 97.6% lines, `persona.js` 100%.

**Not verified**

- None of the boxes is open. The Haiku prompt's judgment (small talk vs question, Q28 vs a guide miss, the explicit flag) is only checked live: the fakes return verdicts.
- The gateway's `hasImage` and `react` port are untested, the same as the rest of the adapter. discord.js is not installed locally.

**For you**

- Post a few small-talk lines, one explicit paste and one off-guide question in the test channel and judge the bot's choices.
- Read the fixed reply texts in `src/discordBot/persona.js` (`FIXED_REPLIES`):

| Reply | Text |
|---|---|
| Handoff | Hmm, I'm not sure about this one, so I'm calling in a human helper. `<@you>` |
| Explicit decline | I can't read story text like this here, but a human helper will take a look. `<@you>` |
| Image request | I can't read images yet. Could you paste the error text as a message? |
| Over a limit | ⏳ reaction, once per hour or day window |

**Notes for later tickets**

- New table `discord_limit_counts`: one row per reply slot (`answer`, `handoff`, `decline`, `image`) or per window's `reaction`. Ticket 08's `/forget-me` (Q31 "limit counters") and ticket 07/08's 180-day sweep must cover it.
- A slot is claimed before any model call and released on silence or a failed model step. A post that fails in Discord keeps its slot: the model spend already happened.
- A handoff from Sonnet (Q39) keeps its own text and puts the mention under the link. The fixed handoff and the decline carry the mention on the same line.
- The check sees each top hit's id, title and first 300 characters, the same hits the answer gets.
