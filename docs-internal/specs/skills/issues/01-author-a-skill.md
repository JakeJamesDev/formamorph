# 01: Author a Skill

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: a new world list, a new row union and a world format bump.
Spec: `docs-internal/specs/skills/spec.md` (World shape, UI, Copy; Q17–Q20, Q24, Q28, R2, R7)

## What to build

An author opens a Skills manager beside Effects, creates a Skill in a folder and fills in every field: name, description, AI description, cost, cooldown, Condition, target kind, Where, success chance and result rows. The entity editor gains a Skill list, the played persona's included. The world saves, loads and exports it all.

Result rows are their own union of three kinds: an Instant stat change (value or max), Apply Effect with power and duration, and Remove Effects by Effect or by tag. Each row acts on the target or on the user.

This ticket owns the Skill type, its normalizer, the row editor and the world format entry. The When Used script field is stored and normalized here; its editor comes in 05. Nothing uses a Skill in play yet.

## Acceptance criteria

- [x] A Skill with every field set round-trips through save, load and world export. (`GameDataContext.skills.test.tsx`: export and import, library save and load.)
- [x] The normalizer keeps the three row kinds and drops a timed plain, trait or Body row stored on a Skill. (`skills.test.ts`. A stat row marked Instant stays, without the mark.)
- [x] An absent cost, cooldown, Condition, Where or success chance reads as free, none, always, both and always hits. (`skills.test.ts` for Where and success chance; `SkillManager.test.tsx` shows Free, None and Both store nothing.)
- [x] Deleting a stat, an Effect or a Skill leaves no broken reference: the editor treats it as it treats the same deletion for Effects and item rows today. (`GameDataContext.skills.test.tsx`, by R24. A cost whose stat is gone reads "a stat", as a row does.)
- [x] A world without Skills loads unchanged. A world with Skills carries the new world format, and a world without them does not need it. (`GameDataContext.skills.test.tsx` and the world format tests: format 16, signaled by a world Skill or an entity's Skill list.)
- [x] An entity exported by itself treats its Skill ids as entity export treats Effect ids today; the ticket records what that behavior is. (See "Entity export" below.)
- [x] The manager and every new modal have a dev-route entry, reuse existing editor patterns, and render in both themes. (Dev-route tests; frames in both themes at 1440 and 390 px. The ticket adds no new modal.)
- [x] The glossary gains Skill. Labels and hints are written from a facts list per the Writing Guide. A changelog fragment is written. (`GLOSSARY.md`, `docs-internal/changelog.d/skills-01.md`; `copy:sweep` has no notice on the new copy.)
- [x] The final report gives the export-shape reminder for the world format. (World format 16, save format 16, entity card format 14.)

- For you: create a Heal and a Drain Life in the Skills manager and judge whether the row editor reads clearly.

## Entity export

An entity export carries Effect ids as they are, with no name beside them. An id the receiving world lacks stays stored and does nothing. Skill ids do the same. The entity's Skills tab shows such an id as "Unknown Skill", and the author can remove it.

## Landed

**Not verified**

- The help search vectors are not rebuilt, so help search does not find the Skills pages until the release rebuilds them.
- The world, save and card formats name release 3.13.0. The release corrects it if the number differs.

**For you**

- Create a Heal and a Drain Life in the Skills manager and judge whether the row editor reads clearly. Look at the lead token, *On the target* or *On the user*: `.scratch/skills-01/frames/skill-results-dark-1440.png`.

**Gap found, fixed after the landing**

- Updating a linked entity from its library source replaces its Skill list with the source's. A library editor has no Skills tab, so Skills given in the world can be lost. `skills` is not in `WORLD_OWNED_FIELDS` (`src/lib/linkedContent.ts`), and no ruling covered it. The user ruled that the world keeps its list (R25), and a follow-up commit fixed it with tests.
