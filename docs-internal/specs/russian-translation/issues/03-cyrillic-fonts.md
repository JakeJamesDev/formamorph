# 03: Cyrillic Fonts

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Copies the existing font imports and font list entries; the mounted Settings test and a stack test check the result. Ordered after 01 because both add keys to the settings catalog.

## What to build

Russian text shows in the player's chosen font when that font has Cyrillic, and in Inter when it has none (Q3, Q8).

- Roboto and Andika import their Cyrillic subsets for the weights and styles they already load.
- Each font list entry records whether it covers Cyrillic. Lato, Poppins, Lexend, OpenDyslexic and Atkinson Hyperlegible do not.
- The stack of every font with no Cyrillic ends in Inter before its generic family.
- The font picker marks fonts with no Cyrillic. The mark text lives in the catalog.
- English players download nothing new: subsets load by unicode range.

## Acceptance criteria

- [x] A test proves every entry marked with no Cyrillic ends its stack in Inter, and every Cyrillic-capable entry has its Cyrillic subset imported. (`src/fonts.test.ts`, 3 tests)
- [x] A mounted Settings test shows the mark on fonts with no Cyrillic and not on the others. (`SettingsSections.test.tsx`, "marks the fonts with no Cyrillic in the font picker and no others")
- [x] Each test fails when its behavior is reverted. (Mutated: dropped Roboto `cyrillic-400` import, dropped Inter from Poppins' stack, inverted the mark condition; each turned the matching test red; restored.)
- [x] Frames: `.scratch/frames/03-cyrillic-roboto.png` and `.scratch/frames/03-cyrillic-poppins.png`, Cyrillic sample text at 1280 px, light theme. (Sample panel in the dev server, font-family set to the entry's stack.)

## Landed

**Not verified**
- The frames set the sample's font-family to the entry's stack by hand. The saved Font setting did not apply in the preview, so the picker-to-page path is covered by no frame.
- Network cost for English players: unicode-range loading is browser behavior and no test or network read covers it.

**For you**
- Open Settings → Display → Font: Lato, Poppins, OpenDyslexic, Atkinson Hyperlegible and Lexend carry a "No Cyrillic" mark, in this picker and in Narration Font. Judge the mark's wording and its muted look. The trigger also shows the mark when one of those fonts is selected.
- `.scratch/russian-translation-03/frames/03-cyrillic-roboto.png` and `.scratch/russian-translation-03/frames/03-cyrillic-poppins.png`.
