# Mounted Script Test Sort (Ticket 09): 663 cases in 61 files

Every mounted game-view test case that defines a script, sorted by ticket 09 (rulings Q7, Q18, Q37, Q38). Each line: the verdict, the case and its line before the cut, and the reason or the replacement test.


keep: not a landing assertion 144, keep: needs React 482, keep: only cover of a module path 16, DELETE 21

### GameViewer.rerollMemory.test.tsx (33 cases; cut cases)
- keep: needs React | "follows the re-rolled stats, and comes back with them" (l.135) | The view calls withoutTurnMemory and rolls back meets before the replay, and the turnLanding.memory fake only copies that wiring. This is the basic replay-memory proof.
- keep: needs React | "lands the replayed before box's memory, and an item script's once" (l.151) | The item script is reached through the view's Inventory pass in the re-roll. No interface test covers an item script's memory in a replay.
- keep: needs React | "keeps what an On Call Tool wrote, whose script does not run again" (l.162) | The view's tool path records the On Call memory on the stored turn. turnLanding.memory uses a hand-made record, so a missing save there would not show.
- keep: needs React | "gives the replayed scripts the memories and the met characters of the turn's start" (l.178) | Reads the replay frame's memories and met list, which the view builds (setReplayFrame / scriptMemoriesOf / metIdsOf).
- keep: needs React | "leaves memory texts the player edited or deleted, and an edited pin, as they are" (l.196) | The deletion goes through turnTextEdits (`script:<id>:1`), and the view maps it to the deleted list. turnLanding.memory › "keeps a pin the player edited, and one they deleted, through two re-rolls" passes `deleted` in directly.
- keep: needs React | "puts the turn's memory back when stopped, and keeps a note the player wrote meanwhile" (l.209) | Uses the Stop button and a player edit made while the request runs.
- keep: needs React | "puts the turn's memory back when stopped after the re-roll stored its own" (l.223) | Stop while a re-roll's prompt is open.
- keep: needs React | "leaves an item script's pin and named memory as the player changed them" (l.244) | Same item-script route through the view's Inventory pass as line 151.
- DELETE | "keeps the memory of a turn saved before the record" (l.256) | Existing: "turnLanding.memory.test.ts › keeps the memory of a turn saved before the record, whatever the replay writes".
- DELETE | "keeps the turn's time and place when a replayed script writes others" (l.268) | Existing: "turnLanding.memory.test.ts › change no hours, Effect end, weather, place, offer or discovery" (no passTime, moveClock or moveByCode step; timeDelta kept).
- keep: needs React | "undoes an edit the re-rolled script does not make, and makes it again" (l.298) | The view's port `landMemoryWrites` maps an edit to turnTextEdits and to the undo record. turnLanding.memory only checks the call arguments, and memoryUndo tests the helper without the port.
- keep: needs React | "undoes a Custom line's edit the re-rolled script does not make, and makes it again" (l.298) | The port's branch for notes (memoryNotes). Only cover of that mapping.
- keep: needs React | "undoes a removal the re-rolled script does not make, and makes it again" (l.298) | The port's removal branch (turnTextEdits deleted).
- keep: needs React | "undoes a Custom line's removal the re-rolled script does not make, and makes it again" (l.298) | The port's branch for removing a note.
- keep: needs React | "undoes a keep verdict the re-rolled script does not make, and makes it again" (l.298) | The port's verdict branch (memoryPins).
- keep: needs React | "undoes a drop verdict the re-rolled script does not make, and makes it again" (l.298) | The port's verdict branch (memoryPins).
- keep: needs React | "lands a verb only the re-rolled script makes, and an item script's once" (l.317) | An item-script verb in a replay, plus the port's record of the edit.
- keep: needs React | "leaves a row the player edited, whatever the re-rolls' scripts do" (l.330) | The view works out `playerChanges` from turnTextEdits. turnLanding.memory hands those changes in directly.
- keep: needs React | "leaves a row the player edited as a Custom line, whatever the re-rolls' scripts do" (l.330) | The view works out playerChanges from memoryNotes.
- keep: needs React | "leaves a row the player restored, whatever the re-rolls' scripts do" (l.330) | The view works out playerChanges from a removal the player undid.
- keep: needs React | "leaves a row the player re-judged, whatever the re-rolls' scripts do" (l.330) | The view works out playerChanges from memoryPins.
- keep: needs React | "leaves a row the player changed, whatever a re-rolled item script does" (l.345) | Item-script route through the view's Inventory pass.
- keep: needs React | "follows a pin the turn made and another script of it rewrote" (l.354) | A pin and a script edit of that pin in one turn, recorded through the port's landMemoryWrites. No interface test pairs the two. Unsure, so kept.
- DELETE | "leaves pin A as the player changed it, and rewrites no other pin in its place" (l.367) | Existing: "scriptMemory.test.ts › takes out the line of a changed pin by its call, wherever its note stands" and "› leaves a line whose call made another pin of the turn". The view's only part is the withoutTurnMemory call, which line 135 keeps covered.
- DELETE | "leaves pin B as the player changed it, and rewrites no other pin in its place" (l.367) | Same as row A: "scriptMemory.test.ts › takes out the line of a changed pin by its call, wherever its note stands".
- keep: needs React | "lands and undoes the verbs of a turn stopped after its narration" (l.381) | Stop during a live turn's stat request, then re-rolls.
- DELETE | "gives no memory to a turn saved before the record that held none" (l.404) | Existing: "turnLanding.memory.test.ts › keeps the memory of a turn saved before the record, whatever the replay writes" (no scriptMemory field in the patch) and "scriptMemory.test.ts › starts no record on a turn saved without one".
- DELETE | "changes no row of a turn saved before the record" (l.417) | Existing: "turnLanding.memory.test.ts › keeps the memory of a turn saved before the record, whatever the replay writes" (asserts that landMemoryWrites does not run).
- keep: needs React | "puts the rows back when stopped at the stat request, with the row the player changed meanwhile" (l.429) | Stop, plus a player change during the request.
- keep: needs React | "puts the rows back when stopped after the re-roll landed its own" (l.444) | Stop while a prompt is open.
- keep: needs React | "re-rolls the same from a loaded save" (l.463) | Save and load through GameplayContext.
- keep: needs React | "reads the memories and the met characters of the turn's start" (l.476) | The view's choices-re-roll frame (memories, met).
- keep: needs React | "reads the live memory on a turn saved before the record" (l.497) | The view picks live memories when the turn has no record.

### GameViewer.scriptPrompts.test.tsx (11 cases; keep file)
- keep: needs React | "holds the turn on the confirm line, and the script reads the pick" (l.68) | DOM prompt group, the waiting state and a toast.
- keep: needs React | "names the wait on the status strip while the question is open" (l.82) | Status strip DOM.
- keep: needs React | "keeps each tell with its turn, pages it with that turn, and never sends it" (l.96) | DOM tells, paging, and the request bodies.
- keep: needs React | "replaces a turn’s tells with the re-rolled ones on Regenerate Stats" (l.120) | DOM tells after a re-roll, through the prompt UI.
- keep: needs React | "cancels the open prompt on Stop, so the stopped turn ends" (l.138) | Stop button.
- keep: needs React | "cancels an open prompt when the game unmounts" (l.152) | Unmount.
- keep: needs React | "stores nothing more when the game unmounts during the landing" (l.163) | Unmount. The view must raise the mounted signal. "scriptLanding.landing.test.ts › lands nothing once the view unmounted, or the re-roll’s own signal fired" covers only the module side.
- keep: needs React | "shows the Before image while the turn waits, then above the narration, and the After image below it" (l.203) | DOM image order.
- keep: needs React | "saves the image with its sentence when the reply lands, and draws it after that sentence" (l.234) | DOM drawing at the anchored sentence.
- keep: needs React | "keeps none of a stopped reply’s images (Q4)" (l.244) | Stop during the reveal.
- keep: needs React | "replays the images on Regenerate Stats, and puts them back when the re-roll is stopped" (l.262) | Stop during a re-roll, plus DOM order.

### GameViewer.lockedLocation.test.tsx (11 cases; keep file)
- keep: not a landing assertion | "shows the Locked text and leaves the player where they were" (l.81) | Travel gate on the List. No script.
- keep: not a landing assertion | "travels there once unlocked" (l.88) | Travel gate. No script.
- keep: not a landing assertion | "never move the player into a locked place" (l.96) | Router and narrated move.
- keep: not a landing assertion | "moves them there while it is open" (l.103) | Router.
- keep: not a landing assertion | "refuses a place that locked after the offer (Q56)" (l.112) | Move-to chip.
- keep: not a landing assertion | "moves the player while the place stays open" (l.124) | Move-to chip.
- keep: needs React | "lets a script's location.move carry the player in (Q3)" (l.135) | The view's port moveByCode skips the travel gate, so the fault is in the port mapping.
- keep: needs React | "unlocks the place once a script writes the Option the gate reads (Q4)" (l.142) | Panel output: the Change Location list reads the Option the script landed, like the ruled "reads rule for a gate an Option change opens".
- keep: not a landing assertion | "still tells the narrator about who lives inside" (l.153) | AI context.
- keep: not a landing assertion | "never starts in a locked starting location" (l.172) | Start pick.
- keep: not a landing assertion | "starts there once it is unlocked" (l.177) | Start pick.

### GameViewer.choicesRerollStop.test.tsx (16 cases; keep file)
- keep: needs React | "puts the turn’s choices back at the press (bare reply)", with no choices script (l.204) | Stop during a choices re-roll.
- keep: needs React | "puts the turn’s choices back at the press (partial reply)", with no choices script (l.204) | Stop, with a partial stream already rendered.
- keep: needs React | "puts the turn’s choices back at the press (bare reply)", with a choices script (l.204) | Stop.
- keep: needs React | "puts the turn’s choices back at the press (partial reply)", with a choices script (l.204) | Stop.
- keep: needs React | "shows the turn’s choices when the player pages back and forward, and once a newer turn passes it", with no choices script (l.216) | Paging and page snapshots.
- keep: needs React | "shows the turn’s choices when the player pages back and forward, and once a newer turn passes it", with a choices script (l.216) | Paging and page snapshots.
- keep: needs React | "writes nothing when the before run the Stop found open ends" (l.238) | A stopped re-roll's run ends late.
- keep: needs React | "writes nothing when the after run the Stop found open ends" (l.238) | Same race.
- keep: needs React | "writes nothing into a turn sent after it, when its before run ends under that turn" (l.248) | A stopped re-roll races a newer turn.
- keep: needs React | "writes nothing into a turn sent after it, when its after run ends under that turn" (l.248) | Same race.
- keep: needs React | "shows nothing of a new turn’s scripted choices before its scripts set them" (l.274) | Render timing.
- keep: needs React | "leaves a script run between turns the finished turn to read, while the stopped replay is still open" (l.296) | A panel toggle while a stopped replay is still open. The view chooses which turn the switch run reads.
- keep: needs React | "lands the switch run of a player’s trait toggle that was open at the Stop" (l.306) | A between-turns run racing a Stop.
- keep: needs React | "lands the switch run of a player’s trait toggle that ended while the re-roll ran" (l.306) | Same race.
- keep: needs React | "lands nothing and puts nothing back over a save loaded while the re-roll ran" (l.322) | A load through GameplayContext racing a re-roll.
- keep: needs React | "leaves the AI context entries of a loaded save alone" (l.338) | Load from save plus the view's debug turns.

### GameViewer.rerollStatGates.test.tsx (29 cases; keep file)
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by an Option after the AI" (l.144) | The gates the re-roll runs under come from the view (sentGates / gatesOver).
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched on by an Option after the AI" (l.144) | Same, view gates.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched on by a trait after the AI" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by a stat after the AI" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off during the output" (l.144) | Same, plus the view's output gates (gatesOver).
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by an After script that adds an hour" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by an Option in the before box" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched on by an Option in the before box" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: toggled by an Option in the before box" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by an Option in a start script" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched on by a trait in the before box" (l.144) | Same.
- keep: needs React | "applies the regen and the penalty the turn applied, twice: switched off by a stat in the before box" (l.144) | Same.
- keep: needs React | "reads the clock and start hour the turn was sent at" (l.155) | The view passes gameTime and calendar into the re-roll.
- keep: needs React | "reads the weather the turn was sent under" (l.165) | The view's frame weather feeds the gates.
- keep: needs React | "reads a gate that an Effect opened from the before box" (l.174) | Gates from the view's frame.
- keep: needs React | "reads a gate that an Effect beside a trait opened from the before box" (l.174) | Same.
- keep: needs React | "reads a gate that an Option shut in an On Call Tool" (l.190) | Gates from the On Call result the view saved.
- keep: needs React | "reads a gate that a stat shut in an On Call Tool" (l.190) | Same.
- keep: not a landing assertion | "asks about the stats the turn did" (l.202) | The stat request body, not a script landing.
- keep: needs React | "gives the replayed After script the regen the turn gave it, the entity stats included" (l.209) | Regen under the view's gates feeding the replay read.
- keep: needs React | "replays the before box under the weather the turn started with, in a stat re-roll" (l.232) | Ruled keep (Q14 block).
- keep: needs React | "replays the before box and the After batch under the weather the turn started with, in a choices re-roll" (l.243) | Ruled keep (Q14 block).
- keep: needs React | "runs an Each Turn script under the landed weather, in the turn and its stat re-roll" (l.254) | Ruled keep (Q14 block).
- keep: needs React | "counts every hour under the gates the landing started with, in the turn and its re-rolls: shuts it, with no wait" (l.276) | Gates the view captures when the landing starts (Q40).
- keep: needs React | "counts every hour under the gates the landing started with, in the turn and its re-rolls: shuts it, with a render during the wait" (l.276) | A render lands during the wait.
- keep: needs React | "counts every hour under the gates the landing started with, in the turn and its re-rolls: opens it, with no wait" (l.276) | Same gate capture.
- keep: needs React | "counts every hour under the gates the landing started with, in the turn and its re-rolls: opens it, with a render during the wait" (l.276) | A render lands during the wait.
- keep: needs React | "gives a choice script the same list as the turn: switched off after the AI" (l.304) | The view's choices-re-roll frame and gates.
- keep: needs React | "gives a choice script the same list as the turn: switched off in the before box" (l.304) | Same.

### GameViewer.bookToggles.test.tsx (6 cases; keep file)
- keep: needs React | "puts a shipped-off book a Before the AI script switches on in this turn’s narration" (l.113) | The same turn's narration request must read the landed loreToggles (refs and request timing).
- keep: needs React | "takes an on book’s entries out of the next request once a script switches it off" (l.123) | The next request reads the view's lore state.
- keep: needs React | "lands an entry write on a library book the player added, and leaves the library record and the save’s copy as they were" (l.133) | Persistence: the DictionaryStorageService store and runtimeDictionaries.
- keep: not a landing assertion | "finds an entry of a library book the player added" (l.157) | Dictionary lookup Tool. No script.
- keep: needs React | "skips a book a script switched off" (l.164) | The lookup Tool reads the view's lore state.
- keep: needs React | "restores the book’s earlier state after a rewind past the writing turn" (l.187) | Rewind in the chat layout UI.

### GameViewer.betweenTurnLoop.test.tsx (6 cases; keep file)
- keep: only cover of a module path | "ends within the switch total, with one warning" (l.102) | The loop runs through the switch runs an Item Instance commit fires (a known uncovered path), and the total spans those passes. statCodeTurn.nestedSwitch covers only one runStatCodeTurn.
- keep: needs React | "leaves the next action a full total" (l.114) | The total resets per player action, and the view decides where an action starts.
- keep: only cover of a module path | "ends within the item total, with one log line" (l.124) | Same commit-fired switch loop. Also checks the item-total log line reaching logEntries.
- keep: only cover of a module path | "counts the switches a batch of item events fires" (l.136) | An unequip event fires a switch, which loops through Item Instance commits. Uncovered path.
- keep: only cover of a module path | "ends within the switch total when a turn’s script starts it" (l.154) | A live turn hands the loop to between-turns commit-fired switch runs. Uncovered path.
- keep: only cover of a module path | "lands the item, and its item events and the switch it grants fire" (l.174) | The grant switch (Sworn) fired by the Item Instance commit is the uncovered path. "scriptLandingBetweenTurns.test.ts › lands a switch run’s inventory write through one Item Instance commit" stops before it.

### GameViewer.rerollPlaces.test.tsx (4 cases; keep file)
- keep: needs React | "reads the cast as the before box and the After the AI batch read it" (l.105) | The view builds the frame's places and inScene (replayViewOf). Close to the ruled rerollCast keeps.
- keep: needs React | "has the followers beside the player in the before box" (l.127) | The Go chip plus the view's frame positions.
- keep: needs React | "reads the place the turn began at, then the place its After the AI batch stood at" (l.148) | The frame location and the startLocationId the view passes.
- keep: needs React | "gives a choice script the same places in a choices re-roll" (l.159) | The view's choices-re-roll frame.

### GameViewer.rerollStarvation.test.tsx (4 cases; keep file)
- keep: needs React | "costs the Health the turn cost: fed past the threshold" (l.88) | The view builds the pre-turn threshold stats (thresholdStatsOf). This is also the only cover of the health penalty, a known uncovered module path.
- keep: needs React | "costs the Health the turn cost: starved past the threshold" (l.88) | Same.
- keep: needs React | "counts a stat whose name chip resolved to Hunger before the turn pinned it to another value" (l.98) | thresholdStatsOf resolves names under the pins the turn started with, in the view.
- keep: needs React | "gives a choice script the same list as the turn" (l.120) | The view's choices-re-roll frame plus the penalty.

### GameViewer.rerollBarDeltas.test.tsx (1 cases; keep file)
- keep: needs React | "holds the bar deltas the turn held" (l.71) | statDeltas.held is panel output that the view puts back after a re-roll. "scriptLanding.landing.test.ts › adds up across the start, before and output runs" covers the live sum, not the replay or the switch-run share. Unsure, so kept.

### GameViewer.memoriesRead.test.tsx (1 cases; keep file)
- keep: needs React | "reads the ledger’s live rows oldest first, the deleted row absent, verdicts and the Custom line in place" (l.71) | The view hands its ledger (pins, turnTextEdits, notes) to the between-turns read. "memoryView.scriptMemories.test.ts › lists the live rows oldest first, the deleted row absent, verdicts and the Custom flag on the right rows" covers only the transform.

### GameViewer.pay.test.tsx (22 cases; keep file)
- keep: not a landing assertion | "moves the stat once, and the stat request omits it while the Inventory pass is due" (l.102) | Inventory pass pay and stat request shape; no script
- keep: not a landing assertion | "charges once when the stat pass names the stat anyway" (l.112) | pass vs stat pass dedupe; no script
- keep: not a landing assertion | "charges once across a stats re-roll" (l.117) | the re-roll does not re-run the Inventory pass; no script
- keep: not a landing assertion | "settles income with no payer" (l.128) | pass pay
- keep: not a landing assertion | "never reads the player as income: a name of the player pays" (l.133) | pass pay name reading
- keep: not a landing assertion | "charges every played entity by name: a library persona plays beside the Custom Persona entity (Q81)" (l.140) | pass pay owner resolution; no script
- keep: not a landing assertion | "refuses what the player cannot afford: state unchanged, a diagnostic, and no toast" (l.153) | pass refusal and toasts
- keep: not a landing assertion | "runs the pass in a world with a Currency and no items" (l.161) | pass gating
- keep: not a landing assertion | "runs no pass for a name-only Currency alone" (l.167) | pass gating
- keep: not a landing assertion | "keeps the stat in the request of a world with no Currency that names it" (l.173) | stat request shape
- keep: not a landing assertion | "pays with change through ordinary ops, and the item fires its When Lost script" (l.180) | about paying with change. The coin's When Lost script is only the trigger, and the ruled keep GameViewer.inventoryPass already covers how the pass commit reaches item runs
- keep: not a landing assertion | "adds a bounty as coins" (l.188) | pass pay
- keep: not a landing assertion | "refuses a payment the items cannot cover, and moves none" (l.193) | pass refusal
- keep: not a landing assertion | "pays from a save made before paying existed" (l.199) | save shape and load
- keep: needs React | "settles both from a stat Currency" (l.223) | the fault is what the commit stacks the pass pay over (the before box the view holds). The script's own pay landing is covered by statCodeTurn.currencies and statCodeTurn.inventoryChain
- keep: needs React | "refuses the pass pay the script's pay left too little for" (l.228) | same: the pass must read the before box's funds, which is view or commit state, not a Script Landing order
- keep: needs React | "settles both from an Items Currency, spending the change the script made" (l.233) | same; the script-to-script spend of change is covered by statCodeTurn.inventoryChain "lets a later script spend the change an earlier one made"
- keep: not a landing assertion | "moves items and item together, and the items fire their When Lost script" (l.249) | buy at commit; When Lost reach is covered by the ruled inventoryPass keep
- keep: not a landing assertion | "counts a stated price over Value" (l.256) | buy pricing
- keep: not a landing assertion | "refuses what the player cannot afford: neither moves, a diagnostic, and no toast" (l.261) | buy refusal
- keep: not a landing assertion | "moves a stat and the item once, across a stats re-roll" (l.270) | the re-roll does not repeat the buy; no script
- keep: not a landing assertion | "pays the player for a sale" (l.282) | sale

### GameViewer.changeDots.test.tsx (12 cases; keep file)
- keep: not a landing assertion | "marks Stats after a turn changes a stat, and only Stats" (l.98) | rail dot DOM
- keep: not a landing assertion | "marks Traits after a script takes a trait" (l.109) | asserts the rail dot; the After script is only the source of a trait change
- keep: not a landing assertion | "marks Inventory after the inventory pass gives an item" (l.117) | rail dot
- keep: not a landing assertion | "clears only the dot of the tab the drawer opens" (l.126) | rail dot
- keep: not a landing assertion | "adds none for a change to the tab the open drawer shows, and marks the drawer's other tabs" (l.141) | rail dot
- keep: not a landing assertion | "adds none for a change made while the panel is docked" (l.152) | rail dot
- keep: not a landing assertion | "clears a dot when the rail switches the open drawer to its tab" (l.163) | rail dot
- keep: not a landing assertion | "clears the dot of the tab the panel docks on, and keeps the others for the next collapse" (l.177) | rail dot
- keep: not a landing assertion | "clears Traits when the panel docks on Traits in place of a missing Stats tab" (l.193) | dock tab fallback; the script only grants the trait
- keep: not a landing assertion | "adds none for a change to a stat the player never sees" (l.206) | rail dot for a hidden stat
- keep: not a landing assertion | "starts a loaded game with none, on the loaded state" (l.216) | load
- keep: not a landing assertion | "starts a game with none" (l.231) | new game

### GameViewer.effects.test.tsx (11 cases; keep file)
- keep: not a landing assertion | "lists the Effect on the Effects tab with its stat and time left, and logs its start" (l.57) | item use from the panel; no script
- keep: not a landing assertion | "undoes the use: the Effect Copy and its +5 go" (l.74) | Since Last Turn undo; no script
- keep: needs React | "lands a script’s apply through the settle: the copy, its +5, its trait and its log line" (l.100) | the module only hands `landEffects` the writes (order covered by scriptLanding.landing.test.ts › "lands an After the AI run’s writes in one order"). The Effect Copy, modifier, trait grant and "Steady started" log come from the view's port mapping of `landEffects`
- keep: not a landing assertion | "ends once the turn's time passes its end, and gives back its +5" (l.115) | Effect expiry at the commit; the Before script only advances the clock
- keep: not a landing assertion | "works from an item use with no list row, log line, tooltip or popup naming it" (l.166) | Hidden Effect DOM; no script
- keep: not a landing assertion | "ends and gives back its +5 with no log line naming it" (l.191) | Hidden Effect expiry; the script only advances the clock
- keep: not a landing assertion | "lists the visible ones in the picked entity's Effects card, and none in its Inventory card" (l.223) | panel DOM
- keep: not a landing assertion | "lists the visible ones in the entity's popup" (l.236) | popup DOM
- keep: not a landing assertion | "shows the Effects tab in a world with Effects and no items, and no Inventory tab for an entity's Effects" (l.252) | tab visibility
- keep: not a landing assertion | "ends on time and gives back its value" (l.270) | out-of-scene Effect expiry; the script only advances the clock
- keep: not a landing assertion | "sends the player's and the In Scene entities' told Effects in the narration request, a Hidden one marked" (l.298) | narration prompt

### GameViewer.clockAdvance.test.tsx (9 cases; keep file)
- keep: needs React | "shows a Before the AI advance in the narration prompt, and the commit counts it once" (l.118) | the view threads the before box's clock (`turnClockRef`, `codeView`) into the narration prompt and into the After run's clock input
- keep: needs React | "shows a Planning On Call advance in the narration built after it" (l.130) | On Call runs are prepared and landed by the view's `onCallRunner` closure, outside the Script Landing
- keep: not a landing assertion | "charges the clock, regen and starvation once for a Before and an On Call advance together" (l.142) | the commit charges the clock, regen and starvation once
- keep: needs React | "shows an advance to a later Tool call in the same request" (l.156) | the view's On Call land rebuilds `executeTool` / the Tool Snapshot
- keep: needs React | "shows an advance the narration made in the prompts after it" (l.168) | the view rebuilds the choices prompt after an inline On Call
- keep: needs React | "starts a later On Call run at the time an earlier advance reached" (l.179) | the view hands `prepareTurnStartCode` `turnClockRef` as `elapsedHours`; the read's clock is the caller's input
- keep: needs React | "puts the clock back to turn start on a regenerate, so the turn charges it once" (l.190) | regenerate resets the view's turn clock
- keep: needs React | "writes the narration at the place a Planning On Call move put the turn" (l.207) | the view's On Call land sets `turnLocation`
- keep: needs React | "sends the narration request byte-equal when the Planning call wrote nothing" (l.216) | view request building when the run wrote nothing

### GameViewer.openingAction.test.tsx (8 cases; keep file)
- keep: not a landing assertion | "holds page one as the live text, over a past game, and through a save and reload" (l.112) | TTS text store
- keep: not a landing assertion | "writes the cue an Opening Action start sent, edited or not" (l.128) | save field; the script is only defined
- keep: not a landing assertion | "writes the drawn cue on an untouched Opening Action start" (l.134) | save field
- keep: needs React | "writes an empty cue on an Opening Narration start, and a reload reads it empty" (l.141) | a save and reload carry the cue through React contexts into the re-roll's `turn.action`. The pure read is covered by scriptAction.test.ts › "reads empty on an Opening Narration start, and a blank narration counts as none"
- keep: needs React | "reads it on a stats re-roll after a reload" (l.155) | the saved cue reaches the replay read through the view after a reload
- keep: needs React | "reads the cue a full re-roll sends, which replaces the saved one" (l.165) | the full re-roll replaces the saved cue, then save, reload and replay read
- keep: needs React | "reads the drawn opening on a save written before the field" (l.180) | fallback for an older save at load, then the replay read
- keep: not a landing assertion | "sends turn 2 the same bytes before and after a reload, with the stand-in and never the cue" (l.193) | history and request bytes

### GameViewer.emberwatchItems.test.tsx (6 cases; keep file)
- keep: not a landing assertion | "as non-Rogue Albus: gives only the Rogue in the cast the extra items, tracks purses and not an empty shopkeeper, and shows the balance in the Inventory tab" (l.79) | bundled-world content: Placement seeding, purse tracking and the Inventory tab Money list
- keep: needs React | "gives the bonus once when the player regenerates the opening" (l.92) | the view's Regenerate Narration path on page one must not re-land the start runs
- keep: only cover of a module path | "lands the Custom Persona's purse and bonus on a library persona" (l.103) | a library persona plays the Custom Persona owner, and its start-run item writes land in the player's slot. statCodeTurn.persona covers only stat and trait reads under a library persona, and no interface test lands item writes under one. A replacement would need the setup-pick owner state, which is doubtful
- keep: only cover of a module path | "pays a library persona what a script pays the Custom Persona owner" (l.112) | same path: `currencies.Coin.pay(null, owner, …)` from the Custom Persona's trait lands on `you`, not the Wanderer entity. No interface test covers it
- keep: not a landing assertion | "gives a Custom Persona no extra items for a Human Paladin build" (l.128) | guards the bundled world's authored scripts and picks
- keep: not a landing assertion | "gives a Custom Persona both bonuses for a Halfling Rogue build" (l.133) | guards the bundled world's content

### GameViewer.stagedOnCall.test.tsx (5 cases; keep file)
- keep: needs React | "puts the character and storyboard passes at the place the move set" (l.98) | the view's On Call land sets the turn location and marks the staged context stale
- keep: needs React | "shows a stat write in the stat values of the passes after it" (l.110) | the view's `codeView` rebuild feeds the later staged prompts
- keep: needs React | "shows a clock advance in the time of the passes after it" (l.120) | the view's turn clock reaches the staged prompts
- keep: needs React | "shows a character pass write in the storyboard built after it" (l.131) | same wiring for a character-pass Tool
- keep: needs React | "sends every staged request byte-equal when the call wrote nothing" (l.140) | view request building

### GameViewer.routineGates.test.tsx (4 cases; keep file)
- keep: not a landing assertion | "opens on the Routine a setup pick applies" (l.104) | Routine placement
- keep: not a landing assertion | "opens on the fallback Routine without the pick" (l.111) | Routine placement
- keep: not a landing assertion | "leaves every place-based reader, stays in the known-entity readers, and runs his stats and script" (l.119) | the Routine gate checked across every reader. The script global is one reader, and the view hands it its cast
- keep: not a landing assertion | "reads him here once the pick holds his Routine" (l.141) | Routine gate readers

### GameViewer.entityEnabledGate.test.tsx (3 cases; keep file)
- keep: not a landing assertion | "see no entity whose gate fails: presence, the AI requests and the script globals" (l.108) | the Enabled gate checked across readers. The cast is filtered before the read reaches the module; `assembleScriptRun` has no entity gate
- keep: not a landing assertion | "see it while its gate holds" (l.116) | same gate
- keep: not a landing assertion | "pauses while off and resumes where it paused, across a save and load" (l.125) | entity pause, Routine engine state and save

### GameViewer.rerollParity.test.tsx (1 cases; keep file)
- keep: needs React | "lands the stats and log lines the live turn landed" (l.66) | goes through the view's re-roll: the base it passes, the replay frame and the stat landing, against a live turn. Module-side parity is covered by scriptLanding.replay.test.ts › "lands one run as the live mode does; the port calls differ only where a replay takes its run inputs" and scriptLandingTurn.test.ts › "starts from the base a re-roll passes, not the stats as they stand", but those are not the view's wiring

### GameViewer.choicesWrite.test.tsx (20 cases; cut cases)
- keep: needs React | "show the scripted list once the After the AI batch lands, and the turn keeps the AI’s beside it" (l.140) | shown list (Gameplay choices) and the stored turn's aiChoices through the mounted landing; proof the live caller shows the module's choices
- DELETE | "hold the edits of two scripts in run order" (l.147) | existing "src/lib/turnChoicesWrite.test.ts › the After the AI batch’s choices › hands each script the list the scripts before it left"
- DELETE | "show the list the earlier scripts left when a later one fails as a bad write" (l.154) | existing "src/lib/turnChoicesWrite.test.ts › the After the AI batch’s choices › keeps the list the earlier scripts left when a later run fails as a bad write"
- keep: needs React | "show none after a script clears them, and the input box still takes an action" (l.161) | the input box staying enabled and a second Send with an empty list is DOM/view behavior
- DELETE | "stay the AI’s, with no AI field, when no script changes them" (l.171) | existing "src/lib/turnChoicesWrite.test.ts › the After the AI batch’s choices › is absent when no script changed the list" (the stored field via choicesPatch is also in "src/lib/turnPipeline/turnLanding.test.ts › landTurn — stat re-roll mode › puts the AI list back over a saved scripted one, and leaves choices alone otherwise")
- keep: needs React | "stay as stored with the player’s choices off, where the write drops" (l.179) | the Settings toggle reaching the run (choices-off input) is view wiring; the drop itself is covered by turnChoicesWrite "lists it as dropped at After the AI with the player’s choices off"
- keep: needs React | "keeps the shown list and the AI’s own through a save and a load" (l.189) | persistence through GameplayContext save/load
- keep: needs React | "start a stats re-roll’s choice writes from the AI’s list, twice in a row" (l.206) | the second re-roll reads the stored turn the first wrote back through history; which turn.choices the replayed batch reads is asserted by no interface test (unsure, kept)
- DELETE | "put back the AI’s list and drop its field when a stats re-roll’s scripts no longer change it" (l.215) | existing "src/lib/turnPipeline/turnLanding.test.ts › landTurn — stat re-roll mode › puts the AI list back over a saved scripted one, and leaves choices alone otherwise"
- keep: needs React | "start a stats re-roll from the draw Re-Roll Choices made" (l.226) | the choices re-roll's stored-turn write (aiChoices = the redraw) happens in GameViewer.handleRegenerateChoices
- keep: needs React | "shows the new draw once, with the script’s removal applied, and the turn keeps both lists" (l.249) | render timing (the draw stays off screen until the rerun lands) and the view reaching the choices-only quiet mode
- keep: needs React | "reruns a script that advances the clock over the hours the turn charged it" (l.261) | the rerun's clock (codeHours, codeEnd) is built in GameViewer.rerunChoiceScripts
- keep: needs React | "reruns a script that reads an Effect at the time left it read in the turn" (l.271) | the replay frame's effectTime is set by the view
- DELETE | "lands no stat write, trait switch or discover from the rerun" (l.286) | existing "src/lib/turnChoicesWrite.test.ts › in the choices-only mode › lands the choices write and drops a stat write, a trait switch, a discover and a memory" + "src/lib/turnPipeline/scriptLanding.replay.test.ts › the quiet replay › returns the scripts’ choices from a choices-only run and lands nothing"; the view's reach of the choices-only mode stays covered by line 249
- DELETE | "answers a confirm with false and shows no tell, and the script’s write after them lands" (l.301) | existing "src/lib/turnChoicesWrite.test.ts › in the choices-only mode › answers every player call at once and shows nothing, and the script runs on"
- keep: needs React | "reads the turn’s delta on the rerun, as the original run did" (l.316) | the rerun's asks come from the stored turn via replayedStatResponse + askedOver, called in GameViewer.rerunChoiceScripts
- keep: only cover of a module path | "reads it from the stored changes on a turn saved without its asks" (l.325) | only cover of replayedStatResponse's stat_changes fallback (src/lib/statRequest.ts:341 has no test); it sits outside the Script Landing, so no interface replacement
- keep: needs React | "puts the turn’s lists back when stopped" (l.341) | Stop button during the choices re-roll
- keep: needs React | "sends the plain request and runs no script" (l.356) | the view's choice of whether a choices re-roll reruns scripts at all
- keep: not a landing assertion | "are saved with the turn, and a stats re-roll replaces them" (l.369) | statAsks on the stored turn; the world has no script

### GameViewer.rerollStop.test.tsx (19 cases; keep file)
- keep: needs React | "restores the whole turn while the stat request runs" [with no before-box script] (l.214) | Stop button; the restore of the whole turn through GameplayContext
- keep: needs React | "restores the whole turn while the stat request runs" [with a before-box script that writes] (l.214) | same
- keep: needs React | "restores the whole turn while stat code runs, after the stat request answered" [with no before-box script] (l.227) | Stop during the run; the restore, then the late run must land nothing over it
- keep: needs React | "restores the whole turn while stat code runs, after the stat request answered" [with a before-box script that writes] (l.227) | same
- keep: needs React | "restores the whole turn when the stat request fails" [with no before-box script] (l.238) | failure-path restore in the view
- keep: needs React | "restores the whole turn when the stat request fails" [with a before-box script that writes] (l.238) | same
- keep: needs React | "brings the bar bands and chips back" (l.250) | bar bands and chips are view state (useStatDeltas)
- keep: needs React | "lands nothing from a before run the Stop found open" (l.262) | Stop button vs a run in flight; "scriptLanding.replay.test.ts › lands nothing from a replay whose re-roll signal fires while it executes" covers only the module half
- keep: needs React | "lands nothing from a eachTurn run the Stop found open" (l.262) | Stop button; the re-roll signal reaching Effect ticks is a stop input other than the play signal (known uncovered path)
- keep: needs React | "lands nothing from a item run the Stop found open" (l.262) | Stop button; the re-roll signal in item runs is a known uncovered stop input
- keep: needs React | "keeps the change an entity stat shows after the player edited the stat by hand" (l.271) | manual edit through GameplayContext vs the restore
- keep: needs React | "tells and asks nothing from the scripts that run on after the Stop canceled their question" (l.283) | Stop canceling a pending scriptPrompts question; view-held prompt wiring
- keep: needs React | "lands nothing from a switch run the Stop found open" (l.303) | Stop vs a detached switch run; a stop input other than the play signal
- keep: needs React | "lands no memory line of a switch run that ended before the Stop" (l.303) | the view's restore of memory after a switch run landed
- keep: needs React | "shows the turn as it was when the player pages back and forward" (l.320) | paging (setUserPage) and page snapshots
- keep: needs React | "writes nothing over a turn sent after it, and that turn stops whole" (l.344) | a stale re-roll racing a new turn
- keep: needs React | "leaves the next turn its own clock for the Effects it applies" (l.369) | a stale re-roll's replay frame (effect time) leaking into the next turn is view state
- keep: needs React | "lands nothing and restores nothing over a save loaded while the re-roll ran" (l.386) | a save load racing a re-roll
- keep: needs React | "lets a finished re-roll land once, with the stat changes on the stored turn" (l.399) | the stored turn and page snapshot after a full re-roll through the view

### GameViewer.eachTurn.test.tsx (16 cases; cut cases)
- DELETE | "runs once over a 3-hour rest, reading 180 minutes" (l.105) | NEW: runEffectTickRuns over the fake between-turns port with hours 3 and a tick script that writes args.minutes into a stat; assert the landed stat reads 180 (reinstate: hand `hours` in place of `Math.round(hours * 60)` at scriptLandingBetweenTurns.ts:263). The hours handed in are covered by "turnLanding.effects.test.ts › runs a held copy’s Each Turn script once, reading the turn’s final hours" and "reads the clock a code write set for its ticks too"
- DELETE | "runs once per copy of a Stack Effect" (l.111) | existing "src/lib/turnPipeline/turnLanding.effects.test.ts › Each Turn › runs expiry first: a copy that ended does not tick, and each scripted copy left ticks once, in ledger order"
- DELETE | "does not run for a Before the AI copy shorter than the turn, which ends at expiry" (l.118) | existing "src/lib/turnPipeline/turnLanding.effects.test.ts › Each Turn › never ticks a Before the AI copy shorter than the turn: it ends at expiry"
- keep: not a landing assertion | "ends a stack copy the turn outlasted, as the live turn did" (l.141) | Effect expiry and log lines in a stat re-roll (Turn Landing's Effect step); the script only advances the clock
- keep: not a landing assertion | "ends a extend copy the turn outlasted, as the live turn did" (l.141) | same
- keep: needs React | "runs the Each Turn scripts once more over the pre-turn state, as the live turn did" (l.151) | the tick must read the pre-turn state the view restores before the re-roll landing; a fake port cannot show the restore
- keep: needs React | "runs the Each Turn script of a copy the replayed Before the AI script applies, as the live turn did" (l.162) | the replayed before box's Effect write lands over the view-restored ledger, then ticks; the replay frame's effectTime is the view's
- keep: not a landing assertion | "matches the live turn when After the AI applies a stack copy again: stats, end times and log lines" (l.174) | Effect stacking end times and log lines (Turn Landing, Effect ledger), live vs re-roll parity
- keep: not a landing assertion | "matches the live turn when After the AI applies a extend copy again: stats, end times and log lines" (l.174) | same
- keep: not a landing assertion | "ends an After the AI copy relative to the final end time when that script changes the minutes, as the re-roll does" (l.193) | Effect end time vs the final turn end (R32), Turn Landing's Effect step
- keep: not a landing assertion | "matches the live turn when After the AI advances the clock past the end of the Refresh copy it applies again" (l.204) | Effect end-time math, Turn Landing
- keep: not a landing assertion | "matches the live turn when After the AI advances the clock past the end of the Stack copy it applies again" (l.204) | same
- keep: not a landing assertion | "matches the live turn when After the AI advances the clock past the end of the Extend copy it applies again" (l.204) | same
- keep: not a landing assertion | "ticks regen before and after the script that advanced the clock, as the live turn did" (l.223) | regen ticking across a code clock write (Turn Landing)
- keep: needs React | "ends a During AI Output copy relative to the final end time and never ticks it that turn, in the re-roll as in the turn" (l.233) | the view sets the replay frame's effectTime for the re-landed output writes (GameViewer replayToAfter)
- keep: needs React | "keeps a copy that a During AI Output script removed removed" (l.248) | the port's landing of stored output writes over the view-restored ledger; the Turn Landing Q10 interface test fakes that port

### GameViewer.inPlayWorld.test.tsx (9 cases; keep file)
- keep: not a landing assertion | "are in no position, presence or AI request" (l.91) | resolver gates on positions, presence and the AI request; no script
- keep: not a landing assertion | "reach every reader while on" (l.117) | same, on side
- keep: not a landing assertion | "are placed by no save load" (l.130) | save-load placement
- keep: needs React | "see no off entity or location: the script globals, the pins and the stat code cast" (l.175) | which world the view hands the module (useResolvedWorld) for the script globals
- keep: needs React | "see them while they are on" (l.186) | same, on side
- keep: needs React | "see an off runtime character in the script globals" (l.196) | the discovered cast the view feeds the read, filtered by the resolver
- keep: needs React | "see a runtime character while it is on" (l.205) | same, on side
- keep: not a landing assertion | "never starts in a location the resolver turns off" (l.218) | start pick
- keep: not a landing assertion | "starts there while it is on" (l.224) | start pick

### GameViewer.onCallItems.test.tsx (10 cases; keep file)
- keep: needs React | "reaches a During AI Output script through the game’s own landing" (l.118) | the On Call Tool's writes the view holds (LiveOutputSource) reaching the output run's read
- keep: needs React | "and a During AI Output script charge a stat Currency in full" (l.127) | same wiring: the On Call payment, then the output run's payment over it
- keep: needs React | "brings back its give and coin pay, each counted once" (l.150) | the stat re-roll's replay of the stored On Call writes is built in GameViewer (onCalled base)
- keep: needs React | "of a save with no saved item writes behaves as it did" (l.157) | old stored-turn shape through the view's replay
- keep: needs React | "gives a script the Item Instances a real After the AI run read, and its writes land nothing" (l.185) | the items for the choices rerun are assembled in GameViewer.rerunChoiceScripts
- keep: needs React | "reads an earlier script’s item effect once, alone" (l.203) | same: view-built held items and Item Effect ledger
- keep: needs React | "reads an earlier script’s item effect once, with an Inventory pass that settles again" (l.203) | same, plus the view's inventoryPassOver call
- keep: needs React | "reads the Inventory pass’s Currency payment, as the real run did" (l.219) | the view's inventoryPassOver in the choices rerun
- keep: needs React | "reads the item a During AI Output script wrote, from the turn's saved writes (Turn Landing Q43)" (l.228) | the view replays the stored output writes into the rerun's base
- keep: needs React | "checks an equip’s requirement against the turn’s stats, not the state the turn ended on" (l.240) | the settle world the view hands the quiet replay (gatedWorld/worldHolding over the replayed base)

### GameViewer.helpWorld.test.tsx (6 cases; keep file)
- keep: not a landing assertion | "gives a Tool nothing for an unmet entity or place" (l.72) | Formaquestion Player View registration
- keep: not a landing assertion | "gives a Tool the player description, never the AI description or an unseen alias" (l.78) | same
- keep: not a landing assertion | "keeps hidden and disabled stats out of a Tool's script state" (l.86) | Tool snapshot, not a Script Landing run
- keep: not a landing assertion | "keeps unmet entities and hidden stats and traits out of the code test's names" (l.94) | code test names
- keep: not a landing assertion | "gives the game lean the Player View and no item opener, so a world source is a plain name" (l.103) | help world shape
- keep: not a landing assertion | "reports a hidden stat to the code test as one the world does not have" (l.116) | Test Code report

### GameViewer.rerollOptions.test.tsx (104 cases; keep file)
- keep: needs React | "lands what the turn landed, twice: an earlier After script flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a later After script flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script and the before box flip, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box and an After script flip, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips ahead of the before box, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips ahead of the before box, with no entity, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, with no entity, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips, with no entity, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, with no entity, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an Effect that ends, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips beside a stat write, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips beside a stat write, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips beside a stat write, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips beside a stat write, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips behind a found item that grants the gated trait, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an After script moves an entity bound, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an output script takes the gated trait, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, an output script takes the gated trait, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips behind a found item whose granted trait runs a switch script, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an item script that gives the granting item, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box takes the gated trait, an After script flips, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an After script takes the gated trait, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips ahead of an item script, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an Each Turn script, starting true" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an earlier After script flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a later After script flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script and the before box flip, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box and an After script flip, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips ahead of the before box, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips ahead of the before box, with no entity, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, with no entity, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips, with no entity, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, with no entity, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an Effect that ends, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: a start script flips beside a stat write, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips beside a stat write, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips beside a stat write, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips beside a stat write, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips behind a found item that grants the gated trait, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an After script moves an entity bound, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an output script takes the gated trait, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, an output script takes the gated trait, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips behind a found item whose granted trait runs a switch script, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an item script that gives the granting item, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an output script flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an On Call Tool flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box takes the gated trait, an After script flips, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips, an After script takes the gated trait, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: the before box flips ahead of an item script, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "lands what the turn landed, twice: an After script flips ahead of an Each Turn script, starting false" (l.225) | stat re-roll Option replay: the view restores worldOptionValues and builds the turn's option values and replay frame (turnOptionValues, latestOptions, onCalled base) before the landing; the gated-trait and pin reads ride on that
- keep: needs React | "asks with the placeholder pins of the Options the turn had" (l.241) | the stat request text resolved under the turn's Option pins is built by the view
- keep: needs React | "asks with the placeholder pins of the Options the turn had, past a before box that wrote" (l.241) | same
- keep: needs React | "puts back an Option the player changed after the turn" (l.252) | a player edit through GameplayContext vs the re-roll's restore
- keep: needs React | "flips an Option once on a turn stopped after its narration, whatever the count of re-rolls" (l.261) | Stop button, then repeated re-rolls over the stored turn
- keep: needs React | "leaves the Options of a turn saved before its record as they are" (l.280) | old stored-turn shape through the view's replay
- keep: needs React | "starves as the turn did" (l.296) | starvation names resolved under the pre-turn pins in GameViewer.thresholdStatsOf
- keep: needs React | "offers what the turn offered: an earlier After script flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a later After script flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script and the before box flip, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box and an After script flip, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips ahead of the before box, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips ahead of the before box, with no entity, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, with no entity, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips, with no entity, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, with no entity, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips beside a stat write, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips beside a stat write, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips beside a stat write, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an After script flips behind a found item that grants the gated trait, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, an output script takes the gated trait, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, an output script takes the gated trait, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box takes the gated trait, an After script flips, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, an After script takes the gated trait, starting true" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an earlier After script flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a later After script flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script and the before box flip, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box and an After script flip, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips ahead of the before box, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: a start script flips ahead of the before box, with no entity, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, with no entity, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips, with no entity, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, with no entity, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips beside a stat write, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips beside a stat write, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips beside a stat write, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an After script flips behind a found item that grants the gated trait, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, an output script takes the gated trait, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, an output script takes the gated trait, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an output script flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: an On Call Tool flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box takes the gated trait, an After script flips, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module
- keep: needs React | "offers what the turn offered: the before box flips, an After script takes the gated trait, starting false" (l.310) | the choices rerun's read (pre-turn state, Option values, Inventory pass, On Call and output writes) is built in GameViewer.rerunChoiceScripts; only the quiet run is the module

### GameViewer.afterScriptPlaces.test.tsx (5 cases; keep file)
- keep: needs React | "reads the followers, the waiting entity and the pulled entity where the turn settled them" (l.123) | the places (book) the view hands the After batch's read once the turn settled its moves
- keep: needs React | "reads the routine of that same book: the pull’s hold, and no action for a follower or a waiting entity (Q225)" (l.140) | same book wiring, routine fields
- keep: needs React | "leaves a Tool call and an output script reading the followers joined at the move, and no pull (Q220)" (l.169) | which book the view hands the On Call and output reads vs the After batch
- keep: needs React | "shares its places with an item script the turn’s Inventory pass fires (Q227)" (l.197) | the item event run reads the view's frame book, not the moved live state
- keep: needs React | "reads the turn’s own places on a stats re-roll, whoever moved since (Turn Landing Q13, Q33)" (l.220) | replay view places built by the view (replay frame book)

### GameViewer.eachTurnLanding.test.tsx (6 cases; keep file)
- keep: needs React | "keeps the AI change and the regen of two turns, and of a stat re-roll" (l.108) | ruled keep: the Each Turn lost-write test (Turn Landing Q37)
- keep: needs React | "keeps what the After the AI script changed, its trait switch included, in both modes" (l.120) | the tick's readTraitState over the latest view state, not a stale render; "turnLanding.test.ts › lands over the stat and trait state the earlier steps left" fakes that port
- keep: needs React | "reads the Code Pin an earlier tick wrote" (l.134) | the port's readCode after awaitLandedWrites is the view's ref mapping; "scriptLandingBetweenTurns.test.ts › waits for the landed writes between two ticks, not before the first" covers only the wait
- keep: needs React | "reads the lore switch an earlier tick wrote" (l.134) | same
- keep: needs React | "reads the Option an earlier tick wrote" (l.134) | same, through the view's latest Option values
- keep: needs React | "reads the Option the After the AI script set" (l.145) | the view's Option values reaching the tick's read after the After batch landed

### GameViewer.routineReads.test.tsx (1 cases; keep file)
- keep: needs React | "read the same in play and in Test Code" (l.94) | parity of what the mounted view hands the read (book, routines, exits) against Test Code's read

### GameViewer.turnRead.test.tsx (16 cases; keep file)
- keep: needs React | "reads the trimmed action with its OOC brackets, one number across a turn’s timings, on the memories scale" (l.138) | turnReadRef is set in the view from `scriptActionFor(planInput)` and `closedTurns(history)`; scriptAction.test covers only the pure function, not that the view feeds it to every timing.
- keep: needs React | "reads the drawn opening on an untouched opening turn" (l.149) | the view picks the plan input on an untouched opening; scriptAction.test › "reads the drawn opening for the \"START GAME\" stand-in" covers only the function.
- keep: needs React | "reads the same action and number on the stats re-roll" (l.158) | the replay frame's `turn` is set by the view (setReplayFrame / turnReadRef patch).
- keep: needs React | "reads the opening cue again on a page-one stats re-roll" (l.169) | replay view field built by the view from history's opening stand-in.
- keep: needs React | "reads the same action and number on the full re-roll" (l.179) | full re-roll path's turn read is view wiring.
- keep: needs React | "reads turn 0 and an empty action on a toggle before the opening turn" (l.193) | number comes from the view's `betweenTurnsRead`; only the blank action is module (`uncausedTurn`).
- keep: needs React | "reads the last turn that ended and an empty action on a toggle between turns" (l.199) | same: `betweenTurnsRead` in the view.
- keep: needs React | "reads that turn’s action and number on a switch a script fires inside the turn" (l.207) | the in-turn switch reads the view's live `turnReadRef` through the port mapping.
- keep: needs React | "reads the rewritten page and the choices in order at After the AI, and empty at the earlier timings" (l.217) | narration/choices are patched into turnReadRef by the view (`patchTurnRead`, EMPTY_REPLY).
- keep: needs React | "reads no choices at After the AI with the player’s choices off" (l.225) | `underChoicesSetting` with `choicesEnabledRef` is view state.
- keep: needs React | "reads the re-rolled turn’s page and choices on a stats re-roll’s After the AI run" (l.232) | replay frame turn built by the view (`turnReply(prev)`, GameViewer.tsx:2464).
- keep: needs React | "reads empty on a switch a stats re-roll’s Before the AI script fires" (l.243) | replay frame's turn read at the before timing is view wiring.
- keep: needs React | "reads empty on a toggle before the opening turn" (l.255) | `betweenTurnsRead` in the view.
- keep: needs React | "reads the last turn’s page and choices on a toggle between turns" (l.261) | `betweenTurnsRead` reads history in the view.
- keep: needs React | "reads no choices on a toggle between turns once the player turns choices off" (l.268) | settings ref read in the view.
- keep: needs React | "reads the turn’s page and choices on a switch an After the AI script fires" (l.276) | live turnReadRef through the port mapping.

### GameViewer.actionList.test.tsx (13 cases; keep file)
- keep: not a landing assertion | "shows no tray until a panel action runs" (l.78) | Action List tray UI.
- keep: needs React | "undoes a use: the instance, the item effect and the script’s write all return" (l.86) | ruled keep (ticket 04 caller proof).
- keep: not a landing assertion | "collapses three uses into one row and undoes one at a time" (l.102) | row merging and undo count.
- keep: needs React | "leaves no entry for an unequip right after the equip, and runs no unequip script" (l.115) | the view's cancel-instead-of-unequip decides that no item run is reached; which UI action reaches which mode.
- keep: not a landing assertion | "keeps the notes and narration the player wrote after the action through an undo" (l.128) | undo scope over notes/narration.
- keep: needs React | "holds the next panel action and the undo until the item scripts finish" (l.141) | disabled buttons while the panel run is tracked (render timing, DOM).
- keep: not a landing assertion | "counts shown and hidden entries, and folds with the chevron" (l.151) | tray UI.
- keep: not a landing assertion | "reloads the entries, hidden flags and counts, and undo still restores" (l.176) | Action List persistence through save/load.
- keep: not a landing assertion | "lists a global stat edit hidden, with the Stats icon and both values, and counts it as hidden" (l.230) | manual stat edit, no script.
- keep: not a landing assertion | "lists an entity stat edit, and showing it counts it as told to the AI" (l.239) | manual stat edit.
- keep: not a landing assertion | "merges a drag into one entry; undo restores the live value and the page snapshot" (l.247) | manual stat edit.
- keep: not a landing assertion | "undoes an entity stat edit in the page snapshot too" (l.259) | manual stat edit.
- keep: not a landing assertion | "locks the stat fields while a turn runs" (l.269) | field lock UI.

### GameViewer.switchScript.test.tsx (10 cases; keep file)
- keep: needs React | "runs on the player’s switch-on and switch-off, and the write lands at once" (l.90) | ruled keep.
- keep: needs React | "runs when the turn’s settle turns a trait off whose stat gate closed" (l.102) | the view's call of `runTurnSettleRuns` (GameViewer.tsx:6227) with its trait states is the only reach of a settle switch run.
- keep: needs React | "locks the panel actions and undo until the player answers (Q43)" (l.128) | DOM lock while the run's prompt is open.
- keep: needs React | "land on the latest turn when the player toggles the trait" (l.151) | `landOnLatestTurn` is the view's port onto history and memory notes.
- keep: needs React | "land on the turn whose settle switched the trait off" (l.161) | settle runs awaited so the turn's snapshot holds them: view timing plus port mapping.
- keep: needs React | "land once, with the batch, for a switch a Before the AI script makes" (l.175) | a double landing (batch path and between-turn path) can only arise in the view's wiring.
- keep: needs React | "does not run for a setup pick, nor on a load of a save" (l.186) | which callers reach the switch mode.
- keep: needs React | "reads player for the toggled trait and rule for the sibling it turned off and its cascade" (l.210) | `player` depends on the view passing `toggled` (GameViewer.tsx:6306); the module cause logic is in statCodeTurn.switchCause.test.
- keep: needs React | "reads rule for a gate that closes at the turn’s end" (l.231) | goes through the view's settle call; module side already in statCodeTurn.switchCause.test › "reads rule for a switch nothing named, as a settle, an Option or a persona change passes it". Weakest keep here: could merge into the line 102 case.
- keep: needs React | "reads rule for a gate an Option change opens" (l.240) | ruled keep.

### GameViewer.inventoryPass.test.tsx (9 cases; keep file)
- keep: not a landing assertion | "asks whether they move while a recent turn names them, and never discovers them again" (l.105) | presence and move asks; the script only sets up a discovery.
- keep: not a landing assertion | "holds a character the narration names from a reachable place, at the player’s place" (l.132) | presence; empty script.
- keep: needs React | "lands the story's item, fires its When Gained script, and stores the operations on the turn" (l.150) | ruled keep (the call reach).
- keep: not a landing assertion | "skips a give to an entity elsewhere" (l.161) | Inventory pass target check; empty script.
- keep: needs React | "replays the pass and the After the AI script's item write once each" (l.168) | the replay of the pass and the item write order is the view's re-roll orchestration (`inventoryPassOver` over the replay, GameViewer.tsx:2570).
- keep: needs React | "lands a give to an entity the turn discovered, as the live turn did" (l.187) | the replay frame's discovered cast is view-built (rerollCast family).
- keep: not a landing assertion | "lands the pass where the turn stood after the player takes a suggested move with Go" (l.195) | pass location on re-roll; the script is empty.
- keep: not a landing assertion | "lands a give to a character the narration calls over from the place around the player, as the live turn did" (l.218) | presence plus pass; empty script.
- keep: needs React | "lands a give to an entity that moved in this turn, as the live turn did" (l.236) | the replay frame's positions after the before box's move are view-built.

### GameViewer.lateLanding.test.tsx (13 cases; keep file)
- keep: needs React | "lands nothing of a turn that waits on an After the AI question" (l.171) | save load through contexts mid-turn; prompt cancel.
- keep: needs React | "lands nothing of a turn whose %s run is open" [before] (l.184) | the load-session signal is the view's; module stop tests cover only the signal given.
- keep: needs React | "lands nothing of a turn whose %s run is open" [after] (l.184) | same.
- keep: needs React | "lands nothing of a turn whose %s run is open" [item] (l.184) | same.
- keep: needs React | "lands nothing of a turn whose %s run is open" [eachTurn] (l.184) | same.
- keep: needs React | "leaves a turn sent in the loaded save alone when the old turn unwinds" (l.199) | a stale turn's closure racing a newer turn.
- keep: needs React | "keeps the turn running when the load fails" (l.223) | load failure path in the view.
- keep: needs React | "streams nothing of a narration into the loaded story" (l.239) | streaming into history, no script assertion.
- keep: needs React | "lands whole before another turn can start, with its %s run held" [after] (l.253) | Stop button and the send lock.
- keep: needs React | "lands whole before another turn can start, with its %s run held" [item] (l.253) | same.
- keep: needs React | "lands whole before another turn can start, with its %s run held" [eachTurn] (l.253) | same.
- keep: needs React | "cancels a question the landing asks after the Stop at the next press" (l.278) | Stop button presses and prompt UI.
- keep: needs React | "keeps the lines a between-turn run left while it ran" (l.294) | a between-turns run racing a stopped turn's landing onto history.

### GameViewer.memoryVerdicts.test.tsx (7 cases; keep file)
- keep: needs React | "lands forget, pin, edit and remove on the pins and the text edit layer, and the Memory Manager shows them" (l.137) | `landMemoryWrites` is the view's port onto pins and the text edit layer, plus Memory Manager DOM.
- keep: needs React | "drops a pin on a Custom line and edits it in place" (l.157) | port mapping onto memory notes.
- keep: needs React | "runs the Before and After scripts of one turn over one capture, whatever the panel does between them" (l.169) | a panel change racing a live turn; the capture is held by the view.
- keep: needs React | "lands a switch run’s verdict at once, and its edit of a Custom line before the first turn" (l.190) | between-turns port mapping of memory writes.
- keep: needs React | "lands a %s World Tool’s forget when its turn commits" [call] (l.211) | the Tool path's memory writes reach the commit through the view.
- keep: needs React | "lands a %s World Tool’s forget when its turn commits" [after] (l.211) | same.
- keep: not a landing assertion | "keeps the verdict and the edit after a rewind past the turn that wrote them" (l.245) | rewind semantics over pins and edits; the script only produces the state.

### GameViewer.rerollCast.test.tsx (5 cases; keep file)
- keep: needs React | "replays the before box over the cast the turn started with, and keeps the character" (l.111) | ruled keep (whole file).
- keep: needs React | "replays the After batch of a choices re-roll over the cast the turn started with" (l.121) | ruled keep.
- keep: needs React | "reads an earlier character with the player’s edit, and not the one the turn discovered" (l.133) | ruled keep.
- keep: needs React | "leaves out an earlier character the player deleted since the turn" (l.146) | ruled keep.
- keep: needs React | "reads the cast at send for a turn sent with a listed action" (l.163) | ruled keep.

### GameViewer.choicesHold.test.tsx (5 cases; keep file)
- keep: needs React | "shows no choice and keeps the input box locked until the batch lands, then shows the scripted list once" (l.80) | render timing of choices and the input lock.
- keep: needs React | "shows and keeps the AI’s own list when Stop lands before the batch does" (l.89) | Stop button.
- keep: needs React | "holds the list when the only box that names turn sits on an entity’s stat" (l.100) | DOM hold decision and lock.
- keep: needs React | "holds the AI’s list too when the script only reads turn.action" (l.112) | DOM hold.
- keep: needs React | "shows the AI’s list once the narration lands, and the input box unlocks with it, before the batch lands" (l.122) | render timing.

### GameViewer.choicesRerollTools.test.tsx (3 cases; keep file)
- keep: needs React | "fires the After Tool call again, so a script that reads its write edits the new list as it did the old" (l.82) | the choices re-roll's Tool replay is orchestrated in the view (`replayToAfter("quiet")`, GameViewer.tsx:2559).
- keep: needs React | "writes nothing of the Tool into the game" (l.89) | the Tool replay runs in the view's quiet path before the module's quiet run; scriptLanding.replay.test › "returns the scripts’ choices from a choices-only run and lands nothing" covers only the module's run, not the Tool replay.
- keep: needs React | "leaves a Tool’s own choices write out of the turn and the new list (Turn Reply Q21)" (l.98) | live and re-roll choices list through the view.

### GameViewer.statDescriptor.test.tsx (1 cases; keep file)
- keep: needs React | "reads the band each side of a crossing, previous resolved with the pins the turn started under" (l.83) | the re-roll half goes through the view's pre-turn replay frame (pins), the same fault family as the ruled-keep rerollTextPins; module side partly in scriptLanding.textPins.test › "resolves a replay's text under the base's pins, not the pins the render holds".

### GameViewer.tellNarrator.test.tsx (16 cases; keep file)
- keep: not a landing assertion | "ends the narration request with the wrapper and the shown entries, and no request hears the hidden one" (l.122) | Action List request text; no script involved
- keep: not a landing assertion | "keeps the bare action in history, so the next turn does not repeat the block" (l.135) | history and request text
- keep: not a landing assertion | "closes the list on send and shows it on the sent page, the hidden row marked Only You" (l.146) | tray and sent-page DOM
- keep: not a landing assertion | "sends with an empty action box only while the list has a shown entry" (l.162) | Send button gating
- keep: not a landing assertion | "records each turn’s list, and only the newest keeps its snapshots (Q34)" (l.178) | sentActions record
- keep: not a landing assertion | "keeps the listed actions applied and reopens the list, waiting for Send" (l.198) | regenerate flow and panel actions
- keep: not a landing assertion | "reopens the entries with their hidden flags, and undo works on them" (l.220) | tray undo
- keep: not a landing assertion | "sends what the player changed before the resend" (l.237) | request text and record
- keep: not a landing assertion | "re-sends at once when the turn had no list, as before" (l.252) | regenerate flow
- keep: needs React | "starts Regenerate Stats from the state at send, the listed actions applied (Q53)" (l.266) | the base the view hands the stat re-roll must hold a between-turns item script's write (Calm 90) made before the send; replay base built in the view
- keep: not a landing assertion | "does not reopen a list on a rollback" (l.282) | rewind flow
- keep: not a landing assertion | "tells nothing with thinking on, needs a typed action, and marks the sent rows Only You (Q10, Q32)" (l.298) | request text and DOM
- keep: not a landing assertion | "tells nothing from the Chat layout, and records the entries as untold (Q31)" (l.310) | Chat layout record
- keep: not a landing assertion | "re-sends a Chat regenerate at once, the listed actions kept and untold (Q55)" (l.325) | Chat regenerate
- keep: not a landing assertion | "keeps the listed actions on every Chat regenerate of the turn, the record unchanged (Q15, Q55)" (l.337) | Chat regenerate record
- keep: needs React | "starts Regenerate Stats after a Chat regenerate from the state at send (Q53)" (l.357) | as line 266, through the Chat regenerate path; replay base the view builds

### GameViewer.bodyWrites.test.tsx (14 cases; cut cases)
- keep: needs React | "unequips at once, fires When Unequipped, writes the log line and saves the base" (l.94) | `settleBodyWrites` only calls the view's `settleLive`/`commitGatedTraits` (the interface fake returns null); the unequip, log line and saved base come from the view's port implementation and save through contexts
- keep: needs React | "settles at once when an item script writes the Body" (l.106) | the item-run path into the view's Body settle via a panel unequip; same port mapping as line 94, no interface test reaches a real settle
- DELETE | "fails the script on an unknown Body name and changes nothing" (l.128) | existing "src/lib/statCodeExecutor.body.test.ts › fails the script on a name the world has no Body for, and writes nothing"; the failing run hands back no world writes, so nothing reaches the landing
- keep: needs React | "fits the new Body in an item script the Body’s settle fires" (l.164) | the item run reads the base Body the view's `settleLive` just committed (readItems/bodies through the view's port)
- keep: needs React | "fits the new Body in the same script, and the old piece’s script runs once" (l.169) | "runs once" depends on the view's `commitItemInstances` honoring `chainOff` (the chain's offByBody); only cover of that port mapping. Keep this one for it
- keep: only cover of a module path | "fits the new Body in the next script in the list" (l.178) | no interface test; it also asserts one run across detached landings (unsure, so kept)
- keep: only cover of a module path | "fits the new Body when an item script writes both" (l.185) | no interface test; it also asserts one run across detached landings (unsure, so kept)
- keep: only cover of a module path | "refuses what only the old Body held" (l.205) | no interface test; it also asserts one run across detached landings (unsure, so kept)
- keep: only cover of a module path | "fits the new Body and names what it took off, in a before script" (l.218) | no interface test; it also asserts one run across detached landings (unsure, so kept)
- keep: needs React | "fits the new Body and names what it took off, in a output script" (l.218) | the only mounted cover of an output run's inventory and Body writes reaching the live port through the held run the view takes during the reply
- keep: needs React | "fits an equip to the Body a Before the AI script wrote" (l.235) | the Inventory pass (AI keeper) reads the base Body a script wrote; the view wires the pass's read of script state
- keep: needs React | "refuses a slot that Body lacks" (l.241) | same Inventory-pass read, refusal side
- keep: needs React | "fits it the same way when Regenerate Stats replays the turn" (l.247) | replay view: the re-rolled pass reads the replayed Body
- keep: needs React | "fits it the same way when Regenerate Choices replays the turn" (l.256) | choices re-roll: the quiet replay reads the items the view holds

### GameViewer.personaSwitchScript.test.tsx (10 cases; keep file)
- keep: needs React | "reads the new persona, its name and its stats" (l.80) | ruled keep (ticket 04 proof of a caller)
- keep: needs React | "reads rule as args.by" (l.89) | the cause comes from what the persona-change caller passes (`{ fromWorld }`, no `toggled`). `statCodeTurn.switchCause.test.ts › reads rule for a switch nothing named…` covers the module side only
- keep: needs React | "reads the new cast: the persona that left is gone from `entities`, the one that came is in it" (l.98) | the cast lives in the `to` world the view builds for the change, including a library persona leaving
- keep: only cover of a module path | "a library persona’s, which leave the trait scope" (l.112) | persona `fromWorld` path (switch-off read under the world it left); no interface test
- keep: only cover of a module path | "a persona-only world persona’s" (l.124) | persona `fromWorld` path
- keep: only cover of a module path | "runs the trait’s own script on its switch-off" (l.133) | persona `fromWorld` path: the trait's own script is found only in the world it left
- keep: needs React | "reads a gate on playing the new world persona as open" (l.144) | the gated world the view hands the run after the change
- keep: needs React | "runs once the persona loads, and reads it" (l.179) | render timing: the run waits for the library load
- keep: needs React | "never runs when the view closes while the persona loads" (l.195) | unmount during the load
- keep: needs React | "leaves a toggle’s run on the live cast" (l.213) | which world the toggle caller hands (not the persona-change one)

### GameViewer.scriptImagesSources.test.tsx (9 cases; keep file)
- keep: needs React | "shows above the narration when the Tool runs during the turn" (l.120) | scriptTells state and DOM order
- keep: needs React | "shows below the narration when the story gains the item, in call order with the script’s tell" (l.128) | DOM order of tells and images
- keep: needs React | "keeps an On Call Tool’s image and tell, which the replay lays on without a run" (l.145) | replay view lays the saved entries on; DOM
- keep: needs React | "keeps the image and tell of an item script a Tool call fires, above the narration" (l.158) | replay view and DOM order
- keep: needs React | "replaces the Inventory pass’s item script entries with the replayed ones, once each" (l.168) | scriptTells replacement on re-roll (view state)
- keep: needs React | "puts the Inventory pass’s item script entries back when the re-roll is stopped" (l.177) | Stop button restore
- keep: needs React | "drops a between-turns panel equip’s entries with the equip, which the re-roll rolls back (Q35)" (l.191) | re-roll racing a between-turns panel commit; panel DOM
- keep: needs React | "replaces the switch entries with the replayed ones, once each" (l.223) | scriptTells from the settle's switch runs in a replay (view state)
- keep: needs React | "puts the switch entries back when the re-roll is stopped" (l.231) | Stop button restore

### GameViewer.scriptReadMoments.test.tsx (7 cases; keep file)
- keep: needs React | "reads the opening placement: the companion with the player, the scheduled entity at its Start" (l.93) | the opening book the view hands the At Game Start run (`scriptBookRef`/`scriptPlacesNow`)
- keep: needs React | "reads an entity a Before the AI script moved this turn where the move put it (Q232)" (l.113) | the turn book the view updates between timings
- keep: needs React | "reads the entity writes of every earlier script of the turn, each timing as the Reference states" (l.124) | per-timing book and Tool run read across the live turn; view-held refs
- keep: needs React | "reads on the opening turn the entity an At Game Start script moved, after Before the AI" (l.154) | when the view applies the start move to the book
- keep: needs React | "reads the action that fits the location when the row changes during the turn (Q234)" (l.173) | the After book the view places at the turn's end (`positionWorldAt(turnBook.now)`)
- keep: needs React | "reads the action of the turn’s start when the player has no location, as its location is (Q234)" (l.182) | same placement branch, after a save and load through contexts
- keep: needs React | "reads the action and the location of the turn’s end on the opening turn, across a row change" (l.203) | opening-turn book placement in the view

### GameViewer.scriptInventory.test.tsx (6 cases; cut cases)
- DELETE | "lands its give once" (l.102) | existing "src/lib/turnPipeline/scriptLandingBetweenTurns.test.ts › lands a switch run’s inventory write through one Item Instance commit". The toggle caller's reach is the ruled switchScript keep
- keep: needs React | "land once, with each item event run once, when the turn commits" (l.120) | the live port maps `landInventory` to the between-turns helpers via `betweenTurnsPortRef`, then the turn commit; only mounted cover that a turn's inventory writes and their item events land once
- keep: needs React | "land once when a stat re-roll replays them" (l.126) | the replay view and the base the view hands; a replay must not land the gives on top
- keep: only cover of a module path | "keep a later script’s write on an instance an earlier script made, in a switch run the commit fires" (l.134) | the switch runs an Item Instance commit fires, plus a run that starts before the commit renders (also render timing)
- keep: needs React | "check an equip’s requirement against what an earlier script wrote" (l.150) | the settle runs in the view's `commitItemInstances` over the `live`/`over` state it is handed. The chain-side check is in `scriptLanding.test.ts › settles a script’s inventory write…`, but no interface test reaches the view's settle using `over`
- keep: needs React | "keeps the turn’s location, time and scene entities, and makes its memories and diary lines again" (l.193) | replay: the held writes the view lands on the latest turn (`landOnLatestTurn`, memory notes, discovered cast)

### GameViewer.outputScripts.test.tsx (5 cases; cut cases)
- keep: needs React | "shows the rewrite in the reveal and the saved turn, and sends it as the next request's last story" (l.79) | reveal DOM, saved turn, next request
- keep: not a landing assertion | "keeps the rewritten link in the saved turn but strips it from the next request by default" (l.95) | the request's link-stripping setting
- keep: needs React | "lands the sum of a script's per-sentence writes once, before the After scripts read it" (l.107) | the view feeds the reply's sentences to the output run and hands the held run to `landOutputRun`. `scriptLandingTurn.test.ts › lands the held run once…` starts from an already-held run
- keep: needs React | "leaves the narration as the model wrote it in a world with no output script" (l.117) | control for the reveal and saved turn (DOM and save output)
- DELETE | "passes a sentence unchanged when its script throws, and the turn goes on" (l.129) | existing "src/lib/statCodeTurn.output.test.ts › passes the sentence unchanged when a script throws, logs its name and timing, and runs the next"; the catch is in the run, so the view never sees the throw

### GameViewer.locationEnabledGate.test.tsx (5 cases; keep file)
- keep: needs React | "reaches no reader with its child, and strands the one who lives there with his stats running" (l.95) | gate across every reader: prompt, presence panel, and the places and cast the view hands the script
- keep: needs React | "reaches every reader while its gate holds" (l.111) | control for line 95
- keep: not a landing assertion | "drops at the next turn, stays dropped across a save and load, and the routine places him again" (l.126) | positions and save/load
- keep: not a landing assertion | "never starts in a starting location whose gate fails" (l.151) | start pick
- keep: not a landing assertion | "starts there while its gate holds" (l.156) | start pick

### GameViewer.awayAction.test.tsx (3 cases; keep file)
- keep: needs React | "leaves every place-based reader, stays in the known-entity readers, and runs his stats and script" (l.97) | Away across prompt sections, presence and the map; the script part goes through the cast the view hands the run
- keep: not a landing assertion | "reads him here on a Stay row at the Harbor" (l.118) | prompt, presence and map only
- keep: not a landing assertion | "reads him nearby on a Stay row at Lanternlane" (l.127) | presence and map only

### GameViewer.rerollPay.test.tsx (20 cases; keep file)
- keep: needs React | "pays the same in a stat re-roll: an After script switched the stat off" (l.126) | replay gates the view builds
- keep: needs React | "pays the same in a stat re-roll: an After script switched the stat on" (l.126) | as above
- keep: needs React | "pays the same in a stat re-roll: an output script switched the stat off" (l.126) | as above; output run's write in the replay frame
- keep: needs React | "pays the same in a stat re-roll: the before box switched it off and an After script on" (l.126) | as above
- keep: needs React | "pays the same in a stat re-roll: the before box switched it on and an After script off" (l.126) | as above
- keep: needs React | "pays the same in a choices re-roll: an After script switched the stat off" (l.135) | quiet replay read over the view's held state
- keep: needs React | "pays the same in a choices re-roll: an After script switched the stat on" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: an output script switched the stat off" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: the before box switched it off and an After script on" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: the before box switched it on and an After script off" (l.135) | as above
- keep: needs React | "pays the same in a stat re-roll: an After script switched the stat off" (l.126) | entity pays under the gates the turn was sent with; replay gates the view builds
- keep: needs React | "pays the same in a stat re-roll: an After script switched the stat on" (l.126) | as above
- keep: needs React | "pays the same in a stat re-roll: an output script switched the stat off" (l.126) | as above
- keep: needs React | "pays the same in a stat re-roll: the before box switched it off" (l.126) | as above
- keep: needs React | "pays the same in a stat re-roll: the before box switched it on" (l.126) | as above
- keep: needs React | "pays the same in a choices re-roll: an After script switched the stat off" (l.135) | quiet replay read over the view's held state
- keep: needs React | "pays the same in a choices re-roll: an After script switched the stat on" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: an output script switched the stat off" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: the before box switched it off" (l.135) | as above
- keep: needs React | "pays the same in a choices re-roll: the before box switched it on" (l.135) | as above

### GameViewer.rerollSavedWrites.test.tsx (24 cases; keep file)
- keep: needs React | "lands the copy, its end, its stat change, its trait and its Each Turn script as the turn did" (l.164) | the On Call replay loop (`onCallWrites`, one call at a time over `onCalled ?? wroteBefore ?? liveState()`) is view code in `replayToAfter`. The module only runs each call it is given.
- keep: needs React | "matches the turn when it applies and After the AI reads it" (l.171) | the view chains the On Call replay's state into the After batch's base.
- keep: needs React | "matches the turn when it applies over a Before the AI stat change" (l.172) | the before→On Call chain order and base are built in the view.
- keep: needs React | "matches the turn when it applies over a Before the AI stat change, with an Inventory pass" (l.173) | the view orders the Inventory pass against the replayed writes (Q42). It also checks the request the view builds.
- keep: needs React | "matches the turn when it applies beside the Tool’s own stat change" (l.174) | the view replays the saved call writes over the before box.
- keep: needs React | "matches the turn when it applies with a During AI Output stat change" (l.175) | the view chains On Call → output base (`outputBase`).
- keep: needs React | "matches the turn when it applies as an instant, over a Before the AI stat change" (l.176) | same view chain, with an instant Effect.
- keep: needs React | "lands a later call over an earlier call’s Effect" (l.186) | the per-call loop and its `awaitLive` wait are in the view.
- keep: needs React | "ends a copy shorter than the turn, with the turn’s log lines" (l.194) | the clock the view hands the replay. Log lines are panel output.
- keep: needs React | "keeps an Effect that the script removed off" (l.201) | the start→On Call chain is replayed by the view.
- keep: needs React | "shows its message and its image once" (l.210) | `scriptTells` is panel output. A doubled tell from the view's replay wiring shows only here.
- keep: needs React | "changes no Effect for a call saved without Effect writes" (l.225) | the saved-turn shape is read through the view's `replayedToolEffects`. It also checks no stat-code error.
- keep: needs React | "loads a save with the writes, and re-rolls it" (l.237) | persistence through the save and the contexts.
- keep: needs React | "loads a save without the writes, and re-rolls it" (l.237) | persistence through the save and the contexts.
- keep: needs React | "start After the AI from a Before the AI Effect, as the turn did" (l.264) | `settled`/base chaining between the replayed runs lives in `replayToAfter`.
- keep: needs React | "start After the AI from the other writes of a Before the AI script that applied an Effect" (l.270) | same view chaining (pins plus Effect).
- keep: needs React | "start After the AI from an At Game Start Effect under a Before the AI stat change" (l.282) | the opening start→before replay chain is in the view.
- keep: needs React | "leave a player stat that After the AI moves at the turn’s value" (l.288) | the view chains output → Inventory pass → After.
- keep: needs React | "lets the After the AI scripts read it as the turn did, and applies none" (l.299) | the choices re-roll's quiet chain (`rerunChoiceScripts`) is view code. The assertion reads `hoursLeft` through the `effectTime` the view sets.
- keep: needs React | "keeps the Body and what is worn that an On Call Tool set" (l.337) | the view replays the Body writes. It also checks log repeat counts (panel output).
- keep: needs React | "keeps the Body and what is worn that a During AI Output script set" (l.337) | same as above, for the output path.
- keep: needs React | "is read by After the AI in a choices re-roll, from an On Call Tool" (l.352) | the view's quiet choices chain over the held items.
- keep: needs React | "is read by After the AI in a choices re-roll, from a During AI Output script" (l.352) | same as above.
- keep: needs React | "replays a call saved without it with no Body change" (l.362) | an old saved-turn shape read through the view's replay.

### GameViewer.rerollOutput.test.tsx (17 cases; cut cases)
- keep: needs React | "lands them again, once, with no message doubled" (l.136) | the replayed source the view builds (`ReplayedOutputSource`). Tells are panel output, and the test checks no message doubles across two re-rolls.
- keep: needs React | "starts the After the AI batch from them" (l.149) | the view assembles the replayed output over `outputBase`. The module half (`landReplayedOutput` hands back `landed.written`) has no interface test. A NEW `scriptLandingTurn.test.ts` replay-mode case could cover that half, but the mounted case also guards the view's base.
- keep: needs React | "asks for the stats as the turn did, without them" (l.156) | the request content comes from the view's replayed base. Not a landing assertion.
- keep: needs React | "puts the turn back when a Stop comes while they land" (l.177) | Stop button during the replayed landing, plus the stored-turn restore.
- keep: needs React | "settles an Effect over what the replayed Before the AI script wrote, as the turn did" (l.196) | the before→output base chain in `replayToAfter`.
- keep: needs React | "keeps an Effect-only write alone through an Inventory pass, as the turn did" (l.208) | the view orders output → Inventory pass → After over the replay.
- keep: needs React | "keeps an Effect-only write after a Before the AI write through an Inventory pass, as the turn did" (l.208) | same as above.
- keep: needs React | "hands After the AI the state the turn handed it when an Effect was the output run's only write" (l.223) | the base choice in the view (`onCalled ?? liveState() ?? outputBase`).
- keep: needs React | "runs the switch scripts on the clock the turn ran them on" (l.234) | the replay clock (`elapsedHours`) is handed in by the view.
- keep: needs React | "lands the writes of a loaded save" (l.245) | persistence through the save and the contexts.
- DELETE | "lands none for a turn saved before the field" (l.168) | existing "src/lib/turnPipeline/turnLanding.test.ts › stores no output writes for a run that wrote none, and its re-roll lands none". That test lands a stored turn with no `outputWrites` field and asserts no `landOutputRun`. The `?? []` mapping is in `turnLanding.ts`, and the pre-turn reset is guarded by the other re-roll cases.
- DELETE | "stores one entry per script run that wrote, and nothing for a run that wrote nothing" (l.265) | existing "src/lib/outputRun.test.ts › lands what the run landed, one write after another, with no output script run": three sentences with the third writing nothing give 2 entries. Trait writes are recorded in "src/lib/outputRun.test.ts › switches the trait of the entity whose stat script wrote through owner". Storing is covered by "src/lib/turnPipeline/turnLanding.test.ts › Q10: lands the stored turn's output writes through the port again, over the replayed state".
- DELETE | "stores no field for a turn whose output script wrote nothing" (l.271) | existing "src/lib/turnPipeline/turnLanding.test.ts › stores no output writes for a run that wrote none, and its re-roll lands none". It asserts that `stored` has no `outputWrites` for `writes` undefined or empty.
- keep: needs React | "lets the After the AI scripts read them, and writes none to the game" (l.285) | the quiet output replay of the choices re-roll is view code (`landing === "quiet" && outputWrites?.length` in `replayToAfter`).
- keep: needs React | "lets them read an Effect at the time it was applied" (l.296) | the view sets `effectTime` for the quiet output replay.
- keep: needs React | "runs the switch scripts on the clock the turn ran them on" (l.306) | the clock the view's quiet choices chain hands in.
- keep: needs React | "reads none for a turn saved before the field" (l.317) | the guard on the view's quiet path (`outputWrites?.length`).

### GameViewer.actionListMoves.test.tsx (10 cases; keep file)
- keep: needs React | "lists with the Traits icon, and undo reverts the switch script’s write" (l.96) | the Action List tray DOM, Undo disabled until the switch run lands, and the undo's revert of the script write. Panel output and render timing.
- keep: needs React | "leaves no entry when turned straight back, and runs no switch-off script" (l.111) | the view's straight-back cancel decides that no switch-off run reaches the module.
- keep: not a landing assertion | "names an entity owner’s trait with the owner" (l.123) | the Keen trait has no script. Tray naming and undo only.
- keep: not a landing assertion | "lists with the Location icon, and undo returns the player" (l.134) | travel and undo, no script.
- keep: not a landing assertion | "leaves no entry for a trip straight back" (l.145) | travel, no script.
- keep: not a landing assertion | "lists nothing when the player accepts the AI’s move suggestion" (l.154) | move suggestion, no script.
- keep: not a landing assertion | "lists with the persona icon, and undo restores the previous persona" (l.169) | persona switch, no script.
- keep: not a landing assertion | "lists a library persona at the click, and undo restores the world persona once it settles" (l.181) | persona switch, no script.
- keep: not a landing assertion | "leaves no entry for a switch straight back" (l.194) | persona switch, no script.
- keep: not a landing assertion | "disables trait toggles, travel and the persona switch" (l.205) | UI gating while a turn runs.

### GameViewer.startScript.test.tsx (9 cases; keep file)
- keep: needs React | "opens on the stat the script wrote" (l.107) | which caller reaches the start timing (the view's `opening` flag in `runBeforeAI`). The opening request is built from the landed state.
- keep: needs React | "hands the state it leaves to the before box, which then runs over it" (l.113) | the start→before chain (`started ?? preTurn`) is view code in `runBeforeAI`.
- keep: not a landing assertion | "opens on the authored stat when the world has no start script" (l.120) | no script. A control on the opening request.
- keep: needs React | "runs again when page one is regenerated, over the pre-game state it restores" (l.125) | the page-one regenerate restore and re-send are a UI action.
- keep: needs React | "keeps the start write when only the stats of page one are re-rolled" (l.133) | the stat re-roll's replay of the opening start run (`opening` in `replayToAfter`) is view code.
- keep: needs React | "runs the start script once on the retry of an opening that failed" (l.148) | the failed opening's restore of the pre-start state (`discardUnpairedUserTurn`) is in the view.
- keep: not a landing assertion | "puts its action back in the box when the narration fails" (l.168) | the world has no script. Action box restore.
- keep: not a landing assertion | "leaves the box empty when the stat pass fails after the narration landed" (l.177) | the world has no script. Action box behavior.
- keep: needs React | "regenerates page one with the start write applied once" (l.191) | a loaded save's pre-game state, through persistence and contexts.

### GameViewer.loreToggles.test.tsx (7 cases; keep file)
- keep: needs React | "puts an entry a Before the AI script switches on in this turn’s narration when its keyword matches" (l.103) | the narration request reads the landed lore overlay in the same turn. Render/ref timing of the before box against the request build.
- keep: needs React | "keeps an After the AI write out of this turn’s narration and puts it in the next one’s" (l.113) | the view decides which request reads which lore state.
- keep: needs React | "injects an entry made constant with no keyword match" (l.122) | the view's prompt build reads the script's lore write in the same turn.
- keep: needs React | "starts a stats re-roll from the pre-turn lore state" (l.129) | the pre-turn base the view hands the re-roll.
- keep: not a landing assertion | "queues an entry a script switches on for embedding, and the turn does not wait for it (Q28)" (l.143) | the semantic-lore embedding queue. Not a script read, run or landing.
- keep: not a landing assertion | "queues an entry switched on while another drain runs, once that drain ends (Q28)" (l.159) | the embedding drain order.
- keep: needs React | "restores the earlier lore state in the next request after a rewind past the writing turn" (l.200) | rewind and the persisted lore state through the history and contexts. Chat-layout UI.

### GameViewer.weatherBetweenTurns.test.tsx (6 cases; keep file)
- keep: needs React | "changes the World Weather, records it on the latest turn and reports a foreground change" (l.121) | `landOnLatestTurn` (weather set, snapshot record, reported change) is view code fed by the port.
- keep: needs React | "turns Bright Sun into Clear at night, with no foreground" (l.131) | the nightfall rule is applied in the view's `landOnLatestTurn`.
- keep: needs React | "is held while a turn runs and lands once the turn commits" (l.141) | render timing: a between-turns write held across an in-flight turn.
- keep: not a landing assertion | "never runs in a one-kind world, which plays in its kind" (l.174) | Weather Pass gating, no script.
- keep: not a landing assertion | "never runs in a world with no weather block" (l.182) | Weather Pass gating, no script.
- keep: not a landing assertion | "runs once a world allows two kinds" (l.190) | Weather Pass gating, no script.

### GameViewer.openingGlobal.test.tsx (5 cases; keep file)
- keep: needs React | "reads the drawn entity Opening in At Game Start and on later turns, its chip filled in" (l.108) | `opening` comes from the view's `scriptOpeningRef` (the drawn row and its resolved chip), so the test checks what the view hands the read.
- keep: needs React | "reads a location Opening with its location entry as owner" (l.118) | the view's drawn-opening wiring (Narration Opening start).
- keep: needs React | "reads a world Opening with no owner" (l.125) | the view's drawn-opening wiring.
- keep: needs React | "reads null for the shipped default opening" (l.131) | the view's drawn-opening wiring for the default opening.
- keep: needs React | "reads the new Opening after a page-one re-roll draws another row" (l.138) | a UI action redraws, and the stale-ref risk is in the view.

### GameViewer.narratedMoves.test.tsx (5 cases; keep file)
- keep: not a landing assertion | "moves the player on the opening, before the pull: a character in the room the player is carried into stays there" (l.65) | narrated move and pull, no script.
- keep: needs React | "leaves a pulled character at the place a script moved the player to after the narration" (l.78) | the view orders an After script's `location.move` landing before the pull anchor reads the location.
- keep: not a landing assertion | "brings a follower along and leaves the one told to stay" (l.90) | followers and the entity-moves request, no script.
- keep: not a landing assertion | "leaves the player and a follower where they stand when the story went Elsewhere" (l.125) | narrated move, no script.
- keep: not a landing assertion | "never runs after the router moved the player" (l.143) | router gating, no script.

### GameViewer.scriptInScene.test.tsx (2 cases; keep file)
- keep: needs React | "reads true for an entity that took part here, and false for an entity that is only here" (l.75) | `inSceneIds` comes from the view (`scriptSceneRef` / `presence.inScene`), and the test checks it against the Entities tab's In Scene.
- keep: needs React | "reads false after a move, for an entity also listed at the new location" (l.79) | same view wiring after a location change.

### GameViewer.rerollTextPins.test.tsx (2 cases; keep file)
- keep: needs React | "offers the text the live turn offered, on a choices re-roll" (l.86) | ruled keep.
- keep: needs React | "offers the text the live turn offered, on a stat re-roll" (l.96) | ruled keep.

## Bite Proofs

One fault at a time, production source only, restored with Edit after each run. Each run used
`npx vitest run <file> -t "<fragment>"`. No test file was edited.

Baseline note: `git diff --stat -- src` showed one change before the first proof and still shows it after the last:
`src/lib/turnPipeline/scriptLandingBetweenTurns.test.ts | 11 +++` (a new test, "hands a tick the hours it covers as
minutes"). That test-file change was already there when I started. It is not mine and not production code.

## 1. rerollMemory l.256 "keeps the memory of a turn saved before the record"
- Mutation: src/lib/turnPipeline/turnLanding.ts:383
  - before: `const makesMemory = !saved || playerChanges !== undefined;`
  - after:  `const makesMemory = true;`
- Red: turnLanding.memory.test.ts "keeps the memory of a turn saved before the record, whatever the replay writes"
  - `AssertionError: expected [ 'readEffects', …(24) ] to not include 'landScriptPins'`
- restored: yes

## 2. rerollMemory l.268 "keeps the turn's time and place when a replayed script writes others"
- Mutation: src/lib/turnPipeline/turnLanding.ts:172 (STAT_REROLL_STEPS)
  - before: `codeHours: false,`
  - after:  `codeHours: true,`
- Red: turnLanding.memory.test.ts "change no hours, Effect end, weather, place, offer or discovery"
  - `AssertionError: expected [ 10, 19 ] to deeply equal [ 10, 11 ]` (setEffectTime moved to the script's hours)
- restored: yes

## 3. rerollMemory l.367 "leaves pin %s as the player changed it, and rewrites no other pin in its place"
- Mutation A (the fault this case guards: a pin the player changed is made again): src/lib/scriptMemory.ts:155 (remadePins)
  - before: `const pins = changes.pins.filter(ofRun);`
  - after:  `const pins: ScriptPin[] = [];`
  - Red: scriptMemory.test.ts "takes out the line of a changed pin by its call, wherever its note stands"
    - `AssertionError: expected [ 'A', 'B 2', 'C 2' ] to deeply equal [ 'C 2' ]`
    - "leaves a line whose call made another pin of the turn" stayed green (it doesn't test this fault).
  - restored: yes
- Mutation B (the untouched-call guard): src/lib/scriptMemory.ts:160
  - before: `for (const { call } of reworded) if (!calls.has(call) && !texts.has(lines[call])) take(call);`
  - after:  `for (const { call } of reworded) if (!texts.has(lines[call])) take(call);`
  - Red: scriptMemory.test.ts "leaves a line whose call made another pin of the turn"
    - `AssertionError: expected [] to deeply equal [ 'B 2' ]`
  - Caveat: the mounted case pins fixed texts ("A", "B"), so every changed pin matches by text. It never reaches this
    reworded path. Mutation B bites the replacement, but the mounted case does not guard this fault.
  - restored: yes
- GAP (no test caught this): src/lib/scriptMemory.ts:188 (movedVerbs)
  - before: `return id === null ? [] : [id === undefined ? write : { ...write, id }];`
  - after:  `return [id ? { ...write, id } : write];`
  - This keeps a replayed edit verb aimed at a pin the player changed. In the mounted case that is script b's
    `m.edit(m.text + " 2")` running each re-roll. The whole scriptMemory.test.ts stayed green (9/9), and so did
    turnLanding.memory.test.ts (14/14). No test file imports remadeMemory or movedVerbs.
  - UNVERIFIED: whether the mounted case goes red on this. Per the brief I did not run the GameViewer suite.
  - restored: yes
- Verdict: PROVED for the fault "a changed pin is made again" (Mutation A). The verb-on-a-changed-pin half has no
  replacement (gap above).

## 4. rerollMemory l.404 "gives no memory to a turn saved before the record that held none"
- Mutation: src/lib/turnPipeline/turnLanding.ts:450
  - before: `if (remade) {` (the re-roll's scriptMemory/codeMemory patch)
  - after:  `if (saved) {`
- Red: turnLanding.memory.test.ts "keeps the memory of a turn saved before the record, whatever the replay writes"
  - `AssertionError: expected { stat_changes: [], …(5) } to not have property "codeMemory"`
- The makesMemory mutation from proof 1 also turns this test red. scriptMemory.test.ts "starts no record on a turn
  saved without one" guards withLaterMemory, which handles runs after the landing. The mounted case never takes that
  path, so I did not use it as this proof.
- restored: yes

## 5. rerollMemory l.417 "changes no row of a turn saved before the record"
- Mutation: src/lib/turnPipeline/turnLanding.ts:473
  - before: `if (makesMemory) port.landMemoryWrites((remade ?? memory)?.memoryWrites ?? []);`
  - after:  `port.landMemoryWrites((remade ?? memory ?? ran)?.memoryWrites ?? []);`
- Red: turnLanding.memory.test.ts "keeps the memory of a turn saved before the record, whatever the replay writes"
  - `AssertionError: expected [ 'readEffects', …(21) ] to not include 'landMemoryWrites'`
- restored: yes

## 6. choicesWrite l.147 "hold the edits of two scripts in run order"
- Mutation: src/lib/statCodeTurn.ts:1338 (runUnit's snapshot.run options)
  - before: `...(choices && { choices }),`
  - after:  (line removed, so each script reads the AI's list)
- Red: turnChoicesWrite.test.ts "hands each script the list the scripts before it left"
  - `AssertionError: expected [ 'OPEN THE DOOR.', 'SIT DOWN.' ] to deeply equal [ 'OPEN THE DOOR.', 'SIT DOWN.', …(1) ]`
- restored: yes

## 7. choicesWrite l.154 "show the list the earlier scripts left when a later one fails as a bad write"
- Mutation A: src/lib/statCodeExecutor.ts:3446
  - before: `if (!isTextList(endChoices.end)) return failure('turn.choices must be a list of text with no blank item', 'bad-write');`
  - after:  (line removed, so the bad list lands over the earlier one)
  - Red: turnChoicesWrite.test.ts "keeps the list the earlier scripts left when a later run fails as a bad write"
    - `AssertionError: expected [ 'Open the door.', 'Sit down.', …(2) ] to deeply equal [ 'Open the door.', 'Sit down.', …(1) ]`
  - restored: yes
- Mutation B: src/lib/statCodeTurn.ts:1343 (runUnit error branch)
  - before: `if (first) reply = { error: result.error }; return;`
  - after:  `if (first) reply = { error: result.error }; choices = undefined; return;`
  - Red: same test. `AssertionError: expected undefined to deeply equal [ 'Open the door.', 'Sit down.', …(1) ]`
  - restored: yes

## 8. choicesWrite l.171 "stay the AI's, with no AI field, when no script changes them"
- Mutation: src/lib/statCodeTurn.ts:1373
  - before: `const changedChoices = choices && !sameChoices(choices, turn.state.turn?.choices ?? []) ? { choices } : {};`
  - after:  `const changedChoices = { choices: choices ?? turn.state.turn?.choices };`
- Red: turnChoicesWrite.test.ts "is absent when no script changed the list"
  - `AssertionError: expected [ 'Open the door.', 'Sit down.' ] to be undefined`
- restored: yes

## 9. choicesWrite l.215 "put back the AI's list and drop its field when a stats re-roll's scripts no longer change it"
- Mutation: src/lib/turnPipeline/turnLanding.ts:395
  - before: `if (port.choicesEnabled() && (scriptedChoices || commit.turn.aiChoices)) {`
  - after:  `if (port.choicesEnabled() && scriptedChoices) {`
- Red: turnLanding.test.ts "puts the AI list back over a saved scripted one, and leaves choices alone otherwise"
  - `AssertionError: expected undefined to deeply equal [ [ 'Wave', 'Walk on' ] ]`
- restored: yes

## 10. choicesWrite l.286 "lands no stat write, trait switch or discover from the rerun"
- Mutation: src/lib/statCodeTurn.ts:1368
  - before: `const settled = (turn.choicesOnly && !parent) || !steps.length ? settledStep(turn, began) : undefined;`
  - after:  `const settled = !steps.length ? settledStep(turn, began) : undefined;`
- Red: turnChoicesWrite.test.ts "lands the choices write and drops a stat write, a trait switch, a discover and a memory"
  - `AssertionError: expected 7 to be -1 // Object.is equality`
- restored: yes

## 11. choicesWrite l.301 "answers a confirm with false and shows no tell, and the script's write after them lands"
- Mutation: src/lib/statCodeTurn.ts:1295
  - before: `const prompts = turn.choicesOnly ? silentPrompts : turn.prompts;`
  - after:  `const prompts = turn.prompts;`
- Red: turnChoicesWrite.test.ts "answers every player call at once and shows nothing, and the script runs on"
  - `Error: Test timed out in 30000ms.` (the run waits on the player prompt, which never answers)
- restored: yes

## 12. eachTurn l.111 "runs once per copy of a Stack Effect"
- Mutation: src/lib/turnPipeline/turnEffects.ts:43 (turnEffectsAt ticks)
  - before: `(tick) => tickOrder.get(tick.effectId)));`
  - after:  `(tick) => tickOrder.get(tick.effectId)).filter((tick, at, all) => all.findIndex((t) => t.effectId === tick.effectId) === at));`
    (one tick per Effect per holder, not per copy)
- Red: turnLanding.effects.test.ts "runs expiry first: a copy that ended does not tick, and each scripted copy left ticks once, in ledger order" (both modes)
  - `AssertionError: expected [ { holderId: 'hero', …(2) }, …(2) ] to deeply equal [ { holderId: 'hero', …(2) }, …(3) ]`
- restored: yes

## 13. eachTurn l.118 "does not run for a Before the AI copy shorter than the turn, which ends at expiry"
- Mutation: src/lib/turnPipeline/turnEffects.ts:41
  - before: `const ticks = Object.entries(expiry.ledger).flatMap(`
  - after:  `const ticks = Object.entries(effects.ledger).flatMap(` (ticks read the ledger from before expiry)
- Red: turnLanding.effects.test.ts "never ticks a Before the AI copy shorter than the turn: it ends at expiry" (both modes)
  - `AssertionError: expected [ { holderId: 'hero', …(2) } ] to deeply equal []`
- restored: yes

## 14. bodyWrites l.128 "fails the script on an unknown Body name and changes nothing"
- Mutation: src/lib/statCodeExecutor.ts:2795-2797 (sandbox body write)
  - before: `if (hit === undefined) fail(...)`, then `hit === null ? { kind: 'none' } : ...`, then `return hit === null ? null : hit.id;`
  - after:  fail line removed, and `!hit` replaces `hit === null` in both places (an unknown name lands as "no Body")
- Red: statCodeExecutor.body.test.ts "fails the script on a name the world has no Body for, and writes nothing"
  - `AssertionError: the given combination of arguments (null and string) is invalid for this assertion` (res.error is null: the script no longer fails)
- restored: yes

## 15. scriptInventory l.102 "lands its give once"
- Mutation A (lands not at all): src/lib/turnPipeline/scriptLandingBetweenTurns.ts:135
  - before: `if (inventory?.length && result.items && helpers) landInventoryWrites(...)`
  - after:  `if (false && inventory?.length && result.items && helpers) landInventoryWrites(...)`
  - Red: scriptLandingBetweenTurns.test.ts "lands a switch run’s inventory write through one Item Instance commit"
    - `AssertionError: expected +0 to be 1 // Object.is equality`
  - restored: yes
- Mutation B (lands twice): the same line 135, duplicated
  - Red: same test. `AssertionError: expected 2 to be 1 // Object.is equality`
  - restored: yes
- Note: the port's landOnLatestTurn (GameViewer.tsx:4984) never lands inventory. A leftover inventory write in
  landBetweenTurnsRun's return value therefore can't double the give, so no other "twice" path exists to test.

## 16. outputScripts l.129 "passes a sentence unchanged when its script throws, and the turn goes on"
- Mutation: src/lib/statCodeTurn.ts:1344 (runUnit error branch)
  - before: `return;`
  - after:  `throw new Error(result.error);` (a throwing script ends the batch and the turn)
- Red: statCodeTurn.output.test.ts "passes the sentence unchanged when a script throws, logs its name and timing, and runs the next"
  - `Error: Error: boom` (thrown from statCodeTurn.ts:1344)
- Note: a failure result carries no `sentence` (statCodeExecutor.ts:2360). The "partial sentence lands" variant would
  take a larger change than a guard flip, so I didn't try it.
- restored: yes

## 17. rerollOutput l.168 + l.271 -> turnLanding.test.ts "stores no output writes for a run that wrote none, and its re-roll lands none"
- Fault A (l.168, the re-roll of an old turn lands something): src/lib/turnPipeline/turnLanding.ts:318
  - before: `: saved.outputWrites.length ? await scripts.landOutputRun(...)`
  - after:  `: saved.outputWrites ? await scripts.landOutputRun(...)`
  - Red: `AssertionError: expected [ 'readEffects', …(30) ] to not include 'landOutputRun'`
  - restored: yes
- Fault B (l.271, a run with no writes stores an empty field): src/lib/turnPipeline/turnLanding.ts:411
  - before: `...(outputWrites?.length ? { outputWrites: [...outputWrites] } : {}),`
  - after:  `...(outputWrites ? { outputWrites: [...outputWrites] } : {}),`
  - Red: `AssertionError: expected { …(16) } to not have property "outputWrites"`
  - restored: yes

## 18. rerollOutput l.265 "stores one entry per script run that wrote, and nothing for a run that wrote nothing"
- Mutation: src/lib/statCodeTurn.ts:540 (replayedOf)
  - before: `if (!Object.keys(saved).length) return undefined;`
  - after:  (line removed, so a run that wrote nothing still gets an entry)
- Red: outputRun.test.ts "lands what the run landed, one write after another, with no output script run"
  - `AssertionError: expected [ { …(2) }, { …(2) }, { …(2) } ] to have a length of 2 but got 3`
- restored: yes

## Summary
- Proved: 18 / 18. Proof 3 is proved for "a changed pin is made again" only. The replayed-verb-on-a-changed-pin path
  (movedVerbs) has no replacement test. Whether the mounted case depends on it is UNVERIFIED.
- Not proved: 0

## Final `git diff --stat` (whole worktree)
```
 src/lib/turnPipeline/scriptLandingBetweenTurns.test.ts | 11 +++++++++++
 1 file changed, 11 insertions(+)
```
No production file changed. The one test-file change was already there before the proofs and is not mine.

## Ticket session additions

- Proof 3's gap: with the `movedVerbs` drop removed, the mounted case "leaves pin %s as the player changed it" also stayed green (2 of 2), so its delete loses no cover. The drop has no test at any level; see the Landed findings.
- New replacement: `scriptLandingBetweenTurns.test.ts` "hands a tick the hours it covers as minutes". With `minutes: hours` at `runEffectTickRuns` it went red: expected 7 to be 13.
- The 3-hour case's other two faults, at `turnLanding.ts`'s `runEffectTicks` call, each against `turnLanding.effects.test.ts` "runs a held copy’s Each Turn script once, reading the turn’s final hours" (both modes red):
  - `final.turnHours` -> `commit.turnHours` (the ticks miss the code's clock write): `expected [ Array(3) ] to deeply equal [ Array(3) ]`.
  - one call per hour with 1 hour each: `expected [ 'runEffectTicks', …(3) ] to have a length of 1 but got 4`.
- Q17 bench guard: firing the settle's When Unequipped runs in `checkScripts` after `afterScript` turned `scriptCheck.test.ts` "reads the item as unequipped once the write breaks its requirement, and fires no item or switch run" red (the probe script threw on Seen).
