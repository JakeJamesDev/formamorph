# 09: Modifiers And The Effect Page

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. The spec settles the effect page's facts, and typecheck, exact-text and request tests check them.

## What to build

An author asks what a trait or an item's effect changes, what an effect does, and what gives it.

- **Modifier rows:** trait pages show trait, effect and body rows, not only stat rows. Item pages show how long an Effect row lasts.
- **Effect page (new):** description, duration, stacking, rows, tags, scripts, hidden, whether the narrator hears of it, and "used by".
- **Open effect:** the effect panel reports its focus, and an effect source opens the effect.
- **Shared parts:** this ticket owns the modifier lines that tickets 10 and 13 reuse, and the "used by" lines that tickets 11 and 12 reuse.

Spec: Q7; New pages; stories 3, 16, 18, 19, 29.

## Acceptance criteria

- [x] Each modifier row kind has words on the page, and a new kind fails typecheck, proved once. A kind added to `ModifierRow`, `TraitRow` and `EffectRow` failed typecheck at its table, then was undone
- [x] The effect page shows every fact above, and lists each item and trait that gives the effect, with a count when cut. `the Effect page` and `the effect table` in `tablePages.test.ts`
- [x] With an effect open, a question that does not name it has its page in the body and the sources. The `effect` case in `helpSession.openItem.test.ts`
- [x] An effect source opens that effect. The `effect` case in `WorldEditor.worldSourceOpen.test.tsx`
- [x] The GLOSSARY's World Index lists the effect page
- [x] The temporary skips for ticket 09 are gone. `GapTicket` no longer holds `'09'`
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask

## Landed

**For the next tickets**

- Row words are in `worldKinds/modifierText.ts`: `traitWord`, `effectWord`, `powerWord`, `bodyWord`, `durationWord`, `spanWord` and `actsOnce`.
- The "used by" block is `usedByText(lines, none)` in `worldKinds/usedBy.ts`. It cuts at 30 lines. Add it as an `also` entry on the first tab, as `effectFields.ts` does.
- `page.statName` now also finds an entity's own stat.

**Reading of the rulings**

- A "used by" line shows a row's own duration only. The Effect's own duration is already at the top of its page.
- A Blueprint trait that an entity reads through a link is one line, as the trait. A link gets its own line only when it overrides the rows.

**Not verified**

- No live AI answered from the new page. The tests read the page text and the request body only.

**For you**

- In the World Editor, open an Effect. Ask Formaquestion "What does this do, and what gives it?". Judge whether the answer names the right items and traits.
