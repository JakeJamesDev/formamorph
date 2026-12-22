# 05: Redraw Through the Family

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The draw runs before the restore and its result applies after it, and a changed start weather waits for a render before the resend.

**What to build:** the page-one redraw, its Opening pool and the cue for the Opening Action move into New Game Actions (Q1; spec, The Opening pool and The second settle on a redraw). A page-one regenerate works as today, on a new game and on a loaded save.

- [ ] The family's redraw returns nothing to draw, or the row's kind and text with the step that applies it. The turn actions call and apply it at the same points as today.
- [ ] The turn actions' and turn reads' port members for the redraw and the cue point at the family. The game view holds no Opening pool, draw or second settle.
- [ ] The redraw's pool sits beside the start's pool and shares its rules. With no Enabled rows or locks both build the same pool. With them, each builds the pool that today's code builds (F1 stays).
- [ ] A redraw settles again with the start's ids and mints none. It writes only the mapped slices, the hour, the weather and the Drawn Opening, and never replaces the store.
- [ ] On a loaded save the redraw works, and its second settle changes no trait, item or Body.
- [ ] A redraw of the same row gives back the player's own edit. A save from before the stand-in keeps its real text.
- [ ] Unmounted family tests cover each case above and the cue. The mounted GameViewer suites pass with every step and assertion unchanged.
- [ ] ADR-0021 has a dated amendment for the redraw. The new ADR names the sentence in ADR-0023 that gives the redraw to the view, and says it no longer holds. The glossary entry says the family also redraws page one on a loaded save.

For you: regenerate page one a few times in a world with several Openings, once in a new game and once in a loaded save. It draws unseen Openings first, as before.
