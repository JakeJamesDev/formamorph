# 02: Phone Check and Our Copy of LEAF

Status: ready-for-agent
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

- [ ] On the PC, the page gives LEAF a top 12 of about 95.8% and MiniLM about 87.5%, the numbers in the note.
- [ ] The page reports a missed limit as a fail, and a model that does not load as a fail with its error.
- [ ] The phone's numbers for both models are in this ticket and in the note, with the phone model and the browser version.
- [ ] After a pass: the pinned copy loads from Hugging Face, and its files match the tested ones by hash.
- [ ] The test fixture is tracked and holds no personal data.

For you: open the test page on your Android phone, on the same Wi-Fi, and send the result.
For you: approve the upload to Hugging Face.
