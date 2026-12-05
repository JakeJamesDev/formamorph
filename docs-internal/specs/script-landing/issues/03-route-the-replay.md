# 03: Route The Replay

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency and a replay that reads refs its callers set between runs. A drifted read passes the gates unseen. Prior art: Turn Landing ticket 02.

## What to build

A stat re-roll and a choices re-roll replay their scripts through the Script Landing. The re-rolls behave exactly as before.

- Replay is a second mode. The module names each step the mode skips, as the Turn Landing does.
- The quiet form lands nothing and returns what the run left. The landing form lands as the live turn does.
- A replay run takes the pre-turn read with a base from the replay run before it. The values replay callers set between runs today (location, scene, Effect clock, turn number, memories, met ids, generic media) become fields of that run's read.
- The run inputs that exist today carry over: the silent prompt host, replayed answers, choices only, replayed, triggers only, and the replay of a saved During AI Output run.
- The quiet replay's own settle moves into the mode.
- From ticket 02's landing: two replay paths land in the live mode today and take the replay mode here. They are the landing replay's before runs and On Call writes, and the stat re-roll's After the AI batch. The port's mode input exists and no branch reads it yet.
- Every difference between live and replay is kept as a named mode difference. This ticket fixes none; tickets 07 and 08 do.

## Acceptance criteria

- [x] Both re-rolls replay through the module; the game view holds no hand-kept set-up for a replay run. Narrowed by Q26: every replay run takes the `replay` mode and reads its replay values as read fields (`ReplayFrame` → `ReplayView`); the view keeps the sequence and the ref writes.
- [x] An interface test lands one run in the live and the replay mode and compares the port calls; the differences are exactly the named ones. `lands one run as the live mode does; the port calls differ only where a replay takes its run inputs`.
- [x] An interface test shows a quiet replay makes no port commit and returns what the run left. `makes no port commit and returns what the run left…`.
- [x] An interface test shows a choices-only run returns the scripts' choices and lands nothing. `returns the scripts’ choices from a choices-only run and lands nothing`.
- [x] The existing re-roll tests pass unedited. 28 mounted re-roll and replay files, 419 tests, green; no test file outside the new one changed.
- [x] The text-pin read is checked: whether a replayed script's text can resolve under the live code pins with a visible effect. The finding, with an example or the reason it cannot differ, goes in the Landed section for the spec session's triage. From source; see Landed.
- [x] World and save `.json` shape unchanged. No type in `src/types` changed.
- [x] No changelog fragment: nothing a player can see changed.

For you: re-roll the stats of a turn in a world with a before box and an After the AI script, then re-roll its choices, and check both read as before.

## Landed

**The mode (Q26):** `ScriptLandingMode` is `'live' | 'replay'`. `SCRIPT_MODE_STEPS` in `scriptLanding.ts` names each difference for `live`, `replay` and `quietReplay`; `runScriptRun` reads `assembledOnly`, `replayQuietly` reads `asksPlayer`. A landed replay makes the same port calls as a live run; it differs only where it takes run inputs (replayed answers, replayed writes, triggers only, choices only, a saved output run's writes). The quiet form commits nothing, reads no stop input (its caller checks the re-roll signal after), and settles over the held items. The live mode still honors a re-roll signal when one is passed, as ticket 02's test asserts; no live caller passes one.

**Routed to the replay mode:** the landed before box and start scripts (`runBeforeAI`), each landed On Call write, the stat re-roll's output run (`landOutputRun`) and its After the AI batch (through the Turn Landing port's `applyStatChanges` and `runStatCode`), and every quiet run of the choices re-roll, its choices-only After batch included.

**Refs the view still writes, and who still reads them (for ticket 04):**

| Ref | Readers outside the replay's own runs |
|---|---|
| `scriptLocationRef` | Effect ticks, item events, switch runs, the Tool-script source |
| `scriptSceneRef` | the same four |
| `scriptBookRef` | the same four; also the Turn Landing's `setScriptBook` |
| `turnReadRef` | the same four (`currentTurnRead`); also the Turn Landing's `patchTurnRead` |
| `turnMemoriesRef` | the same four |
| `turnMetRef`, `metEntitiesRef` | the same four (`metIdsNow`) |
| `effectTimeRef` | the same four; the inventory step at each write (`inventoryAt().effectTime`) and the land helpers, for replay runs too; the Turn Landing's `setEffectTime` |

The stat re-roll's After batch leaves the book and the Effect clock to the refs, since the Turn Landing writes them.

**Text pins (Q10 table), from source, not run:** they can differ visibly, in the choices re-roll. A replayed run resolves text (dictionary entry values, place names, item names in money) under the live Code Pins in both branches of the assembly: `resolvePH` when the run's Options match the render's, else `pinsFor(live.codePins)`. The stat re-roll lays the pre-turn pins live first, so its replay matches the live turn. The choices re-roll lays nothing, so its replay reads the pins the turn ended with. Example: an After the AI script `turn.choices = [dictionaries.Lore.entries.Gate.value]; placeholders.Mood.value = "angry";` with the entry value "The gate is {Mood}." The live turn shows "The gate is calm."; a choices re-roll shows "The gate is angry."

**Kept as is, named by the review:** the quiet settle reads the frame's Effect clock when the run starts, where it read the ref after the run; they differ only after a Stop, whose result is dropped. The stat re-roll's After batch reads the met list the re-roll laid, not the ref at call time; nothing writes it in between. A choices-only run now also computes what it left; a throw there would turn into "not run".

**A later step (Q26):** moving the replay's sequence into the module would need the waits (`awaitLandedWrites`) and the gate read (`statGatesOffAt` over the pre-turn daypart and weather) as port entries, and it would leave the live turn's sequence of the same runs in the view.

**Tests:** `scriptLanding.replay.test.ts`, 8 tests. Six guards were reinstated once each and turned their tests red: the replay view, the quiet settle, the run inputs, the re-roll signal, the settle-failure result, and `assembledOnly`.

**Not verified:** nothing unticked. The text-pin example was not run.

**For you:**
- Re-roll the stats of a turn in a world with a before box and an After the AI script, then re-roll its choices, and check both read as before.
