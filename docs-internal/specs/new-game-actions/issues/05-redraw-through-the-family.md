# 05: Redraw Through the Family

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The draw runs before the restore and its result applies after it, and a changed start weather waits for a render before the resend.

**What to build:** the page-one redraw, its Opening pool and the cue for the Opening Action move into New Game Actions (Q1; spec, The Opening pool and The second settle on a redraw). A page-one regenerate works as today, on a new game and on a loaded save.

- [x] The family's redraw always returns the row's kind and text with the step that applies it. An empty pool gives the default Opening. The turn actions call and apply it at the same points as today. Unmounted cases for both. `turnRerollActions.ts` is unchanged.
- [x] The turn actions' and turn reads' port members for the redraw and the cue point at the family. The game view holds no Opening pool, draw or second settle. Diff read, typecheck.
- [x] The family's temporary `settleStart` member, which ticket 04 added for the view's redraw, folds into the redraw. The two source scans that still read the redraw's lines in the game view read the new module, as strictly as before. `personaReaders.test.ts`, `useResolvedWorld.playerName.test.tsx`. The second also pins that the view hands both port members to the family.
- [x] The redraw's pool sits beside the start's pool and shares its rules. With no Enabled rows or locks both build the same pool. With them, each builds the pool that today's code builds (F1 stays). The redraw's pool moved line for line. Unmounted: 16 setups draw the same rows in the same shares for a start, a redraw and a loaded save, and the three gated setups pin each pool.
- [x] A redraw settles again with the start's ids and mints none. It writes only the mapped slices, the hour, the weather and the Drawn Opening, and never replaces the store. Two unmounted cases. New ids, a dropped slice and a replace each turned one red.
- [x] On a loaded save the redraw works, and its second settle changes no trait, item or Body. Unmounted: only the Drawn Opening, the hour and the weather change.
- [x] A redraw of the same row gives back the player's own edit. A save from before the stand-in keeps its real text. Three unmounted cases.
- [x] Unmounted family tests cover each case above and the cue. The mounted GameViewer suites pass with every step and assertion unchanged. No mounted suite changed. Prepare runs all of them before it lands.
- [x] ADR-0021 has a dated amendment for the redraw. The new ADR names the sentence in ADR-0023 that gives the redraw to the view, and says it no longer holds. The glossary entry says the family also redraws page one on a loaded save. ADR-0021, ADR-0026, `GLOSSARY.md`.

For you: regenerate page one a few times in a world with several Openings, once in a new game and once in a loaded save. It draws unseen Openings first, as before.

## Landed

- The draw always gave a row, so the view's "nothing to draw" check was dead and is gone. The turn actions' port member keeps its `| null` type (spec session ruling).
- The redraw and the cue now draw from the family's random source. In the game that is the same global source.
- The unmounted tests put 27 bugs back, one at a time. The first run missed one, and a steadier test now catches it. Line coverage of `newGameActions.ts` is 100%.
- The Playwright spec `opening-narration` passed on desktop and mobile, 12 of 12. It covers three page-one regenerates.
- No changelog fragment: ticket 04's internal entry covers the effort.

**Not verified**

- Nothing on the list above.

**For you**

- Regenerate page one a few times in a world with several Openings, once in a new game and once in a loaded save. It draws unseen Openings first, as before.
