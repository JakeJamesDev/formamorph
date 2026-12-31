# Spec: Skill Scaling

Status: done
Status note: Closed on 2026-12-29. The popover was rebuilt on 2026-12-30 (Q21). Tickets 01–08 landed; the last landing is 5e6fe0b3c. Review: spec text corrected, and the preview start value fixed in 1460054c3. Gates green on 2026-12-29.
Spec session: skill-scaling — spec

## Problem Statement

An author wants a Skill to get stronger with its user and weaker against its target. Firebolt should hurt more from a caster with more Mana, and Chain Lightning should hurt less against high Magic Resist.

A result row holds one fixed number today. The only way to scale it is a When Used script. An author who doesn't write code can't do it at all, and one who does repeats the same script on every Skill.

## Solution

The amount in a result sentence becomes an equation that the author builds in the World Editor. The author starts from a base number and adds **Stat Terms**: a number times one stat of the user or the target.

> On the target, modify Health by −(20 + 0.5 × user's Strength − 0.25 × target's Armor)

A click on the amount opens a small editor with the base, the terms, the limits and a live preview. An Apply Effect row's power works the same way, so a stronger caster applies a stronger Poison. A Skill with no terms works and reads as it does today.

## Rulings

From the grill of 2026-12-28. R-numbers without a prefix are the Skills spec's (`docs-internal/specs/skills/spec.md`).

- **Approach.** Structured Stat Terms, not a typed formula and not presets. Two stats can't be multiplied together. That still takes a script.
- **Q1.** Stat results and Effect power can have terms. Success chance and cost stay fixed numbers.
- **Q2.** Terms read stats before the Skill's cost is paid.
- **Q3.** A term reads the user's or the target's stat. It never reads a Global Stat (R38 stands) or a named entity's.
- **Q4.** A term reads one of four parts: the value, the max, the missing amount (max minus value), or the percent full (the value's place from min to max, 0 to 100).
- **Q5.** The result sentence shows the full equation.
- **Q6.** An amount stops at 0, so terms never turn damage into healing. The author can also set At Least and At Most.
- **Q7.** A scaled stat amount rounds to a whole number, with a switch to turn that off. Effect power never rounds.
- **Q8.** The AI is not told how strong a use was. It still hears hit or miss.
- **Q9.** A stat amount with a term has a Raise or Lower switch. A plus term always makes the change stronger, and a minus term always makes it weaker.
- **Q10.** Each target gets its own result from its own stats. An "On the user" row with a target term lands once per target, base included. Without a target term it lands once, as today.
- **Q11.** A stat that the user or target lacks, or that is switched off, counts as 0.
- **Q12.** An Effect whose power comes out at 0 does not apply, and the log says so.
- **Q13.** Terms show in Simple and Advanced mode.
- **Q14.** The amount editor previews the result with one test number per stat, filled with the stat's starting value. Nothing from the preview is saved.
- **Q15.** The player's Skills tab does not change.
- **Q16.** Emberwatch uses scaling as the example. The assault drone world stays as it is.
- **Q17.** A weaker reapply of a held Refresh or Extend Effect still changes nothing. The log now says that it was too weak. This covers every applier.
- **Q18.** (Widens R51. From the spec review, 2026-12-29.) A scaled result that comes out at 0 still counts as the Skill's change. The game drops a stat-pass change in that result's direction, on that holder and stat.
- **Q19.** (Narrows Q10. From the spec review, 2026-12-29.) An "On the user" Apply Effect row with a target term applies once, at the strongest of its results. Stat rows still land once per target.
- **Q20.** (Widens Q18. After the close, 2026-12-29. The user ruled on the renewal at the same power; the build applies the same rule to the other two.) An Effect that a Skill applies counts as the Skill's change even when it leaves the holder no stronger in it: a weaker one refused, one renewed at the same power, or one that takes the place of a copy that ends. The game drops a stat-pass change in the direction of each of its value and max rows. A copy that adds power counts by what it moves, as before.
- **Q21.** (Replaces the popover's layout, and the first multiplier of 1. After the close, 2026-12-30.) What should the scaling popover look like? The user picked "Short": a receipt, with one line per number, what each line adds on the right, and the total under them. A new stat starts at 0.2 for an amount and at 0.01 for a power. The stored shape and the math do not change. Ruled out: "up to" boxes that set a stat's result when it is full, sliders, and three totals side by side. The prototype is on `prototype/skill-scaling-popover` at `0327bec32`, as variant A1. Run it with `npm --prefix .claude/worktrees/prototype-skill-scaling-popover run dev -- --port 5187 --strictPort`.

## User Stories

**Authoring the equation**

1. As an author, I want to add a stat to a Skill's amount, so that the Skill scales without a script.
2. As an author, I want to add several stats to one amount, so that attack and defense both count.
3. As an author, I want to pick whether a term reads the user or the target, so that I can write Strength against Armor.
4. As an author, I want to pick a stat's value, max, missing amount or percent full, so that I can heal a share of max Health or hit harder on a hurt target.
5. As an author, I want to use the same stat in two terms, so that both its value and its max can count.
6. As an author, I want a minus term, so that a stat can weaken the result.
7. As an author, I want a base of 0, so that an amount can come from stats alone.
8. As an author, I want a Raise or Lower switch, so that I never have to work out signs for damage.
9. As an author, I want to remove a term, so that I can go back to a simpler amount.
10. As an author, I want an amount with no terms left to become a plain number again, so that the sentence reads as it did before.
11. As an author, I want to set At Least and At Most, so that a hit always does at least 1 and never kills in one blow.
12. As an author, I want scaled amounts to round to whole numbers, so that players see clean stats.
13. As an author with a stat from 0 to 1, I want to turn rounding off, so that small amounts still work.
14. As an author, I want terms on an Effect's power, so that a stronger caster applies a stronger Effect.
15. As an author, I want terms in Simple mode, so that I can use them without the advanced tools.
16. As an author, I want an amount with no terms to keep its single number box, so that simple Skills stay simple to edit.

**Reading and checking it**

17. As an author, I want the result sentence to show the full equation, so that I can review a Skill without opening anything.
18. As an author, I want a sentence that lands once per target to say so, so that I'm not surprised by a group drain.
19. As an author, I want a live preview with my own test numbers, so that I can balance a Skill while I write it.
20. As an author, I want the preview to start from the stats' starting values, so that it means something at once.
21. As an author, I want a term whose stat I deleted to show as broken, so that I can fix it.
22. As an author, I want undo, redo and Reveal Origin to work on each part of the equation, so that it edits like every other field.
23. As an author, I want the Test Bench to use the real equation, so that I can test a Skill against real entities.
24. As an author, I want Formaquestion to read the equation on a Skill, so that its answers about my Skill are right.
25. As an author, I want a term to follow a stat's rename, so that nothing breaks.

**In play**

26. As a player, I want my Skills to grow with my stats, so that raising a stat matters.
27. As a player, I want each target of a group Skill to resist by its own stats, so that enemies feel different.
28. As a player, I want a Skill that costs Mana and scales with Mana to use the Mana I had when I used it, so that the result matches what I saw.
29. As a player, I want damage to stop at 0 against high Armor, so that my attack never heals.
30. As a player, I want a target without Armor to take the full hit, so that a missing stat never makes someone immune.
31. As a player, I want the log to show the real amount, so that I can see what my stats did.
32. As a player, I want the log to say when an Effect was too weak to apply, so that I know why I paid for nothing.
33. As a player, I want an Effect to keep the strength it had when it was applied, so that it doesn't change under me.
34. As a player, I want a stat re-roll to land the same Skill with the same math, so that a re-roll never changes the rules.
35. As a player, I want entities to scale by their own stats too, so that a strong foe hits hard.

**Sharing**

36. As an author, I want terms saved in my world file, so that my Skills travel with it.
37. As a player who keeps an older copy of an entity through a world update, I want its Skills to bring the stats their terms read, so that they still work.
38. As an author, I want existing Skills to work unchanged, so that I have nothing to fix.
39. As a new author, I want an example in Emberwatch, so that I can copy a working setup.

## Implementation Decisions

**World shape** ⚠️ export-shape change

- A **Stat Term** holds: an id, whose stat it reads (`user` or `target`), a stat id, the part it reads (value, max, missing, percent) and a multiplier. The multiplier is a signed number. A duplicated Skill gets new term ids.
- A Skill's stat row gains one optional **scale** object: its terms, its direction (raise or lower), an optional At Least, an optional At Most, and a flag that turns rounding off. Absent = a plain amount, exactly as today.
- A Skill's Apply Effect row gains the same object without the direction and the rounding flag, since power has neither.
- With a scale, the row's `amount` or `power` is the **base**. It is a strength, not a signed change: the direction holds the sign. It can be 0 or negative, so "0.5 × Strength − 10" is possible. The Skill parser must keep a base power of 0 or less when a scale is present; today it drops one. An absent power with a scale is a base of 1.
- A scale with no terms is not stored. The parser drops one, and drops a term it can't read. When no readable term is left, a stat row falls back to a plain amount: the base, stopped at 0, with the direction's sign. An Apply Effect row falls back to its base as a plain power. A base power of 0 or less has no plain form, so the parser drops that row. It never becomes full power. A scale that is not an object counts as absent, so the row stays plain. A stat row with readable terms but no readable direction reads its amount as a signed one, as the editor's first term does: −20 becomes Lower and 20, and 0 becomes Raise.
- At Least is 0 or more. At Most is above 0 and at or above At Least. The parser drops a limit that is out of range. When At Most is below At Least, it keeps At Least and drops At Most. In the editor, a limit that breaks these rules stays in its box unsaved, as an unusable power does today.
- Only a Skill's rows get a scale. The shared row types that items, traits and Effects use do not change.
- No migration. Every new field is absent in existing worlds.
- **World format.** Skills are a world format 16 signal, and format 16 is not released yet. If this ships in the same release, it needs no new signal, because a world with terms always has a Skill. If Skills are released first, this effort adds format 17 with a Stat Term signal. Proved at the landing: v3.12.0 is the newest tag and holds no Skills, so no signal is added.
- An Effect Copy already stores its power, and a turn's stored Skill Uses store no amounts. ⚠️ The save gains one thing: beside what the queued Skills moved, a sent turn keeps the direction of each of their results that came out at 0 (Q18). A stat re-roll does not land queued uses again, so it can't work this out. The queued Skills' saved moves are unreleased too, so this needs no new save format if it ships with them. Proved at the landing: no release tag holds the saved moves, so save format 16 stands.

**The equation** (one pure module, shared by play and the preview)

- It takes a base, a scale and a way to read one term's stat. It returns the amount or power.
- Order: base plus every term, then stop at 0, then round (stat rows, unless turned off), then At Least and At Most. An author's limit is applied last, so a limit of 2.5 stays 2.5.
- Halves round up, so 14.5 becomes 15. Rounding and the stop at 0 both allow for tiny calculation errors: 0.29 × 50 rounds as 14.5, and a result that should be exactly 0 is 0.
- The direction gives a stat amount its sign after all of that.
- Missing amount is max minus value. Percent full is 0 when min and max are equal.
- The module knows nothing about Skills, so Combat's planned Attack formula (attack minus defense, at least 1) can use it. That use is not part of this effort.

**Skill Use module**

- Writes are worked out from the stats the use starts from, before its cost lands. Every row of one use reads the same stats, so an earlier row never feeds a later one.
- Every story use in one turn reads the stats from before the first of them. Uses queued in the Skills tab land one by one at Send, so each reads what the last one left. Both match how the module already takes its state. Pin both with tests.
- The user's and target's stats resolve as costs and rows do today: the player's stat is the first played entity's that owns it (R26), and a Global Stat never resolves (R38). A missing or switched-off stat reads as 0, with no diagnostic, because a target without Armor is normal. Whether a stat is switched off comes from the gates the turn was sent with, live and on a stat re-roll, as the turn's other entity stat changes read it. A queued use reads the gates as they stand when it lands.
- A row on the target is worked out per target. A row on the user is worked out per target when it has a target term, else once. Limits and rounding apply to each of those results.
- Stat results on one holder and stat then add up into one write, as rows do today.
- An Apply Effect row on the user applies once, at the strongest of its results, whatever the order of the targets. Its stack mode sees one application. It is dropped only when every result is 0 (Q19).
- A user who is one of the targets counts as a target.
- A scaled stat result of 0 writes nothing and gives no missing-stat line. A plain row of 0 works as today.
- A power of 0 drops that application before the Modifier settle, which reads a power of 0 as full power. The use reports the dropped Effect and its holder, and the landing writes the log line, where the Effect's name and Hidden flag are known. It is the same line and the same Effect event as a refused weaker application below. The Test Bench shows it too.
- A miss lands no rows, so nothing is worked out.
- A stat re-roll works a story use's amounts out again from the state it restores. Queued uses do not land again, because their results are part of that state. No amount is stored.
- On a hit, a scaled stat result of 0 still reports its holder, stat and direction. An Effect dropped at power 0 reports each of its value and max rows the same way. So does an Effect that leaves its holder no stronger in it (Q20). The R51 rule drops a stat-pass change that goes in a reported direction, live and on a stat re-roll, for story and queued uses (Q18). A miss reports nothing.

**Effects**

- The Modifier settle reports a refused weaker application as an Effect event, beside started and ended, for every applier: items, Skills and scripts. The player's line names the Effect as its "started" line does. Like that line, it names no holder. It uses the name of the refused dose, not of the held copy. Placeholders are filled in, an unidentified or hidden item keeps its cover name, and no id shows. A Hidden Effect's event stays out of the player's log. The event makes no stat callout.
- The Test Bench's line for a renewed Effect must not show for a refused one. It still shows when the same use also landed an accepted dose of that Effect on that holder.
- The strength rule itself does not change.

**World Editor**

- The amount and power tokens show the equation when the row has a scale. At Least and At Most follow the equation in the sentence. Rounding that is turned off shows only in the popover. A base of 0 is left out of the sentence. The equation wraps inside the sentence on a narrow panel.
- A click opens the popover. With no terms, it holds today's number box and one quiet "Add a stat…" control. With terms, it is a receipt (Q21): a heading with the direction switch (stat rows), the base, a line per term, a line per limit that is set, then the total at the test numbers with the rounding switch (stat rows), and the weakest and strongest result. A term's line shows its sign as a button, and what the term adds. A limit is added from "Add a limit…" and removed with its trash button. An emptied limit box goes back to its saved limit. With terms, the base box takes any number, 0 and negative included, for an amount and for a power.
- The first term turns a signed amount into a direction and a strength: −20 becomes Lower and 20. An amount of 0 starts as Raise. Removing the last term turns the base back into a plain amount, stopped at 0, and drops the limits and the rounding flag. So Lower with a base of −10 becomes 0, never +10. A base power above 0 stays as the plain power. A base power of 0 or less goes back to full power, and the sentence says so at once.
- The first term on an Effect at full power starts from a base of 1.
- A term's stat picker is the one result rows use. "Add a stat…" is itself that picker. A pick adds the term with the user's side, the value and a multiplier of 0.2 for an amount or 0.01 for a power (Q21), so no unset term is stored.
- An "On the user" stat row with a target term reads as landing for each target. An "On the user" Apply Effect row with a target term reads as using the strongest result. This wording shows only when the Skill can reach more than one target.
- A term whose stat is gone shows as broken and counts as 0. Deleting a stat leaves the term in place (R24).
- The preview's test numbers open from the total. They have one number box per stat and side, so the user's Strength and the target's Strength each get one. The number is the stat's value, and its min and max are the authored ones. When the terms read only that stat's max, the number is the max. Missing and percent full are worked out from these, so the numbers always fit together. A number outside the authored min and max is held to them for the result, and its box corrects itself when it loses focus. A box that holds the max is held only to the min. Each box starts at the starting value of the stat as the stat picker lists it. A broken term gets no box. It runs the shared equation module. Its numbers are never saved and make no undo step.
- Each part of the equation has its own history field path, so undo and Reveal Origin find it. When the popover is closed, a reveal lands on the equation in the sentence.
- The term editor is a new visual pattern. Its ticket builds it on the design system's Modifier Sentences reference first, and the user approves the look before it goes into the Results tab.
- Labels above are working names. Final copy follows the Writing Guide and goes through the language catalogs.

**Other readers of a Skill row**

- The Formaquestion Skill page prints the equation, the limits and the rounding. The Effect page lists each Skill that applies the Effect, and prints a scaled power as its equation too.
- World Arrival follows the stats that terms read, on stat rows and Apply Effect rows. A user term is the holder's own stat. A target term is a world part, or the holder's own stat when the Skill's target is The User. The term's side decides this, not the side the row acts on.
- The stat requests' Skill line names only the stats a Skill changes, never the ones a term reads. No prompt text changes, so request bodies stay byte-equal and no probe is due.
- Scripts are unchanged. A When Used script can still add to a scaled result.

**Emberwatch**

- Firebolt scales with the user's Mana, and Smite with the user's Faith. Lay on Hands and Mend Wounds may scale with Faith too, if the balance check supports it.
- At the stats a new character starts with, each Skill lands within a few points of today's number. The ticket shows a table of old and new amounts at low, starting and full stats, and the user approves it.
- The world's "How this world is built" readme names the example.

**Docs and glossary**

- `GLOSSARY.md` gains **Stat Term**, and its **Skill** and **Skill Use** entries mention it.
- The Skills wiki page gets a section on scaling. It shows a worked example with a target's defense as a minus term, because Emberwatch has no defense stat. It says that an Effect that scales with the stat its Skill costs may be too weak to renew, and that scaling with that stat's max avoids this. The Effects page says that a refused weaker dose shows in the log, and that a Skill can set a power too. The world format page lists the new fields.
- Changelog entries go under the unreleased **Skills** topic.

## Testing Decisions

A good test here says what a Skill does to stats and Effects, never how the equation is stored or walked. No new test seam is added (approved by the user).

- **Seam 1: the Skill Use module.** The main seam. Give it a Skill, a user, targets and stats, and check what it writes and what lands. Cases: each part of a stat; user and target terms; minus terms; several terms; a base of 0 and a negative base; stopping at 0; each limit; rounding on and off; the order of rounding and limits; reading before the cost; every row reading the same stats; different results per target; an "On the user" row with and without a target term; a user among the targets; a missing stat, a switched-off stat and a Global Stat; power above 0 and at 0; a plain row unchanged. Also: halves and results within a tiny error of 0; a plain amount of 0 against a scaled result of 0 on a missing stat; an "On the user" Apply Effect row over several targets under each stack mode, in both target orders; a power of 0 never reaches the settle. Prior art: the Skill Use tests.
- **Seam 2: story and queued uses.** Two story uses in one turn read the same starting stats, two queued uses do not, and a stat re-roll lands the same amounts. A stat whose gate changes during the turn scales the same live and on a stat re-roll. A result of 0 drops a repeated stat-pass change, live and on a stat re-roll, for a story use and a queued use. Prior art: the Skill Use landing and queued Skill tests.
- **Seam 3: the Effect settle.** A weaker reapply changes nothing and reports one line under Refresh and Extend, for an item, a Skill and a script. The player's log text is checked for each, for an unidentified item and for a Hidden Effect: no id and no hidden name shows. One settle test pins today's silence on a refusal. Q17 changes that on purpose, so the test changes with it. Prior art: the Modifier settle power tests.
- **Seam 4: the Results tab.** Add, edit and remove a term; the first and last term convert the amount both ways; the sentence text; the broken term; the preview's result; Simple mode. Removing the last term with a base of 0 and below, for an amount and a power. Prior art: the Skill manager tests.
- **Seam 5: the Skill parser and World Arrival.** A round trip of every new field, unreadable terms and limits, and terms whose stats an entity brings along. No readable term left with a base of 0 and below, for an amount and a power. At Most below At Least. A duplicated Skill's term ids. Prior art: the Skills parser and keep tests.
- **Seam 6: Emberwatch through the Test Bench engine.** Each scaled Skill at low, starting and full stats. Prior art: the Emberwatch Skills tests.
- The existing Formaquestion page tests also cover the equation on the Skill page and the Effect page.
- The stat request bodies stay byte-equal for a Skill with terms and the same Skill without them.

## Out of Scope

- Stat Terms on success chance, cost, cooldown or Effect duration.
- Stat Terms on items, traits, Effects or World Options.
- Global Stats and named entities as term sources.
- Typed formulas, and multiplying or dividing two stats.
- A condition on a single result row, such as "10 more damage at 80 or more Firepower". The assault drone world keeps its scripts for this.
- Telling the narrator how strong a use was. That is a prompt change with its own probe.
- Any change to the player's Skills tab.
- Combat's Attack and Defend formula.
- Effects that change strength after they are applied.

## Further Notes

- The world-file and save-file changes need the export-shape reminder in the response every time they are touched.
- R7 of the Skills spec stands: a result row is still a stat change, Apply Effect or Remove Effects.
