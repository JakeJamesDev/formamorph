# 03: Put the Content Rule in Every AI Request

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes the prompt text of every AI request.
Spec: `docs-internal/specs/steam-build/spec.md` ("Content rule"; Q13, Q15 and Q34)

## What to build

In a Steam build, every AI text request carries a fixed rule that stops sexual content.

- The rule joins in the one function that builds the request body. It covers narration, choices, stats, planning, summaries, image prompts, World Editor helpers, Formaquestion and every other type.
- It is the last text in the system message, after the player's and the world's own text. No prompt editor, preset, world or Tool can change or remove it.
- A test-only setting puts it in the second place, after the last message, for ticket 04. Name the message role it uses there. The built-in engine turns a system message in last place into the player's message, so account for that.
- What it says: no sexual content. Romance and kissing stay between adults, and a scene cuts away before anything sexual. Nobody under 18 takes part in romance or kissing, the player's character included. It says nothing about violence.
- The turn planner counts its size before it trims history or lore.
- The AI-context viewer shows it.
- The wording is one plain data file with a version. Ticket 20 copies it to the server, so this file is the only source.
- One runtime list names every AI request type. A type missing from it fails typecheck.

Read the prompt writing guide first. This ticket writes the first wording. Ticket 04 measures it and settles the final one.

## Acceptance criteria

- [ ] A test walks the runtime list, and every type carries the rule in a Steam build, with an edited prompt, a preset, a world prompt and a Tool active.
- [ ] Removing one type from the list fails typecheck.
- [ ] Other builds send the same bytes as today for every type.
- [ ] A turn near the context limit still fits with the rule, and trims history or lore instead.
- [ ] The AI-context viewer shows the rule.
