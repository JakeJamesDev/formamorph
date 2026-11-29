# 03: Foreign Lorebook Formats

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: three field mappings copied from SillyTavern's live source, a detection order, and one PNG chunk read on an existing PNG reader.

## What to build

Agnai memory books, NovelAI lorebooks (JSON and PNG) and RisuAI lorebooks import as dictionaries (Q17). The lorebook entry point checks them in SillyTavern's order, after the native Formamorph kind and before the generic World Info and card paths: `lorebookVersion` present → NovelAI; `kind` is `memory` → Agnai; `type` is `risu` → RisuAI. Field mappings follow `convertAgnaiMemoryBook`, `convertNovelLorebook` and `convertRisuLorebook` on SillyTavern's `release` branch; read the live source. Agnai order comes from `weight`, NovelAI order from `contextConfig.budgetPriority`. A RisuAI `activationPercent` below 100 is an unapplied probability in the report. Dictionary import accepts a PNG carrying a `naidata` chunk, decoded as SillyTavern's `extractDataFromPng` does; a PNG without one is refused with a written cause. The Library doc page lists the accepted formats.

Spec: Q17, detection order, foreign converters, NovelAI PNG; stories 1–7.

## Acceptance criteria

- [x] An Agnai memory book imports with each entry's name, keywords, content, order and disabled state (`lorebookImport.foreign.test.ts`, Agnai)
- [x] A NovelAI JSON lorebook imports with its entry text (not empty entries) and disabled state (same file, NovelAI)
- [x] A NovelAI PNG lorebook imports the same book as its JSON form (same file, non-ASCII text; fails with an `atob` decode)
- [x] A PNG with no `naidata` chunk is refused with a written cause (same file, and the main-menu toast in `MainMenu.otherImports.test.tsx`)
- [x] A RisuAI lorebook imports with its always-active flag and secondary keywords; `activationPercent` below 100 appears in the report (same file, RisuAI)
- [x] A NovelAI book never takes the generic `entries` path (the NovelAI tests fail with the foreign check removed)
- [x] The same formats embedded in a card follow the one lorebook path from ticket 01 (parity table in `tavernCard.test.ts`; fails with the embedded check removed)
- [x] The Library doc page lists the formats; changelog fragment written (`docs/Library.md`; two fragments)
- [x] Q23: legacy macros in every imported lorebook, bare or embedded, become chips (parity row and chip test in `tavernCard.test.ts`)
- [x] Q24: the World Editor's Import file… warning names a card's lorebook that it drops (`useLibraryLinking.importReport.test.tsx`, toast and View Details text)

## Landed

**Not verified**

- No check in the live preview. The jsdom tests read the toast, View Details and the stored book.
- No file from a real Agnai, NovelAI or RisuAI export. The fixtures are hand-written from SillyTavern's converters.

**For you**

- Import one real NovelAI `.png` and one `.json` from each app on the **Dictionaries** tab. Check that the entries read as they did in the source app.
