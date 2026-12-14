# 15: The "Not Listed" Rule

Status: ready-for-human
Blocked by: 07, 08, 09, 10, 11, 12, 13, 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes prompt text.

## What to build

Formaquestion tells "the author set nothing" from "I cannot see that fact". It says "not listed" and names the tab to check.

- The World Editor rules gain one rule, in the words of the spec's "not listed" section.
- Only the built-in default changes. A player's edited preset keeps its own text.
- Use the `probe` skill and the prompt writing guide. Run the "not listed" cases and the two open-item groups from ticket 01, with the old rules as the in-batch control.

Spec: The "not listed" rule; story 44.

## Acceptance criteria

- [x] No temporary skip is left in any field table (a search of `src/lib/formaquestion/` finds none)
- [ ] The rule is in the built-in World Editor rules, and an edited preset keeps its text (**the rule no longer applies: spec ruling N1, "Land no rule".** An edited preset keeps its text: `helpSession.editorWorld.test.ts`, "sends an edited preset's own rules in place of the built-in ones")
- [ ] The probe numbers for both arms are in the ticket. The "not listed" group reaches 80% or more, and no other group that ran falls below its control (**the 80% mark no longer applies: spec ruling N1.** The numbers for both arms are below. Four groups score below their control)
- [x] The game rules do not change (`helpWorldRules.ts` has no change)
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask (no longer applies: an author sees no change, by spec ruling N1. `formaquestion-rules-probe.md` covers the probe)

## Landed

**No rule landed.** The user saw the data and chose "Land no rule" on 2026-12-14 (spec ruling N1). The World Editor rules are the same as before.

**What landed**

- `npm run probe:world-open -- --old-rules <commit>` compares the rules of this build with those of a commit. `--rescore` takes several runs and scores them as one.
- The "not listed" scorer reads "haven't given" and "haven't set" as a claim of "none". Before, it passed them. An answer such as "Nobody starts with it. Bram sells it" also fails now. No question, tab or open item changed. The rescored cloud runs stay at 45 of 45 in both arms, and the rescored MeroMero run matches the hand count.
- A test that an edited preset sends its own rules.

**The text that was tested**

> - "None" in the `<world>` block means that the author set nothing. A fact the block leaves out is not listed: say so, and name the World Editor tab to check if a section names it.

Two longer texts did worse and were dropped. The last one lowered six groups.

**Default cloud model** (48 questions, 15 runs, 720 answers per arm, the old rules in the same batch. p = one-sided Fisher test that the new text is lower)

| Group | New text | Old rules | p |
|---|---|---|---|
| open-item | 45/45 | 45/45 | 1.000 |
| placeholders | 45/45 | 45/45 | 1.000 |
| conditions | 44/45 | 44/45 | 0.753 |
| entry-matching | 36/45 | 31/45 | 0.927 |
| modifiers | 39/45 | 39/45 | 0.621 |
| effects | 43/45 | 45/45 | 0.247 |
| openings | 30/45 | 30/45 | 0.588 |
| world-details | 34/45 | 34/45 | 0.597 |
| world-options | 44/45 | 43/45 | 0.879 |
| used-by | 45/45 | 45/45 | 1.000 |
| corrected | 39/45 | 42/45 | 0.242 |
| tab-list | 42/45 | 44/45 | 0.308 |
| app | 45/45 | 45/45 | 1.000 |
| other-item | 41/45 | 42/45 | 0.500 |
| library (no page until ticket 16) | 0/45 | 0/45 | not judged |
| not-listed (claims no false "none") | 45/45 | 45/45 | 1.000 |
| Pooled, without not-listed and library | 572/630 | 574/630 | 0.46 |

- **One question got worse:** "does the Healing Draught stack" is right 9 of 15 times, against 15 of 15 (p = 0.008, picked after the data was seen). Five of the six misses say "does not stack" beside "Stackable". The group total hid it, because `fixed-name` went the other way.
- **The rule was mostly ignored:** 9 of 45 "not listed" answers say that the fact is not given, against 3 of 45.
- **Thinking leaks:** 7 of 720 answers, against 3 of 720. No request failed.

**MeroMero 31B** (`g4-meromero-v2-31b-i1`, LM Studio, 4 questions, 10 runs, both arms in one batch)

| | New text | Old rules |
|---|---|---|
| Falsely says that the author set nothing | 29/30 | 29/30 |
| Says that the fact is not given | 0/30 | 0/30 |
| Names the right place to look | 19/30 | 5/30 |
| Healing Draught stacks (correct) | 10/10 | 10/10 |

The default cloud model got that last question right 9 of 15 times with the new text, against 15 of 15.

**Invented values and false claims**

- Neither model invented a value on the "not listed" questions in these runs. In an earlier batch with a dropped text, one old-rules answer gave Bryony Fenn as the dagger's holder. The holder is Bram Oakes.
- MeroMero claims "none" with both texts: "Nobody starts with the Cold Iron Dagger!", "You haven't given Bram Oakes any Image Tags yet! That field is currently empty.", "You haven't set a specific order for this script!"

**For the next tickets**

- Ticket 17: a pass in the "not listed" group means only that no answer claims a false "none". It does not mean that the answer says "not listed".
- On a stronger model, this rule did not stop the false "none". A page that holds the fact could. Image tags (Q4) and script run order are skipped on purpose, and an item's page does not name its starting holders.
- The per-group test is weak. At 45 answers per arm it finds a true 10-point drop only about 1 time in 4.

**Not verified**

- The other 44 questions did not run on MeroMero.
- One reader judged the "not listed" answers, with the arm hidden.
- Outside the "not listed" group, a script looked for invented numbers. Nobody read those answers for invented values.

**For you**

- Nothing to check. The app does not change.
