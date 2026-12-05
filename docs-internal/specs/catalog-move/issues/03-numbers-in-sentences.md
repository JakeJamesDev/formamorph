# 03: Numbers In Sentences

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A clear-scope change with a unit test that pins the output. The catalog's number format is the in-repo neighbor of the format module.

## What to build

A number that a player reads inside a catalog sentence takes the format of the player's region (Q2).

- The number goes through the format rule from Translation Setup: the catalog's own number format where it reads the same locale, or the format module.
- A plural key still gets the raw count for its plural choice.
- Prove it on the pilot's keys: a save count of 1,000 shows as `1,000` for English in a US region.
- This is the one visible change of the effort. Add its changelog entry as a fragment.
- The guide's plural example and its "Pass a value" section show the pattern.

## Acceptance criteria

- [x] A unit test pins `1,000` for English in a US region, and a different grouping for another region. `instance.test.ts`: `1,000 saves` in en-US, `1.000 saves` in de-DE, `1,00,000 saves` in en-IN. Removing the formatter override turns the de-DE test red.
- [x] The plural form is right for 1, 2 and 1,000. `instance.test.ts`: `1 save`, `2 saves`, `1,000 saves`.
- [x] The Load Game dialog shows a formatted count in a mounted test. `LoadGameDialog.test.tsx` "shows a folder of 1,000 saves with the count in the region format". A raw `{{count}}` in the key turns it red.
- [x] The guide shows the one way to put a number in a sentence. `src/i18n/README.md`: "A number in a sentence", the plural example and a line in the format section.
- [x] The changelog fragment names the change. `docs-internal/changelog.d/catalog-move-03.md`.
- [x] (Spec session, Q1) A device region that differs from the UI Language gives that region's grouping through a catalog sentence. The de-DE case above.

## Landed

- **Mechanism:** the shared start (`startI18n`) replaces i18next's `number` formatter with the format module in the format locale. Catalog sentences write `{{value, number}}`, which takes no options. The plural choice reads the raw count.
- **Strings changed:** `game.loadGame.folderSaves`, `folderSavesLastPlayed` and `gameTime`, and `errors.NEW_PASSWORD_TOO_SHORT` and `PASSWORD_TOO_SHORT` (Q2). Only the placeholders changed.
- **Catalog check:** each surface's catalog test fails on `{{count}}` without `, number`. A placeholder of any other name cannot be told from a year or an id without a list, so the check leaves it to review, as the ruling allows.
- **Tests edited:**
  - `scripts/catalog/catalogTools.test.ts` "carries the test language with every string a draft": the pinned English line now reads `{{count, number}}`. This is a planned English edit. The draft-only assertion stays as it was, by the user's choice. The Translation Corrections spec session asked for a looser state check, and the user declined it.
  - The other tests are new.
- **`qaa`:** at the request of the Translation Corrections spec session, the `qaa` texts of the five changed keys now use the new placeholders and are marked `draft` with `markStrings`. The ruling named three game keys; the two password keys in `errors` had the same conflict and got the same treatment.
- **Guard exemptions added:** none. **Copy faults found:** none.
- **Left for ticket 24:** the Electron shell has its own i18next instance and still uses the built-in `number` formatter. No shell sentence uses `, number` yet.

**Not verified:** nothing.

**For you:**
- The Load Game folder rows show a grouped count. You see it only with 1,000 or more saves in one world.
