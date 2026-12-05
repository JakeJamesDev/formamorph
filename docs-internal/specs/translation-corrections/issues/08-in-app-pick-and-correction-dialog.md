# 08: In-App Pick And Correction Dialog

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has `For you:` lines, and it adds a listener and a lookup that every screen pays for, where a cost or a wrong match does not show in the gates.

## What to build

A player right-clicks a text in the app and corrects it there (Q12, P1, P2).

- **The pick:** a right-click on catalog text opens a menu with one action item for the correction. On mobile a long-press does the same. The picked text gets an outline while the menu is open.
- **Finding the key:** the pick works from the text on screen back to the namespace and key. Catalog text reaches the screen through JSX, props, handlers and shared helpers, so the pick cannot depend on a wrapper at each call site. It must match a sentence that holds values. Choose the mechanism, measure its cost, and record both in the Landed section.
- **Several namespaces, some loaded late:** the Catalog Move effort keeps `game` as the namespace that loads at start and adds `play`, `editor`, `settings` and `help`, which load in the background after the first screen. The lookup covers every loaded namespace and never assumes that one namespace holds all app text. A namespace that loads after the first lookup is covered from then on.
- **One text, several keys:** when the picked text fits more than one key, the dialog lists the candidates by their screen group and the person chooses.
- **No match, no item:** text that fits no key gets no correction item. This covers text that is still inline and content that a person wrote.
- **Existing menus stay:** on a surface that owns a context menu, the item is a row in that menu, placed by the context menu rule in the Design System. Text fields keep their own right-click.
- **The correction dialog** in the vote-first layout that the prototype settled (P2): the English and the text shown now with the fixed terms on one side; other people's corrections with a vote button each on the other, then the person's own text as the last choice, off until they choose it. The own-text field keeps its place and size in both states.
- **The three gates** of ticket 06 show inside this dialog.
- Build and prove it on the Load Game dialog and its save list, the one area whose text is in the catalog.
- The dialog gets a dev route entry.
- The developer guide for translations gains a section: how the pick finds a key, and what a screen must do to be pickable.

Use the correction service, the vote button and the corrections list from ticket 06.

The prototype is the visual reference for layout only: branch `prototype/translation-corrections`. It made up its keys and replaced every context menu; do not copy either.

## Acceptance criteria

- [ ] A right-click on a Load Game dialog label opens the item, and the dialog shows that label's English and key group.
- [ ] A sentence with a value (a delete confirm with a save name) resolves to its key.
- [ ] A text from a namespace that loaded after the app started resolves to its key. A test loads a second namespace late and picks a text from it.
- [ ] The two keys that both read `Delete save` appear as two candidates, and the send goes to the chosen one.
- [ ] A right-click on inline text that is not in the catalog shows no correction item, and the surface's own menu or the browser's menu works as before.
- [ ] A save whose name equals a catalog sentence: the dialog shows the English and the key group before any send.
- [ ] On a surface with its own context menu, that menu still opens with all its rows, plus the correction row where the text fits a key.
- [ ] A text field's right-click is unchanged.
- [ ] A long-press with a touch pointer opens the same item. A scroll that starts on text does not.
- [ ] Choosing "my own text" turns the field on with no move or resize of the vote rows. Measure the rows in both states.
- [ ] The Landed section gives the measured cost of the mechanism on a render of the Main Menu and of a game turn, with the method.
- [ ] With nobody using the pick, a profile of a game turn shows no added work above the measurement's noise.
- [ ] Every new string is in the catalog, and the new files are on the hardcoded-string check's list.
- [ ] Frames of the menu and of the dialog (no corrections, several corrections, agreement step) in both themes at 1280 and 390 wide: `.scratch/frames/pick-<state>-<theme>-<width>.png`.

For you: right-click three texts in the Load Game dialog and send one correction. Judge whether the menu item is easy to find and not in your way.
For you: on a real mobile device, long-press a text in the Load Game dialog. The session cannot test a real touch screen.
