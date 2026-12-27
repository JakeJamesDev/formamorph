# 02: Keep Mine Holds in Later World Updates

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the bug has a traced cause and a test can show it, and no stored field is added. The update review's own tests are the example to extend.

**What to build:** an entity or dictionary the player kept stays kept through later updates of the world (spec: D8, story 15, and the World update caller). Today, Keep Mine on a copy nobody edited holds for one update. The next one can replace the copy with no question. Two copies of one item also share one answer, and only the first is protected.

**Shared pieces this ticket owns:** the identity of a review row and of a protected copy (the copy's own id), and the rule for the place a kept copy takes. Ticket 04 moves that rule into the module.

- [x] The failing test comes first: Keep Mine on a copy nobody edited, then a second update that changes only the world. Verified: `worldUpdateReview.test.ts` "keeps a copy nobody edited through a second update", red before the fix.
- [x] The review lists a copy whose player declined a revision, while the revision the library holds is not the one the copy came from. The row starts on Keep Mine, and the player can pick Update instead. Verified: "lists a declined revision the write would still install"; Q3 widened the rule (spec D8).
- [x] After the player picks Update, the copy is no longer listed for that revision. Verified: "takes the author version on Update". In the edited-library case the row can still be listed and starts on Update (Q3).
- [x] A world with nothing declined, edited or changed still updates with no review. Verified: "omits an unmodified copy whose listing has not moved".
- [x] Check for Updates keeps its rule: a kept revision comes back there only when the source changes again. Verified: `componentUpdates.test.ts` needsReview, and "keeps holding a Keep Mine that left the library item as it was".
- [x] Two copies that follow one listing get two rows and two answers. Each kept copy keeps its own edits. Verified: "gives two copies of one listing two rows and two answers"; titles from "titles the rows of one listing".
- [x] A kept copy takes the place of the copy with the same id, else of one that follows the same listing, else (listing no longer required) of the unlinked copy with the same name. Otherwise it is added. Two kept copies never take one place, and no two items in the world share an id. Verified: the four placement tests under "later world updates".
- [x] A source the update could not install still protects each of its copies. Verified: "protects every listed copy of a source the update could not install" (listed copies, Q2).
- [x] The Linked Content help page says when a kept copy is listed again in a world update. Verified: Updates tab in `helpTopics.ts`, and `docs/LinkedContent.md`.
- [x] A changelog fragment covers both fixes. Verified: `docs-internal/changelog.d/world-arrival-02.md`; one entry names both.

Out of this ticket: what a kept copy brings with it (04, 05), and copies that were unlinked in an earlier update (the spec's Known limits).

## Landed

Reviewed by two agents (standards, spec) against `Base:`. Spec session rulings Q1 to Q4 are applied.

**Not verified**

- The review dialog was not run in the app. Its change is row keys only, and its one test passes.

**For you**

- Update This World with two copies of one listing: each row shows its copy's own name.
- Linked Content help, Updates tab: the new paragraph about copies you kept with Keep Mine.
