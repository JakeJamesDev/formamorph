# Tester test pages

A way to test on a player's hardware with no app build: one small HTML file the player opens in a browser. It runs the test, plays or shows the result, and gives back diagnostics to paste or send.

First used 2026-12-03 and 2026-12-04 for garbled Text to Speech audio on an AMD graphics card. Three rounds with one player found the faulty model step and confirmed a fix. A full desktop test build, tried first, cost a 250 MB upload and answered one yes-or-no question.

## When to use it

| Good fit | Bad fit |
|---|---|
| The fault depends on the player's hardware, driver, or browser | The fault depends on app state: a save, a world, settings |
| The suspect code runs in a browser with public files (a model, a runtime from a CDN) | The suspect code needs the desktop shell or the engine |
| We can't reproduce it on our machines | We can reproduce it here |
| The answer is a measurement, not an opinion | The answer needs the player to play |

## What a page must have

- **One file.** No install, no server. The player double-clicks it. A page opened from disk is a secure context, so WebGPU works, and downloads from Hugging Face and jsDelivr pass CORS.
- **Fixed inputs, captured from the real app.** Run the app's own code path once, record the exact inputs, and embed them. The page then tests the same thing on every machine.
- **A control row.** One run that must show the fault on the player's machine. Without it, a clean result proves nothing.
- **A reference to compare against.** For a graphics fault, the same work on the processor.
- **Diagnostics the player can send back.** A text box with a Copy button for short results, a Save button for a file when the data is large.
- **A clear message when the browser can't run it.** For example, no WebGPU.
- **Pinned versions** of every library it loads.
- **No stored downloads.** Fetch large files with `cache: "no-store"` and say so, so the player has nothing to clean up.

## Rules we learned the hard way

1. **Prove the check can fail.** Break one step on purpose and confirm the analysis flags that step and no other. The first page's match percentage called an unusable result 98%, because nobody had tested it on bad audio.
2. **Compare against a healthy machine, not against zero.** A healthy graphics card already differs from the processor at some steps. Record a baseline here and flag only what is far above it.
3. **Don't show a verdict the page can't back.** Show numbers and let the player's ears or eyes decide, unless the verdict is calibrated.
4. **Listen to third-party files before sending them.** A patched model from another author was unusable on every card. We found out from our own ears, after the page was built.
5. **Expect a different browser.** The player used Firefox when the page said Chrome. Firefox refuses buffers over 2 GB where Chrome allows them. Keep memory small and bounded instead of relying on one engine's limits.
6. **One failed part must not stop the rest.** Record the error in the results and continue.
7. **Open the page in a real browser before sending it.** The Claude app's built-in browser has no WebGPU, so a result from it is not a test.
8. **Tell the player what the results contain.** Ours include the browser version and the graphics card name.

## How the Text to Speech case went

| Round | Page | What came back |
|---|---|---|
| 1 | Runs the model on the processor and on the graphics card, compares every step | Stopped on the 2 GB limit in Firefox. It still showed the fault reproduces on the page. |
| 2 | The same, with memory bounded | Output 2,158 of the 2,474 compared is wrong. Its input is correct, and all earlier outputs match a healthy card. |
| 3 | Replaces that one step in the browser and plays the result | The player confirmed clean audio. |

Each round took the player a few minutes.

## Examples

- [layer-test.html](examples/layer-test.html): compares every model step between processor and graphics card, and saves a results file.
- [fix-test.html](examples/fix-test.html): edits the model file in the browser to replace one step, then plays reference, control, and fix.
- [analyze.mjs](examples/analyze.mjs): compares a player's results file with a healthy baseline.

Both pages read and write the ONNX model file with a small protobuf walker, so they need no build step and no library beyond the runtime.
