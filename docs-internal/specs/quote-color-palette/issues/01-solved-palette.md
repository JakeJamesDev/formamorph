# 01: Solved Palette

Status: ready-for-human
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: high
Model rationale: Color math across 8 themes and two modes, a script that rewrites CSS and TS, and a key reorder that shipped tests and the Formaquestion tables depend on.

**What to build:** the 32-swatch palette (spec Q1–Q7, Q9, Q11, Q13–Q16). Write the solver script and run it. It rewrites the `--speaker-N` tokens in `:root` and `.dark`, the key list in Q13 order, and the hue-order constant in Q14 order. It checks every rule after rounding (Q16). Name the 12 new keys as Q15 sets out and add them to the English editor catalog. The existing Quote Color Select keeps working with the 32 keys. Ticket 02 replaces it.

- [x] The solver script rewrites the tokens, the key list and the hue order. It prints the minimum pair, text, quote-color and auto distances, and exits nonzero when a rule can't be met. (Run output: pair 0.052, text 0.144, quote color 0.049, first 8 auto 0.092, all 21 auto 0.052.)
- [x] Rerunning the solver on its own output changes nothing. (Second run left no diff.)
- [x] The palette test: 32 tokens per mode, every pair ≥ 0.045 ΔE, every swatch ≥ 0.045 from each theme's foreground, every auto swatch ≥ 0.045 from each theme's `--dialogue`, and the hue order holds every key once. Each distance check has a self-test that a too-close pair fails. (`speakerPalette.test.ts`; broken tones and a short auto size turned it red.)
- [x] The pinned-swatch test reads its token index from the key list, and all 20 shipped keys still resolve. (`speakerPalette.test.ts`.)
- [x] Each new name is one word whose lowercase is its key. The `tablePages` name test passes unchanged. The `missing` step lists the new names for each open language. (`missing` lists 12 for each of de, es, ru.)
- [x] Type snapshots and other tests that list the keys are updated, with no assertion weakened. (Gates green.)
- [x] The changelog fragment tells players that automatic quote colors change in existing worlds and that 12 new colors can be pinned. (Also the 21 auto colors, Q18.)

For you: play a turn with Character Mentions on in a world with a large cast, and look at the new automatic colors in light and dark mode.

## Landed

Built to Q18: the auto palette is the 21 swatches that clear Q7. `node scripts/solveQuotePalette.mjs` re-solves. A new slot gets a placeholder key to rename by hand.

**Not verified:** none.

**For you:**

- Play a turn with Character Mentions on in a world with a large cast, and look at the new automatic colors in light and dark mode.
- All 32 colors as text, both modes: `.scratch/quote-color-palette-01/frames/palette-both-modes.jpg`.
