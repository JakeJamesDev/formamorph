# 02: Keep Mine Holds in Later World Updates

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the bug has a traced cause and a test can show it, and no stored field is added. The update review's own tests are the example to extend.

**What to build:** an entity or dictionary the player kept stays kept through later updates of the world (spec: D8, story 15, and the World update caller). Today, Keep Mine on a copy nobody edited holds for one update. The next one can replace the copy with no question. Two copies of one item also share one answer, and only the first is protected.

**Shared pieces this ticket owns:** the identity of a review row and of a protected copy (the copy's own id), and the rule for the place a kept copy takes. Ticket 04 moves that rule into the module.

- [ ] The failing test comes first: Keep Mine on a copy nobody edited, then a second update that changes only the world.
- [ ] The review lists a copy whose player declined a revision, while the revision the library holds is not the one the copy came from. The row starts on Keep Mine, and the player can pick Update instead.
- [ ] After the player picks Update, the copy is no longer listed for that revision.
- [ ] A world with nothing declined, edited or changed still updates with no review.
- [ ] Check for Updates keeps its rule: a kept revision comes back there only when the source changes again.
- [ ] Two copies that follow one listing get two rows and two answers. Each kept copy keeps its own edits.
- [ ] A kept copy takes the place of the copy with the same id, else of one that follows the same listing, else (listing no longer required) of the unlinked copy with the same name. Otherwise it is added. Two kept copies never take one place, and no two items in the world share an id.
- [ ] A source the update could not install still protects each of its copies.
- [ ] The Linked Content help page says when a kept copy is listed again in a world update.
- [ ] A changelog fragment covers both fixes.

Out of this ticket: what a kept copy brings with it (04, 05), and copies that were unlinked in an earlier update (the spec's Known limits).
