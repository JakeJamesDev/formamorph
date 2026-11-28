# 01: One Lorebook Path

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Opus at high: a prefactor that moves two import paths onto one entry point and one store step inside the main-menu import handler, with no behavior lost on either side.

## What to build

A card's embedded lorebook imports through the same path as a bare lorebook file (Q20). One lorebook entry point does detection and conversion. It takes two optional inputs: the character's name for `{{char}}`, and a fallback book name. The dictionary import parser and the card reader both call it, and neither converts on its own. The main-menu character import stores the card's book through the same store step as the dictionary import. A book that fails to store is named in the toast as a skipped item, and the entity still lands (Q21). A card's book takes the card's creator as its library author (Q22). The entry point's result leaves room for the import report that ticket 02 adds.

Spec: Q20, Q21, Q22; stories 38–40.

## Acceptance criteria

- [ ] One table of lorebook fixtures runs through the dictionary import parser and through a card, and both give the same book; the only difference is `{{char}}` written as the card's name
- [ ] The parity test fails when the card reader calls the converter directly again
- [ ] A card whose book fails to store: the entity is stored, and the toast names the book as skipped with the storage cause
- [ ] A card's book in the library shows the card's creator as author
- [ ] Bare dictionary import behavior is unchanged: native files, World Info exports, card-shaped JSON, the single-file review, and listing refresh
- [ ] Changelog fragment written
