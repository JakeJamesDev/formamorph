# 02: Help Pack Build

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/discord-help-bot/spec.md` (Q8, Q10, Q14, Q22, Q27, Q28, app-side changes)

Model rationale: it renders prompt text the bot sends as Morphie, and the pack's shape is the contract tickets 03 and 05 read.

## What to build

A build step writes one JSON help pack the Discord bot reads at a release tag: the help system prompt rendered with Morphie's name and default voice filled in, the built guide sections with their wiki URLs and MiniLM vectors, and the changelog of recent releases. The release ritual commits it, so every tag carries a current pack. The app's own prompts, presets and their tests do not change.

## Acceptance criteria

- [x] One command writes the help pack from the current docs, section vectors, default mascot and default help prompts. `npm run build:help-pack` ran: 765 sections, 10 releases; refuses a missing vector (helpPack.test.ts).
- [x] The pack's rendered system prompt equals what the app sends for the default mascot, proven by a test that renders both. helpPack.test.ts drives askHelp and compares the sent system message, answer and lookup.
- [x] Each section carries id, page, heading, text, vector and the wiki URL the app's wiki-target rule gives it, including repeated and split headings, proven on a fixture. helpPack.test.ts: `#setup-1` and every part of a split section.
- [x] The pack holds the changelog of recent releases. The last 10 across series (Q34), helpPack.test.ts.
- [x] The pack has a format version field, and its shape is described for the server side in the spec's terms. `formatVersion: 1`; shape in help-pack.md.
- [x] The release steps run the command and commit the pack with the release. *(release skill step 4c, edited on the main checkout 2026-12-10)*
- [x] No existing app prompt, preset or test output changes. No prompt or preset file changed; affected tests green, releasedMinorChangelog tests unchanged and green.

## Landed

**Not verified**

- The release steps run the command and commit the pack with the release: the release skill is git-excluded, so step 4c is edited on the main checkout after the landing (Q34, ruling 7).

**For you**

- The committed pack is about 3 MB (765 sections). Ticket 03 fetches it once per new tag.
- The committed pack reflects main at this landing; between releases it goes stale until the next release rebuilds it.
