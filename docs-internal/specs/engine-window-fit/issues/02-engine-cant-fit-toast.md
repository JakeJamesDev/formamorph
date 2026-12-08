# 02: Engine Can't-Fit Toast

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it has a `For you:` line (the toast copy); Opus is the default.

## What to build

A prompt the built-in engine or a player's own llama-server refuses for its context shows the can't-fit toast with exact numbers, never the raw HTTP 400 dialog. Spec rulings Q1, Q5, Q6, Q10, Q11; Implementation Decisions "Reading the refusal", "Source", "Can't-fit after a refusal", "Copy", "Once per pass", "Dev routes". No retry yet: that is ticket 04.

- **Reading the refusal.** A 400 with `exceed_context_size_error` and numeric `n_prompt_tokens` and `n_ctx` becomes the existing can't-fit error. The estimate is the kept count, and the window is the room. A plain llama-server's room is `n_ctx` and its kept count is `n_prompt_tokens`. A 400 without the counts stays a plain HTTP failure.
- **Source.** The over-window shape gains a source: Formamorph AI, the built-in engine, or another endpoint. Only the hosted source carries the larger-tier flag. The can't-fit check's doc no longer says the request was never sent.
- **Copy.** The first sentence keeps the opening, location and prompt subjects, with exact numbers and no "~" for the engine and endpoint sources. The second sentence: the built-in engine names Context Size and Max Output Tokens and the room (Q10); another endpoint says its context holds the room (Q6); Formamorph AI is unchanged. Wording from a facts list per the Writing Guide; the spec's lines are facts, not final copy.
- **Buttons.** Open in World Editor for a game turn, as today. No tier button and no Report button for the new sources. The Open engine settings button is ticket 03.
- **Details.** The can't-fit's details lines use exact-count labels for the new sources.
- **Once per pass.** A silent pass's can't-fit shows once per request type per session, through the existing claim.
- **Dev routes** for the engine and endpoint forms, beside the existing can't-fit routes.

## Acceptance criteria

- [x] An engine refusal on turn one, on a later turn and in Help each shows its subject with the kept count and the room. Toast and stream tests. Verified: `aiRequestFailureToast.test.tsx` "names the opening turn…", "names the player's location…", "reads as a prompt in Help…" (real stream against a fake fetch, then the toast).
- [x] An own-endpoint refusal (no room or kept fields) shows the endpoint form with `n_ctx`. Stream test. Verified: "names a plain llama-server's context and its whole prompt".
- [x] A 400 without the counts stays a plain HTTP failure. Stream test. Verified: "keeps a context refusal without its counts a plain HTTP failure".
- [x] Formamorph AI's can't-fit text, numbers and tier button are unchanged. Existing hosted tests stay green untouched. Verified: hosted suites green; two `hostedWindowFit.test.ts` expectations gained `source: 'hosted'` per the spec session's ruling (same numbers and tier flag).
- [x] A background pass's engine can't-fit shows once per session. Transport test. Verified: `requestTransport.hosted.test.ts` "reaches the player once per request type from a background pass, though every send is refused".
- [x] Each guard bites: read `n_prompt_tokens` in place of the kept count, and the numbers test goes red; show the hosted sentence for the engine source, and the copy test goes red. Verified: kept-count mutation turned 5 tests red; hosted-sentence mutation turned 3 copy tests red; both restored and grep-checked.
- [x] Frames `.scratch/frames/engine-cant-fit.png` and `.scratch/frames/endpoint-cant-fit.png`, light and dark, at 1280 wide and 390 wide. Verified: each sheet holds light 1280, dark 1280, light 390, dark 390 from the `cantFitEngine` / `cantFitEndpoint` dev routes.

For you: read the engine and endpoint toasts on their dev routes and check they say at a glance what doesn't fit and which settings move it.

## Landed

**Not verified**
- Nothing unticked. Help's path is covered through `toastAiRequestFailure` with no turn, the call `useHelpChat.ts` makes; the hook itself is not driven in a test.

**For you**
- For you: read the engine and endpoint toasts on their dev routes and check they say at a glance what doesn't fit and which settings move it. Dev routes `#dev?view=mainMenu&modal=cantFitEngine` and `modal=cantFitEndpoint`; frames `.scratch/engine-window-fit-02/frames/engine-cant-fit.png` and `.scratch/engine-window-fit-02/frames/endpoint-cant-fit.png`.
