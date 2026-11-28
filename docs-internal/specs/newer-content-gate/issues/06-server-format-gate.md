# 06: Server Format Gate

Status: ready-for-agent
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

- [ ] Publishing and updating store the listing's format; existing listings are backfilled
- [ ] The port passes the client's detector fixtures for frozen formats
- [ ] Route tests per door: a client with `X-Formamorph-Formats` is refused only above its formats; a frozen-table client at and below the last frozen release; no header uses the oldest row
- [ ] The dependencies list refuses a readable world with one unreadable required source
- [ ] Two refusals of one type in a row carry the same `feature`
- [ ] Reinstating the bug (check skipped on one door) fails its test
- [ ] Changelog fragment written in this repo's format

For you: deploy, then download a newer-format listing from a shipped 3.9.0 build and confirm the Update Required dialog.
