# 16: Library Editors

Status: ready-for-human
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

- [x] With a library entity or dictionary open, the live draft's page is in the body and the sources. `helpSession.library.test.ts` "pins the page of …" (entity on its Entity and Stats tabs, book on Overview).
- [x] An open book entry, and an entity's own stat or trait, is the focus. Same `it.each`: own stat, own trait, open entry; `libraryEditors.helpWorld.test.tsx` checks the focus from the mounted modals.
- [x] Opened over the World Editor, the library item is read. After it closes, the World Editor is read. `libraryEditors.helpWorld.test.tsx`: the draft focus sits above the World Editor panel's focus, and close gives both back.
- [x] Create is refused, and the app never offers to add an entity. `helpSession.library.test.ts` "refuses Create" and "never offers to add an entity"; the registration has no `addEntity`.
- [x] The trace export refuses a Supporter Copy, also while its marker loads. `libraryEditors.helpWorld.test.tsx` "refuses a trace export while a stored entity's marker loads"; `supporterCopy.test.ts` entry rule.
- [x] The one-item line replaces the World Editor line, with built-in rules and with edited rules. `helpSession.library.test.ts` "sends the one-item line …" and "ends edited rules with the app's line".
- [x] Read the World off sends none of it. `helpSession.library.test.ts` "sends none of the item with Read the World off".
- [x] The probe numbers for the library cases are in the ticket. See below.
- [x] The guide's Formaquestion pages and the GLOSSARY cover the library editors. `docs/Formaquestion.md`, `docs/Formaquestion-Settings.md`, GLOSSARY Formaquestion and World Index.
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask. `docs-internal/changelog.d/formaquestion-editor-gaps-16.md`.

## Probe

`npm run probe:world-open -- --only library --runs 5`, default cloud model (`api.lyonade.net`), 2026-12-15, run `testing/baseline/runs/world-question-open/2026-12-15T01-35-55-726Z`. Control = the saved requests the app sent before this effort, when a library editor sent no item.

| Case | Shipped | Control |
|---|---|---|
| library-father | 5/5 | 0/5 |
| library-vice | 5/5 | 0/5 |
| library-entry | 3/5 | 0/5 |
| **Library group** | **13/15 (87%)** | **0/15** |

The group clears the 80% bar; failed requests 0 and 0. Both library-entry misses had the pinned entry and the one-item line in the request: the model named where the Watch pulled back to instead of what it left. That is a reading error, not a missing page.

## Landed

- Mutation-tested every guard: the library/World Editor read switch, the line swap (default and edited), `inEditor` from `addEntity`, the ledger and tab maps, the one-item kind filter, the "not in this library item" wording, carried placeholders, the open gate, the marker while loading, the entry trace reason, the source links after close, and the load-time clear in both modals.
- Review fold-ins: an answer asked in a library editor keeps plain-name sources after the editor closes (the exchange records `library`), so a click never opens a same-id World Editor item. Both modals clear their item while the next one loads, so the help never reads the last book or entity.
- The entry Supporter Copy rule changed by the spec session's ruling: an entry marker now blocks `exportAiContext` too. GameViewer's own `playBlock(..., 'exportAiContext')` call passes only world markers, so it is unchanged.

**Not verified**

- No Browser-pane check. Nothing on screen changes except that library sources show as plain names; the tests above cover it.

**For you**

- Follow-up: a library entity page still prints world-only blocks ("Starting Items: none", "On Map: Always"), since the same builders run. The spec does not ask to drop them.
