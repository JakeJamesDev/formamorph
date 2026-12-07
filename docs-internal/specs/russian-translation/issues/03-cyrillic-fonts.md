# 03: Cyrillic Fonts

Status: ready-for-agent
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

- [ ] A test proves every entry marked with no Cyrillic ends its stack in Inter, and every Cyrillic-capable entry has its Cyrillic subset imported.
- [ ] A mounted Settings test shows the mark on fonts with no Cyrillic and not on the others.
- [ ] Each test fails when its behavior is reverted.
- [ ] Frames: `.scratch/frames/03-cyrillic-roboto.png` and `.scratch/frames/03-cyrillic-poppins.png`, Cyrillic sample text at 1280 px, light theme.
