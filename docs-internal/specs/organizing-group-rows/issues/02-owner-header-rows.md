# 02: Owner Header Rows

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: the spec's Q23 to Q26.

Model rationale: ticket 01's divider row already exists; this applies it to three more header kinds with their own icons and meta.

## What to build

Owner header rows only sort list items, like organizing groups. They take ticket 01's divider look: a small, semibold, uppercase, muted label, a rule to the right end, and the short row. Each keeps its owner's icon and its current right-end meta. Their selection and fold stay as they are.

- **Stats and Traits entity rows.** These are the entity owner rows in both trees, which the Library tabs reuse.
  - The row shows the divider look with the entity icon.
  - Entity, Playable or Custom Persona stays after the rule.
  - A click still opens the entity panel.
- **Placeholders owner rows.** These are the entity and dictionary owner rows.
  - The row shows the divider look with the owner icon, and no meta.
  - A click still opens where the owner is edited.
- **Openings context rows.** These rows draw outside EditorRow.
  - The row gets the same label and rule treatment and keeps its location or group icon.
  - It still only folds.
  - Match the divider row's height and type without adding a click.
- **Shared look.** Factor the divider treatment so organizing rows and owner rows share it. The folder icon stays specific to organizing groups. Dictionary zone headers do not change.
- **Docs.** The Design System doc's divider row entry names the owner rows, and the showcase shows one owner row.

## Acceptance criteria

- [x] Stats and Traits entity owner rows draw the divider look with the entity icon and their kind meta, on a short row. A click still opens the entity panel. (divider tests in `TraitTree.owned.test.tsx` and `WorldStatTree.test.tsx`; 24px rows in the browser)
- [x] Placeholders owner rows draw the divider look with their owner icon on a short row. A click still opens the owner. (`PlaceholderList — owner rows` tests, entity and dictionary; 24px rows in the browser (25px where the name is a chip))
- [x] Openings context rows draw the divider label and rule, keep their icon, and only fold. (context row tests in `WorldEditor.openingsTab.test.tsx`; 24px rows in the browser)
- [x] Purpose group rows (Stat, Trait, Blueprints) and Dictionary zone headers are unchanged. (the diff leaves their specs and `DictionaryTree` alone; the purpose row tests pass; the Traits frame shows a 56px trait group)
- [x] Organizing rows and owner rows share one divider treatment. (`EditorRow` and the context rows share `DIVIDER_ROW`, `DIVIDER_LABEL` and `DividerRule`)
- [x] Tests at the spec's row seam cover each owner kind's look and that its click behaves as before. Each guard fails when its bug returns. (all 6 new look tests failed before the build and pass after it)
- [x] The Design System entry and the showcase include an owner row. (DOM read of the Group Rows card: Odd Wick, 24px, user icon, rule)
- [x] Frames: `.scratch/frames/owner-rows-light.png` and `.scratch/frames/owner-rows-dark.png` at 1280 wide, on the Traits tab with an entity that owns traits. (captured with Playwright at 1280 by 900)

For you: open Stats, Traits, Placeholders and Openings and check that the owner headers read as headers next to the organizing groups.

## Landed

Frames: `.scratch/organizing-group-rows-02/frames/owner-rows-light.png` and `.scratch/organizing-group-rows-02/frames/owner-rows-dark.png`. The same folder holds Stats, Placeholders and Openings frames in both themes.

**Not verified**

- The Library tabs in a browser. They reuse the same trees, and the one-entity Traits tree draws no owner row.

**For you**

- Open Stats, Traits, Placeholders and Openings and check that the owner headers read as headers next to the organizing groups.
- On Placeholders, an owner whose name is a placeholder chip shows the chip in uppercase and in its own color. Check that this looks right (`owner-rows-placeholders-dark.png`).
