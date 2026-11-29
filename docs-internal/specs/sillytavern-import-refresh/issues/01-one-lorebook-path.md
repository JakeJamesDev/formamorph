# 01: One Lorebook Path

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: a prefactor that moves two import paths onto one entry point and one store step inside the main-menu import handler, with no behavior lost on either side.

## What to build

A card's embedded lorebook imports through the same path as a bare lorebook file (Q20). One lorebook entry point does detection and conversion. It takes two optional inputs: the character's name for `{{char}}`, and a fallback book name. The dictionary import parser and the card reader both call it, and neither converts on its own. The main-menu character import stores the card's book through the same store step as the dictionary import. A book that fails to store is named in the toast as a skipped item, and the entity still lands (Q21). A card's book takes the card's creator as its library author (Q22). The entry point's result leaves room for the import report that ticket 02 adds.

Spec: Q20, Q21, Q22; stories 38–40.

## Acceptance criteria

- [x] One table of lorebook fixtures runs through the dictionary import parser and through a card, and both give the same book; the only difference is `{{char}}` written as the card's name. `tavernCard.test.ts` "a card lorebook imports as the same lorebook would as a bare file": three fixtures, bare vs JSON card vs PNG card
- [x] The parity test fails when the card reader calls the converter directly again. Per the spec session's ruling, the guard is structural: `convertLorebook` is module-private, so a direct call does not compile without a re-export. The parity table checks behavior; dropping the card name from the card's call turns 4 tests red
- [x] A card whose book fails to store: the entity is stored, and the toast names the book as skipped with the storage cause. `MainMenu.otherImports.test.tsx` "keeps a card that stored when its lorebook fails, and names the lorebook as skipped"; red with the skipped push removed
- [x] A card's book in the library shows the card's creator as author. "credits a card's lorebook to the card's creator in the library" reads the stored metadata; red with the author dropped
- [x] Bare dictionary import behavior is unchanged: native files, World Info exports, card-shaped JSON, the single-file review, and listing refresh. Parser tests unchanged and green; new view test "stores native, World Info and card-shaped files, and keeps one row for a listing picked twice" (red with the listing branch removed). The single-file review branch is untouched code, covered by `componentImport.test.ts`
- [x] Changelog fragment written

## Landed

**Not verified**
- None. The single-file review branch in `importDictionaryFile` has no view test of its own. Its code is unchanged.

**For you**
- Import a SillyTavern card with a lorebook while storage is full (or with an author set): the toast reads "Imported 1 entity. Couldn't import the lorebook in <file>. <cause>", and the library's book card shows the card's creator.
- With two or more skipped items in one entity batch, the summary reads "Imported N entities (K skipped)", and K counts failed lorebooks too. A bare batch counts its skips the same way, and View Details names each one. Ticket 02 reworks this toast.
