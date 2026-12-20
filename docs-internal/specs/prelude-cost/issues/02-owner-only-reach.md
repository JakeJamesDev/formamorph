# 02: Owner-Only Reach

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a wrong reach silently drops a value a Script reads, and every owner-scoped Script result crosses it.

**What to build:** A Script that reaches the cast only through allowed `owner` members ships the owner's own values and none of the other entities, placeholder subtrees or draws. Any doubt keeps today's full shipping (spec, "Owner-only reach", "Scan rules", "Allowed members and what each needs", "What ships under owner-only reach", "Fallback").

- [x] The diet decision returns owner-only reach for the spec's taking cases (`owner.location`, `owner?.stats`, `${owner.name}` in a template) and full or dropped reach for each fallback case it lists; one table test covers them. `preludeDiet.test.ts` "ownerOnlyReach" table, plus the off-list members, `selfEffect`/forced items, and the switch off.
- [x] A word right after `owner.` or `owner?.` counts as a member name, not a group word. "reads a word right after `owner.` as a member name": `owner.location` and `owner.traits` keep neither group.
- [x] Per-member needs replace the entities group's static needs under owner-only reach; the ticket confirms each member row against the entity view and lists what it confirmed. `OWNER_ONLY_MEMBERS` in `preludeDiet.ts`; the list is under Landed.
- [x] Owner-only runs ship the right entry for each owner kind: a named entity, the persona, and an own entry. `statCodeExecutor.ownerOnly.test.ts` "ships the owner's entry alone when the owner is …", 4 rows (a named entity also beside an unnamed persona).
- [x] The placeholder map and the roll draws shrink to the owner's root, plus the world's top level when the code also names bare `placeholders`. Shipping tests: 7 draws (root + 6) for the cost Script, `[]` for `owner.name`; book roots stay when dictionaries is kept (Q8, "owner-only reach beside a book").
- [x] Through a mocked runner, an owner-only run on the large world ships only the owner's values, and a fallback run ships what it ships today; the ticket reports values and characters shipped, before and after. "ships only the owner's entry…" and "ships what it ships today for a fallback run" (program, state and data deep-equal); numbers under Landed.
- [x] On the large world, a Script reading each allowed member returns the same value under owner-only reach as under full shipping. `reads owner.%s as full shipping does`, 26 members; each asserts the run took owner-only reach.
- [x] Built on top of branch `ticket/prelude-cost-01`: this ticket's branch starts from that branch's head, and its landing carries ticket 01's change too. Ticket 01 could not land alone, because the prelude cost test stays red under load until this ticket. Branch reset onto 88cdcb25e before the first edit.
- [x] The 8 bundled worlds' Scripts land identical stats, traits and writes at the base commit and after, under a pinned random source. `preludeDiet.bundled.test.ts` green, plus the one-off cross-commit probe (Q10): 24 runs, 0 diffs.

## Landed

Carries ticket 01 (Ship Roll Draws as One String) in the same landing.

**Cost.** The prelude cost test, 3 runs: 3.3/3.8, 3.4/3.8, 3.4/3.8 ms empty/large, so 1.15×, 1.12×, 1.12×; median **1.12×** (Q2 bar ≤1.3×). The empty run also got cheaper: it no longer keeps media, world, items and effects.

**What ships** for the cost test's Script on the large world (JSON text of every shipped value, roll draws included):

| | Values | Characters |
|---|---|---|
| Full shipping | 395 | 298,130 |
| Owner-only | 5 | 6,838 |

**Member rows confirmed** against the entity view in `entitiesPrelude`:
- From the entry's own data, nothing else: `id`, `type`, `pronouns`, `inScene`, `location` (host-built text), `following`, `waiting`, `kind`, `action`, `held`, `knownIn`, `knownInPlaces`, `aliases`, `name`, `category` (the blank's `entity`), `description` and `summary` (text slots), `traits` (the entry's own trait map).
- `met`: the entry's data plus this run's local meet set.
- `stats`: the eager owner stat map from the stats segment.
- `placeholders`: the placeholders group's owner view; the group stays kept under owner-only (Q9).
- The verbs `move`, `follow`, `unfollow`, `meet`, `diary`: the world group's entity write.
- Off the list, each confirmed to call another group: `items`, `body` (items), `effects`, `removeEffects` (effects), the media fields, `layers`, `instances` (media).

**Parity (Q10).** The one-off probe ran every bundled Script (24 runs over the 6 worlds that have Scripts; 7 take owner-only reach at head) at 886d95410 and at the branch head, under a pinned random source: 0 diffs. One item Script's instance id is a fresh UUID each run, base against base too, so the compare numbers UUIDs by first appearance.

**Mutations**, each failing a test and restored: allow `items`; skip the member check; skip the word-count guard; skip the entities-needed fallback; skip the dot-before check; ship every entity; ship the persona; full placeholder map; always the owner root; drop the book roots.

**Review:** two reviewer agents against 886d95410. Folded in: the dot-before check reads the code-only text (division keeps owner-only; a `//` comment after a dot falls back), a Q8 executor test, a type fix, a changelog fragment. Left: the `place.kind` resolution in `executeStatCode` and in the entity-stat reader differ in fallback on purpose; `spec.persona`'s three states stay as one field.

**Not verified:** CI's next 3 runs (Q2), after landing. The Worker-path times (Seam 3) are not this ticket's.

**For you:** nothing a player can judge. Script results are the same; owner-only Scripts in large worlds run faster.
