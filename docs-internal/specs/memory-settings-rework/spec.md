# Spec: Memory Settings Rework

Status: done
Spec session: memory-settings-rework — spec
Status note: Closed 2026-12-13. Tickets 01–05, last landing 3d756b080. Review: one gap fixed before the close (153c65356) and spec text corrected. Closed red: `src/App.screenFocus.shell.test.tsx` and `src/components/prompt/CodeArea.test.tsx`, which both pass alone.

Every ruling is settled with the user (2026-12-13). In this spec, **the model** is the on-device embedding model, whichever one the app ships. A **memory** is one past turn's digest. A **kept** memory is one that milestone selection did not let go.

## Problem Statement

A player cannot tell what the memory settings turn on or off.

- Semantic Memory is one checkbox with four jobs. It downloads the model, changes which memories go first when not all fit, lets the recall Tool match by meaning, and changes the source for a discovered character's rewritten description. The label and description name only the first two.
- Scene Recall and Relevant Entries cannot start without Semantic Memory, although they need only the model.
- Memory Cap does nothing while Semantic Memory is off, and every install stores it as 12.
- Memory Cap and Limit Newest Entries ask the same question about two kinds of entry, with different names and different controls. Relevant Entries is a slider below number boxes.

## Solution

Each setting does one job. A setting that needs the model downloads it when the player turns that setting on.

Memories and diaries get the same two controls: a limit, and one slider that splits the limit between the newest entries and the most relevant ones. All Newest is one end of the slider and needs no model. The recall Tool and character rewrites match by meaning whenever the model is on the device, with no setting.

| Setting | Control | New player | Needs the model |
|---|---|---|---|
| Memory Summaries | Checkbox, unchanged | On | No |
| Limit Memories | Checkbox and number, at least 3 | On, 12 | No |
| Memory Priority | Slider, Newest to Most Relevant | All Newest | Away from all Newest |
| Scene Recall | Checkbox | Off | Yes |
| Semantic Lore | Checkbox | Off | Yes |
| Limit Diary Entries | Checkbox and number, at least 1 | On, 5 | No |
| Diary Priority | Slider, Newest to Most Relevant | All Newest | Away from all Newest |

Semantic Memory, Memory Cap, Limit Newest Entries and Relevant Entries are removed.

## Rulings

Numbers are this effort's own. Replaced rulings are left out: Q4's first form, Q5, Q8, Q11, Q12, and the separate "always stay" numbers of Q18, Q22, Q23 and Q24.

| # | Ruling |
|---|---|
| Q1 | Which memories go first is a choice between newest and most relevant, not a checkbox. Q24 makes it a slider. |
| Q2 | The memory limit works with either order. The story's opening memory always stays. |
| Q3 | Scene Recall searches every kept memory, including those left out by the limit or the space. Memories the story let go stay out. |
| Q4 | The recall Tool matches by meaning whenever the model is on the device, even with no semantic setting on. It never starts a download. |
| Q6 | When memories fill the context, a recalled scene replaces the memories that would go first, up to a quarter of the space. |
| Q7 | Limit Memories is on for a new player, at 12. Changed 2026-12-22, after 3.12.0 shipped it off: the selector that kept the count down is gone, so no limit sent every memory that fit. |
| Q9 | A disabled setting gives its reason in its description line. |
| Q10 | Existing players keep what works today. A stored setting that does nothing today becomes off. Since the Q7 change, an update from 3.11.1 or older with Semantic Memory off gets the default limit. An install that stored 3.12.0's off turns on once, except where Semantic Memory worked before, because there an off came from the player. |
| Q13 | No probe. Same release as LEAF if ready. |
| Q14 | The rewrite of a discovered character's description follows Q4's rule. |
| Q15 | Download progress and Retry show only in the row the player used, in place of its description line. |
| Q16 | Memories and diaries get the same controls. |
| Q17 | A display for downloads that start by themselves is a later plan of the user's, and out of scope. |
| Q19 | Names: Limit Memories, Memory Priority, Limit Diary Entries, Diary Priority. The two ends are Newest and Most Relevant. |
| Q20 | Scene Recall and Semantic Lore keep their names. |
| Q21 | The description line gives the 23 MB download until the model is on the device. |
| Q24 | Priority is one slider on one limit, like a tug of war. Prototype variant A won. |
| Q25 | At the Most Relevant end, the newest two memories and the newest one diary entry still go in. |
| Q26 | A recalled scene does not count toward Limit Memories. |
| Q27 | A failed download leaves the setting on. |

## User Stories

1. As a player, I want each memory setting to do one thing, so that I know what I turn on or off.
2. As a player, I want to turn on Scene Recall without another semantic setting, so that I get only what I asked for.
3. As a player, I want any setting that needs the model to download it, so that I don't have to find a different setting first.
4. As a player, I want to see the download size before I turn a setting on, so that I can decide on a metered connection.
5. As a player, I want the progress in the row I used, so that I know which setting waits.
6. As a player, I want a Retry in that row after a failure, so that I can try again in place.
7. As a player, I want my setting to stay on after a failed download, so that I don't have to set it again.
8. As a player, I want the size text to go away after the download, so that the rows describe only the setting.
9. As a player, I want the game to continue while the model downloads, so that my turn never waits.
10. As a player, I want to limit how many memories are sent, so that requests stay small.
11. As a player, I want that limit to work without the model, so that I can use it on any device.
12. As a player, I want a memory limit of 12 by default, so that a long story doesn't fill the context.
13. As a player, I want the story's opening to stay in at every setting, so that the AI doesn't lose how it began.
14. As a player, I want one slider between newest and most relevant memories, so that I can choose the mix.
15. As a player, I want the slider to show the two counts, so that I know what each position sends.
16. As a player without a memory limit, I want the slider to show percentages, so that it doesn't promise counts that depend on the space.
17. As a player, I want the latest memories in even at the Most Relevant end, so that the scene stays connected.
18. As a player, I want a changed limit to keep my mix, so that I don't have to set the slider again.
19. As a player, I want the download to start when I release the slider, so that a drag back to Newest downloads nothing.
20. As a player, I want the same two controls for diaries, so that I learn them once.
21. As a player, I want characters to read five diary entries by default, so that the default cost stays the same.
22. As a player, I want to send a whole diary, so that a character remembers everything.
23. As a player with no diary limit, I want Diary Priority disabled with the reason shown, so that I know why it does nothing.
24. As a player with Character Diaries off, I want the diary rows disabled, so that I don't set something with no effect.
25. As a player with Memory Summaries off, I want the rows that need summaries disabled with the reason shown, so that I know what to turn on.
26. As a player, I want Scene Recall to find scenes that my memory limit left out, so that a small limit doesn't hide the past.
27. As a player, I want a let-go memory to stay out of Scene Recall, so that the story's choice holds.
28. As a player with a long story, I want a recalled scene to fit by replacing a few memories, so that Scene Recall still works when the context is full.
29. As a player, I want a recalled event to appear once, so that the AI doesn't read it as two events.
30. As a player with the model on my device, I want the recall Tool to match by meaning, so that it finds memories I only hint at.
31. As a player without the model, I want the recall Tool to match by words and download nothing, so that Tools never use my data without asking.
32. As a player who downloaded the model in the help window, I want the recall Tool to use it, so that I don't pay for it twice.
33. As a player, I want a discovered character's rewrite to use the model when it is there, so that the description draws on the right scenes.
34. As a player, I want that rewrite to work without the model, so that the button never fails for that reason.
35. As a player with Semantic Memory on, I want the same memories after the update, so that my story doesn't change.
36. As a player with Semantic Memory off, I want the default limit of 12 after the update, not an older cap that did nothing.
37. As a player with a working Diary Recall, I want three newest and two relevant entries after the update, so that my characters read what they did before.
38. As a player with a stored setting that did nothing, I want it off after the update, so that the update doesn't start a download for it.
39. As a player, I want to turn off one semantic setting without stopping another, so that they stay separate.
40. As a player on a phone, I want the slider and both end labels to fit, so that I can set the mix there.
41. As a keyboard or screen-reader user, I want the slider to announce both counts, so that I can set it without sight.
42. As a player, I want the guide to use the new names, so that the help window's answers match the screen.
43. As a player who resets settings, I want the new defaults, so that a reset gives a known state.

## Implementation Decisions

### The split

One pure helper owns the arithmetic for both kinds. The Settings rows, the turn and the previews all read it.

| | Memories | Diary entries |
|---|---|---|
| Always sent | Opening, newest 2 | Newest 1 |
| Highest relevant count at limit L | L − 3 | L − 1 |

- The stored value is a **share** from 0 to 1, where 0 is all Newest. This comes from the prototype: `relevant = round(share × highest relevant count)`. An exact half rounds toward Newest, so 3 and 2 at a limit of 5 becomes 6 and 4 at 10.
- The slider moves in whole entries. A drag to r relevant stores `r / highest`. A limit change never rewrites the share, so either end stays the end.
- The shown Newest count for memories leaves out the opening. The description line says that the opening is always sent too.
- When the highest relevant count is 0 (a memory limit of 3, a diary limit of 1), the slider is disabled and gives the reason. The stored share stays.
- Without a memory limit, the slider moves in steps of 10% and shows percentages of the share.
- Without a diary limit, the slider is disabled, because the whole diary is sent. The thumb stays at the stored share, and the ends show no counts.

### Which memories are sent

The same rule covers the limit and the space. It replaces the separate oldest-first and ranked trimming paths.

- For a total of n memories, the set is the opening, the newest 2, and n − 3 more. The share splits those n − 3 between the next newest and the most relevant of the rest. The turn sends the set for the largest n that is within the limit and fits the space.
- The sets are nested, so each larger n contains the smaller one. A search over n is safe and must stay fast enough to run on every render, as the present band cost tracker is.
- Share 0 needs no scores and no model. Share 1 with scores gives the set that Semantic Memory gives today.
- Fewer than three memories, or a space too small for the protected ones, uses today's fallback: drop the oldest until the rest fits.
- Relevance keeps its present parts: similarity, age, importance, the bonus for last turn's memories, and the base that the LEAF ticket adds.
- If any candidate has no score, the turn uses the newest for the relevant part too. The limit still applies. A partly indexed story is never half-ranked.
- **One behavior change for every player:** with all Newest, the opening now survives a full context. Today the oldest memory goes first, opening included (Q2).
- Planning's recap applies the same limit and share to the same memories as Narration: the turns older than Narration's verbatim turns. The turns between Planning's verbatim turns and those also ride as summaries, outside the limit, and they leave a full context last. A turn that Planning has verbatim does not ride again.
- Planning gets no recalled scene, so it applies the limit to all memories, the scene's own included.
- The help window's story in play uses no limit and no share. The opening stays there too, also in its last cut by characters.
- Milestone selection runs first, as today. The verbatim turns are not memories and do not count.

### Which diary entries are sent

The present selection stays: the newest ones, plus the closest older ones, without near-duplicates, in story order. It gets its two counts from the split. With nothing to rank, the newest fill the same total.

### Scene Recall

- It needs Memory Summaries and the model. It does not read Memory Priority.
- Candidates are all kept memories older than the verbatim turns, before the limit and the space apply. Its similarity minimum, margin, near-duplicate guard, two-scene maximum and cooldown do not change.
- Scenes are chosen and their space is reserved before memories are trimmed. The budget is the smaller of two: a quarter of the available context, as today, or the space left after the verbatim turns and the protected memories.
- A scene that is too large is skipped, and the next qualifying scene gets the place. The minimum and the margin are computed before this size check. Only a sent scene starts a cooldown or blocks its near-duplicates.
- A recalled turn leaves the memories before the limit applies. So it appears once, and it does not count toward the limit. Protection goes by position in the memories that are left, so a recalled opening or newest memory passes its place to the next one.
- The Recall prompt line in the prompt editor shows when Memory Summaries and Scene Recall are on.

### The model

- **Who may download it:** Memory Priority or Diary Priority away from all Newest while it has an effect, Scene Recall, and Semantic Lore. "Has an effect" means that the row is enabled and visible. Only Staged thinking reads diaries, so Diary Priority has no effect in the other modes. A switch to Staged above a stored share starts the download, and the Diary Priority row shows it.
- A slider starts the download on release, never during a drag. A typed limit passes through other numbers ("12" through "1"), so it releases the model only when the player leaves the field or closes Settings. Every path that makes one of these settings active starts it, including a limit or a parent setting turned on above a stored share. The progress then shows in the row the player used. So Memory Summaries and Character Diaries can show it too, but their descriptions never give the size. Turning such a parent off releases the model when nothing else needs it. The Memory Summaries checkbox in How to Play does the same as its Settings row, and its download shows in that row.
- A session that starts with one of these settings active and the model missing still downloads it quietly, as today. Until Q17's plan, Settings shows no progress and no Retry for that download. The player can turn the setting off and on to try again.
- **Who may only open it:** the recall Tool and the character rewrite. They use the existing call that opens a cached model and never downloads.
- The background indexer runs when a setting above is active, or when the recall Tool is on offer and the model is on the device. For the recall Tool, it indexes memories, and diary entries while Character Diaries is on. It notices a model that arrives in the middle of a session, also from the help window.
- The recall Tool is on offer in play when Tools, recall and Memory Summaries are on, a prompt it is offered to has an endpoint that takes Tools, and no World Tool of that name replaces it. The help window has no recall Tool. A memory that is not indexed yet matches by words, and no answer waits for the index. Try It in Settings uses what is ready and opens nothing.
- The indexer embeds the text that play ranks. For a memory that the player rewrote, that is the player's text.
- A cached model is not opened for a session in which nothing can use it.
- The character rewrite is rare, so it opens the cached model itself and embeds that character's missing memories before it ranks. One 10-second bound covers the open, the memories and the query. Finished vectors stay stored. On a miss it uses the source that Semantic Memory off gives today: the diary while Character Diaries is on, then summaries while Memory Summaries is on, then prose. The settings pick where that order starts. A source with nothing for the character passes to the next one, whatever the settings.
- The game releases its hold on the model when nothing in the game uses it. The help window's hold is separate and stays.

### The rows

- Order in Memory: Memory Summaries, Limit Memories, Memory Priority, Scene Recall. Order under Character Diaries: Limit Diary Entries, Diary Priority. Semantic Lore stays in Lore. The sections stay in Advanced mode.
- The shared download line below the semantic checkboxes goes away. Progress, or an error with Retry, takes the place of the description line in the row used. If the player uses two rows during one download, both show it. The choice of row survives closing and reopening Settings, until the download ends. After a failure, every row that showed the download shows the error, and a Retry in one shows the new try in all of them. The error stays until a download succeeds, the player turns that setting off, or a download starts by itself. In the last case the row goes back to its description (Q17).
- The line keeps a fixed height, so a download, an error, a reason or the size text moves no control. The project's rule on a second click in the same place applies.
- The four rows that can download give the size until the model is on the device. The size comes from the model's pin, not from typed text.
- The slider uses the shared slider. It shows Newest and its count at one end, and Most Relevant and its count at the other. Newest is at the left end and Most Relevant at the right end. The thumb divides the track, as in the prototype, and each side is as long as its share. So all Newest puts the thumb at the right end, and a drag to the left adds relevant entries. The entries that always go in stop the thumb before the left end. Newest takes the theme's quote color, and Most Relevant takes the text color. The thumb is the normal one of every slider. The user chose the divider and the colors on 2026-12-13, after they dragged mocks of both directions. This replaces an earlier answer of the same day. Its spoken value gives both counts. This two-ended slider is a new visual pattern. The user approved it as prototype variant A, so it gets a Design System entry and a showcase example.
- Final copy is written from `docs/Writing-Guide.md`, not from this spec. "Kept" already means "not let go" in the guide, so labels do not use "keep".

### Stored settings

The new settings get new keys. An install without a new key gets its value once, from the keys that v3.11.1 wrote. Old keys are read only for this.

| v3.11.1 install | Result |
|---|---|
| Semantic Memory and Memory Summaries on, cap above 0 | Limit on at that number, at least 3. Memory Priority at the Most Relevant end. |
| The same, cap 0 | Limit off at 12. Memory Priority at the Most Relevant end. |
| Semantic Memory or Memory Summaries off | Limit off at 12. All Newest. |
| Scene Recall, Semantic Memory and Memory Summaries on | Scene Recall on. |
| Scene Recall on, either of the others off | Scene Recall off. |
| Diary Recall, Semantic Memory and Character Diaries on | Diary limit 5, share 0.5: 3 newest and 2 relevant. |
| Any other diary state | Diary limit 5, all Newest. |
| Semantic Lore | Unchanged. |

- The two diary counts (Limit Newest Entries, Relevant Entries) are on main but not in a release. They get no migration. If a release ships them before this effort lands, that changes: check with `git merge-base --is-ancestor` and add rows to this table.
- These are device settings. World and save files do not change shape.
- The settings defaults, the marker for changed advanced settings, the design-system settings source and the request preview move to the new settings together.

### Docs and other specs

- The guide pages that name a removed setting change: Memory, Settings, Glossary, Prompts, Test Bench, Formaquestion and the dictionary editor page. The help topics, the tool descriptions and the surface registry follow. The shipped help vectors are built again.
- The unreleased changelog entries on the diary counts and on the semantic rows are folded into this effort's entry.
- This effort replaces Q16 to Q19 of the embedder-upgrade spec, and the Settings half of its visible-downloads ticket. The help window's half stays.

## Testing Decisions

A good test here reads what a player or the AI gets: the request body, the row on the screen, the download call. It does not read internal state or the helper that another test already covers. Each guard is proven by putting its bug back. The user chose three existing seams, and no new one.

1. **Play tests** (GameViewer with a stubbed worker and endpoint; prior art: the diary recall, model download, embed roles and lore toggle suites). Read the request that each case sends.
   - The limit with all Newest and no model. The opening survives a full context.
   - A split with scores, and the newest in their place while the model is missing.
   - Scene Recall with every other semantic setting off, for a memory that the limit left out, and in a full context. A let-go memory stays out.
   - The recall Tool by meaning with the model cached and no setting on. With no model, by words and with no download call.
   - A character rewrite with and without the cached model.
   - Every row of the stored-settings table, through real stored keys.
   - Planning's recap follows the same settings.
2. **Settings tests** (the settings sections suite).
   - Each of the four rows starts the download by itself. A drag starts it on release only, and a release at all Newest starts nothing.
   - Progress and Retry show in the row used and in no other. A failure leaves the setting on.
   - The size text goes away when the model is on the device.
   - Each disabled row gives its reason.
   - The counts and percentages at each end, and after a limit change.
3. **Picker tests** (the turn banding, diary selection and scene recall suites).
   - The split's exact counts, the rounding tie, and the lowest limits.
   - Share 1 gives the same set as today's ranked trimming, on the present fixtures.
   - Each larger total contains the smaller one.
   - A scene's reserved space, its protected memories and its place outside the limit.
   - The speed test for a long story stays.

A live check in the preview covers what these cannot: the slider on a phone-width screen, both themes, and the fixed row heights.

## Out of Scope

- A display for downloads that start by themselves (Q17).
- A probe of the new combinations (Q13).
- Changes to the similarity cutoffs, the ranking formula or the model. The embedder-upgrade effort owns them.
- Showing these sections in the simple settings mode.
- Moving Semantic Lore to the two-control form.
- A setting that stops the recall Tool from using the model. Turning Tools off does that.

## Further Notes

- **Prototype:** `.scratch/memory-settings-rework/prototype.html`, variant A. It is throwaway and not tracked. It keeps one newest memory at the Most Relevant end. Q25 says two, so this spec is right where they differ.
- **Risk on record:** nobody has tested a memory limit with all Newest. In the earlier 50-turn test, the limit of 12 with ranking cut the request size by 40% but lost 3 of 9 recall checks on the local model. The limit shipped off in 3.12.0 for this reason. The Q7 change turns it on with the risk still untested. Details: `docs-internal/notes/semantic-memory-roadmap/notes.md`.
- **Cost on record:** a player with Tools on and the model on the device now opens the model in play, even with every semantic setting off. This follows from Q4.
