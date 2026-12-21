# 02: Library Arrival for Downloads

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The held item can change between the verdict and the commit, and the check must run inside the store's own transaction.

**What to build:** the Library Arrival module, with a listing as its origin (spec: The module, Stale verdicts, Retry, What commit writes, D4, D7). A direct download, a world's required item and a world add-on use it for entities and dictionaries. This ticket owns the module's interface, its verdicts and the store's expected-revision check.

- [ ] The failing test comes first for spec problems 5 (a blank content name fails a direct download) and 6 (a confirmed download over an edited copy leaves linked worlds uninformed).
- [ ] The module returns new, same, replaceable, edited or locked, and writes nothing until commit. Commit returns the library item with its revision, and the content as stored.
- [ ] The module reports the held state from the listing alone. A direct download over an edited copy asks before it fetches anything.
- [ ] Commit passes the revision it expects, and the store checks it in the transaction that writes. If the item changed or is gone, nothing is written and the new verdict comes back.
- [ ] A commit accepts a revision from the caller. A repeat commit with that revision succeeds.
- [ ] Every content replacement gives the item a new revision, so Check for Updates offers it to linked worlds. A download of the same content renews the listing stamps and keeps the revision.
- [ ] A listing download replaces an unedited copy this app cannot read, and the copy opens. An edited one is refused.
- [ ] A required item or an add-on whose copy is edited follows that copy and asks nothing.
- [ ] The Avatar is adopted only in commit. Before that, a carried Avatar compares with the held one by its file hash, so a repeat download of an entity with an Avatar is "same". This ticket owns that hash comparison, and 03 reuses it for cards.
- [ ] One table of tests crosses the listing origin with every held state, for both kinds, on the real storage services. The current tests of the old store function move there.
- [ ] Avatars, presets and Mascots download as before. Their tests pass unchanged.
- [ ] The direct download hook keeps no store rules of its own for entities and dictionaries. The old store function stays only for file imports, until 04.
- [ ] A changelog fragment covers the blank name and the missing update offer.
