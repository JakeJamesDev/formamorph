# 08: Landing Page Generator

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It carries a `For you:` line (the deployed page) and changes the deploy step, which the gates do not run.

## What to build

The landing page is built from one template and the landing namespace (Q22). A visitor sees the same English page as today.

- A generator reads the template and the English landing namespace and writes the page.
- Move the text of the hand-written page into the landing namespace. The text in the tour and hero scripts stays where it is; ticket 09 moves it.
- The generator runs in the deploy step and in the site's dev preview.
- English stays at the root (Q23).
- Prove the generated English page equal to the hand-written page, then remove the hand-written page. The template is the source from then on.
- Screenshots and the legal pages stay as they are.

This ticket owns the generator and the template. Tickets 09 and 10 extend them.

## Acceptance criteria

- [ ] The generated English page equals the hand-written page byte for byte, or the ticket lists each difference and why a visitor cannot see it.
- [ ] The comparison is recorded in the ticket with the commit of the hand-written page it used.
- [ ] After the removal, a test fails when the template names a key that the landing namespace lacks.
- [ ] The dev preview serves the generated page.
- [ ] The deploy step builds the page before it copies the hosting folder. Name the step and how you checked it without a deploy.
- [ ] Redirect and header rules still apply to the generated page. Name what you read to confirm it.
- [ ] The developer guide says how to change landing page text.

For you: after the next site deploy, open formamorph.ai and confirm the landing page looks and behaves as before, with the tour and the hero included.
