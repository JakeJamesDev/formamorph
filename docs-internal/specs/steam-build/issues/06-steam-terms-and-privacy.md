# 06: Write the Steam Terms and Privacy Policy

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: players read both pages, and the owner approves the words.
Spec: `docs-internal/specs/steam-build/spec.md` ("Setup, help and policy" and the 18+ check; Q27 and Q33)

## What to build

The Steam build has terms of use and its own privacy policy, on public pages.

- **Terms:** Formamorph AI is for players aged 18 or older, as the AI provider's terms require. They say what a player may not ask the AI to write.
- **Privacy policy:** the Steam account ID, AI requests, usage records, payment records, and the IP address sent to Steam for a browser payment. An AI company receives the requests. Model and engine downloads contact other hosts. It says how to have Steam account data deleted, and that Steam's own age limit applies to the game.
- Neither page mentions adult content, Patreon or a Formamorph account, and neither links to a page that does. The site's normal header and footer may need a plain form for these two pages.
- Use the same policy versions and "ask again after a change" rule that our existing policies use.
- Name no AI provider. Use a facts list in the owner's words, and the Writing Guide.

Check each statement about data against the server code or the spec. This is not legal advice, and the landing message says so.

## Acceptance criteria

- [ ] Both pages open on the site, and no link on them leads to Patreon, a community page or another store.
- [ ] Each data item in the spec's list is on the privacy page.
- [ ] Both pages state the 18+ rule and its reason.
- [ ] Each page has a version that the server can store.

For you: approve the words of both pages before they go live.
