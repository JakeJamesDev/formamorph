# Spec: Trait Gate Report Scaling

Status: done
Status note: Closed 2026-12-10. Tickets 01–03 done, 04 wontfix (Q5); last landing 6af3a50e3. Review clean; 1 gap deferred to the backlog. Gates green on 2026-12-10.
Spec session: trait-gate-report-scaling — spec

The **World Doctor**'s trait gate checks must finish on worlds with large trait groups. Today their shared report grows much faster than the world, so on such worlds the first pass fails and later passes show ten timed-out checks.

## Problem Statement

Since Test Bench Containment, a slow **World Doctor** rule no longer freezes the editor. It times out after the 20 s heartbeat. Ten trait checks read one shared gate report: the two Pick Count minimum checks, the five requirement checks, the own-stat read check, the zero-span percent check and the gated-default check.

On a world with large trait groups, every one of them is slow. The runner reruns past at most five stuck rules in one pass, so:

- **The first pass fails outright.** It times out on six gate checks, then the Issues list shows an error line and Check Again, with no findings at all. That takes about two minutes.
- **The next edit shows ten timed-out rows.** It skips those six, times out on the other four, and only then shows the rest of the findings.

Investigation (2026-12-10, Node, Emberwatch with its traits, entities and items copied N× into the same groups):

| N | old | with the cascade fix |
|---|---|---|
| 1 | 45 ms | 56 ms |
| 4 | 638 ms | 324 ms |
| 8 | 12.5 s | 2.4 s |
| 12 | – | 8.4 s |

Causes:

1. **One report, ten rows.** All ten rules only read one gate report, built once per world object. When the first one times out, the worker is replaced, the world object is new, and the next gate rule builds the whole report again. One slow report shows as ten timed-out checks. A report that throws shows as ten failed checks the same way.
2. **Cascade order is quadratic.** When defaults settle, the turned-off traits are put in order: each before every trait it requires. For each pair of turned-off traits, the order resolves every Condition's targets again from scratch. Cost: O(K² · r · G), with K turned-off traits, r Conditions per trait, G targets per Condition. When entities hold a **Link** to a whole group, held traits grow as entities × group size, so group size enters twice. In an 8× profile this was 9.6 s of 11.2 s.
3. **Each persona choice is a full pass.** The report judges every gate under None and under each world **Persona**. Each choice settles defaults twice and rebuilds the gate index about seven times. Cost: O(persona choices × held traits).

## Solution

- The gate report grows linearly with held traits for each persona choice. Test Bench Containment ticket 05's 12× shape builds it in under 5 s in Node (Q1).
- The gate report runs as its own check before the ten gate checks. If it times out or throws, the author sees one row that names it, not ten, and the pass goes on (Q4).
- A test fails when the report's growth turns super-linear again (Q3).
- Every finding stays the same as today: same findings, same order, same wording.

## Rulings

- **Q1. Bar.** Test Bench Containment ticket 05's 12× shape (264 traits, 228 entities, 24 Personas): the gate report finishes in under 5 s in Node. A ticket measures it; it is not a CI test. 5 s × 4 for Android and low-end devices = the 20 s heartbeat.
- **Q2. Persona cost.** Build the gate index once and share it, and drop repeat settles, before any deeper change.
- **Q3. Guard.** A growth-ratio test, not an absolute budget.
- **Q4. One row.** The gate report is its own check. A timeout there skips all ten gate checks and gives one row.
- **Q5. Bar missed.** If ticket 03 leaves the 12× shape at 5 s or more, ticket 04 (Persona-only re-judging) opens.
- **Q6. Row name.** The report's row gets one new check name, written from the Writing Guide.
- **Q7. Tickets.** 01 cascade order + growth test · 02 the report as its own check · 03 shared gate index · 04 conditional Persona re-judging.

## User Stories

1. As an author with large trait groups, I want the World Doctor's trait checks to finish, so that I see my Pick Count and requirement problems.
2. As an author whose entities hold a Link to a whole trait group, I want the checks to stay fast as the group grows, so that a bigger roster costs no more than its size.
3. As an author with many world Personas, I want the trait checks to finish, so that adding a Persona doesn't hide my trait findings.
4. As an author, I want the same findings as before the speed-up, so that a fix to speed never changes what the World Doctor tells me.
5. As an author, I want the order of turned-off defaults to stay the same, so that the cascade I see in play matches what the Test Bench shows.
6. As an author on a world that is still too large, I want one row that says the trait requirement checks took too long, so that I'm not shown ten rows for one cause.
7. As an author, I want that one row to offer Check Again like other timed-out rows, so that I can retry after I trim the world.
8. As an author, I want a slow trait report to cost one heartbeat, not ten, so that the rest of my findings show sooner.
9. As an author, I want my first pass on a large world to show findings, not an error line, so that I don't need an edit to see anything.
10. As an author, I want a trait report that crashes to show one failed row, so that one bug reads as one bug.
11. As an author on a slower device, I want the trait checks to finish inside the heartbeat on the measured shape, so that I get the same findings as on a desktop.
12. As a developer, I want a test that fails when the gate report's cost turns super-linear, so that the next quadratic loop is caught in the gates, not by an author.
13. As a developer, I want the growth test to compare two sizes, not an absolute time, so that it doesn't flake across machines.
14. As a developer, I want the existing settle tests to keep guarding the cascade order, so that a faster order can't quietly change the result.
15. As a developer, I want the gate index built once per input and reused, so that each persona choice pays for its world once.
16. As a developer, I want a measured number after the shared index lands, so that we know whether ticket 04 is needed.

## Implementation Decisions

**Cascade order (ticket 01).**
- For each turned-off trait, resolve each plain Condition's targets once and keep the ones that are also turned off. A Not Condition is never met by a trait, as today.
- Order with Kahn's algorithm over the rank-sorted list. Among the traits ready to go, take the one earliest in that list (a min-heap on list position, not on rank: ranks can tie). On a loop, take the earliest trait left, as today. A trait the loop fallback took is marked done and never taken again.
- New cost: O(K · r · G + K log K). Ties and loops resolve exactly as today.
- A prototype of this change kept the settled defaults JSON-equal on 300 of 300 seeded random-gate worlds, and all 333 trait gate tests passed against it.

**Shared gate index (ticket 03, Q2).**
- The index takes everything it reads from the gate input except the active sets, grants and cascade-off list. Calls in one report that share those inputs share one index, passed explicitly or cached on those inputs. The ticket picks the form.
- Settling defaults today runs a settle with nothing active, then one with the defaults, then reruns only when an **Automatic** trait changes the result. The ticket keeps those results and drops settles that cannot change them. Ticket 03 ruling: skip the nothing-active settle when no owner holds an Automatic trait, and reuse a settle whose active input matches an earlier one. The rerun loop stays. The report's two settles per persona (the pass gate and the editor input) read different inputs, so both stay.
- Persona choices are still judged one by one. Which choices run and what each one finds does not change.
- The ticket ends with the 12× measurement against Q1, recorded in its Landed section.

**The report as its own check (ticket 02, Q4, Q6).**
- The report gets its own check id, as a rule head with the new name as its summary. The rule pass builds the report under that id's phase before the first gate rule, so the runner treats a hang there as a stuck rule.
- With that id in the skip set, the rule pass skips all ten gate rules and gives one timed-out row for the report.
- A report that throws gives one failed row with Copy Details, and the ten gate rules are skipped for that pass.
- Check Again on the row runs the report and the ten rules again.
- The new check name is written from the Writing Guide, from a facts list in the author's words. It covers all ten checks, the two Pick Count checks included (Q6, ticket 02 ruling).
- For the frame, a DEV-only world-name marker makes a named check, the report included, wait past the heartbeat, next to the existing DEV throw marker (ticket 02 ruling).
- A gate rule that throws after the report is built still fails alone, as today.

**Persona-only re-judging (ticket 04, conditional, Q5).**
- Opens only if ticket 03's measurement misses Q1.
- Gates are judged once. Per persona choice, re-judge only the gates whose chain reads persona facts: a You Condition, a Playing As Condition, a persona-only owner, a self-named gate, or setup stats.
- Its design is settled in that ticket's own grill, before work starts.

## Testing Decisions

- Tests check what the Test Bench gives (findings, phases, rows), never how the report is computed inside.
- **Growth ratio (Q3, ticket 01).**
  - Shape: Emberwatch scaled 4× and 8×, copies not marked as Personas, so persona choices stay fixed and held traits grow 4×.
  - Each size runs on a fresh world object, after one warm-up run, and takes the median of several runs.
  - It fails when the 8× time is more than 6× the 4× time. Measured: about 4× with the fix, about 10× without.
  - Prior art: the rule pass budget test on adversarial scripts (an absolute budget, so the ratio form is new).
- **Cascade order (ticket 01).** The existing trait gate settle tests stay the guard: each trait before what it requires, order by rank whatever the authored order, returners, exclusion. No new seam. A prototype proved they fail when the order is reversed.
- **Report as a check (ticket 02).**
  - The existing stuck-rule tests with the fake Bench worker: a report phase that hangs gives one timed-out row with the new name, every other finding still shows, and Check Again runs it again.
  - A report that throws gives one failed row.
  - A rule-pass check proves the report phase comes before the first gate rule.

## Out of Scope

- Other World Doctor rules that loop over groups × traits (for example the defaults-over-max Pick Count check). They are not slow on the measured shapes.
- The heartbeat value and the runner's rerun cap.
- A measurement on a real Android device. Q1's ×4 factor stands in for it, as in Test Bench Containment.
- Persona-only re-judging, unless ticket 03's number triggers it.
- What the gate rules find, and their wording.

## Further Notes

- Scaled world for every measurement: Emberwatch, with traits, entities and items copied N×. Each copy gets new ids, keeps the same trait groups, and points its references at its own copies. Test Bench Containment ticket 05 used this shape, with the copies' Persona marks kept.
- Ticket 01 changes the gate module. Ticket 02 changes the report, the rule pass and the runner. Ticket 03 changes the gate module and the report, so it follows both. 01 and 02 can run side by side.

## Outcome

- Ticket 01: 8× report 11–13 s → about 2 s; old vs new settled defaults JSON-equal on 400 of 400 random worlds; growth ratio about 4 (10.8 on the old order).
- Ticket 02: the report's check name is "Trait requirements and Pick Counts". The DEV hang marker holds the thread for 60 s, so with no Worker it freezes the editor for that long.
- Ticket 03: 12× median 3.83 s against the 5 s bar (runs 3.59–4.30 s). Index builds at 8×: 105 → 70, four per persona choice plus two; each choice reads four different inputs, so no more can be shared without changing what a pass reads.
- Ticket 04 did not open (Q5).
- Left as is: the grouping of never-unlockable traits still compares stuck traits pairwise. It was not slow in any measured shape.
