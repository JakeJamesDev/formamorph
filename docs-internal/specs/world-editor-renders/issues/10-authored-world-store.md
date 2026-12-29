# 10: Authored World Store

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The store must keep today's order between a write, its commit and the recorder; a mistake can damage undo or pair a save with the wrong world.

**What to build:** Each world list and the overview live in the **Authored World Store**, and the provider keeps load, save, the recorder and the dirty check (spec, D5, D6). Editor files get per-value hooks. The Effects tab moves first to prove them. The game reads the world as today.

- [ ] Tests for two risky spots pass before the code moves: the caret stays in the middle of a field's text while the author types, and one undo restores several lists at once.
- [ ] Each world list and the overview are one slice each. A write applies at once, and one edit is still one commit. No copy is published after a commit (D5).
- [ ] The dictionaries' state hook takes its state from outside; the library Dictionary Editor keeps its own.
- [ ] The whole-world hook keeps its shape and its values for the game.
- [ ] Load, save, rollback, the dirty check and undo keep their code order. The recorder still compares committed values (D6).
- [ ] An editor action that runs in the same event as a world write reads the new list. Calls that pair the lists with the world's id, load or saved copy still read the last commit (D4).
- [ ] A save during a load never pairs one world's lists with the other's id, load or saved copy.
- [ ] A library editor still hides the world from everything under it, for the per-value hooks too.
- [ ] The Effects list and detail read only per-value hooks and the actions context. A row shows that an edit to another list does not redraw them.
- [ ] The glossary gains Authored World Store. The ADR from ticket 02 records the store and the rejected copy.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.

For you: Edit a world over a running game, save, undo a few steps and reload. Everything should match what you did.
