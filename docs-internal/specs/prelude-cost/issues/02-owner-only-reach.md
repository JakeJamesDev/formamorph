# 02: Owner-Only Reach

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a wrong reach silently drops a value a Script reads, and every owner-scoped Script result crosses it.

**What to build:** A Script that reaches the cast only through allowed `owner` members ships the owner's own values and none of the other entities, placeholder subtrees or draws. Any doubt keeps today's full shipping (spec, "Owner-only reach", "Scan rules", "Allowed members and what each needs", "What ships under owner-only reach", "Fallback").

- [ ] The diet decision returns owner-only reach for the spec's taking cases (`owner.location`, `owner?.stats`, `${owner.name}` in a template) and full or dropped reach for each fallback case it lists; one table test covers them.
- [ ] A word right after `owner.` or `owner?.` counts as a member name, not a group word.
- [ ] Per-member needs replace the entities group's static needs under owner-only reach; the ticket confirms each member row against the entity view and lists what it confirmed.
- [ ] Owner-only runs ship the right entry for each owner kind: a named entity, the persona, and an own entry.
- [ ] The placeholder map and the roll draws shrink to the owner's root, plus the world's top level when the code also names bare `placeholders`.
- [ ] Through a mocked runner, an owner-only run on the large world ships only the owner's values, and a fallback run ships what it ships today; the ticket reports values and characters shipped, before and after.
- [ ] On the large world, a Script reading each allowed member returns the same value under owner-only reach as under full shipping.
- [ ] The 8 bundled worlds' Scripts land identical stats, traits and writes at the base commit and after, under a pinned random source.
