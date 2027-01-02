# 09: Test Your Messages in Every Thinking Mode

Status: ready-for-agent
Blocked by: 07 — Narration Message Chips
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it can change the narration request of three thinking modes.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Probes"; Q4 and Q17; stories 23 to 25)

## What to build

Today the custom narration message, direction, actions and effects go out only with Thinking off. This ticket tests whether they can go out in Inline, Planning and Staged, and the user decides per mode.

- Follow the `probe` skill. The bar is Formamorph AI's model. Report the cloud default beside it.
- Compare today's request with one that also carries the user message, direction, actions and effects, in today's field order.
- Measure: dialogue, whether the narration follows the plan, whether it follows a `[bracket]` direction, listed actions shown, and plan text that leaks onto the page.
- Include turns with no direction and no actions as controls.
- Give the time and the machine before a long run. Then bring the user one table per mode, with a recommendation and the run links, and wait for their decision.
- Turn the messages on for the modes that the user picks. Record new expected requests for those modes only.
- A mode that the user rejects keeps today's request and the editor note from ticket 07.
- If all three modes win, remove the note and the rule about messages that a mode skips.

## Acceptance criteria

- [ ] The numbers for each mode and model are in the ticket, with a link to each run.
- [ ] The user's decision per mode is in the ticket and in the spec.
- [ ] In a mode that won, the request carries the user message, direction, actions and effects.
- [ ] In a mode that lost, the recorded request has not changed.
- [ ] The wiki page on thinking says what each mode sends.

For you: decide for Inline, Planning and Staged from the tables in this ticket.
