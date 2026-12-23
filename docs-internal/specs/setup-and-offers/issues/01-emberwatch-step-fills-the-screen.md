# 01: Emberwatch Step Fills the Screen

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on the look of a new visual pattern. The prototype settles the layout, not the finished states, themes and widths.

**What to build:** a new player meets Emberwatch as one full-screen step over its image, with the app's own footer on the image. It replaces the small first-run dialog (Q13, Q18, Q19, D1, D2, D5, D8; spec, Setup window). The prototype's version C is the reference: branch `prototype/first-time-setup`, commit `096b9822c`.

This ticket builds the window so that ticket 06 can add steps to it: a step has a title, a line, a panel and a footer. The step bars and Back show only with more than one step.

- [ ] A fresh profile sees the full-screen step after the intro and the age gate. Play Emberwatch starts the game as today, and Browse Worlds closes the step.
- [ ] Escape does what Browse Worlds does, and each way out marks the step as seen. A replayed intro does not bring it back.
- [ ] The step shows in a build with the community server off. What waits for it today still waits for it.
- [ ] With Emberwatch deleted, the step offers Browse Worlds only.
- [ ] Until ticket 06 lands, the AI setup window still opens first on desktop, as today.
- [ ] The main button is far right on desktop and on top on mobile. The footer uses the app's standard footer and stock buttons.
- [ ] Buttons ignore a click for the app's double-click guard time after the step opens.
- [ ] Focus starts inside the step and stays there. A screen reader gets the title and the line.
- [ ] The content scrolls on a short screen, and no button leaves the view.
- [ ] The full-screen setup is a named pattern in the Design System with a showcase entry.
- [ ] The dev route, the surface map and the first-time browser test follow the new step.
- [ ] Frames in light and dark theme, at desktop and mobile width: `.scratch/frames/emberwatch-<theme>-<width>.png`.
- [ ] Docs: the first step in Starting a Game. One changelog fragment.

For you: open the step at desktop and mobile width and say whether it matches the prototype you picked.
