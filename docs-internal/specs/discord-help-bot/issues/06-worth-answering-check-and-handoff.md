# 06: Worth-Answering Check and Handoff

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q3, Q11, Q15, Q16, Q20, Q28, Q30)

Model rationale: new prompt text for the check and the handoff, and a policy guard (explicit text never reaches Sonnet).

## What to build

Before Sonnet runs, Haiku decides whether a message is a support question worth answering. Small talk gets silence. A question that needs a person, or one the guide does not cover, gets a short "not sure" reply that mentions the user. Explicit pasted story text gets a one-line decline that mentions the user, and Sonnet never sees it. A general setup question outside Formamorph may get a short answer that says the guide does not cover it. An image-only message gets one request for the error text. Each player gets 5 replies per hour and 20 per day; over a limit the bot reacts with one emoji once per window and stays quiet.

## Acceptance criteria

- [ ] The check returns `{ isSupportQuestion, answerable, needsHuman, explicit }` as structured output, and only a support question that is answerable, needs no human and is not explicit reaches Sonnet.
- [ ] Handoff and explicit decline replies mention the user's account id from the setting.
- [ ] An explicit message is never sent to the answer model (fake adapter asserts it).
- [ ] A Q28 general setup question and a Formamorph question the guide misses take different paths.
- [ ] An image-only message gets one request for the error text.
- [ ] Hour and day limits hold, with one reaction per window; limits come from the setting.
- [ ] Check calls count toward usage and the ceiling.

For you: post a few small-talk lines, one explicit paste and one off-guide question in the test channel and judge the bot's choices.
