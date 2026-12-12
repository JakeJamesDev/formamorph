# 05: Story Runs of 10–15 Turns

Status: ready-for-agent
Blocked by: 04, 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket has a `For you:` line, and its result picks the version that ships.

## What to build

The two arms that ticket 07 names and Thinking off each play whole stories (Q19). Single turns cannot show stale storytelling.

- **Scripts.** At least one script of 10–15 player actions per world, fixed before the first run. The actions fit whatever the story did, so no arm gets an unfair turn. Each script has slow and tense stretches, and opens threads that the story should return to.
- **Playing.** Each story grows on its own narration. The list of used records updates after every turn. Arm 3 skips records it offered in the last few turns. History reaches the prompts the way the app sends it. Who is here and where the player is follow the script, the same in every arm. The report says which parts of the app the chain leaves out.
- **Scores.** Repeated material, new records used per turn, open threads dropped, continuity errors, and blind preference over whole stories. Reuse the story-play measures where they fit. The story is the unit.
- **Numbers.** The spec session settles the number of stories per arm and the win numbers for chains with the user before the first scored run. Propose them from a smoke run of one story per arm.
- **Result.** Name one winner under the spec's bar and Q18. If arm 3 does as well as a planner, stop there: Q2 goes back to the user.

No arm met the bar in ticket 04. If none meets it in ticket 07, this ticket does not start until the user decides.

## Acceptance criteria

- [ ] The smoke run of one story per arm is read in full before the scored run, and the Landed section says what it showed.
- [ ] Every story of a script has the same player actions, and each arm's prompts hold only its own story.
- [ ] The report gives each score per arm with its spread, and new records per turn across the story, not only as one total.
- [ ] The report names one winner, or says that none meets the bar.
- [ ] Tests cover the used-record update between turns, arm 3's skip list, and the dropped-thread score. Each guard is proved to bite.
- [ ] The stories open in the Probe Viewer, and the result goes to the spec session in the landing message.

For you: read one full story per arm, without arm names, and say which you would keep playing. The Landed section gives the command.
