# 02: Help Pack Build

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/discord-help-bot/spec.md` (Q8, Q10, Q14, Q22, Q27, Q28, app-side changes)

Model rationale: it renders prompt text the bot sends as Morphie, and the pack's shape is the contract tickets 03 and 05 read.

## What to build

A build step writes one JSON help pack the Discord bot reads at a release tag: the help system prompt rendered with Morphie's name and default voice filled in, the built guide sections with their wiki URLs and MiniLM vectors, and the changelog of recent releases. The release ritual commits it, so every tag carries a current pack. The app's own prompts, presets and their tests do not change.

## Acceptance criteria

- [ ] One command writes the help pack from the current docs, section vectors, default mascot and default help prompts.
- [ ] The pack's rendered system prompt equals what the app sends for the default mascot, proven by a test that renders both.
- [ ] Each section carries id, page, heading, text, vector and the wiki URL the app's wiki-target rule gives it, including repeated and split headings, proven on a fixture.
- [ ] The pack holds the changelog of recent releases.
- [ ] The pack has a format version field, and its shape is described for the server side in the spec's terms.
- [ ] The release steps run the command and commit the pack with the release.
- [ ] No existing app prompt, preset or test output changes.
