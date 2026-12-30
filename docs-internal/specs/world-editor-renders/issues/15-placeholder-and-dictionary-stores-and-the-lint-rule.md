# 15: Placeholder and Dictionary Stores, and the Lint Rule

Status: ready-for-agent
Blocked by: 12, 13, 14
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D9 settles the split, and the repo's own lint rules are the example for the last step.

**What to build:** A placeholder field redraws only when its vocabulary changes. The placeholder and dictionary stores split into stable calls and per-value reads (spec, D9). A lint rule then refuses the whole-world hook in editor files (D8).

- [ ] A field reads the vocabulary it shows; the placeholder tree and the dictionary tree read the lists.
- [ ] `PlaceholderField` holds no whole-world read. Tickets 12 to 14 leave it for this ticket.
- [ ] No row still names a part only because another ticket's file read the whole world. Tickets 12 to 14 list such rows in their Landed sections.
- [ ] The Location write row in `itemsLocations.rows.ts` holds the detail still. Ticket 13 left it open because `PlaceholderField` read the whole world.
- [ ] A write to items or bodies does not redraw an open Pins tab on a location. `useTraitStore` subscribes to both; the tab gets a read of the pin values only. A row shows it.
- [ ] The Effect's Tags field and `useStatEditorWorld` read only the values they show. A write to items, dictionaries or entity groups does not redraw the inner fields of the Effects detail. A row shows it.
- [ ] The library editors provide their own stores through the same interface, and their tests pass unchanged.
- [ ] Row in both layouts: typing an entity's name while a placeholder field shows does not redraw that field, unless its vocabulary changes.
- [ ] The lint rule refuses both forms of the whole-world hook in editor files, with no exception and no disable comment. Game files still pass.
- [ ] The lint rule also refuses `useLiveWorldData` in every editor file except the three that D8 allows. The rule's configuration names those files.
- [ ] Every row of the spec's redraw table has a test in both layouts.
- [ ] The glossary's Placeholder Store entry names the read side too.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.
- [ ] The Landed section gives the time of all World Editor test files on server-pc beside the spec's 585 s.

For you: Type in a panel full of placeholder fields in a large world. The letters should keep up with you.
