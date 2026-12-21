# 01: Compare and Replace From a File

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: no stored or exported shape changes. The export-then-import tests and the field guard settle the result. The update review's current compare is the example to extend.

**What to build:** importing one file on the Main Menu, for an item the library already holds, judges and replaces content correctly (spec: Comparing content, D6, Q8). An unchanged export counts as the same content. A changed placeholder counts as different. A card replacement keeps the fields a card cannot carry. This ticket owns the comparison, the shared list of fields a card cannot carry, and the function that merges a card into a held entity. Later tickets only call them.

- [x] The failing test comes first for spec problems 7 (a card replacement deletes fields) and 8 (a placeholder-only change reads as the same). If one does not reproduce, the ticket records it and drops that fix. (Both failed in `useComponentFileImport.test.tsx` before the fix.)
- [x] A file compares with the held item in the form that item exports. Placeholders, shared placeholders and blueprints count. The comparison for world copies does not change. (`arrivalContent.test.ts`; `contentMatchesSource` is unchanged.)
- [x] An item exported and imported unchanged is "same": an entity with a WebP portrait, with a PNG or JPEG portrait, without a portrait, and with openings; and a dictionary. Any case the comparison cannot settle answers "different". (`arrivalContent.test.ts`; portraits and no portrait also run in a browser with the real canvas.)
- [x] A listing compares in full form through the same function. Ticket 02 calls it. (`reads a listing that restores a field a card drops as different`.)
- [x] A replacement from a card keeps the held values of every field a card cannot carry, and the held id of each matching opening. A Routine Condition on such an opening still resolves. (`mergeCardIntoHeld` tests.)
- [x] A test fails when an entity field is neither in the card nor in the shared list. (`together with the card cover every entity field`; typecheck forces the new field into it.)
- [x] The update review gives the worlds the merged content, not the file's content. A linked copy keeps its Routines after Update. (`keeps the fields a card cannot carry, in the library and in the linked copy`.)
- [x] A changelog fragment covers the lost fields and the missed placeholder changes. (`docs-internal/changelog.d/library-arrival-01.md`.)

Out of this ticket: the comparison of a card's Avatar (03), credits-only differences (03), and any new dialog.

## Landed

The module is `src/lib/arrivalContent.ts`: `sameArrivingContent`, `mergeCardIntoHeld`, `hasGeneratedArt`, `CARD_OMITTED_FIELDS`.

- A caller that resizes a card's picture reads `hasGeneratedArt` first and passes `artPortrait`.
- The single-file path now refuses a file when the held item cannot be read.
- Two review agents ran (standards and spec).

**Not verified**

- The Main Menu line that reads `artPortrait` before the downscale has no test. It sits in the view.
- The generated art follows the app font. After a Font change, an unchanged card without a portrait reads "different".

**For you**

- Nothing that only a player can judge.
