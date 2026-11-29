# 06: Server Format Gate

Status: ready-for-human
Base: 877eb5d
Repo: FormamorphServer
Blocked by: 01, 03, 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: a schema change, a backfill over live content, a JS detector port that must agree with the client, and a gate on every content door.

## What to build

The server stores each listing's format and refuses content a client cannot read.

- Listings store `format` as an integer column, read from content at publish and update, and held with pending updates. Every serialized listing carries it (catalog, details, dependency and add-on rows, pending updates).
- A JS port of the client detectors, covering only formats up to the last frozen release, for unstamped content. It runs the client's detector fixtures, copied with a note naming their source.
- A migration fills `format` for existing listings with that port.
- Parse a new `X-Formamorph-Formats` header (highest format per kind) and add it to the CORS allowed headers. Never extend `X-Formamorph-Client`.
- A frozen table, from v2.17.0 to the last release before this change, gives the highest format each release reads per kind. A request with no client header uses the oldest row.
- One check on every content door (world content, supporter content, required-source content, add-ons, dependencies list, staff review content) returns 426 `CLIENT_UPDATE_REQUIRED` when the listing is above what the client reads. The dependencies list also refuses when any required source is above.
- The 426 body sets one `feature` per refusal type and `minVersion` from the copy table, or empty.

Spec: Q4, Q8, Q17, Q26, Q37; stories 7–12, 32.

## Acceptance criteria

- [x] Publishing and updating store the listing's format; existing listings are backfilled (`formatGate.test.js` "the stored format" and "the format backfill", held updates included)
- [x] The port passes the client's detector fixtures for frozen formats ("the detector port": every case of the three copied fixture files)
- [x] Route tests per door: a client with `X-Formamorph-Formats` is refused only above its formats; a frozen-table client at and below the last frozen release; no header uses the oldest row (`describe.each(DOORS)`: 7 doors × 3 cases)
- [x] The dependencies list refuses a readable world with one unreadable required source ("the dependencies list")
- [x] Two refusals of one type in a row carry the same `feature` ("the 426 body")
- [x] Reinstating the bug (check skipped on one door) fails its test (removed the check on supporter content and held-update review, and the sources on the dependencies list: each door's tests went red, 8 failures; restored)
- [x] Deploy note added to docs-internal/server.md ("Newer-content gate deploy (once)")

For you: deploy, then download a newer-format listing from a shipped 3.9.0 build and confirm the Update Required dialog.

## Landed

**Not verified**
- None. All criteria are covered by tests in FormamorphServer `tests/formatGate.test.js`. The full suite was green in the gate run (68.5 s).

**Notes**
- A listing whose content file cannot be read keeps `format` NULL and passes the gate. That door cannot serve the file anyway. The deploy note's NULL check finds such rows.
- Existing tests that download newer-shape content now send a current client's formats header (`asCurrent` in `tests/helpers.js`), because a request with no header is the oldest client.
- Catalog cards carry `pending_preview.format` for the author and staff, beside `pending_update.format` on listing details.

**For you**
- Deploy, then download a newer-format listing from a shipped 3.9.0 build and confirm the Update Required dialog.
- After the deploy, run the NULL-format check and the CORS check in docs-internal/server.md ("Newer-content gate deploy").
