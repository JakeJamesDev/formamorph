# 12: Placeholder Page

Status: ready-for-agent
Blocked by: 09, 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It copies ticket 09's effect page, and a gate fails when a kind of Pin source is missing.

## What to build

An author asks why a placeholder always shows one value, and the answer names what pins it.

- **Placeholder page (new):** type, values, weights, what each value pins, owner, Blueprint link, and "used by" with each Pin source: trait, location, World Option, stat descriptor or another placeholder's value.
- **Open placeholder:** the placeholder panels report their focus. A placeholder open inside its owner is the focus, and its page names the owner.
- **Links:** an owned placeholder's source opens its owner on the Placeholders tab. A global one opens on the Placeholders screen.

A page shows the authored values, never a Roll.

Two gaps from ticket 03 close here. Where a parent sets its own weights on a shared placeholder, this page gives those weights. A Copy of a nested placeholder stores no parent, so its owner's page shows its bare name. Show which placeholder it copies.

Spec: Q5, Q7; New pages; Source links; stories 3, 11, 12.

## Acceptance criteria

- [ ] The page shows every fact above, with exact-text tests for each placeholder type
- [ ] Each kind of Pin source is listed, and a new kind fails a gate, proved once
- [ ] With a placeholder open, global or owned, a question that does not name it has its page in the body and the sources
- [ ] Both kinds of source link open the right place
- [ ] The GLOSSARY's World Index lists the placeholder page and no longer says that placeholders read as chips only
- [ ] The temporary skips for ticket 12 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
