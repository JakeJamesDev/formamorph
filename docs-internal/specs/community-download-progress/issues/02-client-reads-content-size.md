# 02: Client Reads The Content Size

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Spec: `docs-internal/specs/community-download-progress/spec.md` (Client)

Model rationale: one function reads one more header, with stream tests.

## What to build

`fetchCatalogContent` (`src/lib/fetchCatalogContent.ts`) takes its total from `X-Content-Size`, then `Content-Length`, then reports `-1`. Before the first edit, check whether another session still holds uncommitted stall-timer edits in that file.

## Acceptance criteria

- [x] A streamed body with `X-Content-Size` and no `Content-Length` reports rising fractions that end at 1. Test "reports rising fractions from X-Content-Size…"; fails with the old size line.
- [x] Without `X-Content-Size`, `Content-Length` sets the total as today. `it.each` "falls back to Content-Length…".
- [x] A missing, zero, negative or non-numeric value on both reports `-1`. `it.each` "reports -1 when both size headers are…"; the `-5` row fails with the old line.
- [x] A changelog fragment in `docs-internal/changelog.d/` under Fixed: Community Creations downloads show how far they have to go. `community-download-progress-02.md`; the lead reads "show their progress" (Writing Guide, plain wording).

For you: download a large world from Community Creations after ticket 01 deploys, and watch the bar fill.

## Landed

**Not verified**

- Nothing unticked.

**For you**

- For you: download a large world from Community Creations after ticket 01 deploys, and watch the bar fill.
