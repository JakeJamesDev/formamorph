# 07: Cards Keep Five Turns Apart

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Q8 and D22 to D25 settle every rule, and the card rules and their tests are the example.

**What to build:** the offer cards and the like prompt share one place, with at least 5 player turns between them (Q8, D22 to D25; spec, Card gap).

- [x] Character Mentions is still due at turn 3. A Formamorph AI card that is due at turn 5 now shows at turn 8. Verified: `useDemoAIOffer.test.tsx` (useStoryCards); `e2e/first-time-flow.spec.ts`.
- [x] The gap runs from the turn the last card showed, also when the player answered it later. It counts player turns across all games on the device. The opening, a regenerate and a loaded save do not count. Verified: `useDemoAIOffer.test.tsx`: the card waits 5 turns across a remount; an opening and a regenerate add none. A load commits no turn.
- [x] The like prompt keeps its own trigger at 15 turns, takes the same place, and waits for the gap. A card waits for the gap after a like prompt. Verified: `useLikePrompt.test.tsx`, `likePromptArrival.test.tsx`, `useDemoAIOffer.test.tsx`.
- [x] When two are due on one turn, a Formamorph AI card goes first, then Character Mentions, then the like prompt. The others wait for the next gap. Verified: `useDemoAIOffer.test.tsx`: the three come due on one turn; `firstTimeFlow.test.ts`.
- [x] A card on screen keeps its place until it closes. Only one shows at a time. Verified: `useDemoAIOffer.test.tsx`, `middleSlots.likePrompt.test.tsx`.
- [x] A like prompt that waits is not recorded as asked. Verified: `likePromptArrival.test.tsx`.
- [x] A device with no record of a last card waits for no gap. Verified: `firstTimeFlow.test.ts`.
- [x] The first-time browser test plays the extra turns to reach the card. It does not seed the count. Verified: 4 passed, desktop and mobile.
- [x] One changelog fragment. Verified: `docs-internal/changelog.d/setup-and-offers-07.md`.

## Landed

The like prompt takes the story card's place (D26). Its listing read starts with the turn, and it arrives only as a turn settles (D29).

Two reviewer agents reviewed the first build. Their findings are folded in. The D29 rebuild that followed had no second review.

**Not verified**

- The like prompt against a real community listing in a real game. Tests use a mocked listing service. The preview used the `modal=likePrompt` dev route.

**For you**

- For you: the like prompt's place between the narration and the choices, in Pages and Chat. Frame: `.scratch/setup-and-offers-07/frames/like-prompt-chat-375.jpg`.
- For you: a like prompt whose read is slow waits one more turn. Play a downloaded world to turn 15 and check that the timing feels right.
