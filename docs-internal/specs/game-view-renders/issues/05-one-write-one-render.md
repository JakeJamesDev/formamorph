# 05: One Write, One Render

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: effect rewrites with a parity net; the handshake rows are excluded and belong to 11 and 12.

**What to build:** the effects in the spec's Q21 table that are not handshakes stop setting state after a write's render (Q21): the look stats and stat switches become one derived read, the page's messages a derived read in Middle, the ambient sound a store subscription, the like prompt a read of the committed-turn count, and the Settings preview a getter plus a subscription while it is on show (Q10).

- [x] A globalStats or gameTime write causes one game view render, not two. (`GameViewer.oneRender.test.tsx`: each panel renders once; Left rendered twice before.)
- [x] Each non-handshake row of the Q21 table takes its target form; the settle after a loaded save and the ambient sound rows are confirmed against the code first and the Landed section records what was found.
- [x] The Settings preview values update live while the preview is on show, as today. (`useLivePreviewValues.test.tsx`; not checked in the running app.)

For you: Nothing a player sees changes; open Settings with the preview showing and play a turn.

## Landed

Review: two Opus agents (Standards, Spec) against `Base`; their findings were folded in. The diff is about 400 lines.

What the code showed, as the AC asks:

- **Settle after a loaded save.** It cannot be a step inside `loadGame`: it waits for the library persona (React state in `useLibraryPersona`). It stays one effect, keyed on `saveLoads` and the persona-ready flag only (Q27 ruling, spec session). Its inputs come from the latest render through a ref, because the hook's signature is under test. Reading them from the stores at run time is left to ticket 13.
- **Ambient sound.** Three writers existed (an effect, `changeLocation`, the Action List port), all setting the viewed location's sound. Now one store subscription writes a Game View Store field `ambientSound`. The port method stays as a no-op in the game view, because `actionListLanding` calls it and its test asserts the call.
- **Look fields.** The three fields stay in the Game View Store (spec session ruling, so the probe and tests that stage them keep working). One subscription derives them from the committed state in the same notification as the write (`viewedLookOf`). A write to only `isWaitingForAI`, `logEntries` or `choices` skips the derivation.
- **Page messages.** The field, its effect and the edit patch are gone. The test probe keeps `displayedMessages` and `setDisplayedMessages`, so the `valueList.ts` row stays.
- **Committed turns.** New Game View Store field `committedTurns` replaces `turnCommitNonce`. The autosave effect and the snapshot callback stay (tickets 11, 12). `useLikePrompt` still takes the count as an argument; the game view passes the field's value.
- **Settings preview.** Settings gets a getter and a subscription and follows them while its Prompts tab is open (the tab, not the Preview sub-tab, which is local to each prompt field). The tool snapshots keep reading `sceneOnScreen`: `personaReaders.test` asserts that adapter in the game view source, so ticket 13 owns removing it.

**Not verified**

- [ ] The look of a paged-back turn. `viewedLookOf` reads names, played entities and the trait world as the live game has them, and the stat gates from the page's own slices, as `useViewedStatGatesOff` did. No test pages back and reads the look.
- [ ] Cost of the derivation per store write. The skip list is a guess at the quiet slices; no timing was taken.

**For you**

- Open Settings, Prompts, Preview while a turn plays: the values follow the game.
- Page back through a game with a gated stat or a trait slider: the Avatar shows that turn's look.
