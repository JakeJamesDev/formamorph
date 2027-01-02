# 09: Test Your Messages in Every Thinking Mode

Status: ready-for-human
Blocked by: 07 — Narration Message Chips
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it can change the narration request of three thinking modes.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Probes"; Q4 and Q17; stories 23 to 25)

## What to build

Today the custom narration message, direction, actions and effects go out only with Thinking off. This ticket tests whether they can go out in Inline, Planning and Staged, and the user decides per mode.

- Follow the `probe` skill. The bar is Formamorph AI's model. Report the cloud default beside it.
- Compare today's request with one that also carries the user message, direction, actions and effects, in today's field order.
- Measure: dialogue, whether the narration follows the plan, whether it follows a `[bracket]` direction, listed actions shown, and plan text that leaks onto the page.
- Include turns with no direction and no actions as controls.
- Give the time and the machine before a long run. Then bring the user one table per mode, with a recommendation and the run links, and wait for their decision.
- Turn the messages on for the modes that the user picks. Record new expected requests for those modes only.
- A mode that the user rejects keeps today's request and the editor note from ticket 07.
- If all three modes win, remove the note and the rule about messages that a mode skips.

## Acceptance criteria

- [x] The numbers for each mode and model are in the ticket, with a link to each run. Evidence: the tables and run list under Landed.
- [x] The user's decision per mode is in the ticket and in the spec. Evidence: turn on all three, under Landed and in the spec.
- [x] In a mode that won, the request carries the user message, direction, actions and effects. Evidence: `turnPasses.test.ts` "follow in their fixed order" for each mode, and `recorded.json`.
- [x] In a mode that lost, the recorded request has not changed. No mode lost.
- [x] The wiki page on thinking says what each mode sends. Evidence: Settings > Reasoning, and Prompts > Messages.

For you: decide for Inline, Planning and Staged from the tables in this ticket.

## Landed

**The user's decision (2027-01-02): turn on all three.** Inline, Planning and Staged now send the same narration messages as thinking off. The note and the rule about skipped messages are gone, and an empty action box with listed actions can send in every mode.

**No export shape changed.** World, save and preset files are as before.

### The test

`thinking-messages-probe.cli.ts` plays 22 cases from `thinking-message-cases.json` on Sedge Landing. "Today" is the action and the plan message alone. "With" adds the four messages. In Planning and Staged, both arms of a run write from one plan. The 31B on server-pc judged each page at temperature 0 and did not know the arm or the mode.

| Run | Model | Size | Link |
|---|---|---|---|
| `2027-01-02T09-30-07-009Z` | `gemma-4-31b-it-qat` on server-pc | 870 pages, 6 runs, 2 h 6 min | http://127.0.0.1:5360/run/thinking-messages/2027-01-02T09-30-07-009Z |
| `2027-01-02T09-30-07-412Z` | cloud `default`, pages only | 615 pages, 5 runs | http://127.0.0.1:5360/run/thinking-messages/2027-01-02T09-30-07-412Z |
| `2027-01-02T11-36-01-928Z` | the same cloud pages, judged by `gemma-4-31b-it-qat` | 615 pages, 29 min | http://127.0.0.1:5360/run/thinking-messages/2027-01-02T11-36-01-928Z |

Start the viewer with `npm run probe-viewer` in the main checkout to open the links.

**Inline**

| Measure | 31B today | 31B with | Cloud today | Cloud with |
|---|---|---|---|---|
| Listed action shown | 0/36 | 36/36 | 0/30 | 14/30 |
| Effect shown | 23/24 | 24/24 | 7/20 | 11/20 |
| Direction followed | 42/42 | 40/42 | 18/35 | 16/35 |
| Typed action shown | 94/114 | 110/114 | 56/95 | 57/95 |
| Player speaks when the action speaks | 39/60 | 60/60 | 19/50 | 20/50 |
| Someone answers | 57/60 | 60/60 | 21/50 | 24/50 |
| Player speaks on a wordless action | 3/54 | 47/54 | 0/45 | 3/45 |
| Planned events shown | 90% | 88% | 74% | 67% |
| Pages against the plan | 1/114 | 0/114 | 1/95 | 2/95 |
| Plan labels on the page | 0/114 | 0/114 | 3/95 | 2/95 |
| Plan prose copied | 0/114 | 0/114 | 1/95 | 0/95 |
| Words per page | 171 | 168 | 85 | 101 |

**Planning**

| Measure | 31B today | 31B with | Cloud today | Cloud with |
|---|---|---|---|---|
| Listed action shown | 0/36 | 36/36 | 0/30 | 21/30 |
| Effect shown | 24/24 | 24/24 | 4/20 | 12/20 |
| Direction followed | 35/42 | 37/42 | 14/35 | 11/35 |
| Typed action shown | 96/114 | 100/114 | 41/95 | 43/95 |
| Player speaks when the action speaks | 27/60 | 60/60 | 1/50 | 1/50 |
| Someone answers | 60/60 | 60/60 | 28/50 | 28/50 |
| Player speaks on a wordless action | 0/54 | 42/54 | 0/45 | 0/45 |
| Planned events shown | 99% | 99% | 85% | 81% |
| Pages against the plan | 2/114 | 1/114 | 14/95 | 19/95 |
| Plan labels on the page | 0/114 | 0/114 | 0/95 | 0/95 |
| Plan prose copied | 36/114 | 37/114 | 16/95 | 17/95 |
| Words per page | 154 | 150 | 124 | 115 |

**Staged**

| Measure | 31B today | 31B with | Cloud today | Cloud with |
|---|---|---|---|---|
| Listed action shown | 0/36 | 36/36 | 0/30 | 20/30 |
| Effect shown | 16/24 | 24/24 | 3/20 | 7/20 |
| Direction followed | 35/42 | 35/42 | 15/35 | 13/35 |
| Typed action shown | 86/114 | 105/114 | 41/95 | 47/95 |
| Player speaks when the action speaks | 28/60 | 59/60 | 5/50 | 7/50 |
| Someone answers | 57/60 | 57/60 | 11/50 | 13/50 |
| Player speaks on a wordless action | 0/54 | 43/54 | 0/45 | 0/45 |
| Planned events shown | 98% | 98% | 87% | 85% |
| Pages against the plan | 2/114 | 0/114 | 18/95 | 17/95 |
| Plan labels on the page | 0/114 | 0/114 | 0/95 | 0/95 |
| Plan prose copied | 36/114 | 34/114 | 6/95 | 5/95 |
| Words per page | 212 | 205 | 154 | 147 |

**Empty action box, listed action shown** (only "with" can send it)

| Model | Inline | Planning | Staged |
|---|---|---|---|
| 31B | 18/18 | 18/18 | 18/18 |
| Cloud | 13/15 | 10/15 | 9/15 |

**What the numbers say**

- The 31B shows every listed action, where today it shows none. The player's own speech also reaches the page.
- The cost: on the 31B, the player says an invented line on about 80% of wordless actions. Thinking off already does this (44/54).
- Cloud directions fall from 47/105 to 40/105 over the three modes. The cloud is reported, and it is not a veto.
- The planner is not told the listed actions. On the 31B its plan went against one in 3 of 48 Planning turns and 2 of 48 Staged turns. Of those, 1 of 18 in each mode had an empty action box. On the cloud it was 3 of 40 and 0 of 40, and all 3 had an empty box. No change is needed there.

### Left for later

- **Wordless actions:** new wording for the built-in Narration User Message, so that the player stays silent when the action has no words. The likely cause is its line about an action that speaks. On the 31B, invented lines went from 3/54 to 47/54 in Inline, 0/54 to 42/54 in Planning and 0/54 to 43/54 in Staged. Thinking off has 44/54.
- **Staged plans against a direction:** in `dir-asleep`, the Staged planner woke the sleeper in 6 of 6 runs of both arms.
- **The changelog:** the unreleased Chat Layout entry on Since Last Turn says "With **Thinking** set to **Native**". A ticket branch can't edit it. Remove those words at the close.

### Notes

- The recording changed in 351 narration requests, 117 for each of the three modes. No request with thinking off changed, and no other request type changed. Where the **Experimental** preset has no direction, listed action or Effect to send, its requests stay the same, because its user message is the action alone.
- The parked Planning harness (`testing/baseline/harness/planning/`) keeps the action alone in its Planning arms, so they still compare with its stored runs. If Planning work resumes, its `planning-first-beat` arm is the closest to the app, and `ACTION_ALONE` in `arms.ts` is the switch.
- The Request Anatomy draws the four messages in each mode. `anatomyPreview.test.ts` checks it.
- The parity replays use the user message of the recorded run, which sent the action alone.
- **Settings#output** stays at its size limit, so the **Planning**, **Staged**, **Limit Active Characters** and **Native Reasoning** rows are shorter. [Settings](../../../../docs/Settings.md) has one line on what the modes send and [Prompts](../../../../docs/Prompts.md) lists each message.

**Not verified**

- The Formamorph AI server itself did not run. The 31B on server-pc stands in for it.
- No probe case is an opening turn. In the three modes, its request now also carries the Narration User Message after the opening cue, as it does with thinking off.
- The app was not opened. Tests cover the request, the action box and the Settings fields.

**For you**

- [x] decide for Inline, Planning and Staged from the tables in this ticket. Answer: turn on all three.
