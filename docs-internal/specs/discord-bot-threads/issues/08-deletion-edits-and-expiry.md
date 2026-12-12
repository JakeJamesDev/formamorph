# 08: Deletion, Edits and Expiry

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q18, Q19; section "Storage, deletion and retention")

Model rationale: high by rule: the erasure promises in the privacy policy, across two processes and a reconnect.

## What to build

A player deletes a post or runs `/forget-me`, and nothing she saved from it remains.

- A deleted source post, its author's `/forget-me`, or a deleted thread removes the saved answer, its vectors and its sources in the same transaction as the post's own rows. Its staff post goes too. No model is needed, so it works while she is paused.
- The thread is saved again only after a new operator post or a forced solve. A rejection stays with the thread, and the asker's forced solve then saves nothing.
- An edited source post clears the saved text at once, and the staff post shows "Being rewritten". The hourly run writes it again. After an operator's edit it has its old state back. After a player's edit it is a draft.
- A delete or edit finds the saved answer by message id, also when the log row has expired. After a fresh connect, the bot fetches each source whose log row is gone and treats a missing one as deleted.
- `/forget-me` also clears the player as asker, the titles of their threads and their ratings.
- An answer in use with an operator post has no end date. Every other one goes after 180 days. Thread rows go 180 days after the last post.
- The bot's hourly run removes expired answers with their staff posts. The API's sweep leaves them alone.

Docs: the privacy policy covers the contributor id that is kept, and what a deletion, an edit and `/forget-me` do. The spec session mirrors the landing site's page.

## Acceptance criteria

- [ ] Deleting a source post removes the answer from storage and search at once and deletes its staff post, also while the bot is paused.
- [ ] `/forget-me` by the asker, and by another member whose post was used, each do the same. No row keeps that player's id except an ignore setting.
- [ ] A player's edit clears the old text at once, and the rewrite is a draft. An operator's edit returns the old state, a rejection included.
- [ ] A delete and an edit each work when the log row of the source has expired.
- [ ] A source deleted while the bot was offline, with its log row expired, is found after a fresh connect. A network error does not count as a deletion.
- [ ] After a rejection and a deletion, the asker's Mark solved saves nothing.
- [ ] At 180 days a draft, a rejected answer and one without an operator post are gone with their staff posts. One in use with an operator post stays.
- [ ] A staff post that could not be deleted is tried again hourly until it is gone.
- [ ] The API's sweep removes no saved answer.
- [ ] The privacy policy fits its size cap and matches each rule above.

For you: Read the Discord bot section of the privacy policy before you publish it.
For you: After the deploy, delete a test post that a saved answer used and check that its staff post disappears.
