# 01: Waiting Saves and Old Narration at a Load

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. Saves, sends, narration streams and audio that wait or run must end correctly while a load applies. The late narration writes have no reproduction yet.

**What to build:** a load ends the old story's unfinished work, and none of that work reaches the loaded story or another save (spec: Q11, Q12; stories 6, 10, 23, 28, 29; Order).

Today, a save that waits for a script can write the loaded story into the old story's slot. The save then reports success. A temporary test reproduced this with the real save actions. The late narration writes were only read in the code, so reproduce each one with a failing test first. If one can't happen, report that to the spec session.

**Shared pieces this ticket owns:** the load's call to the existing preview stop, the load's reset of the narration reveal, and the rule that a stream writes nothing after its play ends. Ticket 02 calls the same preview stop and reveal reset from the roll back and the regenerate.

- [x] The failing test comes first: a save over one slot waits on a hold that ends with the play, then another save loads. The slot must not hold the loaded story. *Verified: Red first in `saveActions.test.ts`: the slot held the loaded story. Green for a load of the open world and of another world.*
- [x] That waiting save writes the old story and its world as they stood at the press. It does not set the loaded game's save name and adds no line to its log. A failed write still shows the save-failed toast. *Verified: Same tests, plus "shows the toast when a waiting save fails to write".*
- [x] With no load, a save that waits for a script still records the state after the script. *Verified: "waits for outside actions to go idle" records the clock the script moved. "records the state after the cleanup of a Stop" covers a Stop that ends the wait.*
- [x] An autosave that waits at a load writes the turn it already captured. *Verified: "writes the turn a waiting autosave captured".*
- [x] A send that waits at a load never runs. *Verified: `turnActions.test.tsx` "sends nothing when a loaded save replaces the play it waited in", and `saveActions.test.ts` "never runs a waiting panel action".*
- [x] The load clears the held panel actions right after the loaded state is in, before it aborts anything. The load still runs in one block with no wait inside, after the decode (ADR-0025). *Verified: "clears the waiting panel actions right after the loaded state is in, before it aborts anything" reads the order. The mutation that clears after the play's abort fails it.*
- [x] A load stops a slash-command preview, its quotes and its timer. *Verified: "stops a command preview with its quotes and its timer" runs the real preview stop inside the real load.*
- [x] After a load, the narration text, the history, the scene list, the images and the choices stay the save's own, and no live reasoning of the old turn arrives. Tests cover a preview, a canceled stream, held choices, a late choices stream and late sentence rewrites from During AI Output scripts. *Verified: Red first in `turnTransport.test.ts` ("a stream that outlives its play") and `saveActions.test.ts` (reveal, held choices). The review found one more write: an action still being embedded landed in the loaded history. `turnActions.test.tsx` "an action the embedding model still reads" was red first too.*
- [x] A stream that outlives its play still stops its own read-aloud and quote reading. *Verified: "stops its read-aloud and quotes as the play ends".*
- [x] A load stops read-aloud. Audio still being made for the old story never plays. The voice settings and the voice model stay. *Verified: `TTSModal.test.tsx` "stopped by a loaded save": audio still being made never plays, and the next reading uses the chosen voice with the same model.*
- [x] A load that fails changes nothing: waiting work, narration and read-aloud continue. *Verified: "still runs the waiting panel actions, and saves what they left, after a load that fails". The "changes nothing" load tests compare the port effects, which include the three new stops.*
- [x] Changelog fragment `docs-internal/changelog.d/view-lifetimes-01.md` covers the waiting save. *Verified: The fragment is in this commit.*

For you: load another save while the story is read aloud. The old voice stops, and the next read-aloud uses the same voice.

Out of this ticket: the lifetime table and the other values a load leaves behind (02). Images that still encode, and a save already being written when the load applies (spec, Out of Scope).

## Landed

`save` captures twice: at the press, and again after the wait when no load came. It compares the `outsideActions` generation, so a load that applies as the wait ends still gets the press state.

A Stop while the embedding model reads the action had the same fault as a load. One check in `assembleNarration` covers both.

`playSignalOf(run)` in `runControl.ts` replaces five copies of the play signal.

**Not verified**

- No run in the app. Nobody has heard the real voice stop.
- No test in the tree covers the three GameViewer lines that wire the preview, the reveal and the voice to the load. A mounted test proved them during the build. Q9 allows no new mounted test, so it was removed.
- A save whose state fails to capture after a load ended its wait has no test.

**For you**

- Load another save while the story is read aloud. The old voice stops, and the next read-aloud uses the same voice.
