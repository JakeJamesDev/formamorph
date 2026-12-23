# 05: Skill Scripts

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: new script names need a world format signal, and the runs join the turn's landing and its re-roll.
Spec: `docs-internal/specs/skills/spec.md` (Turn Pipeline (When Used), Script surface; Q19, R3)

## What to build

An author writes a When Used script on a Skill, tests it, and reads who used it, on whom and whether it hit. Any script can read a character's Skills and cooldowns. Renaming a Skill updates the scripts that name it.

## Acceptance criteria

- [x] A story use's script runs with the item events at the end of the landing, on a hit and on a miss, and again on a stat re-roll. **How:** `turnLanding.test.ts` (the step order, live and re-roll); `scriptLandingBetweenTurns.test.ts`, "Skill Uses between turns".
- [x] The script reads `self` (the Skill), `owner` (the user), `args.by`, `args.targets` (entity entries) and `args.hit`. `args.by` is `'story'` here; 08 adds `'player'`. **How:** `statCodeExecutor.skills.test.ts`; `scriptLandingBetweenTurns.test.ts`.
- [x] Script writes land through the usual write queue and show their usual source. **How:** They land through the same Script Landing as an Effect's scripts: `scriptLandingBetweenTurns.test.ts`.
- [x] The world has a `skills` table by name with id, name and description. Each holder's `skills` gives name, usable and hours left, null when ready. Both are read-only. **How:** `statCodeExecutor.skills.test.ts`, `sandboxSkills.test.ts`.
- [x] Test Code and the Test Bench run a Skill's script with a chosen user, targets, and hit or miss. The Test Bench line that says scripts do not run is gone (R31). **How:** `skillTestUse.test.ts`, `ScriptBox.skill.test.tsx`, `skillBenchScripts.test.ts`, `SkillsInstrument.test.tsx`, and both panels in the running app.
- [x] Renaming a Skill updates scripts that name it. **How:** `statCodeRename.skills.test.ts`. It covers `skills.Mend` and `skills["Mend"]` only.
- [x] The surface list, completions, quick reference and drift guard cover the new names, and the world format detects them. **How:** `statCodeSurface.test.ts`, `statCodeQuickReference.test.ts`, `statCodeVariableTree.test.ts`, `worldFormat.test.ts`.
- [x] A changelog fragment is written. The final report gives the export-shape reminder for the world format. **How:** `docs-internal/changelog.d/05-skill-scripts.md`.

## Landed

A Skill has a **Scripts** tab in Advanced mode. Its When Used scripts run after the turn's item events, one use at a time, on a hit and on a miss. Every script can read `skills` and each holder's `skills`.

The review's Spec agent found four faults:

- The Test Bench dropped World Option writes without a word. It now lists them, and so does Test Code.
- `args.targets` left out a user whose name a later entity shares. The user is now always listed when it is a target. Another target with a shared name still is not, as in `entities`.
- The world format missed five common ways to read Skills, such as `const { skills } = persona`. It now finds them.
- The docs said a rename covers every mention. They now name the form it covers, and the example uses `skills.Mend.name`.

Frames: `.scratch/skills-05/frames/bench-use-light-1024.jpg`, `.scratch/skills-05/frames/test-code-light-1024.jpg`. Both predate the wider label column.

**Not verified**

- A script run from a Skill the story used in a live game with a real model. The landing tests cover it.
- The console showed one 404 for a resource during the app check. Its source was not traced.

**For you**

- Write a script on a Skill, such as `if (!args.hit) owner.stats.Stamina.value -= 5;`. Use the Skill in play, and check the stat after a miss.
- Regenerate that turn's stats, and check that the script ran again with the same outcome.
- In the Test Bench, set **Outcome** to **Miss**, and read what the script did.

**For later tickets**

- 08: pass `'player'` as the cause to `runSkillUseRuns`, and add it to the `args.by` text in `game.json` and the Args table.
- Test Code does not list what a script gives or takes in the inventory. This is older than Skills.
- The Test Bench says **Miss** in the picker and **Missed** in the result, as the spec worded them.
- `codeUses.ts` marks a script's kind with one flag per kind (`effect`, `skill`). One `kind` field would replace several ternaries.
