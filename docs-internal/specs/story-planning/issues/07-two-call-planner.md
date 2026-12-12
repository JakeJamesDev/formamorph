# 07: Two-Call Planner

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket writes two prompts and has a `For you:` line, and its result decides whether two calls ship.

## What to build

A sixth arm for the planning probe: the two-call planner (Q4, Q21). It runs before the story runs of ticket 05.

1. **Direction call.** It reads the recent story, the action and the index. It returns what happens next in one or two sentences, and one line with the records it uses, or an explicit "none".
2. **Code** matches the names and fetches the full text of those records, with the code that the one-call planner uses.
3. **Scene call.** It reads the direction, the full text of its records, and the story, action and blocks around the player that the one-call planner reads. It returns cast and beats.
4. **Narration** gets the cast, the beats and the records, the same way as for the one-call planner. It does not get the direction.

Both calls keep the planner settings in the spec and the 1024-token cap. If either call fails or can't be read, the turn runs as Thinking off and counts as a format failure of that step.

## What the prompts must fix

Ticket 04 gives the evidence. More than better beats is needed: the one-call planner's plans with a good direction and good beats won only 53% ± 20 against Off.

| Step | Problem in the one-call planner | What to show |
|---|---|---|
| Direction | It follows the action on 0.74 of the turns. On `names#21` someone else answers for the person the player asked | A higher rate |
| Direction | It adds unused records on tense turns: +0.27 per scene over today's Planning | At most +0.10 |
| Direction | It lists records that the beats leave out: 55 of 100 on slow turns, 62 of 84 on tense turns | A lower rate |
| Scene | 42 of 89 plans with a good direction break a record fact. The planner had only the index line for 53 of 55 broken facts | A lower rate, now that it reads the full text |
| Scene | 19 of those 53 facts are invented | The invented facts, counted apart |

Follow the prompt-writing guide. Do not name a probe world, person or turn in a prompt.

## The run

- **Smoke run.** Five turns first: slow, tense and named, with `names#21` as one of them. Read every direction and plan. Change the prompts here, not after the scored run.
- **Arms.** Thinking off, today's Planning, the one-call planner and the two-call planner, all in the same batch. The cloud model drifts, so do not reuse scenes from ticket 04. The code-picked and index arms do not run again.
- **Size and judging.** The 40 main turns, 3 runs per arm, and the scores, judge model and bar in the spec.
- **Pairs.** Each planner arm against Off, each new planner against today's Planning, and the two-call planner against the one-call planner.
- **Plan labels.** Label the Scene call's plan blind, by the same rules as the one-call plans, so that the two compare. Do not show the Direction reply there, because it names the arm. Label the Direction replies on their own.
- **Held-out turns.** They run only if an arm meets the bar, with that arm and both controls.
- **No second scored run without asking.** If a new prompt looks worth it, ask the spec session first.

## The result

Two calls ship only if they meet the bar and clearly beat one call (Q4). The report says which of these holds:

- **The two-call planner wins.** It and the next best arm go to ticket 05. The next best arm is the one with the highest preference against Off, from this run or ticket 04's.
- **The one-call planner meets the bar in this run, and two calls do not clearly beat it.** The one-call planner goes to ticket 05 with the next best arm. Name the conflict with ticket 04's result.
- **No arm meets the bar.** Ticket 05 does not start. The decision goes back to the user.

## Acceptance criteria

- [ ] The smoke run passed and every direction and plan in it was read before the scored run. The Landed section says what it showed and what changed.
- [ ] Every planner arm uses the same record matching, name filter and narration placement, so that only the planning calls differ.
- [ ] The report gives every score in the spec's bar for the four arms, with its range, and the two-call against one-call preference.
- [ ] The report gives each row of the problem table for both new planners, and the preference split by good and weak directions and beats.
- [ ] The report splits record errors into those the plan already breaks and those that start in narration, for each planner arm.
- [ ] The report gives prompt tokens, reply tokens and time per turn, with the extra call apart, and the longest reply of each call.
- [ ] A sample of the labels is checked by hand, and the report gives the number that is wrong.
- [ ] Tests cover the two-call requests, the fetched records in the Scene request, and a failure of each call. Each guard is proved to bite.
- [ ] The types of the probe code are checked by hand, because the typecheck gate does not cover it.
- [ ] The run opens in the Probe Viewer with both steps of each two-call turn, and the result goes to the spec session in the landing message.

For you: read about 20 blind pairs, balanced over slow and tense turns, and pick A, B or "No difference". The Landed section gives the command.
