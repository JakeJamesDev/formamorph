# 05: Settings and AI Setup in the Dialog Host

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: unifies two diverged Settings mounts and the AI setup gate, and introduces the App-level request router every later ticket uses.

## What to build

The dialog host is born. It owns Settings, the AI setup gate and the LLM setup guide for the menu and the game. The active side supplies its extras: the game gives live prompt preview values and the open world for tools; the menu side gives the worlds-restored refresh. Backup and Restore show wherever Settings opens (Q14). The game asks the host for the gate with its play reason and reads the gate's open state, so its readme and demo AI line still wait. Settings requests and surface requests are answered by one App-level router. It sends view-local landings to the active view and reaches the World Editor's leave step through a bridge the menu registers, until ticket 08.

## Acceptance criteria

- [ ] One Settings exists, opened from the menu, a game and over the World Editor. App-shell test.
- [ ] Prompt previews show live values in a game and sample values on the menu.
- [ ] Backup and Restore show in Settings on the menu, in a game and over the World Editor; Start Authoring Tour runs the editor's unsaved-changes step first. App-shell test.
- [ ] The AI setup gate opens at first run on the menu and on play when the AI can't be reached; the game's readme waits for it. App-shell test.
- [ ] A surface request opens the same thing as today for every route in the surface route table, menu and game. App-shell test over the table.
- [ ] A request that lands on the page from inside the World Editor runs its unsaved-changes step; Settings never does.
- [ ] The menu and the game no longer mount their own Settings, gate or guide, nor answer requests themselves.
