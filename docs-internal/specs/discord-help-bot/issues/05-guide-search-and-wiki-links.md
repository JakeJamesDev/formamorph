# 05: Guide Search and Wiki Links

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q10, Q22, Q25, Q27)

Model rationale: clear scope over the pack ticket 02 defines; tests and the review check ranking and links.

## What to build

Answers come from the guide as of the newest release. The bot searches the help pack's sections by keyword and by MiniLM query vectors, gives Sonnet the top hits and read-only tools (search the guide, read one section), and ends each answer with one wiki link from the section it used, wrapped so Discord shows no embed. When the answer depends on the player's version, it asks; when a newer release fixes the problem, it says so from the pack's changelog.

## Acceptance criteria

- [ ] Keyword and vector search over a fixture pack return the expected top sections for a few known questions.
- [ ] The query model loads once at start, not per message.
- [ ] Sonnet gets only read-only tools.
- [ ] Each answer carries at most one wiki link, taken from the pack's section URL and wrapped to suppress the embed.
- [ ] The pack's changelog is available to the answer step.
