# 04: Persona Changes Enter the Runner

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the library-persona wait spans renders and must end at unmount, and the snapshot must be taken before the persona moves (Q4, Q9).

**What to build:** a persona change enters through the **Action List Runner**. Persona can no longer change while a past page is open (Q4).

PersonaRow hands its choice to the Runner instead of setting the persona itself. The persona handler sets it after the snapshot. The row's button reads the Runner's guard. For a library persona the Runner waits for its entity on a first land, then calls the handler; busy covers the wait (Q9). The view's wait state goes, and its effect shrinks to one notify into the Runner. Clearing every item redo on a new persona is the act-only extra, so a reverse keeps the redos, as today.

- [ ] PersonaRow no longer sets the persona; the Runner's persona handler does, after the snapshot.
- [ ] The persona row is disabled while a past page is open, while the AI runs, and while the Runner is busy.
- [ ] A module test shows the snapshot holds the old persona.
- [ ] A module test shows the library wait counts as busy and ends when the notify arrives.
- [ ] A module test shows dispose during the wait settles nothing.
- [ ] The item redo tests for persona (a new persona clears redos, a reverse keeps them) pass.
- [ ] The view's persona wait state and its settle effect are gone.
- [ ] A changelog fragment records that persona refuses on a past page.
