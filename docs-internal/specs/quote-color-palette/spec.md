# Spec: Quote Color Palette

Status: done
Status note: 2026-12-16 · tickets 01–02 · last landing be23e3caf · Review: spec text corrected. 3 gaps deferred to the backlog. · Gates green on 2026-12-16.

## Problem Statement

An author can pin a quote color on an entity, but only from 20 swatches in a long dropdown. Several of the 20 sit close together: the auto palette's closest pair is only 0.039 apart (OKLab ΔE), so two cast members in one scene can read as one speaker. Choosing colors by eye cannot prove that a color reads well and stays distinct on 8 themes in two modes.

## Solution

The palette grows to 32 swatches. A solver chooses every tone from measurable rules, and a test enforces those rules. The auto palette grows from 8 to 21 swatches, ordered so the first ones are the most distinct. The author picks from a grid of dots in a popover, and a sample quote shows the color as text.

## Rulings

| # | Ruling |
|---|---|
| Q1 | A swatch passes 4.5:1 contrast on every theme's background and card in each mode, and every pair of swatches is at least **0.045** apart in OKLab ΔE in each mode. Shipped tones may move to meet the floor. Worlds store only the key, so a moved tone breaks nothing. |
| Q2 | The palette holds **32** swatches. |
| Q3 | The solver picks the auto palette by distinctness (amended by Q18). Unpinned entities in existing worlds change color. This is accepted. |
| Q4 | Every swatch is at least the floor away from each theme's narration text color in each mode. |
| Q5 | The solver may place a tone up to ±0.02 OKLab L outside the shipped palette's lightness band per mode. Every swatch but Slate has OKLCH chroma at least that of the shipped palette's lowest-chroma swatch other than Slate, in each mode. Slate is the neutral and is exempt. The solve in the grill fit all 32, with a closest pair of 0.054, the first 8 auto swatches at 0.094, and all 21 at 0.055. |
| Q6 | The grid sorts all 32 dots by hue into 4 rows of 8. The auto palette is not marked. |
| Q7 | Each auto swatch is at least the floor away from every theme's quote color (`--dialogue`) in each mode. |
| Q8 | The sample quote follows hover, keyboard focus, and the current pick. Arrow keys move through the grid by row and column. A pick closes the popover, and the trigger then shows the picked name in its color, which is the sample on touch. |
| Q9 | The agent names the 12 new swatches from their computed tones. The user does not review the names. copy-sweep checks them. |
| Q10 | The tests use two existing seams: the palette test and the entity Quote Color field test. |
| Q11 | The solver is a repo script, outside the app bundle. It rewrites the swatch tokens, the key list, and the grid order. |
| Q12 | Amends Character Mentions Q56: the palette is 32 swatches, chosen by the solver rules above, not "about 16–24". The dot grid popover (prototype variant B) is an approved Design System pattern. |
| Q13 | Key order: the auto palette in the solver's pick order (Q18), then the other shipped keys in their current order, then the new keys in solve order. A swatch's token stays `--speaker-N` for its place in that list. A rerun keeps every key's place unless the auto pick changes. |
| Q14 | Grid order: HSL hue of each swatch's `:root` token, ascending. The solver writes it as a constant next to the key list, so the grid needs no CSS read. |
| Q15 | A new swatch's name is one English word, and its key is that word in lowercase. The Formaquestion world tables keep showing the key with a capital. |
| Q16 | The solver rounds each tone to the whole-number HSL it writes, then checks every rule against the rounded values. |
| Q17 | The work is two tickets: the solved palette, then the dot grid field. |
| Q18 | Amends Q3 and Q13 (the user's call after seeing the close calls rendered, 2026-12-16). The auto palette is every swatch that clears Q7, 21 in the grill's solve, in farthest-first order, so any prefix is as distinct as it can be. The auto wraps after the last of them. Swatches that don't clear Q7 are pin-only. The solver writes the auto size. |

## User Stories

1. As an author, I want more quote colors to choose from, so that a large cast can each have its own color.
2. As an author, I want every color I can pick to read well on every theme, so that I never ship an unreadable quote.
3. As an author, I want any two colors to look clearly different, so that two speakers never look like one.
4. As an author, I want to see the colors as dots in one grid, so that I can compare them at a glance.
5. As an author, I want similar colors next to each other, so that I can choose between close options.
6. As an author, I want a sample quote in the color I point at, so that I judge it as text, not as a fill.
7. As an author on a touch screen, I want the field to show the color I tapped as text, so that I can judge it without hover.
8. As an author using a keyboard, I want arrow keys to move through the grid, so that I can pick without a mouse.
9. As an author, I want Auto at the top of the grid, so that I can clear a pinned color in one click.
10. As an author, I want my pinned colors to keep their names, so that the worlds I already made still show the color I chose.
11. As a player, I want the cast's automatic colors to differ clearly, so that I can follow who is speaking.
12. As a player, I want no cast member on Auto to share the theme's quote color, so that my lines stay apart from theirs when I keep the default.
13. As a player, I want quotes to look different from the narration text, so that dialogue stands out.
14. As a screen-reader user, I want each dot to have a color name, so that I know what I pick.
15. As a developer, I want a script that re-solves the palette, so that a theme change that breaks a rule has a one-command fix.
16. As a developer, I want a test that fails when any rule breaks, so that a theme or token edit can't quietly make two colors alike.

## Implementation Decisions

- **Speaker palette module.** `QUOTE_SWATCHES` holds 32 keys in the Q13 order. The first `SPEAKER_PALETTE_SIZE` (21 in the grill's solve) are the auto palette. A new hue-order constant lists the 32 keys in the Q14 order. The solver writes both.
- **Solver script.** A Node script reads `index.css`, solves, and rewrites the `--speaker-N` blocks in `:root` and `.dark`, the key list, the auto size, and the hue order. Its rules are Q1, Q4, Q5, Q7 and Q16. Its method comes from the prototype:
  - Candidate tones: hue in steps of 2°, a set of saturations, and the lightness values that pass contrast in each mode, within the Q5 band. Every candidate already passes Q4.
  - Shipped keys: each keeps a tone within 0.04 OKLab of its current tone in each mode. Coordinate ascent raises the minimum pair distance and moves tones as little as it can.
  - New swatches: a greedy farthest-point pick from the candidates until 32.
  - Auto palette: every swatch that clears Q7, in farthest-point order from the most distant pair.
  - It prints the minimum pair distance, the text distance, the quote-color distance, the minimum of the first 8 auto swatches, and the minimum of the whole auto palette. It exits nonzero when a rule can't be met.
- **Names.** The 12 new names follow Q15. They go in the English editor catalog. The other locales come from the release translation step (`missing`, then `draft`).
- **Quote Color field.** The Select becomes the dot grid popover from prototype variant B, a new shared component. Its trigger shows the dot and the name in that color. The popover holds Auto, then 4 rows of 8 dots in the hue order, then the sample quote line. The sample text follows the Writing Guide. One grid control with roving focus: the grid has the `grid` role, each dot is a `gridcell` button with the swatch name, and Auto is a button.
- **Import.** `isQuoteSwatch` accepts the new keys. **Export shape:** the change is additive (new key values). An older build reads a new key as Auto when it loads a world. When it imports a character card, it drops the unknown key, so a re-export from that build loses it.
- **Design System.** The dot grid goes into the showcase as an approved pattern. The Speaker Quote Colors entry in the Design System doc changes from 8 tokens to 32 pinnable swatches with a 21-swatch auto palette, and the doc gains the dot-grid pattern.

## Testing Decisions

- A good test checks what an author or player sees: tokens as rendered colors and the field's behavior. It does not check solver internals.
- **The palette test** (prior art: its contrast checks) adds:
  - every pair of swatches is at least 0.045 apart in each mode;
  - every swatch is at least 0.045 from each theme's foreground;
  - every auto swatch is at least 0.045 from each theme's `--dialogue`, and every swatch that clears it is in the auto palette;
  - the first 21 cast members on Auto get 21 different colors, and the 22nd wraps to the first;
  - 32 tokens per mode, and the hue order holds all 32 keys once.
  - Each new check gets a self-test that a too-close pair fails, as "the contrast check itself" has today.
  - The pinned-swatch case reads the key's token index from the key list. It does not hardcode an index.
- **The entity Quote Color field test** (prior art: its current cases) keeps "shows Auto", "shows the pinned swatch by name" and the Advanced-only case, with the new roles. It adds:
  - picking a dot stores the key;
  - Auto clears it;
  - arrow keys move focus by row and column;
  - the sample takes the color of the hovered dot, then of the focused dot;
  - each dot carries its name.
- The Formaquestion name test (`tablePages`) stays unchanged and passes under Q15.
- The solver script has no unit test. The palette test guards its output.

## Out of Scope

- The player's own Quote Color in Settings (a free color pick), and the persona's pinned swatch, which can still match a cast color.
- Gender-based colors (the `gendered-quote-colors` stub).
- A free hex color per entity (Q56 still rules it out).
- Changing how auto slots are given out (cast order, then wrap).

## Further Notes

- The prototype is on branch `prototype/quote-swatch-grid` (commit `5c26235ad`). Launch it with the `prototype-quote-swatch-grid` launch entry on port 5362. Its 8 extra swatches were hand-picked and fail Q1, so it shows only the layout.
- Measured in the grill: the shipped 20 bottom out at 0.031 (Red vs Coral), and the shipped auto 8 at 0.039.
- The solver keeps the Q5 band as constants measured from the 3.9 palette, so a rerun does not drift with its own output. With Auto hovered, focused or picked, the sample line shows the word Auto, as in prototype B.
