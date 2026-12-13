# 02: Phone Check and Our Copy of LEAF

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has `For you:` lines, and its result opens or stops every later ticket.

## What to build

Spec: "Part B: the gate" and the first items of "Part B: the model"; rulings Q4, Q6, Q10, Q11, Q15. No app code changes except the pin file.

**Stage 1, the phone check.** A throwaway test page that runs MiniLM, then LEAF q8, in a worker with the app's settings (WASM, one thread). It shows, for each model: load time, time for one action, time for eight typical memories in one call, and the share of the 264 test actions with the right memory in the top 12. It shows progress while it runs, and a result that the user can copy.

- A page on local Wi-Fi is not a secure context, so browser cache storage is missing there. Serve the model files from the PC.
- The 264 actions, the stories and the desktop page are in the main checkout under `.scratch/embedder-probe/leaf/`, which is not tracked. Commit the frozen stories, actions and labels as a test fixture, so later tickets can use them.
- LEAF passes when all of these are true on the user's phone: it loads without a crash, one action takes 2 seconds or less, eight memories take 10 seconds or less, and at least 95% of the actions have the right memory in the top 12.
- **On a fail, stop.** Upload nothing, write the result in this ticket, and tell the spec session. Every platform then keeps MiniLM (Q11).

**Stage 2, our copy, only after a pass.** Upload the tested q8 files, unchanged, to the project's Hugging Face account, beside the patched Kokoro model. Include the config file, the second weights file, the Apache 2.0 license, and credit to the source. Check which account is signed in first. **Ask the user before the upload,** and name the account, the repository and the files.

Then record the id and the revision in a pin file, in the way of the Kokoro pin, and send both to the spec session, which writes them into the spec.

## Acceptance criteria

- [x] On the PC, the page gives LEAF a top 12 of about 95.8% and MiniLM about 87.5%, the numbers in the note. *(96.2% and 87.1% on the app's runtime: one action of 264 each. The spec session accepted the difference.)*
- [x] The page reports a missed limit as a fail, and a model that does not load as a fail with its error. *(Run with `?actionMs=5`, with `--without MongoDB/mdbr-leaf-mt`, and with a reload during LEAF.)*
- [x] The phone's numbers for both models are in this ticket and in the note, with the phone model and the browser version. *(Results below, and "Phone check" in the note.)*
- [x] After a pass: the pinned copy loads from Hugging Face, and its files match the tested ones by hash. *(All five files. Loaded in Node with an empty cache and in Chromium, cosine 1.0 to the source.)*
- [x] The test fixture is tracked and holds no personal data. *(`testing/baseline/semantic-oblique-cases.json`: generated stories only. A search for addresses, links and phone numbers finds none.)*

For you: open the test page on your Android phone, on the same Wi-Fi, and send the result.
For you: approve the upload to Hugging Face.

## Results

**LEAF passes.** Pixel 8, Chrome 156, 2026-12-13. The user named the phone after the run, so the saved report says "not given".

| On the phone | MiniLM | LEAF | Limit for LEAF |
|---|---|---|---|
| Load | 2,192 ms | 2,046 ms | – |
| First action after load (also the slowest) | 388 ms | 336 ms | 2,000 ms |
| One action (median) | 39 ms | 50 ms | – |
| Eight memories in one call, median / slowest | 436 / 782 ms | 437 / 780 ms | 10,000 ms |
| Right memory in the top 12 | 87.1% | 96.2% | 95% |
| Top 12, memories in calls of eight (information only) | 87.5% | 95.5% | – |

Nothing went over a limit, and all 264 ranks are the same as on the PC, for both models.

Our copy: `JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph`, pinned in `src/lib/embeddingModelPin.json`. The user approved the upload.

## Landed

**Not verified**

- The Android app itself. The check ran in Chrome, and the app runs in a WebView. The finished Android build gets one more phone check before release.
- Other phones. The check ran on one Pixel 8.

**For you**

- Done: open the test page on your Android phone, on the same Wi-Fi, and send the result.
- Done: approve the upload to Hugging Face.
