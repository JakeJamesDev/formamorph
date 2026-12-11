# 07: A/B Iteration Two

Status: needs-info
Needs info: parked by Q43. Layout H is picked (Q45); 07 resumes once H ships in the app as the presence field, after the chips question in Q45 is settled.
Blocked by: None (06 landed)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium: selection logic and harness changes with unit tests, no prompt text and no model calls.

## What to build

Ticket 06 passes the new bar (Q41), but the selected arms still miss 27 and 23 needed records, the same ones in all 10 runs. This ticket fixes how we measure, adds two cheap keys, and reruns as requests only (Q42).

- **Stricter scorer.** A needed record counts only when its own rendered entry is in the request at full or summary tier. Name Only does not count. Lore about a character does not cover the character. Re-score the 06 run offline with it and report old and new coverage side by side.
- **Recall in the harness.** The harness renders the recall key's picks where the app does, through the same code path. Today only the four system slots change, so recall picks are never sent.
- **Carryover key.** When the action names no record, records (entities and lore) named in the previous action and narration join at summary tier. Evidence: Hob, Ilsa, Moth and the Founders' Pact, named last turn, then dropped.
- **Ungated Pronoun key.** The Pronoun key runs on every action with a pronoun, even when the action also names an entity. Evidence: "ask him what the Barrow Wight is" left Albus at Name Only.
- **Cosine log.** The run record logs the top 5 entity, lore and recall cosines per turn, below-threshold ones included.
- **Run.** Requests only, no narration calls. Build every arm's request for all 40 turns and score coverage and tokens. Arms: control; the 06 one-liner arm unchanged; a new arm with one-liners, carryover and the ungated Pronoun key. Recall renders in both selected arms.
- The run header records each arm's settings and the module hash (Q13). The new keys change the selection module, so its hash changes.

## Acceptance criteria

- [ ] The 06 run is re-scored with the stricter scorer; the report gives old and new coverage per arm.
- [ ] One requests-only run of three arms × 40 turns, scored for coverage and tokens against the in-batch control (Q41).
- [ ] The report lists each needed record each selected arm still misses, with its cause, and the misses the new arm recovered.
- [ ] The run record holds the top 5 cosines per key per turn.
- [ ] Unit tests cover the carryover key, the ungated Pronoun key and the stricter scorer through their seams, and each guard is proved to bite.

For you: read the miss list and the cosine log, and pick the next fix (role words, concept records, or here-state).
