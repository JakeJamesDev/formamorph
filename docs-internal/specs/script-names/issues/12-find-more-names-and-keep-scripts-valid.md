# 12: Find More Names and Keep Scripts Valid in Replace

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The search has an example for each kind, and a Tool name shows how a field refuses a replace.
Spec: `docs-internal/specs/script-names/spec.md` (Find and Replace; Q16)

## What to build

**Find and Replace** finds the item "Iron Sword" but never the Currency "Gold". It also skips Bodies, Slots and World Options. And a replace can break a script: "Health" to "Hit Points" writes `stats.Hit Points.value`.

- The search finds the names of Currencies, Bodies, Slots and World Options. It also finds a World Option's description, and the names and descriptions of its values.
- **Next match** opens the row that holds the match.
- A replace that changes one of these names raises the **Update Code References** dialog, as it does for an item.
- A replace that would leave a script with a syntax error leaves that script as it is. The notice says so, for **Replace** and for **Replace All**.
- When **Replace All** changes the name of a stat and leaves a script alone, the dialog then offers `stats["Hit Points"]` for that script.

The World Editor guide lists what a search covers and what a replace skips. Update both lists.

## Acceptance criteria

- [ ] A search finds each of the four names and each World Option text, and opens its row. A row that the current mode hides gives no match, as for the other kinds.
- [ ] **Replace** and **Replace All** change each of the four names and raise the dialog when a script uses the name.
- [ ] A name that can hold a chip accepts one in a replace. A name that cannot is skipped, as today.
- [ ] **Replace All** of "Health" with "Hit Points" changes the stat's name and leaves `stats.Health.value` as it is. The notice counts it, and the dialog then writes `stats["Hit Points"].value`.
- [ ] **Replace** on a match in that script changes nothing and says why.
- [ ] A script that has a syntax error before the replace can still change.
- [ ] A replace that keeps a script valid changes it, comments included.
- [ ] Undo takes back a **Replace All** that changed one of the new kinds.
