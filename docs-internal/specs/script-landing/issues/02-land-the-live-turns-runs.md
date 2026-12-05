# 02: Land The Live Turn's Runs

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the landing hooks and concurrency. Writes land on the latest state while a run waits. Prior art: Turn Landing ticket 01 and its recording fake port.

## What to build

The runs of a live turn land through the Script Landing: the start scripts, the before box, On Call, During AI Output and After the AI. The game plays exactly as before.

- The module owns the order in which a run's writes land (spec, "The effects port", "Modes").
- The game view passes one effects port of trusted callbacks: the commits, the two waits that need a render, and the stop inputs. The module decides when each runs.
- The run and the landing stay two halves. During AI Output executes apart from its landing.
- A stopped or unmounted run lands nothing. A failed set-up returns nothing, as today.
- Inventory, Effect and Body writes of a run still reach the view's land helpers through the port in this ticket. Ticket 04 moves those helpers.
- This ticket owns the effects port's type, the mode input with one mode (live), and the recording fake port that later tickets' tests use.
- Replay and the runs between turns are not touched.

## Acceptance criteria

- [ ] A live turn's script runs land through the module; the game view holds no second copy of that landing order.
- [ ] An interface test with the recording fake port and the real sandbox asserts the landing order for one After the AI run that writes stats, a trait, a pin, a lore toggle, media, an Option, inventory, an Effect and a Body.
- [ ] An interface test shows the Body write settles after the inventory writes; swapping them fails it.
- [ ] An interface test shows a run whose stop signal fires while it executes lands nothing.
- [ ] An interface test shows stats land onto the latest values: a change the port applies during the run survives.
- [ ] The before-box share of the bar deltas adds up across the start, before and output runs, shown by a test.
- [ ] No existing test expectation changed.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment: nothing a player can see changed.

For you: play a turn with a before box, a During AI Output script and an After the AI script that each move one stat, and check the bars animate as before.
