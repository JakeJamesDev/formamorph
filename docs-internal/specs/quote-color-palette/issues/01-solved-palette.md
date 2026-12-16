# 01: Solved Palette

Status: ready-for-agent
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: high
Model rationale: Color math across 8 themes and two modes, a script that rewrites CSS and TS, and a key reorder that shipped tests and the Formaquestion tables depend on.

**What to build:** the 32-swatch palette (spec Q1–Q7, Q9, Q11, Q13–Q16). Write the solver script and run it. It rewrites the `--speaker-N` tokens in `:root` and `.dark`, the key list in Q13 order, and the hue-order constant in Q14 order. It checks every rule after rounding (Q16). Name the 12 new keys as Q15 sets out and add them to the English editor catalog. The existing Quote Color Select keeps working with the 32 keys. Ticket 02 replaces it.

- [ ] The solver script rewrites the tokens, the key list and the hue order. It prints the minimum pair, text, quote-color and auto distances, and exits nonzero when a rule can't be met.
- [ ] Rerunning the solver on its own output changes nothing.
- [ ] The palette test: 32 tokens per mode, every pair ≥ 0.045 ΔE, every swatch ≥ 0.045 from each theme's foreground, every auto swatch ≥ 0.045 from each theme's `--dialogue`, and the hue order holds every key once. Each distance check has a self-test that a too-close pair fails.
- [ ] The pinned-swatch test reads its token index from the key list, and all 20 shipped keys still resolve.
- [ ] Each new name is one word whose lowercase is its key. The `tablePages` name test passes unchanged. The `missing` step lists the new names for each open language.
- [ ] Type snapshots and other tests that list the keys are updated, with no assertion weakened.
- [ ] The changelog fragment tells players that automatic quote colors change in existing worlds and that 12 new colors can be pinned.

For you: play a turn with Character Mentions on in a world with a large cast, and look at the new automatic colors in light and dark mode.
