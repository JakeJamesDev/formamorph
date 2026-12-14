# 05: Limit Memories and Memory Priority

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: it carries over stored settings, has a `For you:` line, and changes which memories every player's requests hold.

## What to build

Spec: "Which memories are sent", "The rows" and the memory rows of "Stored settings"; rulings Q1, Q2, Q7, Q10, Q16, Q19, Q24, Q25, Q26. Memories get the same limit and slider as diaries. Semantic Memory and Memory Cap go away.

- Limit Memories is a checkbox and a number, at least 3. It is off for a new player and starts at 12 when turned on. It works with no model.
- Memory Priority is the slider from ticket 04. With a limit it shows counts. Without one it moves in steps of 10% and shows percentages. The description line says that the story's opening is always sent too.
- One rule covers the limit and the space. It replaces the separate oldest-first and ranked trimming. For n memories, the set is the opening, the newest 2, and n − 3 more that the share splits. The turn sends the largest set within the limit and the space.
- If any candidate has no score, the newest fill the relevant part, and the limit still applies.
- The opening now survives a full context for every player.
- Planning's recap uses the same limit and share.
- The slider is disabled with its reason at a limit of 3, and when Memory Summaries is off. Limit Memories is disabled when Memory Summaries is off.
- Scene Recall's disabled reason puts the setting's name in quotation marks, as the Writing Guide asks (left by ticket 04).
- Remove every use of Semantic Memory and its cap: settings, defaults, the marker for changed settings, the previews, the copy and the guide. Their stored keys are read only for the carry-over.

## Acceptance criteria

- [x] Limit 12 with all Newest and no model sends the opening and the newest 11. *Verified: `turnBanding.test.ts`, "sends the opening and the newest of the rest at all Newest, with no scores": 20 memories give t1 and t10 to t20. `GameViewer.sceneRecall.test.tsx` plays it with a limit of 5, and nothing loads the model or embeds.*
- [x] A middle split sends the opening, its newest and its closest memories, in story order. *Verified: `turnBanding.test.ts`, "…at a middle split, in story order", and the same in play.*
- [x] The Most Relevant end gives the same set as ranked trimming gives today, on the present fixtures, with and without a limit. *Verified: The ranked trimming cases and the cap cases in `turnBanding.test.ts` keep the memories they expected, now at share 1. Only the cases with a missing score and a cap under 3 changed, as the rule asks.*
- [x] Each larger total contains the smaller one, over generated stories and shares. *Verified: `entrySplit.test.ts` property test, over up to 30 memories with many equal scores. Each total is also checked against its own split.*
- [x] In a full context with all Newest, the opening stays and the next oldest leave. A space too small for the protected memories still sends what fits. *Verified: `turnBanding.test.ts`, "ignores the scores at all Newest…" and "drops the opening, then the older one, when the space is too small…". In play: "holds the opening and the newest memories in a full context".*
- [x] A story with one unindexed memory is not half-ranked. *Verified: `turnBanding.test.ts`, "takes the newest around the opening when one memory has no score", and with a limit in "holds without scores at the other end…".*
- [x] A recalled scene does not count toward the limit. *Verified: `GameViewer.sceneRecall.test.tsx`, "holds a scene whose memory the limit left out, beside as many memories as the limit allows".*
- [x] Planning's recap holds the same memories as the narration request when both have the space. *Verified: In play: "give Planning the same memories…". `plannerBand.test.ts` adds importance, last turn's memories, and a Planning floor above Narration's.*
- [x] Each stored memory state in the spec's table gives its result, through real stored keys. An install with only the stored cap of 12 gets no limit. *Verified: `SettingsSections.test.tsx`, "start an install with …", ten states through real stored keys.*
- [x] Turning on Limit Memories for a migrated or new install shows 12, or the number it had. *Verified: Same file: "start with no limit…", "keep the number and the share through no limit", and "show 12 when an install with a cap that did nothing turns the limit on".*
- [x] A long story still trims fast enough for every render, by the present speed test. *Verified: The speed test ran at shares 0, 0.5 and 1. 3,000 turns trim in 2.2, 3.7 and 2.9 ms.*
- [x] No code, copy or guide page outside the carry-over and the released changelog names Semantic Memory or Memory Cap. *Verified: Search of `src`, `docs`, `e2e`, `testing`, `scripts`, `electron` and `site`. `testing/baseline/world-question-control.json` is a frozen request and keeps the name. The unreleased changelog entries are in the list below.*
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/memory-priority-limit.png`, `.scratch/frames/memory-priority-percent.png`. *Verified: Eight frames, linked below.*
- [x] Each guard in the carry-over of stored settings fails a named test when its bug is put back. *Verified: Nine bugs put back one at a time. Each failed a named case of "the memory limit and priority".*
- [x] The guide pages, glossary page, help topics and surface registry use the new names, and the shipped help vectors are built again. *Verified: Six guide pages and the help topics changed. The surface registry names no settings row, so it needed no change. `npm run build:help-pack` built the vectors and the help pack again.*
- [x] Changelog fragment. It says that the opening now stays in a full context. *Verified: `docs-internal/changelog.d/memory-settings-rework-05.md`.*

For you: play a long story with Limit Memories on and all Newest, then with the slider near the middle. Judge if the AI still knows the older events that matter.

## Landed

The spec session gave four rulings. Planning chooses from the same memories as Narration. Its recap adds the summaries of the turns that only Narration has word for word, outside the limit. On a turn with a recalled scene, Planning applies the limit to every memory. The help window's story has no limit and no share, and keeps the opening.

- **Order:** `memoryKeepOrder` in `src/lib/entrySplit.ts` lists the memories, the last to leave first. Its first n are the set for a total of n, so the limit is a slice and the trim removes from the end.
- **Band:** `buildBandedHistory` takes `memoryLimit`, `memoryPriority` and `memoryFloor` in place of `bandCap` and `protectEnds`. Planning passes Narration's floor as `memoryFloor`. A memory that Planning has word for word keeps its place in the limit and does not ride again.
- **Scores:** one memory without a score gives every relevant place to the newest. The share and the limit stay.
- **Carry-over:** `memorySettingsFromOlder` in `SettingsContext.tsx`. It needs Semantic Memory and Memory Summaries stored as on. v3.11.1 stored a cap of 12 on every install, so the cap alone gives no limit.
- **Model:** `embeddingModelNeeds` has `memoryPriority` in place of `memories`. A limit of 3 needs no model.
- **Copy:** Scene Recall's reason now has quotation marks around the setting's name. New strings have no translation until the release step.
- **Review, folded in:** Planning with more word-for-word turns than Narration took older memories to fill the limit. It now takes the same set.
- **Review, not changed:** the help story's last cut by characters works on lines, so a memory with two paragraphs counts as two. The token trim before it drops whole memories, and none of 20,000 generated stories reached the last cut. The two priority sliders repeat the shape of their reasons in `OutputSettingsSection`.

**Changelog entries for close-spec**

`docs/Changelog.md` still names Semantic Memory in unreleased entries. These are the lines at `2945bc469`:

- 32, Character Diaries: "It replaces Diary Recall and no longer needs **Semantic Memory**."
- 34, Memory Settings: "Scene Recall now works without Semantic Memory…"
- 35 and 36, the Semantic Memory group: "The recall Tool and Regenerate for an invented entity's description…"
- 43: "Semantic Memory now uses a new on-device model…"
- 75 to 78, Fixed: "Semantic Memory and Semantic Lore now work from your first action…", "The Semantic Memory model's download progress and Retry now show…" and "Semantic Memory now keeps ranking your memories by meaning after you edit one…"

**Frames**

| | Limit on | Limit off |
|---|---|---|
| Dark, 1280 | `.scratch/memory-settings-rework-05/frames/memory-priority-limit.png` | `.scratch/memory-settings-rework-05/frames/memory-priority-percent.png` |
| Light, 1280 | `.scratch/memory-settings-rework-05/frames/memory-priority-limit-light-1280.png` | `.scratch/memory-settings-rework-05/frames/memory-priority-percent-light-1280.png` |
| Dark, 390 | `.scratch/memory-settings-rework-05/frames/memory-priority-limit-dark-390.png` | `.scratch/memory-settings-rework-05/frames/memory-priority-percent-dark-390.png` |
| Light, 390 | `.scratch/memory-settings-rework-05/frames/memory-priority-limit-light-390.png` | `.scratch/memory-settings-rework-05/frames/memory-priority-percent-light-390.png` |

**Not verified**

- The narration's use of the memories in play. The user ruled out a probe.
- A real install of v3.11.1 updated in place. The tests write its stored keys.
- A drag with a finger. The browser checks used a mouse at 390 wide.

**For you**

- play a long story with Limit Memories on and all Newest, then with the slider near the middle. Judge if the AI still knows the older events that matter.
