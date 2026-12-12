# 09: Modifiers And The Effect Page

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because a clear-scope feature with a new page, checked by exact text and request tests.

## What to build

An author asks what a trait or an item's effect changes, what an effect does, and what gives it.

- **Modifier rows:** trait pages show trait, effect and body rows, not only stat rows. Item pages show how long an Effect row lasts.
- **Effect page (new):** description, duration, stacking, rows, tags, scripts, hidden, whether the narrator hears of it, and "used by".
- **Open effect:** the effect panel reports its focus, and an effect source opens the effect.
- **Shared parts:** this ticket owns the modifier lines that tickets 10 and 13 reuse, and the "used by" lines that tickets 11 and 12 reuse.

Spec: Q7; New pages; stories 3, 16, 18, 19, 29.

## Acceptance criteria

- [ ] Each modifier row kind has words on the page, and a new kind fails typecheck, proved once
- [ ] The effect page shows every fact above, and lists each item and trait that gives the effect, with a count when cut
- [ ] With an effect open, a question that does not name it has its page in the body and the sources
- [ ] An effect source opens that effect
- [ ] The GLOSSARY's World Index lists the effect page
- [ ] The temporary skips for ticket 09 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
