# 07: A/B Iteration Two

Status: ready-for-human
Blocked by: None (06 and 09 landed)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium: selection logic and harness changes with unit tests, no prompt text and no model calls.

## What to build

Ticket 06 passes the new bar (Q41), but the selected arms still miss 27 and 23 needed records, the same ones in all 10 runs. This ticket fixes how we measure, adds two cheap keys, and reruns as requests only (Q42). Layout H shipped since then (Q45), so every arm now renders on it (Q52).

- **Stricter scorer.** A needed record counts only when its own rendered entry is in the request at full or summary tier. A one-liner counts as summary tier when it carries the record's text; the report counts those records separately. Name Only does not count. Lore about a character does not cover the character. Re-score the 06 run offline with it, on that run's stored requests, and report old and new coverage side by side.
- **Recall in the harness.** The harness renders the recall key's picks where the app does, through the same code path. Today only the four system slots change, so recall picks are never sent.
- **Carryover key.** When the action names no record, records (entities and lore) named in the previous action and narration join at summary tier. Evidence: Hob, Ilsa, Moth and the Founders' Pact, named last turn, then dropped.
- **Ungated Pronoun key.** The Pronoun key runs on every action with a pronoun, even when the action also names an entity. Evidence: "ask him what the Barrow Wight is" left Albus at Name Only.
- **Cosine log.** The run record logs the top 5 entity, lore and recall cosines per turn, below-threshold ones included.
- **Drop the `here` flag.** The selection records lose their `here` flag; the Presence line replaced it (Q43, Q49). The Location chip keeps its not-here line, since places have no Presence line.
- **Arms on Layout H.** All three arms start from the same captured requests.

| Arm | Entities block | Selection |
|---|---|---|
| control | The shipped `roster` chip, read from the default narrator prompt, in place of the four captured entity blocks. Every other block stays as captured | None |
| selected-oneline | The same chip with scope `selected`, with the same opening line and header | 06 settings: `oneLiners` on, gated Pronoun key, no carryover |
| selected-carryover | As selected-oneline | `oneLiners` on, carryover, ungated Pronoun key |

- **Mention.** Every arm's scene gets the turn's `mention` (the action and the last narration), as the app's narration render does (Q51). Without it, control lists no mentioned people and loses coverage that the app has.
- **State from the captures.** Who is here, the current location, traits and stats still come from the captured pre-H prompt. The pre-H re-render check stays, and passes before the run counts.
- **Run.** Requests only, no narration calls. Build every arm's request for all 40 turns and score coverage and tokens. Recall renders in both selected arms.
- **Compare inside the run only.** 06's control was the old layout, so 06's numbers and this run's numbers do not compare directly.
- The run header records each arm's settings and the module hash (Q13). The new keys change the selection module, so its hash changes.

## Acceptance criteria

- [x] The 06 run is re-scored with the stricter scorer; the report gives old and new coverage per arm. `--rescore`; table below, also in that run's `rescore.json`.
- [x] One requests-only run of three arms × 40 turns, scored for coverage and tokens against the in-batch Layout H control (Q41). 120 requests, all with a token count; table below.
- [x] Control's Entities block equals the shipped `roster` chip's render for the same scene, `mention` included, apart from the captured traits and stats. Both selected arms print a Presence line on each entity entry and no not-here line on any. The probe checks all three before it writes a run: control roster 40 of 40, Presence gaps 0.
- [x] The report lists each needed record each selected arm still misses, with its cause, and the misses the new arm recovered. Both lists below and in `report.json`.
- [x] The run record holds the top 5 cosines per key per turn. Entity, location, lore and recall on every record. Two turns have only 3 recall candidates.
- [x] Unit tests cover the carryover key, the ungated Pronoun key and the stricter scorer through their seams, and each guard is proved to bite. 18 reinstated bugs; each one turns its own test red.

For you: read the miss list and the cosine log, and pick the next fix (role words, concept records, or here-state).

## Landed

**Result.** Both selected arms meet the bar (Q41). The carryover arm covers the most and loses nothing that the one-liner arm has.

**A/B iteration two** (requests only, 40 turns × 3 arms, run `narration-ab/2026-12-12T00-01-18-964Z`, module hash `5d88319ef706`). Tokens are the mean per request.

| Arm | Coverage | Through one-liners | Prompt tokens | Coverage not lower | Tokens lower |
|---|---|---|---|---|---|
| control | 63/88 (0.716) | 7 | 4217 | — | — |
| selected-oneline | 65/88 (0.739) | 6 | 3704 (−12%) | ✅ | ✅ |
| selected-carryover | 68/88 (0.773) | 3 | 3743 (−11%) | ✅ | ✅ |

- Recall adds 59 digests in each selected arm: 1913 tokens over the 40 turns, about 32 per digest (Q53). Control gets none.

**06 run, re-scored** (run `narration-ab/2026-12-11T13-40-55-695Z`)

| Arm | Old | Strict | Through one-liners |
|---|---|---|---|
| control | 580/880 (0.659) | 580/880 (0.659) | 0 |
| selected | 610/880 (0.693) | 570/880 (0.648) | 0 |
| selected-oneline | 650/880 (0.739) | 630/880 (0.716) | 60 |

- Every change is lore about a character that had counted as the character: Bracken in `vane-hollow/names#47` and `roles#4`, Sable in `roles#22` and `roles#49`.
- Under the strict scorer, 06's `selected` arm falls below its control. `selected-oneline` stays above it.

**Recovered by selected-carryover**

| Turn | Record | Why selected-oneline missed it |
|---|---|---|
| `emberwatch/names#45` | Albus | The Pronoun gate: the action names The Barrow Wight |
| `vane-hollow/names#28` | Ilsa | No Carryover key |
| `vane-hollow/names#47` | Bracken | No Carryover key |

**Still missed by both selected arms** (threshold 0.39; cap 1 per kind for entities and places, 3 for lore)

| Record | Turns | Cause |
|---|---|---|
| The Shade of Maelis | emberwatch `names#24` | Cosine 0.49, rank 2: over the cap |
| The Shade of Maelis | emberwatch `roles#24`, `roles#49` | Cosine 0.38 |
| The Cinder and Crown | emberwatch `roles#6` | Cosine 0.44, rank 2: over the cap |
| Wenna Tallow | emberwatch `roles#6`, `roles#57` | Cosine 0.34, 0.36 |
| The Sorcerer's Vault | emberwatch `names#24`, `roles#24`, `roles#49` | Cosine 0.30, 0.34, 0.23 |
| The Founders' Pact | emberwatch `names#54` | Its lore is off, so every key skips it (Q28) |
| Turn 8 | emberwatch `names#15`, `roles#15` | Its digest shares no word with the action |
| Cage Birds, Safety Lamps | vane-hollow `names#4`, `roles#4` | Cosine 0.09 to 0.17 |
| Blackdamp | vane-hollow `roles#4` | Cosine 0.27 |
| Bracken | vane-hollow `roles#4` | Here, name only; cosine 0.00 |
| The Stonewrights | vane-hollow `names#22`, `roles#22` | Cosine 0.23, 0.22 |

**Notes**

- The Founders' Pact evidence above does not hold. The entry ships with `enabled: false`, and no captured prompt shows it. Carryover cannot recover it.
- 06's harness moved an entry's stats and traits under the wrong entry when a blank line split the roster tiers. This touched 2 of 80 requests. It is fixed and has a test.
- Three turns have no captured recap (emberwatch `names#54`, `names#57`, `roles#6`), so the harness adds one. Its Now line is approximate: it lists everyone here as present.
- A run now stops with an error when a render check fails or a request has no token count.

**Not verified**

- `rosterMatches`, `presenceGaps` and `missesOf` in the probe CLI have no unit tests. They ran on the real captures only.
- No narration was generated, so this run has no fact errors to compare.

**For you**

- For you: read the miss list and the cosine log, and pick the next fix (role words, concept records, or here-state). Run `npm run probe-viewer` and open `narration-ab/2026-12-12T00-01-18-964Z`. The cosines are on each record, and the misses are in its `report.json`.
