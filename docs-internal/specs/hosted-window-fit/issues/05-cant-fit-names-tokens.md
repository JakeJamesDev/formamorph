# 05: Can't-Fit Names Tokens and Opens the World Editor

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it has a `For you:` line (the toast copy) and adds a navigation from play into the World Editor; Opus is the default.

## What to build

The can't-fit toast tells the player, at a glance, that this world can't run here on Formamorph AI and by how much, and leads an author to the place in the Test Bench that shows the same number. Spec rulings Q14–Q16.

- **Numbers in the message.** The can't-fit outcome carries the request's estimate and the window. On turn one the toast says the opening turn for this world needs ~N tokens and the Formamorph AI window holds M. On a later turn it names the player's current location instead. The ~N is the same estimate the pre-send check used.
- **Short.** One status sentence and one sentence with the window, nothing else. The ticket 02 lines about the allowance and own AI go. Wording follows the Writing Guide from a facts list; the spec's example lines are the facts, not final copy.
- **Open in World Editor.** A toast button opens this world in the World Editor with the Test Bench on the matching instrument: Opening for turn one, AI Context with the lens on that location later. Where the game has to be left first, it follows the existing leave-game path. Help and the World Editor's own passes show the numbers without this button.
- **Tier button.** "See Tiers on Patreon" stays when a larger tier exists.
- **Dev routes** for both forms (opening turn, a location), with and without the tier button.

## Acceptance criteria

- [x] A can't-fit on turn one shows the opening-turn sentence with the estimate and the window. `aiRequestFailureToast.test.tsx` "names the opening turn"; `cantFitTurn.test.ts`; dev route DOM read.
- [x] A can't-fit on a later turn names the current location with the estimate and the window. `aiRequestFailureToast.test.tsx` "names the player's location"; dev route DOM read.
- [x] The estimate in the toast equals the one the pre-send check compared. The test reads `error.cantFit.estimate` from the real stream and finds it in the toast text.
- [x] Open in World Editor lands on this world's Test Bench: Opening on turn one, AI Context at that location later. `cantFitTurn.test.ts`, `useBenchLens.test.ts` "a requested location"; browser: Opening tab, and AI Context with the lens on Observation Alcove (seed would have chosen The White Room).
- [x] The tier button shows only when a larger tier exists; there is still no Report button. Toast tests; `cantFitLocationNoLink` dev route.
- [x] Help and World Editor passes show the numbers without the World Editor button. Toast test "names a prompt's estimate" (the path Help uses); `AiGenerateButton` passes no turn, checked by reading.
- [x] Each guard bites: show the window minus margin, and the numbers test goes red; open AI Context on turn one, and the navigation test goes red. Window minus margin in `overHostedWindow`: 3 toast tests red. `benchTab: 'aiContext'` on turn one: the opening landing test red. Both restored.
- [x] Frames `.scratch/frames/cant-fit-opening.png` and `.scratch/frames/cant-fit-location.png`, light and dark, at 1280 wide and 390 wide. Each sheet: 1280 light, 1280 dark, 390 light, 390 dark (the location 390 light frame is the no-link form).

For you: read both toasts on the dev routes and check they say at a glance that the world won't run here, and that Open in World Editor lands where the number is.

## Landed

**Not verified:** nothing unticked.

- The dev fixture world (`whiteRoom`) has no world id, so its in-game World Editor never seeds the Bench lens. The AI Context aim was checked with a temporary id on the fixture, then reverted. Stored worlds carry an id.
- On a 390-wide screen the toast's close button overlaps the end of the first text line by about 5 px. That is the shared toast layout, not this ticket's change.
- Ticket 02's changelog entry still says "The message says what to do". That line is now stale; a ticket branch cannot edit it. This ticket's entry lands under a Formamorph AI group.
- Review fold-ins, per spec-session rulings: a place the world does not author reads as "This prompt needs…" with no lens aim; the copy says "context window"; a repeat can't-fit replaces the open toast of its form. Each has a test, and each was shown red with its bug put back.

**For you:**
- For you: read both toasts on the dev routes and check they say at a glance that the world won't run here, and that Open in World Editor lands where the number is.
- Dev routes: `#dev?view=gameViewer&fixture=whiteRoom&modal=cantFitOpening` and `modal=cantFitLocation`, plus their `NoLink` twins. `modal=cantFit` / `cantFitNoLink` show the Help and World Editor form. Frames: `.scratch/hosted-window-fit-05/frames/cant-fit-opening.png`, `.scratch/hosted-window-fit-05/frames/cant-fit-location.png`, and the World Editor landing `cant-fit-location-landing.jpg`.
