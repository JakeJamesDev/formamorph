# 08: In-App Pick And Correction Dialog

Status: ready-for-human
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

- [x] A right-click on a Load Game dialog label opens the item, and the dialog shows that label's English and key group. Verified: `CorrectionPickHost.test.tsx` › offers Correct Text on a label; live in the preview on the real dialog.
- [x] A sentence with a value (a delete confirm with a save name) resolves to its key. Verified: › resolves a sentence that holds a save name.
- [x] A text from a namespace that loaded after the app started resolves to its key. A test loads a second namespace late and picks a text from it. Verified: › resolves a text from a namespace that loaded after the first pick; `catalogIndex.test.ts` › covers a namespace that loads after the first lookup.
- [x] The two keys that both read `Delete save` appear as two candidates, and the send goes to the chosen one. Verified: › lists the two keys that read Delete save (POST body names `loadGame.deleteSaveTitle`).
- [x] A right-click on inline text that is not in the catalog shows no correction item, and the surface's own menu or the browser's menu works as before. Verified: › leaves text no key holds (event not prevented) and › keeps every row and adds nothing.
- [x] A save whose name equals a catalog sentence: the dialog shows the English and the key group before any send. Verified: › shows the English and the group before any send (no POST).
- [x] On a surface with its own context menu, that menu still opens with all its rows, plus the correction row where the text fits a key. Verified: › keeps every row and adds Correct Text above the item’s own actions (one menu).
- [x] A text field's right-click is unchanged. Verified: › leaves … text fields to the browser’s own menu (textarea and contenteditable).
- [x] A long-press with a touch pointer opens the same item. A scroll that starts on text does not. Verified: jsdom › opens the same row after a hold, and not when the finger scrolls; real Chromium touch via CDP: hold opens, a 48 px move opens nothing.
- [x] Choosing "my own text" turns the field on with no move or resize of the vote rows. Measure the rows in both states. Verified: Playwright, 10 boxes (3 vote rows, their buttons, checkbox, field, note, Send) identical before, after and back, at 1280 and 390.
- [x] The Landed section gives the measured cost of the mechanism on a render of the Main Menu and of a game turn, with the method. Verified: see Landed › Cost.
- [x] With nobody using the pick, a profile of a game turn shows no added work above the measurement's noise. Verified: CPU profile of 3 game turns, 0 samples in pick code.
- [x] Every new string is in the catalog, and the new files are on the hardcoded-string check's list. Verified: hardcoded-string check green; `CorrectionPickHost.tsx` added to the list, the rest sit in `src/components/corrections/**`.
- [x] Frames of the menu and of the dialog (no corrections, several corrections, agreement step) in both themes at 1280 and 390 wide: `.scratch/frames/pick-<state>-<theme>-<width>.png`. Verified: 20 frames, one more state (`several`) than asked.

For you: right-click three texts in the Load Game dialog and send one correction. Judge whether the menu item is easy to find and not in your way.
For you: on a real mobile device, long-press a text in the Load Game dialog. The session cannot test a real touch screen.

## Landed

- **Mechanism:** a reverse index from the words on screen to their keys. One capture `contextmenu` listener and one `pointerdown` listener sit on the document; a render runs no pick code. A right-click or a 500 ms touch hold reads the text under the pointer, then each parent up to six, and stops at a parent that holds two texts side by side. The index ([`catalogIndex.ts`](../../../../src/lib/correctionPick/catalogIndex.ts)) holds every loaded UI namespace of the language on screen, English where it lacks a key: plain sentences in a map, sentences with values as anchored patterns (a `count` or `number` value matches digits only), plural forms under their base key. It is built on the first pick and marked stale on i18next's `added` and `languageChanged` events.
- **Cost** (Playwright on the dev server, Chromium, this PC):
  - Index, `performance.now()` medians in the page: today's 308 sentences build in 0.4 ms, a lookup takes 0.002 ms. A synthetic 6,308 sentences (a fifth with values, about the size after the whole move) build in 7.6 ms, a lookup takes 0.08 ms. Both run on a pick only.
  - Main Menu render: CDP CPU profile (100 µs sampling) over a reload to the settled menu, 4,082 ms sampled: 0.55 ms self time in `CorrectionPickHost` (its one mount), 0 ms in `src/lib/correctionPick/`.
  - Game turn: CDP CPU profile of 3 scripted turns on the White Room with a stubbed model (6,767, 1,868 and 1,951 ms sampled): 0 samples in any pick file. No added work above the noise.
- **Rulings from the spec session (2026-12-05):** the row is its own section above the item's own actions, Delete stays last (user ruling; one sentence in the Design System rule); candidates show the group as heading and the full id below, nothing loads before the choice; an optional note, off with the own text; the language on screen with English for missing keys; after a send the dialog stays open.
- **Decided in the build:** selected text keeps the browser's own menu, so Copy stays where people expect it ([`BubbleMenu.tsx`](../../../../src/components/game/BubbleMenu.tsx) does the same). A touch hold over a surface whose menu is off opens the pick's own row, as a right-click does.
- **Found in the build:** `{{count}} save` matched "Delete save", and the save row's `{{date}} · Game time …` matched its whole row with the save name inside the value. Both are fixed and tested. On the rebase, Catalog Move ticket 07 added `game:menuModal.loadGame` ("Load Game") and `deleteTool` ("Delete “{{name}}”? This can't be undone."), so the Load Game title and the delete confirm now open the choice first, as the spec asks; the tests choose the meant key.
- **Shared with ticket 06:** [`StringDetail.tsx`](../../../../src/components/corrections/StringDetail.tsx) now uses the extracted [`useStringCorrection.ts`](../../../../src/components/corrections/useStringCorrection.ts) and [`CorrectionOutcome.tsx`](../../../../src/components/corrections/CorrectionOutcome.tsx); the site's module ceiling in `site/bundleBoundary.test.ts` rose from 46 to 48 for them.
- **New files:** `src/lib/correctionPick/catalogIndex.ts`, `src/lib/correctionPick/pick.ts`, `src/components/corrections/CorrectionMenuSection.tsx`, `CorrectionPickDialog.tsx`, `CorrectionOutcome.tsx`, `useStringCorrection.ts`, `src/components/menu/CorrectionPickHost.tsx`. On the old hardcoded-string check: the corrections folder glob covers the `.tsx` files, and `CorrectionPickHost.tsx` is a new line. Ticket 09 moves them to the literal guard.
- **Menus that carry the row:** Formaquestion, the turn's bubble menu, library tiles (both branches), the preset header, the Locations canvas (above its first action set) and the Weather Mask button. None holds catalog text yet.
- **Tests:** 8 in `catalogIndex.test.ts`, 13 in `CorrectionPickHost.test.tsx`; ticket 06's `StringsList` and `MyCorrections` tests still green over the shared hook. Coverage: `catalogIndex.ts` 100% of lines, `pick.ts` 96%, `useStringCorrection.ts` 98%, `CorrectionPickDialog.tsx` 85% (untested: the plural fields, a failed load's Try Again), `CorrectionPickHost.tsx` 76% (the DEV route). Mutations: 15 bugs put back one at a time (count value, two-text walk, textarea, contenteditable, surface override, scroll, no hold, disabled surface, selection, late namespace, non-UI files, screen language, first candidate, field never off, outline); each turned its named test red, and each file was restored byte for byte.
- **Docs:** `src/i18n/README.md` › "The text pick"; `docs/Feedback.md` › "Correct Formamorph's Text" gains one paragraph; `docs/Design-System.md` › Grouped Context Actions gains the row's place.
- **Named, not fixed:**
  - `idOf` in `catalogIndex.ts` repeats `stringId` in `CorrectionEntryText.tsx`. The site boundary would take a module for sharing it.
  - The dev route's tab names are matched by hand in the host and in `devCorrectionsStub.ts`.
  - A canvas menu with no untitled section would carry no row. Today's canvas always has its Undo set.

**Not verified**

- A real touch screen. Chromium's CDP touch events stand in.

**For you**

- For you: right-click three texts in the Load Game dialog and send one correction. Judge whether the menu item is easy to find and not in your way.
- For you: on a real mobile device, long-press a text in the Load Game dialog. The session cannot test a real touch screen.
- For you: select some text in Load Game and right-click it. The browser's own menu opens, with Copy, and no Correct Text. Judge whether that is right.
- Frames: `.scratch/translation-corrections-08/frames/pick-<state>-<theme>-<width>.png` for `menu`, `none`, `corrections`, `several`, `agreement`, in `light` and `dark`, at `1280` and `390`.
