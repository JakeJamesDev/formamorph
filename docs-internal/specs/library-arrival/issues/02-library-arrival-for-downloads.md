# 02: Library Arrival for Downloads

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The held item can change between the verdict and the commit, and the check must run inside the store's own transaction.

**What to build:** the Library Arrival module, with a listing as its origin (spec: The module, Stale verdicts, Retry, What commit writes, D4, D7). A direct download, a world's required item and a world add-on use it for entities and dictionaries. This ticket owns the module's interface, its verdicts and the store's expected-revision check.

- [x] The failing test comes first for spec problems 5 (a blank content name fails a direct download) and 6 (a confirmed download over an edited copy leaves linked worlds uninformed). *Both failed before the fix: "Invalid entity: missing required fields", and an unchanged revision. `useLibraryDownload.test.ts` keeps both.*
- [x] The module returns new, same, replaceable, edited or locked, and writes nothing until commit. Commit returns the library item with its revision, and the content as stored. *`libraryArrival.test.ts`, the table.*
- [x] The module reports the held state from the listing alone. A direct download over an edited copy asks before it fetches anything. *`heldState`; test "asks before it fetches, and a yes replaces the copy under a new revision".*
- [x] Commit passes the revision it expects, and the store checks it in the transaction that writes. If the item changed or is gone, nothing is written and the new verdict comes back. *Tests "writes nothing when the item changed / gone / arrived right before the write"; in real Chromium, two store writes for one new listing raced and one was refused.*
- [x] A commit accepts a revision from the caller. A repeat commit with that revision succeeds. *Test "takes the caller's revision, and a repeat with it succeeds".*
- [x] Every content replacement gives the item a new revision, so Check for Updates offers it to linked worlds. A download of the same content renews the listing stamps and keeps the revision. *The table, and `useDownloadCoordinator.arrival.test.tsx`.*
- [x] A listing download replaces an unedited copy this app cannot read, and the copy opens. An edited one is refused. *The table; "never replaces an edited copy this app cannot read, and fetches nothing".*
- [x] A required item or an add-on whose copy is edited follows that copy and asks nothing. *`useDownloadCoordinator.arrival.test.tsx`, for both.*
- [x] The Avatar is adopted only in commit. Before that, a carried Avatar compares with the held one by its file hash, so a repeat download of an entity with an Avatar is "same". This ticket owns that hash comparison, and 03 reuses it for cards. *`avatarToken` in `arrivalContent.ts`; `entityVrmCarry.test.ts`.*
- [x] One table of tests crosses the listing origin with every held state, for both kinds, on the real storage services. The current tests of the old store function move there. *`libraryArrival.test.ts`; `librarySources.download.test.ts` is gone.*
- [x] Avatars, presets and Mascots download as before. Their tests pass unchanged. *`promptDownload` and `mascotDownload` tests pass unchanged. Avatars and presets keep the shared `LibraryTarget` path in `useLibraryDownload.test.ts`, whose kind-neutral cases still pass.*
- [x] The direct download hook keeps no store rules of its own for entities and dictionaries. The old store function stays only for file imports, until 04. *The hook calls the module only; `saveDownloadToLibrary` has file-import callers only.*
- [x] A changelog fragment covers the blank name and the missing update offer. *`library-arrival-02.md`; the blank name is in the body, not the lead.*

## Landed

The module is `src/lib/libraryArrival.ts`. The order is `judgeArrival`, then `settleArrival` or `commitArrival`.

- `settleArrival(arrival, agreed?)` commits and judges again after a stale answer. It stops at an edited or locked copy.
- `heldState` reports an unedited copy this app cannot read as "replaceable". 03 needs "locked" for a file.
- `ListingOrigin` lives in `librarySources.ts`. An import of the module from `worldDependencies.ts` pulls it into the type-snapshot manifests.
- The store check is `LibraryStore.storeIf(record, { revisions, absent? })`. It reads older records before the write transaction, because Chromium aborts a write that meets a lost file.
- Commits run one at a time. A commit that stores nothing removes the Avatar it added, unless an entity uses it.
- Two review agents ran (standards and spec).

**Not verified**

- `saveDownloadToLibrary` keeps an edited copy on a file import. That rule has no direct test until 04 deletes the function.
- Content with legacy placeholder values gets new value ids at each conversion, so a repeat download of it reads "different".

**For you**

- Nothing that only a player can judge.
