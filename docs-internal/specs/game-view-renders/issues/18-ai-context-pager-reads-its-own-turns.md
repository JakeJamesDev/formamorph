# 18: AI Context Pager Reads Its Own Turns

Status: ready-for-human
Blocked by: None (17 is done)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: One read moves into one dialog; the render guard pattern exists from ticket 17.

**What to build:** the game view stops reading `debugTurns`. The AI Context dialog body reads it, so a request capture renders only the dialog, and only while it is open (Q46). Ticket 17's Landed table kept this read for the pager. The choices-handoff probe shows that it renders the whole view, closed dialogs included, at the choices request: 6 captures start in the same millisecond.

- [x] The pager state, the find bar and the filter that derive from `debugTurns` move into a component under the AI Context dialog. The view keeps only the open flag. (`AiContextDialogBody`; grep finds no `debugTurns` read in `GameViewer.tsx`; controls live in `aiContextView` per Q47)
- [x] The render guard writes `debugTurns` and asserts 0 game view renders, in all three layouts. (`request capture (debugTurns)` and `AI Context controls (aiContextView)` writes; a temporary `useGameView('debugTurns')` in the view failed it with 1 render)
- [x] The export button and the "current context only" count still read the turns, inside the dialog. (moved with the body; the same `debugTurns` reads)

Measured in a worktree experiment, 8 paired live runs each: React at the choices request went from 60 to 42 ms (median). White Room went from 1–4 to 0–1 dropped frames. GameViewerView is gone from that commit.

For you: open the AI Context dialog mid-turn. Pages, search and export still work.

## Landed

**Not verified**
- The live drop from 60 to 42 ms at the choices request. No live probe ran here.

**For you**
- Open the AI Context dialog mid-turn. Pages, search and export still work.
- Close and reopen the dialog. Search text, page and folds stay. The find-bar hit counter and hand-opened folds of a search reset to the first hit (local to the open dialog, not in Q47 state).

**Notes**
- The render guard is 0.2 s over its 5 s view budget per layout; the slow-test reporter warns, nothing fails.
