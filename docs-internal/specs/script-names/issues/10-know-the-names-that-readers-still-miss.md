# 10: Know the Names That Readers Still Miss

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Every gap has a script that shows it, and the shared table has a row format for each fix.
Spec: `docs-internal/specs/script-names/spec.md` (When a kind is certain; Renames; Warnings; Suggestions; Q16)

## What to build

Six ways to write or rename a name go wrong today. The check after ticket 09 ran each one.

| Case | Today |
|---|---|
| Rename the Blueprint placeholder "Coat". A script has `Object.values(entities.Mara.placeholders).some((p) => p.name === "Coat")` | The text changes without a question. Mara's Copy keeps the name "Coat" in play, so the script stops matching. v3.12.0 left the text alone |
| `Object.values(entities).some((e) => e.traits.Brave)`, and the same with `Object.entries`, `for...of`, `.find`, `.filter` and `.forEach` | No rename offer, no use, no mark for a typo |
| `let m; m = owner.traits; return m.Brave;` | No suggestions, no use, no mark, no rename offer |
| `"" in owner.placeholders`, and `p.name === ""` for a placeholder `p` | Suggests only the world's placeholders |
| Items `{{Metal}} Sword` and `Metal Sword`. Rename the placeholder Metal | The dialog says that something else is also named "Metal". The shared name is "Metal Sword" |
| `options.hasOwnProperty("Gore")` | An error in the editor and in World Doctor. The code works in play |

- A rename of a Blueprint placeholder gives its Copies the new name in the same edit, and one Undo takes back both. The dialog offers the scripts that name a Copy, `entities.Mara.placeholders.Coat` included.
- A Copy whose stored name differs from its Blueprint's gets the new name too. Scripts that use its stored name follow.
- The other rules are in the spec.

## Acceptance criteria

- [x] After a rename of a Blueprint placeholder, `entities.Mara.placeholders.Coat` and the compared text both change when the author accepts. The script gives the same result in Test Code before and after. Evidence: `statCodeRename.copies.test.ts`.
- [x] After that rename, each Copy has the new name in the editor and in play. Undo restores the names of the Blueprint and its Copies. Evidence: `GameDataContext.history.test.tsx`. Play was not run.
- [x] A world with a Copy whose name differs loads unchanged, and its scripts still work. Evidence: the same history test, and the stored-name case in `statCodeRename.copies.test.ts`.
- [x] The shared table has rows for `Object.values(entities)`, `Object.entries(entities)` and `for...of` over both, each for a stat and a trait. They pass in suggestions, renames and Find All Uses. A typo gets no mark, as for `location.present`. Evidence: `scriptNameTable.ts` rows.
- [x] `let m; m = owner.traits;`, `let m = null; m = owner.traits;` and an assignment inside an `if` are certain. A variable that gets two values stays unknown. Evidence: `scriptNameTable.ts` rows.
- [x] `"" in owner.placeholders` and a compared placeholder name suggest the placeholders of every owner and the world's. Evidence: `scriptNames.suggestions.test.ts`.
- [x] The dialog's row for a name that holds a chip shows that whole name and its new form, in every language the dialog has. Evidence: `CodeRenameOffer.test.tsx`.
- [x] `options.hasOwnProperty("Gore")` gets no mark and no finding. `options.Gorre` and `stats.hasOwnProperty("Vigor")` keep their errors. Evidence: `statCodeAnalysis.options.test.ts`, `rules.scriptNames.test.ts`.
- [x] No bundled world gains a mark or a finding. Evidence: the bundled worlds tests in `rules.scriptNames.test.ts`.

## Notes

- The existing test "changes where only a Blueprint and its Copy have it" in `statCodeRename.text.test.ts` renames the Blueprint only. Its world after the rename must have the renamed Copy too.
- `.scratch/script-names/gaps/` has a script for each case. It is not tracked, so it exists in the main checkout only.

## Landed

**Not verified**

- The dialog, Find and Replace and Test Code were checked by tests only, not in the running app.
- A renamed Copy was not checked in play.
- The German, Spanish and Russian strings have no native review.

**For you**

- A Copy whose stored name differs has one gap. Type a new Blueprint name, then type the old name back. The Copy takes the Blueprint's name and no dialog opens, so a script with the stored name stops matching. Undo restores it.
- Find and Replace no longer offers to replace a Copy's name. The name follows its Blueprint.
- A typo on an entity that the code does not name gets no mark (spec session ruling).
- The dialog row reads “Metal Sword” becomes “Alloy Sword”.

**Mutation check**

- M1 test: an empty variable given a compound write.
- M2 test: trait through the second variable of one declaration.
- M3 test: the second name of a declared pattern.
- M4 same-behavior: a `)` node has no array shape, so the reader gets nothing from it either way.
- M5 test: the second part of an entity.
- M6 test: names no name in the lead when the rows differ, after a sure count too.
- M7 same-behavior: the extra space starts the paragraph, and the page does not show it.
- M8 same-behavior: the review removed the filter, so the line is gone.
- M9 same-behavior: the review removed the filter, so the line is as before the ticket.
- M10 test: renames the Copy beside an entity’s own placeholder.
- M11 test: renames the Copy beside an entity’s own placeholder.
- M12 test: holds no Skill name for the second part of a Skill.
