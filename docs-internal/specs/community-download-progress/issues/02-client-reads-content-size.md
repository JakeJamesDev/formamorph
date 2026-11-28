# 02: Client Reads The Content Size

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Spec: `docs-internal/specs/community-download-progress/spec.md` (Client)

Model rationale: one function reads one more header, with stream tests.

## What to build

`fetchCatalogContent` (`src/lib/fetchCatalogContent.ts`) takes its total from `X-Content-Size`, then `Content-Length`, then reports `-1`. Before the first edit, check whether another session still holds uncommitted stall-timer edits in that file.

## Acceptance criteria

- [ ] A streamed body with `X-Content-Size` and no `Content-Length` reports rising fractions that end at 1.
- [ ] Without `X-Content-Size`, `Content-Length` sets the total as today.
- [ ] A missing, zero, negative or non-numeric value on both reports `-1`.
- [ ] A changelog fragment in `docs-internal/changelog.d/` under Fixed: Community Creations downloads show how far they have to go.

For you: download a large world from Community Creations after ticket 01 deploys, and watch the bar fill.
