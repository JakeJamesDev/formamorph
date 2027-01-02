# Backlog

Spec gaps that a close review found and deferred. None of them is player-facing harm: those block the close and become tickets.

Review this list before each release. Fix a line by opening a ticket or a spec for it, then delete the line.

The list is sorted by what to fix first. A close adds its lines under **Not sorted yet**.

One line per gap:

`- <YYYY-MM-DD> · <spec slug> · <spec line or ruling> · <the gap, one sentence>`

## Gaps

### Fix next: lost progress, wrong results or privacy

- 2026-12-23 · skills · spec, Turn Pipeline (stat re-roll) · After a persona switch, a stat re-roll replays the turn's story uses on the new persona, which pays the cost and takes the cooldown. After Use item effects resolve the player the same way (`src/lib/inventory/settle.ts`), so fix both together.
- 2026-12-16 · running-turn · R10 · A thrown derivation failure ends the Running Turn as dropped, not discarded, so stats the before box moved stay; the same as before the record.
- 2026-12-22 · opening-setup · an item from a location goes back there on a page-one regenerate · When an in-between persona picks up an item that the start also gives another persona, a page-one regenerate can move one unit to the wrong persona. The count stays right, and the state cannot tell the units apart.
- 2026-12-22 · opening-setup · the cue judges a loaded save · Between a page-one regenerate and its send, the kept state describes the old row, so a save made then could show the wrong Regenerate cue (inferred from the code, not reproduced).
- 2026-12-15 · clock-edit · Q16 and the choice re-roll's page rule · A choice re-roll arms the page from before the first live clock entry, so a manual stat edit after that entry drops out of the stored page; the live state and Undo are right.
- 2026-12-09 · played-persona-ownership · Q4 detail (ticket 02) · a First Obtain row still waits on the old holder having a stats record and keeps its first-obtained flag per old holder.
- 2026-12-09 · played-persona-ownership · Q4 detail (ticket 02) · an Effect's own stat rows still resolve the player through the first-entity rule; covering them needs a ruling.
- 2026-12-09 · played-persona-ownership · Q8(a) · starting items seeded on a switch are equipped against the seeded set only, so two equipped sets can meet in one slot when a library persona and a first-played Custom Persona entity join together; untested.
- 2026-12-05 · script-landing · Q14, Q15 · On a stat re-roll, item events fired by a replayed run's landed inventory write read the landed weather and the full cast; in the live turn they read the turn's start values. Read from source, not run.
- 2026-12-10 · discord-help-bot · Q46 · unchecked messages (user-held conversations, paused or over-ceiling time, missed history, edits after a clean check) reach the note writer, and the note later reaches Sonnet; Q45 says explicit text reaches Sonnet by no path.

### Small, but a player or author can see it

- 2026-12-04 · view-test-cost · ticket 02, For you · For a player with every reveal effect off, the turn snapshot can store a cut-off live narration, because the turn end does not wait for the character crawl; the TTS default text and the Test Bench fallback read it.
- 2026-12-05 · script-landing · Q34 · A World Option that the before box writes still lags in a later live run's text, because the pins read the Options from the render.
- 2026-12-05 · script-landing · Q34 · In one live run with a base, resolved text and a placeholder's value can disagree for a pin banded on a stat, a trait or an entity stat. Untested.
- 2026-12-05 · script-landing · Q34 · Two runs between turns that land before one commit read a base and a text that lag together.
- 2026-12-05 · script-landing · Q11 · A picked Opening reaches the `opening` global on the Test Bench but not the gates (weather, daypart, Opening Conditions).
- 2026-12-05 · script-landing · Q26 · The mode record says a replay reads the stop inputs, but the re-roll's replayed output landing checks only the re-roll signal, not the mounted check or the play signal.
- 2026-12-01 · listing-details-speed · Open for the next iteration · The disabled Changelog switch has no tooltip saying why it is off.
- 2026-12-08 · engine-window-fit · Ticket 04 ruling "The kept set follows the engine's Context Overflow policy" · the client's kept part works on the unshaped body, while the proxy merges system messages and makes the last turn a user turn first, so a mid-history system message or a trailing assistant turn skews the estimate.
- 2026-12-08 · russian-translation · ticket 06 rulings · Two language reports sent close together can reach the server out of order, and the older one wins; no test covers it.
- 2026-12-05 · translation-corrections · P4, "A handled row stays in its place" · `ReviewQueue.tsx:117` marks a decision by row index, so a decision that lands after a language change marks a row of the new language. Reachable now that Spanish, Russian and German ship.
- 2026-12-05 · translation-corrections · Design System, "a selection never moves its choices" · `MyCorrections.tsx:156` inserts the failure row above the list, a blocked-only card in `FlaggedPeople.tsx:99` vanishes on Unblock with no confirm, and the outcome line of `StringDetail.tsx:136` grows when a refusal wraps.
- 2026-12-05 · translation-corrections · `src/i18n/README.md`, "Pass a value" and the list join rule · The corrections screens put a label key beside a value outside the sentence, and join the terms by hand with ", " and " → ": `StringDetail.tsx:92,127`, `CorrectionPickDialog.tsx:116,120`, `MyCorrections.tsx:54`, `OtherCorrectionsList.tsx:35`, `ReviewDetail.tsx:87,236`, `CorrectionEntryText.tsx:14,26`. A translator cannot move the value.
- 2026-12-07 · catalog-move · spec.md "Code does not change the case of catalog text" · `EditorFindBar.tsx:346` and `VariableMenu.tsx:147` lowercase a catalog label in code; the staff sentences in `RemoteWorldCard.tsx:177` and `CommunityCreationsBrowser.tsx` lowercase a catalog kind noun.
- 2026-12-07 · catalog-move · Q4 "no inline player-facing text" · Item icon names (`itemIcons.ts:90`, shown by `ItemIconPicker.tsx`) stay English with no ruling and no exemption.
- 2026-12-08 · spanish-translation · Ticket 01 rulings (sentence case, feature names included) · some Spanish drafts keep feature names capitalized inside labels (for example «Abrir Banco de pruebas»); about 40 strings need a sentence-case pass.
- 2026-12-12 · runtime-item-slots · "A switch clears Redo. Undo of a switch from the tray keeps it." · switching back to the first persona through the picker takes the undo path, so an item edit's Redo stays.
- 2026-12-13 · embedder-upgrade · "Part B: download and cleanup" · Turning off Semantic Search in the help window lets a running model download finish, also when nobody else waits for it; only Settings stops one.
- 2026-12-14 · on-device-downloads · "the features run from memory for the session" · when the browser can't store the files, Download in the list ends the Semantic Model that runs from memory. If that download fails, the features have no model until Retry.
- 2026-12-14 · on-device-downloads · "the new files go" · with Mentions Model on Big or Small, a newer version that arrives but does not start leaves its files on the device, and each session loads it again before the earlier version returns. The spec settles only Auto.
- 2026-12-14 · on-device-downloads · Q20 · a graphics card error that comes back as an ordinary failed read does not load the Character Mentions model again.
- 2026-12-14 · on-device-downloads · Q20 · a load of the Character Mentions model that never ends has no time limit, so nothing reports it.
- 2026-12-14 · on-device-downloads · Q19 · a model that loads again after a crash and then crashes on the same passage shows "Couldn't start the model", although it did start.
- 2026-12-15 · formaquestion-editor-gaps · ticket 17 and 22 · `option-cabin` (World Options) scored 9/15 in ticket 22's batch after 5/5 in both of ticket 17's; the cause is not known, and a head-to-head A/B ruled out ticket 22's change.
- 2026-12-15 · clock-edit · "A same-minute result stays on the list and lands nothing" · Such an entry tells the narrator "0 minutes passed" and the list shows "Waited" with an empty span.
- 2026-12-20 · local-map · Q14–Q18, pan feel · a pan pushed past its limit does not move on the way back until the pointer makes up the overshoot; the clamp works on the offset from the grab point.
- 2026-12-06 · seasonal-menu · ticket 06 cap room · The list root and viewport take no pointer events while the room is open, so a click on empty list area falls through; not checked live.
- 2026-12-20 · auto-backup · ticket 11 · World details show "Downloaded" with no date for a default world that a downloaded copy replaced.
- 2026-12-10 · discord-help-bot · Q46 · a bot pair whose question was edited during the answer call stays unchecked, so it is never searchable.
- 2026-12-10 · discord-help-bot · Q46 · reconcile compares the server clock of logged bot posts with Discord's clock, so a post made during the read-back can be removed if the server clock runs behind.
- 2026-12-23 · skills · close review, player · With **Thinking** on, the narrator is not told that a Skill failed at Send.
- 2026-12-23 · skills · close review, player · A requirement on your own Skill can name an entity you have not met yet.
- 2026-12-23 · skills · close review, player · Two entities you have not met can share one label, so "No target here" does not say which one it means.
- 2026-12-23 · skills · close review, player · After a stopped turn the Skill comes back, but its log line stays.
- 2026-12-23 · skills · close review, author · Deleting an Effect or a Body leaves the rows that a Link overrides.
- 2026-12-23 · skills · close review, author · Giving a Skill to a copy of another author's library entity marks the copy as a local replacement.
- 2026-12-23 · skills · close review, author · Test Code does not list the items that a script gives or takes.
- 2026-12-23 · skills · close review, author · The Test Bench says "Miss" in one place and "Missed" in another.

### Tools and tests

- 2026-12-03 · prepare-speed · ticket 03, Seen, not fixed · The hooks mutation list `verify_landing.py` stops at its entry `inert needs main ahead of the marker`, whose text is no longer in `ticket_landing.py`, so the later entries do not run.
- 2026-12-04 · view-test-cost · ticket 01, Seen, not fixed · The hooks mutation list `verify_target_branch.py` stops at its entry `claiming session recorded`, which names no line, so the later entries do not run.
- 2026-12-20 · local-map · e2e/local-map-pan.spec.ts, pan-limit test · failed once in a full 42-test run (7.0 min, machine under load) and passed alone (34.7 s); likely a timing wait.
- 2026-12-14 · on-device-downloads · e2e/settings-downloads.spec.ts · "Download, Cancel and the end of a download" failed in 2 of 8 runs on a busy machine and passed 8 of 8 alone. Its sample needs 5 s of a 15 s limit while the default worlds import blocks the page.
- 2026-12-14 · on-device-downloads · e2e/downloads-circle.spec.ts · "a download shows from the list, from its setting and from the start of a session" failed in 4 of 20 runs on a busy machine, also without the change under test. It needs 17 to 31 s of a 30 s limit.
- 2026-12-16 · turn-replay · Q15 · No test fails when the stat re-roll's put-back restores turn notes before memory rows.
- 2026-12-16 · turn-replay · Q16 · No test makes a land-replay On Call run throw, so the re-roll's failure put-back on that path rests on reading the code.
- 2026-12-20 · save-actions · Ticket 04, cases keep their assertions · The reshaped supporter-copy case "stamps a save written before the world's marker read answers" is not proven to still catch its bug, and the game view suite's three call-identity checks left with the calls.
- 2026-12-22 · opening-setup · a persona's stats as the switch left them · No case covers On First Obtain stat changes, or traits that an item grants, on a switched-away persona when a page-one regenerate moves the item.
- 2026-12-05 · script-landing · Q38 · `movedVerbs` in src/lib/scriptMemory.ts drops a replayed row verb aimed at a pin the player changed; removing the drop turns no test red.
- 2026-12-05 · translation-corrections · story 49, "see who accepted each correction and when" · After a correction ships, no route and no screen gives its decider; the export report drops `decidedBy`, so tracing a shipped change needs the database.
- 2026-12-05 · translation-corrections · Testing Decisions, "Mounted client components with the network stubbed" · `src/test/correctionsServer.ts` accepts what the server refuses (a second pending, a duplicate, unchanged text, placeholders, an own vote, confirm on English, the agreement's version and hash, paging, `FLAG_SELF`), so a changed server code or its params turns no client test red.
- 2026-12-05 · translation-corrections · "The plural forms of one key are one string" · Three rules group plural forms: the tooling takes any form suffix, ordinal included; the pick needs a sibling `_other`; the server refuses ordinal form names. They agree on today's catalog only. A lone `_other` key would make the pick send an unknown key, and a first ordinal key would fail the snapshot upload.
- 2026-12-05 · translation-corrections · Q23, the term list · A plural term arrives as `forms`, the client types it as a string, and `StringDetail.tsx:127` and `CorrectionPickDialog.tsx:116` would print `[object Object]`. The term list is empty today.
- 2026-12-05 · translation-corrections · ticket 10, the tooling's copy of the server's text check · `placeholderProblem` lacks the server's 2,000-character cap, so the export can write a text that the server would refuse on a send.
- 2026-12-07 · catalog-move · ticket 25 "the call's own arguments only" · The guard's callee exemption also passes a string in the receiver of an exempt call (`eslint.literal-guard.js:380-394`, and the selector form at 294); no hit today.
- 2026-12-07 · ticket-flow-speed · Q20 · The repeat audit after 50 or more tickets is not run; it also measures Q16 (batched reads) and Q26 (the queue).
- 2026-12-07 · ticket-flow-speed · Q48 · Prepare gives back a carried edit to another ticket's file that was claimed after the entry, and the take then skips it, so that ticket's landing can refuse with "has changes besides the claim" (from reading the code, not reproduced).
- 2026-12-07 · ticket-flow-speed · Q36 · The flaky rule compares with the latest earlier line that has a tree, so it skips a dirty-tree run in between and can list a test too often.
- 2026-12-08 · type-edit-fanout · eslint.type-only-module.js · inline `import { type X }` passes and stays emit-free only while tsconfig lacks verbatimModuleSyntax; turning that on would let a JS-emitting import through.
- 2026-12-08 · spanish-translation · Ticket 03 rulings (engine screen stub) · the Overflow Check reaches the engine landing by reading the call stack for `builtinTextPresets`; a rename or bundling makes the screen fall back to its web state with no failure.
- 2026-12-10 · probe-viewer · Q13 · the retrieval header records only `reasoning_effort` and the context window as samplers, and the page never shows the request's own temperature and penalties.
- 2026-12-10 · probe-viewer · Q13 · the retrieval header hashes the default narration and summary prompts, not the prompt text the app actually sent, so a world with its own prompt records the wrong hash.
- 2026-12-10 · probe-viewer · "Every data point has a hover tooltip" · the home table's Probe, Model and Arms cells and the arm column headings have no tooltip, and the input box has only a generic one.
- 2026-12-15 · gate-server-lane · Q19 tile probe · fmctl's tile probe takes the claim lock briefly, so a self-run that claims at that moment can read the lane as busy.
- 2026-12-15 · gate-server-lane · Q14 · untracked `.env*` files never reach the server, so a gate that reads one passes locally and fails or differs on the server.
- 2026-12-15 · gate-server-lane · ticket 05 · the runner sends nothing while it builds the bundle, so a build over 30 s drops a healthy claim and re-queues the run locally (measured build: 9 s).
- 2026-12-23 · skills · close review, tests · No test covers Skills on a library persona or an added entity, or a trait script that ends after a Stop.
- 2026-12-23 · skills · close review, code · `ownerOf`, `holderOf` and the `grants` fields are each written out in two to four files, and two types share the name `SkillScene`.

### Not sorted yet

- 2027-01-01 · packed-save-files · One damaged packed record never affects another · Loading a damaged packed save from another world shows the message for an unreadable world, because `savedLibraryPersonaId` migrates the save before the decode (`src/lib/gameActions/saveActions.ts`). The throw was run; the message was read from the source.
- 2026-12-31 · script-names · When a kind is certain · A member that only a location has gives no name after `args.from`, `args.to` or `opening.owner`. So a rename or a stat move misses `args.to.present[0].stats.Trust` (`entityOrPlace` in `src/lib/statCodeResolver.ts`).
- 2026-12-31 · script-names · Suggestions · The editor suggests no members after `args.from.`, `args.to.` and `opening.owner.`, and `stats` there has no card (`src/lib/statCodeResolver.ts`).
- 2026-12-31 · turn-participants · Out of Scope, Q4 · After an earlier rename, Memory Digests compares stored names when it picks the old turns to send in full, so it can miss a turn (`src/lib/turnBanding.ts`). Read from the source, not run.
- 2026-12-31 · turn-participants · ids on an edited turn · An edit of a turn with no turn id, from a save made before v2.0, can save the id of a character that a later turn introduced (`isIntroducedAfter` in `src/lib/adoptedIds.ts`). Read from the source, not run.
- 2026-12-31 · script-name-cards · Q2 · Compared text gets no card when its owner has no name, or when a later owner has the same name and lacks the entry. It hits a stat, trait or placeholder of an entity, a placeholder of an item or dictionary, and a dictionary entry, because `keyName` in `src/lib/codeTextReading.ts` finds the owner again by name. Read from the source, not run.
- 2026-12-31 · script-name-cards · Which card a name gets, ids · An entity id before `.diary` works in play but has no card and no Find All Uses line (`isUnknownEntry` in `nameCard`, `src/lib/codeCards.ts`). Read from the source, not run.
- 2026-12-31 · script-name-cards · Which card a name gets, Same Name · Compared text that fits two nested placeholders under two parents shows a clash, and the spec has no rule for that case (`listsOf` in `src/lib/codeTextReading.ts`).
- 2026-12-30 · script-landing-order · the item and Effect call order (Q4) · An equip that needs a stat that an earlier Effect call raises is refused, also when a later Script makes the equip, because the Script's item check doesn't read that Effect; the log names the reason, and the code before the spec did the same.
- 2026-12-30 · world-editor-renders · Redraw table, typing and Find rows · The redraw test has no row for a letter typed with the Test Bench open or a Find search running, and its row for a Find hit covers only the Scripts tab (`src/test/redrawRows/`).
- 2026-12-30 · world-editor-renders · ticket 12, rename criterion · The rename test reads only the list and the detail, not the Test Bench, Find or a script box (`src/views/WorldEditor.renameParts.test.tsx`).
- 2026-12-28 · script-chain-gates · Q16 · A kept Stop still lands weather that a switch Script set when Before the AI gave the item that grants its trait, because the held writes keep that weather (`landOnLatest` in `src/lib/turnPipeline/scriptLandingBetweenTurns.ts`). It is older than the spec. Read from the source, not run.
- 2026-12-28 · script-chain-gates · Q17, G2 · When one Option renames a character and makes the old name an alias of another one, the turn can mark the renamed character as met (`untaken` in `src/lib/castNames.ts` compares main names only). Read from the source, not run.
- 2026-12-28 · server-test-timing · user story 19 · A test file that skips all its tests on server-pc is listed as failed with reason `exit 2`, so the tile's failed count includes two files that are not red (`time_file` in `~/.claude/hooks/timing_worker.py`).
- 2026-12-28 · server-test-timing · Results, one source for each file · A `not settled` server run replaces the file's latest settled run, so `--slow` falls back to the main PC or suite time (`server_times` in `~/.claude/hooks/timing_slow.py`); read from source, no record has it now.
- 2026-12-28 · view-lifetimes · Implementation, Order · The cleanup between turns can put an unsent turn's entity Hides and sent list back over a roll back (`cleanupBetweenTurns` in `src/lib/gameActions/turnLandingActions.ts`). It is older than the spec. Read from the source; no reachable path was found.
- 2026-12-27 · player-stores · Default world marks; Q11 · A default world that is stored and marked as deleted can come back when the player deletes it while startup is still reading the library (`loadDefaultWorlds` in `src/services/WorldStorageService.ts`): the delete adds no new mark, and the old one is then cleared. It needs a second tab or a slow read. Read from the source, not run.
- 2026-12-27 · player-stores · user story 15; Mascots are two halves · An auto backup does not report a Mascot image whose stored row is gone, so it reads as full and can rotate out an older backup that holds the image (`skipped` counts only `unreadable` in `src/lib/backupWrite.ts`). An Avatar with no file works the same way. Read from the source, not run.
- 2026-12-26 · test-timing · The hook · The FormamorphServer and StandAndFight gates never name a new test file that has no solo check, because only formamorph's test gate writes `newTestFiles` in its note. A new file that first runs in a full suite there goes unnoticed.
- 2026-12-26 · gate-list · D9 · A move check treats a Media List Layered Image that only the Map Background uses as unused, so a move that breaks its rule goes through (`rigSubjects` in `src/lib/gates.ts`). It needs imported or hand-edited data.
- 2026-12-25 · viewed-gates · D11 · A location's lock line resolves its chips with the world's pins, so it can differ from the Traits tab when a character's own Pin sets the name (`src/lib/inPlayWorld.ts`). Read from the source, not run.
- 2026-12-25 · viewed-gates · Q6 · Four cases of the panel render guard take 5.4 to 6.2 s each, over the 5.0 s view budget (`src/views/GameViewer.panelRenders.test.tsx`).
- 2026-12-24 · setup-and-offers · D48 · When setup or the notice started the Semantic Model download, turning off the last setting that uses the model does not stop it, and Formaquestion's Semantic Search can then turn on by itself. Read from the source, not run.
- 2026-12-23 · setup-gates · Q9, D11 · A player who selects Start Game before a picked library persona has loaded starts without that persona's default traits, and the start can be one that the persona closes. Read from the source, not run.
- 2026-12-23 · setup-gates · Implementation, Enter World · Enter World still lists the start facts for its placeholder pins by hand (`draftPins` in `src/views/EnterWorldFlow.tsx`); `setupTraitWorld` could supply them. Nothing is wrong today.
