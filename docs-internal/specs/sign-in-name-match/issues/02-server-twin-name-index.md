# 02: Server Twin-Name Index

Status: ready-for-human
Base: 28d80f2
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High rule. The ticket adds a migration step that can flag live accounts, and it closes a concurrency gap. It also carries a `For you:` line.
Spec: ../spec.md (Q5, Q10); server spec: Unique index, Index step on live data, Refusal mapping, Deploy check

Repo: FormamorphServer

## What to build

The database refuses a second unflagged account with the same folded name. Two registrations that arrive at the same moment with names that differ only by capitals, or by a space against `_`, no longer both succeed: one gets the account and the others get `USERNAME_TAKEN`.

A schema step builds a unique index on the folded key for unflagged accounts only. The plain index on the key stays. Before it builds, the step looks for folded names that two or more unflagged accounts hold. For each such group it flags every account but the oldest for rename (Q10), then builds, and it logs how many accounts it flagged. The step never fails a boot.

The rename route answers `USERNAME_TAKEN` when the index refuses its write. Registration already maps the refusal.

Registration keeps its order. The password hash does not move ahead of the uniqueness check.

The server notes gain the deploy check from the server spec: the read-only count of folded names with two or more unflagged accounts, to run before the deploy.

## Acceptance criteria

- [x] Three twin names registered at the same moment return one 201 and two `USERNAME_TAKEN`, and one unflagged account holds the folded name. (`tests/usernameTwins.test.js` "gives one of three twin registrations the account and refuses the others")
- [x] A registration in flight against a rename to its twin leaves one unflagged account with that folded name, and neither request returns a server error. (`tests/usernameTwins.test.js` "refuses a registration whose twin is taken by a rename during the hash")
- [x] Both race tests fail with the index removed. (removed the `CREATE UNIQUE INDEX` line and ran the file: both race tests failed)
- [x] Two flagged twins and one unflagged holder of the same folded name coexist after the step. (`tests/usernameTwins.test.js` "leaves flagged twins beside an unflagged holder as they were")
- [x] On a fixture database with no unflagged twins, the step builds the index and flags no account. (`tests/usernameTwins.test.js` "builds the index and flags nobody when no unflagged twins exist")
- [x] On a fixture database with an unflagged twin pair, the step flags the newer account, keeps the older one unflagged, and builds the index. (`tests/usernameTwins.test.js` "flags every unflagged twin but the oldest, then builds")
- [x] A second run of the step changes nothing. (`tests/usernameTwins.test.js` "changes nothing on a second run")
- [x] A rename onto a folded name that an unflagged account holds returns `USERNAME_TAKEN`. (`tests/usernameTwins.test.js` "answers USERNAME_TAKEN when the index refuses the rename"; the check path is in `tests/usernameRename.test.js`)
- [x] The server notes carry the deploy check command and its expected result. (`docs-internal/server.md`, "Twin-name index deploy (once)". The command was not run on the server)

For you: Run the deploy check on the server before the deploy and expect `0`. After the first boot, read the journal for the step's log line; it should report 0 accounts flagged.

## Landed

**Not verified**

- The deploy check command was not run. The session never touches the server.
- The first gate run was red on time only, on a loaded machine: two `hiddenGems` timeouts, and 35 s against a 30 s bound in `supporterWorldImages`. Both files passed alone, and the prepare run passed all 4,159 tests in 52.1 s.

**For you**

- For you: Run the deploy check on the server before the deploy and expect `0`. After the first boot, read the journal for the step's log line; it should report 0 accounts flagged.

**Reseeded tests (Q18).** The newer twin is now flagged at insert.

- `feedbackMentions.test.js` "reaches the unflagged holder by every spelling, the flagged twin's exact one included" (renamed): the `sedge` seed gains `renameRequired: true`, and `expect(exact.id).toBe(newer.id)` is now `toBe(older.id)`.
- `userProfileByUsername.test.js` "prefers the exact spelling when two accounts differ only by case": the `Ryen_Marsh` seed gains `renameRequired: true`, and the comment about registration is corrected.
- `userProfileByUsername.test.js` "reaches past a suspended namesake to the account still standing": the `gale_wick` seed gains `renameRequired: true`.
- `userProfileByUsername.test.js` "still refuses the suspended account under its own exact spelling": the `rook_ashby` seed gains `renameRequired: true`.
- `userProfileByUsername.test.js` "hands a spelling nobody holds to the oldest of the accounts that do": the `marl_deene` seed gains `renameRequired: true`.

**Mechanical edits**

- `tests/helpers.js`: `createUser` takes `renameRequired` and writes the flag at insert.
- `feedbackMentions.test.js`: the flagged twin `sage` is flagged at insert.
- `feedbackAutocomplete.test.js`: the flagged twin `quill` is flagged at insert.
- `usernameRename.test.js` "suggests nothing to the newer twin, whose name the oldest keeps": the `flagged` helper flags at insert.
- `usernameRename.test.js` "suggests nothing when the cleaned name is taken ignoring case": the `flagged` helper flags at insert.
- `usernameRename.test.js` "refuses a name another account holds ignoring case with USERNAME_TAKEN": the `flagged` helper flags at insert.
- `usernameKey.test.js`: the test that drops the key column also drops the new index first.
- `bootSchema.test.js`: the list of steps a fresh database applies gains `usernameTwins`.

**Seen, not changed**

- `src/utils/initDb.js` looks up the admin name byte for byte. If an unflagged account holds another spelling of it, `init-db` now fails on the index instead of making a twin. The server boot does not run it.
