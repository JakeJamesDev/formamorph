# 02: Scene Recall by Itself

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: it carries over stored settings, and it changes what the narration request holds.

## What to build

Spec: "Scene Recall" and the Scene Recall rows of "Stored settings"; rulings Q3, Q6, Q10, Q26. Scene Recall works with Semantic Memory off. It needs the model and Memory Summaries.

- Turning it on downloads the model in its own row. With Memory Summaries off, the row is disabled and its description line says why.
- It searches all kept memories older than the verbatim turns, also those that the present cap or the space leaves out. Let-go memories stay out.
- Scenes are chosen and their space is reserved before memories are trimmed. The budget stays a quarter of the available context, less what the protected memories need.
- A recalled turn leaves the memories before the cap applies, so it appears once and does not count toward it.
- The minimum, margin, near-duplicate guard, two-scene maximum and cooldown do not change.
- The Recall prompt line shows when Memory Summaries and Scene Recall are on.
- The setting gets a new key. An install without it starts on only if Scene Recall, Semantic Memory and Memory Summaries are all stored as on.

## Acceptance criteria

- [x] With every other semantic setting off, an action about an old scene puts that scene in the narration request. *`GameViewer.sceneRecall.test.tsx`: `holds the old scene that the action returns to, once, with every other semantic setting off`. It plays a turn and reads the request.*
- [x] The same holds for a memory that the cap left out, and for a memory that the space left out. *`GameViewer.sceneRecall.test.tsx`: `holds a scene whose memory the cap left out…` and `…the space left out…`. With Scene Recall off, the same 1,200-token context leaves that memory out.*
- [x] A let-go memory is never recalled. *`GameViewer.sceneRecall.test.tsx`: one test for a memory the story let go and one for a memory the player let go. The trim refuses it too, in `turnBanding.test.ts`.*
- [x] In a full context, the scene goes in and memories leave. The opening and the newest two stay, and the request stays within its budget. *`GameViewer.sceneRecall.test.tsx`, the space test, and `turnBanding.test.ts`: `in a context too small for every memory`.*
- [x] A scene too large for the space is skipped for a smaller one. *`semanticRehydration.test.ts`: `gives the place of a scene that does not fit to the next one, also to its near-duplicate`. `turnBanding.test.ts`: `tells its picker which scene does not fit…`.*
- [x] A recalled turn is not also in the recap, and the recap still holds as many memories as the cap allows. *`GameViewer.sceneRecall.test.tsx`, the first test and the cap test. `turnBanding.test.ts`: `does not count a recalled scene toward the memory cap`.*
- [x] With Scene Recall off, the request is byte-equal to the one before this ticket. *The old and the new history builder gave equal results on 20,000 random histories. One exception, ruled by the spec session: with Semantic Memory on and a memory that the player edited, the ranking now works. Before, it was off.*
- [x] Each stored state in the spec's table gives its result, through real stored keys. *`SettingsSections.test.tsx`: `starts an install with %o at Scene Recall %s`, seven stored states.*
- [x] Each guard fails a named test when its bug is put back. *34 bugs put back one at a time. 33 failed a named test. The other one, the let-go filter in `GameViewer`, sits before a second guard in the trim, which has its own failing test.*
- [x] The guide pages, help topics and prompt pages that tie Scene Recall to Semantic Memory are corrected. *`docs/Memory.md`, the ⓘ text in Settings, and its German, Spanish and Russian drafts. No help topic or prompt page tied the two.*
- [x] Changelog fragment. *Two: Scene Recall, and the Semantic Memory fix.*

## Landed

Five rulings came from the spec session. The scene budget is the smaller of a quarter of the context and the space beside the verbatim turns and the protected memories. The opening and the newest two memories are protected on every turn while Scene Recall is on. Protection goes by position among the memories left after a scene leaves. The size check is part of the choice, so the next qualifying scene gets the place, and only sent scenes start a cooldown. An edited memory gets a vector, also for Semantic Memory.

- **Order in `buildBandedHistory`:** let-go memories leave, scenes take their space, memories are trimmed, then the cap applies. `semanticRehydrate` takes a list or a `ScenePicker`, which asks `TakeScene` for each scene's space.
- **Cooldown:** `planHistoryRecall` gives the scenes, and `settle` records the ones sent. `freeUnsentScenes` ends the cooldown of a scene that a smaller request of the same turn left out.
- **Semantic Memory fix:** the indexer read the story's own summary, and play ranked the player's text. One edited memory made `buildRelevanceScores` return null, so the ranking and the cap were off for the whole story. The indexer now reads the same text as play.
- **Setting:** `sceneRecall` replaces `semanticRehydration`, which is read once for an install without the new key.
- **For tickets 04 and 05:** `protectEnds` and `RANKED_RECENT_IMMUNE` hold the protected memories. Planning's recap does not pass `protectEnds` yet.
- **Review, not changed:** the request-level tests and `turnBanding.test.ts` both cover the cap and the full context. The criteria ask for the first, and the second gives the exact order.

**Not verified**

- A real model's narration with a recalled scene while Semantic Memory is off. The exchange and its wording did not change.
- `freeUnsentScenes` in play. Its unit test covers it, and no play test makes a request too large for its window.
- After such a smaller request, the Memories panel can still show the scene as sent, as before this ticket.
- A German, Spanish or Russian reader's view of the changed text. It is a draft.

**For you**

- Settings › Output, Advanced. Turn Memory Summaries off and on, and check that the Scene Recall row reads well in both states.
- In a long story with Semantic Memory off, turn Scene Recall on and return to an old scene. The **Scene** badge in Memories shows what came back.
