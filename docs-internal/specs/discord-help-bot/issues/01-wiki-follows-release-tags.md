# 01: Wiki Follows Release Tags

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/discord-help-bot/spec.md` (Q21, Q24, app-side changes)

Model rationale: one workflow file with a clear scope, but no gate runs a workflow, so the default model checks its own result.

## What to build

The wiki shows the guide as of the newest release, never unreleased docs. Publishing runs when a `v*` tag is pushed, and on a manual run that republishes the highest tag. A docs fix on main reaches the wiki at the next release.

## Acceptance criteria

- [x] The publish workflow triggers on `v*` tag pushes and on manual dispatch, and no longer on pushes to main. Parsed `on:` with the `yaml` package: `push.tags` `v*`, `!v*-*`, plus `workflow_dispatch`.
- [ ] It publishes `docs/` as it is at the tag, not at main.
- [x] A manual run fetches tags and picks the highest by version order (v3.11.0 above v3.9.0). Ran the step's script against the repo: `tag=v3.11.0`; a tagless repo exits 1; a failed `ls-remote` exits 128.
- [ ] The wiki commit message names the tag.
- [x] The human docs that describe how the wiki updates say it follows releases. `docs/Home.md` line 102; no other doc describes the wiki update.

## Landed

**Not verified**

- Publishes `docs/` at the tag: the checkout uses `ref: refs/tags/<tag>`, but no gate runs a workflow. Needs one real run.
- Wiki commit message names the tag: `docs: sync from <repo>@<tag>` in the file, not seen in a real run.

**For you**

- Push the next release tag and check the wiki matches that tag's docs, not main's.
- A tag push runs the workflow file as it is at that tag, so v3.11.0 and older tags still carry the old file. The first tag-driven publish is the next release. Until then, a manual run from the Actions tab (on main) republishes v3.11.0.
