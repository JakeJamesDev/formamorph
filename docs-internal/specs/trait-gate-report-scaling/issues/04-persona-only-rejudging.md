# 04: Persona-Only Re-judging

Status: wontfix
Status note: Ticket 03 met the bar (12× median 3.83 s < 5 s), so Q5 does not open this ticket. The margin is thin (runs 3.59–4.30 s); a later miss reopens it.
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it changes which gates each persona choice judges, so a miss changes World Doctor findings in ways the existing tests may not reach.

## What to build

On a world with many Personas, the trait checks cost about one pass over the world plus a small part per Persona, not a full pass per Persona.

- Judge every gate once. Per persona choice, re-judge only the gates whose chain reads persona facts: a You Condition, a Playing As Condition, a persona-only owner, a self-named gate, or setup stats.
- Every finding stays the same as today.

## Acceptance criteria

- [ ] Settled in a grill first; the criteria are written then.
