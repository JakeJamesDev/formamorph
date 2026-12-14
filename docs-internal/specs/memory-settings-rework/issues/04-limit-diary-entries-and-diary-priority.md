# 04: Limit Diary Entries and Diary Priority

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and it carries over stored settings.

## What to build

Spec: "The split", "Which diary entries are sent", "The rows" and the diary rows of "Stored settings"; rulings Q9, Q16, Q19, Q22, Q24, Q25. A player sets one limit for each character's diary and one slider between Newest and Most Relevant. Limit Newest Entries and Relevant Entries go away. Diaries no longer need Semantic Memory.

- Limit Diary Entries is a checkbox and a number, at least 1. It is on at 5 for a new player. Off sends the whole diary.
- Diary Priority is the two-ended slider from prototype variant A (`.scratch/memory-settings-rework/prototype.html`). It shows a count at each end. The newest entry always goes in.
- The stored value is the share. The relevant count is the share times the highest relevant count, and an exact half rounds toward Newest. A limit change never rewrites the share.
- Away from all Newest, the setting needs the model. The download starts when the player releases the slider, or when a limit or Character Diaries is turned on above a stored share. The progress shows in the row the player used.
- The slider is disabled with its reason in the description line when there is no limit, the limit is 1, or Character Diaries is off.
- The two unreleased diary counts get no carry-over. First check with `git merge-base --is-ancestor` that `e970fa467` is in no release tag. If it is, ask the spec session.

This ticket owns the split helper and the slider row. Ticket 05 uses both for memories, so build them for both kinds.

## Acceptance criteria

- [x] Limit 5 at 3 and 2, with Semantic Memory off and the model ready, sends the newest three and the two closest older entries in story order. *`GameViewer.diaryRecall.test.tsx`: "are the newest ones plus the older ones closest to the action, with Semantic Memory off".*
- [x] While the model is missing or an action has no vector, the newest five go in. *Same file: "are the newest five while the model is missing" and "… when the action has no vector".*
- [x] Changing 3 and 2 at a limit of 5 to a limit of 10 gives 6 and 4, and back to 5 gives 3 and 2. Each end stays the end. *`entrySplit.test.ts`: "keeps its balance through other limits and comes back" and "has each end at a limit of %i". `SettingsSections.test.tsx` does it in the rows, and the stored share stays.*
- [x] A drag away from Newest and back before release downloads nothing. A release away from Newest downloads. *`SettingsModelRows.test.tsx`: "is Diary Priority when a drag ends away from Newest, and not during the drag or after one that comes back". A real mouse drag in Chromium stored nothing until the release.*
- [x] Each disabled state gives its reason, and the stored share comes back when the row is enabled again. *`SettingsSections.test.tsx`: "disable Diary Priority with the reason while %s, and keep its share", three states.*
- [x] Each stored diary state in the spec's table gives its result, through real stored keys. *Same file: "start an install with %o at a limit of 5 and a share of %s", five stored states. `GameViewer.diaryRecall.test.tsx` plays one turn on an old Diary Recall install.*
- [x] The slider works by keyboard and announces both counts. *`PrioritySlider.test.tsx`: "moves one entry at a time, and says both counts".*
- [x] The rows keep their positions through every state, at 1280 and 390 wide. *`e2e/settings-model-rows.spec.ts` at 1280 and 375: size, progress, error, and each reason. A second measurement at 1280 and 390, dark and light, gave the same places in five states.*
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/diary-priority.png`, `.scratch/frames/diary-priority-disabled.png`. *`.scratch/memory-settings-rework-04/frames/`: `diary-priority-<theme>-<width>.png` and `diary-priority-disabled-<theme>-<width>.png`, and the same for the states without diaries, at a limit of 1, and during a download.*
- [x] The two-ended slider has a Design System entry and a showcase example. *`docs/Design-System.md`, Settings, and the showcase's Control States.*
- [x] Each guard fails a named test when its bug is put back. *29 bugs put back one at a time; each failed a named test. Two had no failing test at first: one got a better case, and for the other a second, redundant clamp went away.*
- [x] The guide pages, help topics and surface registry use the new names. *`docs/Memory.md` and `docs/Settings.md`. The help topics and the surface registry named neither old row. The help pack is built at release.*
- [x] Changelog fragment, with the unreleased entry on the diary counts folded in. *`docs-internal/changelog.d/memory-settings-rework-04.md` replaces the old entry, which leaves on main after the landing.*

For you: Settings › Output › Characters, Advanced. Drag Diary Priority with a mouse and on a phone, and judge if the two ends are clear.

## Landed

Three rulings came from the spec session. The thumb moves toward the label the player wants more of, and the track has no fill. Diary Priority has no effect outside Staged Thinking, so it downloads and indexes nothing there. Without a limit the ends have no counts, and both rows stay visible while Character Diaries is off.

- **Split:** `splitLimit` and `highestRelevant` in `src/lib/entrySplit.ts` serve both kinds. An exact half goes to Newest, with a margin for shares such as 9/14 that are not exact numbers.
- **Slider:** `PrioritySlider` in `src/components/modals/PrioritySlider.tsx`. A drag stays in the component, because a stored share would start the indexer's own download. Only the release stores it.
- **Typed limit:** "12" passes through "1", which ends the model's use. A number starts the model at once, and lets go of it only when the player leaves the field or closes Settings.
- **Thinking:** a switch to Staged above a stored share starts the download, and the Diary Priority row shows it. A switch away releases the model.
- **`embeddingModelNeeds`:** `diaryPriority` replaces `relevantEntries` and `diaries`. Recall indexes diaries by its own condition, so Semantic Memory no longer does.
- **Carry-over:** `e970fa467` is in no release tag, so the two unreleased counts have none. An old Diary Recall install gets a share of 0.5 only when Semantic Memory and Character Diaries were on too.
- **For ticket 05:** `PrioritySlider` with `kind="memories"` shows percentages in steps of 10 without a limit. `LimitRow` takes `onValueCommit` and `disabled`, and `modelLimit` in `OutputSettingsSection` takes a second key in `ModelLimit`.
- **Review, not changed:** Scene Recall's reason, "Needs Memory Summaries", has no quotation marks around the setting's name, and the Writing Guide asks for them. Ticket 05 works in that section. The model's start and release logic could move out of `OutputSettingsSection` into a hook.

**Not verified**

- A real model's use of the two relevant entries in play. The user ruled out a probe.
- A drag with a finger on a real phone. The browser check used a mouse at 390 wide.
- A real download from the slider. The tests use a scripted worker, and the frames show a published state.
- A screen reader's own reading of the counts. The test reads the slider's spoken text.

**For you**

- Settings › Output › Characters, Advanced. Drag Diary Priority with a mouse and on a phone, and judge if the two ends are clear.
