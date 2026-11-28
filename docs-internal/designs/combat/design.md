# Combat, Effects, Skills, Party — grill rulings

**Status:** rulings settled 2026-11-27 in one grill. Four efforts, specced and landed in this order: **Effects → Skills → Party → Combat** (Q2). Each effort's spec copies the rulings it owns; this memo holds all of them so later specs start from the same ground.

**Core rule (Q1):** the engine settles every number (hits, damage, costs, durations). The AI narrates the result it is given.

## Effects (spec: `docs-internal/specs/effects/`)

- Q3. A buff or debuff is a new named world entry, the **Effect**. It reuses the item effect row shape (stat value, min, max, regen; grant a trait). Items, skills and scripts all apply Effects.
- Q5. Durations: Permanent, or story time. A combat round has a story-time length, so "3 rounds" is story time and keeps counting down after combat ends. No separate turn-count duration.
- Q6, Q11. Each Effect picks its stack mode: Refresh, Extend or Stack. No Ignore mode.
- Q16. Stack mode has an optional max copy count.
- Q7. Any entity can hold Effects, the player included.
- Q8. An Effect can carry an optional tick script.
- Q10. The tick script runs once per turn (a combat round counts as one turn) and gets the story minutes that passed.
- Q12. Effects carry author tags; a skill or script can remove every Effect with a tag.
- Q13. The player sees each holder's active Effects (name, time left). A per-Effect Hidden flag keeps one unseen.
- Q14. Each Effect has its own switch for whether the narrator is told about it.
- Q15. Items' timed After Use rows migrate to Effects. These rows shipped in v3.6.0; four bundled worlds use them.

## Skills

- Q17. An entity holds its own skill list. Traits, items (owned or equipped) and Effects can also grant skills.
- Q18. A skill can have a stat cost, a cooldown (story time) and a Condition.
- Q19. A skill's result is a list of typed rows (change a stat, apply an Effect, remove Effects by name or tag) plus an optional script.
- Q20. Targets: self, one entity in scene, all allies or all enemies, everyone in scene.
- Q28. Each skill has a Where setting: Combat, Out of Combat, Both. Out of combat, "all allies" means the player plus party; "all enemies" is unusable.
- Q21. Out of combat, the player uses a skill from a panel. It becomes a `skill` entry in the Action List.
- Q22. Typed use works too, as with inventory: the planner matches typed text to a skill, and a panel use and a typed use of the same thing dedup.
- Q23. The AI may have NPCs use skills.
- Q24. A skill has an optional success chance, rolled with a seed before its rows apply.
- Q25. Typed and AI-fired skill uses are detected before narration, in the planning step. The engine rolls and pays first; the narrator writes the real result.
- Q26. A detected use that can't happen (cost, cooldown, Condition) is refused, and the narrator is told why.
- Q27. The planner gets the skills each entity in scene can use right now (passing cost, cooldown and Condition), with name and short description.

## Party

- Q4. "Can fight" is an author checkbox on the entity.
- Q30. Follows + can fight = party member. No separate consent or join step; a member leaves by no longer following or losing the flag.
- Q29. A world setting caps party size.
- Q32. Past the cap, the earliest fighting followers keep their seats. The player can swap members from the party UI; a swapped-out member stays a plain follower.
- Q33. The party UI is an always-on strip of member cards (portrait, stat bars, Effect icons) beside the player's own.
- Q34. The world picks which stats the cards show, the same for every member.
- Q31. Out of combat, the player can use party members' skills from the panel.
- Generic entities never follow (glossary), so they never join the party.

## Combat

- Q47. Combat is off by default and switched on per world.
- Q35. Combat can start from the AI (planner), a script or the player (an Attack panel action).
- Q36. Foes are ordinary entities. No Enemy kind.
- Q52, Q54. Unique entities stay single. A Generic foe fights as per-fight copies (own stats and Effects, numbered "Bandit 2"), copied at Combat Start and thrown away at Combat End; the shared entity stays untouched.
- Q55, Q56. When no fitting authored entity exists, the AI may spawn a runtime character that copies the world's **Default Foe** entity (stats and skills). Without a Default Foe the fallback is off.
- Q49. Only party members and foes fight. Other entities in scene are bystanders unless a script adds them.
- Q37. The world picks a turn order mode: pick together then resolve in order (Pokémon-like), or act one at a time in order (initiative-like). Order comes from a stat or from sides; resolution ties break by a stat or randomly.
- Q9. Round length is one world setting; each round moves the story clock by it.
- Q39. The player picks each party member's action; a per-member Auto toggle lets the engine choose.
- Q40. Foes and Auto members choose by their tactics script when they have one, else the AI picks from their usable skills. The engine still resolves.
- Q42. In combat the player acts from a skill-and-target menu or by typing; the planner matches typed text.
- Q43. Built-in actions for every combatant: Attack, Defend, Use Item, Flee.
- Q48. Attack and Defend use a world preset formula (attack stat, defense stat; damage = attack − defense, at least 1). Before/After Action hooks replace the math.
- Q38. A combatant is out when a world-picked defeat stat hits its minimum; On Defeated can override.
- Q44. When the player's side loses, combat ends and the narrator is told. A world script decides consequences; no forced game over.
- Q45. Script timings: Combat Start/End, Round Start/End, Before/After Action, On Defeated.
- Q41. One narration per round, covering every action in order. An engine combat log shows each result as it resolves.
- Q53. Each round's combat log is kept with its turn in history, collapsed under the narration.
- Q46. Regenerating a round's narration changes only the prose; seeded rolls keep every result.
- Q51. In combat a combat panel replaces the action box area (turn order, foe cards, action menu, live log). The story page stays above; the party strip stays.

## Corrections found during the grill

- The QuickJS sandbox already reads entities, locations, items and memories and writes entity stats and traits (`src/lib/statCodeSurface.ts`). Sandbox exposure is not a blocker for combat scripts.
</content>
</invoke>
