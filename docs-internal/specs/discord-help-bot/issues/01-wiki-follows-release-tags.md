# 01: Wiki Follows Release Tags

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/discord-help-bot/spec.md` (Q21, Q24, app-side changes)

Model rationale: one workflow file with a clear scope, but no gate runs a workflow, so the default model checks its own result.

## What to build

The wiki shows the guide as of the newest release, never unreleased docs. Publishing runs when a `v*` tag is pushed, and on a manual run that republishes the highest tag. A docs fix on main reaches the wiki at the next release.

## Acceptance criteria

- [ ] The publish workflow triggers on `v*` tag pushes and on manual dispatch, and no longer on pushes to main.
- [ ] It publishes `docs/` as it is at the tag, not at main.
- [ ] A manual run fetches tags and picks the highest by version order (v3.11.0 above v3.9.0).
- [ ] The wiki commit message names the tag.
- [ ] The human docs that describe how the wiki updates say it follows releases.

For you: push the next release tag and check the wiki matches that tag's docs, not main's.
