# 08: Presence Probe

Status: ready-for-agent
Blocked by: None
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: new prompt layouts, scripted world states and blind labeling; the For you line picks the layout.

## What to build

The narrator gets presence only from block headers today. Known Here people carry no place, and a mentioned person outside the blocks gets nothing. This ticket tests two layouts that put presence on every person the narrator reads (Q43).

- **Temporary renderer.** A probe-only renderer builds the people section from the live chip scene (Position, Movement states, Known Here, relationship pulls). It ships nothing to players and changes no ENTITIES scope. The shipped chip form is decided after the winner (Q43).
- **Presence values:** In scene, Here (quiet), Nearby (place), Elsewhere (true Position), Away. The Movement tag joins the same line.
- **Detail:** In scene and Here full; Nearby summary; Elsewhere and Away name, pronouns, one-line summary and place.
- **Elsewhere set:** Known Here, relationship pulls, and anyone the action or the last narration mentions.
- **Arms:** control (today's default narration prompt); A (one people block, a Presence line on each entry); C (blocks grouped by presence, place and tag on the entry). Bare narration, no planning.
- **Cases:** scripted on the committed test worlds, at least one per rule: the player asks where someone is; the action mentions an Away person; the player calls over a Strict nearby person; a companion follows; a move turn; a quiet Here person. Extend a world only where a rule needs a state it lacks.
- **Run:** cloud default model. Smoke on ~5 cases and read them, then 8 runs per arm per case.

## Acceptance criteria

- [ ] Each case's request in each arm is saved, with the presence the renderer gave each person.
- [ ] Blind presence-error labels for all arms: an Elsewhere or Away person arrives; a here person is placed elsewhere; a Strict person walks over or follows; a where-is answer contradicts the state.
- [ ] The report gives presence errors per arm and per case, and prompt tokens, against the in-batch control (bar: fewer errors, tokens at most 10% over control).
- [ ] Each case has a starred example per arm.
- [ ] Unit tests cover the renderer's presence values and the Elsewhere set through its seam, and each guard is proved to bite.

For you: read the starred cases and pick A, C or neither; then decide the chip form for the winner.
