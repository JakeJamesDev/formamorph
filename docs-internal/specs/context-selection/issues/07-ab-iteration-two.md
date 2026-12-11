# 07: A/B Iteration Two

Status: ready-for-agent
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

- [ ] The 06 run is re-scored with the stricter scorer; the report gives old and new coverage per arm.
- [ ] One requests-only run of three arms × 40 turns, scored for coverage and tokens against the in-batch Layout H control (Q41).
- [ ] Control's Entities block equals the shipped `roster` chip's render for the same scene, `mention` included, apart from the captured traits and stats. Both selected arms print a Presence line on each entity entry and no not-here line on any.
- [ ] The report lists each needed record each selected arm still misses, with its cause, and the misses the new arm recovered.
- [ ] The run record holds the top 5 cosines per key per turn.
- [ ] Unit tests cover the carryover key, the ungated Pronoun key and the stricter scorer through their seams, and each guard is proved to bite.

For you: read the miss list and the cosine log, and pick the next fix (role words, concept records, or here-state).
