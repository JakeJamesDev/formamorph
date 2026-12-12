# 02: Who She Answers in a Thread

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q2, Q3, Q5, Q17, Q21; sections "Threads and who she answers" and "Screening")

Model rationale: high by rule: prompt text (labels for each person), and the rule that no unchecked text reaches the answer model.

## What to build

Several people post in one thread. Morphie reads them all, answers the person who asked, and leaves when the operator arrives.

- Another member's post is context and gets no answer. A mention of her, or a Reply to one of her posts, is a call: she answers that person once. The call counts toward that member's limits.
- From the operator's first post in a thread she stays out, with no Reply or mention needed from them. A call brings her back for one answer.
- After a hand-off she answers the asker's next posts only when the check says she can. Otherwise she stays quiet. One thread pings the operator once, unless someone calls her.
- The operator's Reply in the channel to a question that has a thread counts as a post in that thread. With no thread it makes a pair, as today.
- A player's Reply in the channel to a message of an older thread is answered in that thread, with a ping.
- The models see each post labeled as the asker, another member, the operator, or Morphie.
- A post that no check has read is checked when it is first needed. Explicit and failed ones never reach the answer model.

## Acceptance criteria

- [ ] Another member's question in the thread gets no answer. The asker's next answer saw that post.
- [ ] A mention and a Reply to her post each get one answer, also in a thread the operator is in. The next uncalled post gets none.
- [ ] A plain operator post, with no Reply and no mention, stops her for the asker's later posts, also after a restart.
- [ ] A second hand-off verdict in one thread posts nothing and pings nobody. A called one pings.
- [ ] After a hand-off, an answerable post from the asker gets an answer.
- [ ] The operator's channel Reply to a question with a thread holds that thread and makes no pair. With no thread it makes one.
- [ ] A player's channel Reply to their older question is answered in the older thread and pings them.
- [ ] A new channel question still gets an answer when the operator is in that player's older thread.
- [ ] An explicit post by another member never appears in an answer request.

For you: After the deploy, answer someone in a thread with two plain messages. Morphie should stay out until somebody mentions her.
