# 12: Find More Names and Keep Scripts Valid in Replace

Status: ready-for-human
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

- [x] A search finds each of the four names and each World Option text, and opens its row. A row that the current mode hides gives no match, as for the other kinds.
- [x] **Replace** and **Replace All** change each of the four names and raise the dialog when a script uses the name.
- [x] A replace with a placeholder skips the four new names and every World Option text, and the notice counts them as skipped. Fields that take a chip today still do.
- [x] **Replace All** of "Health" with "Hit Points" changes the stat's name and leaves `stats.Health.value` as it is. The notice counts it, and the dialog then writes `stats["Hit Points"].value`.
- [x] **Replace** on a match in that script changes nothing and says why.
- [x] A script that has a syntax error before the replace can still change.
- [x] A replace that keeps a script valid changes it, comments included.
- [x] Undo takes back a **Replace All** that changed one of the new kinds.

## Landed

**Evidence, by criterion**

1. `worldSearch.test.ts`: "finds each name and option text, with the tab and the row that hold it". `WorldEditor.findLogicTabs.test.tsx`: "opens the row of the hit …" for each kind, and two rows of one kind in turn. Currencies, Bodies, Slots and World Options show in both modes, so no mode hides their rows.
2. `CodeRenameOffer.nameFields.test.tsx`: one **Replace** test for each of the four kinds. `worldSearch.test.ts`: "writes each replaced field to its own record".
3. `worldSearch.test.ts`: "takes no placeholder chip in any of them". The find bar's existing chip skip does the rest.
4. `CodeRenameOffer.nameFields.test.tsx`: "keeps a script that Replace All would break, says so, and offers the bracket form".
5. `CodeRenameOffer.nameFields.test.tsx`: "leaves the script as it is on Replace, and says why".
6. `worldSearch.test.ts`: "changes a script that had a syntax error before the replace".
7. `worldSearch.test.ts`: "changes a script that stays valid, comments included".
8. `WorldEditor.findLogicTabs.test.tsx`: "takes a Replace All over all four back with one undo".

**Not verified**

- In the running app, only one match was checked: a collapsed Body opened in view, and focus stayed in the search box.
- Nobody saw the new notices in the running app.
- A native speaker did not check the de, es and ru strings.

**For you**

- The dialog writes `stats['Hit Points']` with single quotes, as the rename rewrite already does. The ticket shows double quotes.
- A match opens its card and leaves focus in the search box.

**Mutation check**

- 47 lines checked, 45 caught, 2 findings.
- One finding cannot fail a test: a choice value has no description, so the guard changes nothing.
- The other was a card's focus landing. `CurrenciesEditor.test.tsx` now covers it, proven by putting the bug back.
