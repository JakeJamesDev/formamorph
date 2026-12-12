# 16: Library Editors

Status: ready-for-agent
Blocked by: 15
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes a line of prompt text and which world a request reads.

## What to build

A player who edits a library entity or dictionary gets the same help as in the World Editor.

- **Registration:** both editors register a one-item world while they show: the live draft, unsaved edits included, and the placeholders it carries. The newest registration wins, and closing the editor gives the World Editor back.
- **Same pages:** the same builders run. A link or condition that names something outside the draft reads as "not in this library item".
- **Create** stays off, because a library editor cannot take a new entity.
- **Supporter Copy:** the registration passes the item's marker, so the trace export rule holds.
- **Prompt line:** the line that says the block holds one library item replaces the World Editor line, never both. If the player edited the rules, the app's line goes last and says that it decides.
- The code test and Formaquestion Tools read the same one-item world.

Spec: Q10, D3, D4; Library editors; stories 40 to 42.

## Acceptance criteria

- [ ] With a library entity or dictionary open, the live draft's page is in the body and the sources
- [ ] An open book entry, and an entity's own stat or trait, is the focus
- [ ] Opened over the World Editor, the library item is read. After it closes, the World Editor is read
- [ ] Create is refused, and the app never offers to add an entity
- [ ] The trace export refuses a Supporter Copy, also while its marker loads
- [ ] The one-item line replaces the World Editor line, with built-in rules and with edited rules
- [ ] Read the World off sends none of it
- [ ] The probe numbers for the library cases are in the ticket
- [ ] The guide's Formaquestion pages and the GLOSSARY cover the library editors
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
