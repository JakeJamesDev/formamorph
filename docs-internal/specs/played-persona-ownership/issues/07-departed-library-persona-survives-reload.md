# 07: A Departed Library Persona Survives Reload

Status: ready-for-agent
Blocked by: 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save-shape change and the load's orphan check; blocked by 05 and 06, which change the same save state and its shape snapshot.

## What to build

After you switch away from a library persona, then save and reload, that persona keeps its items, stats and trait picks. Switching back gives them all back (Q9, story 5). Today the load's orphan check keeps only world entities, discovered entities and the current library persona, so a departed one's items, stats and picks drop on reload.

- The save records each library persona the playthrough has played. The load's orphan check keeps those owners' items, stats and picks, and still drops what belongs to deleted world entities.
- A departed library persona stays out of play: its items apply no effects and its stats don't regen until it is played again.
- A shipped save without the record reads as having only the current library persona.
- **Save-shape change** (additive): name it in the landing notes.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [ ] Switch from library persona L to another persona, save, reload, switch back to L: L's items, stats and picks are as they were.
- [ ] While L is departed, its items apply no effects and its stats don't change.
- [ ] A deleted world entity's items, stats and picks still drop on load, with the orphan log line.
- [ ] A save without the record loads as before.
- [ ] Each new test fails with the fix reverted.
