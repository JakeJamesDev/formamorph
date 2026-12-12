# 03: Blind Scoring

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Scoring code with unit tests. The narration A/B probe's blind batches are the in-repo example to extend.

## What to build

The scoring for every single-turn score in the spec, and a measure of how much the scores vary by chance.

- **Preference.** AI judges compare two scenes of the same turn. They never see arm names. Each pair is judged twice, once in each order. The report gives the win rate, how often the two orders disagree, and the win rate for pairs of similar length.
- **Unused records used (Q20).** A record counts only when the scene uses a fact from it. A name alone does not count. Report slow and tense turns apart.
- **Continuity and cast errors.** Labeled blind against the story so far and the records. Reuse the fact-error batches.
- **Planner steps.** Does the direction follow the action? Do the named records exist? Do the beats follow the direction and keep the record facts?
- **Format failures and cost.** Counted from the run records.
- **Counting.** Average the runs of one turn first. The turn is the unit. Every difference is reported with its spread.
- **The user's blind sample (Q15).** A dark page that shows pairs without arm names and saves the choices. The report compares them with the AI judges. A choice never moves or resizes the choices.
- **Noise measure.** Narrate Thinking off twice on the sample and score it against itself. Report how far each score moves when nothing changed. From that, propose the numbers the spec leaves open: a win, "clearly beats", "equally well", "not worse", and the runs per arm. The spec session settles them with the user.

This ticket does not need ticket 02. It scores the run record shape that ticket 01 owns.

## Acceptance criteria

- [ ] One command writes the blind batches of a run, and one joins the labels and prints the report.
- [ ] The batches hold no arm name, and the order of each pair is stored apart from them.
- [ ] The Off against Off report gives the spread of every score, and the proposed numbers with the reason for each.
- [ ] The blind sample page works on that run. A frame is at `.scratch/frames/planning-blind-sample.png`, dark theme, 1280 wide.
- [ ] Tests cover the two-order join, the length-matched rate, turn averaging, and a record whose name appears without a fact. Each guard is proved to bite.
- [ ] The harness README describes the scoring steps.
