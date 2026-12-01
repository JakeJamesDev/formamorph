# 05: Settings and AI Setup in the Dialog Host

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: unifies two diverged Settings mounts and the AI setup gate, and introduces the App-level request router every later ticket uses.

## What to build

The dialog host is born. It owns Settings, the AI setup gate and the LLM setup guide for the menu and the game. The active side supplies its extras: the game gives live prompt preview values and the open world for tools; the menu side gives the worlds-restored refresh. Backup and Restore show wherever Settings opens (Q14). The game asks the host for the gate with its play reason and reads the gate's open state, so its readme and demo AI line still wait. Settings requests and surface requests are answered by one App-level router. It sends view-local landings to the active view and reaches the World Editor's leave step through a bridge the menu registers, until ticket 08.

## Acceptance criteria

- [x] One Settings exists, opened from the menu, a game and over the World Editor. App-shell test. *`App.dialogHost.shell.test.tsx` "Settings over …": one open Settings in each place, the editor still mounted.*
- [x] Prompt previews show live values in a game and sample values on the menu. *Same file, "prompt previews in Settings": the menu preview shows the sample player, the game's does not.*
- [x] Backup and Restore show in Settings on the menu, in a game and over the World Editor; Start Authoring Tour runs the editor's unsaved-changes step first. App-shell test. *Same file: rows on all three, Back Up in place over the editor, leave-then-open from a game (T05-1), and the tour's unsaved prompt before the blank world.*
- [x] The AI setup gate opens at first run on the menu and on play when the AI can't be reached; the game's readme waits for it. App-shell test. *Same file, "the AI setup gate"; reachability is set through a mock of `useAiReachable`, since first run needs the desktop engine.*
- [x] A surface request opens the same thing as today for every route in the surface route table, menu and game. App-shell test over the table. *`App.surfaceRoutes.shell.test.tsx`: 104 distinct routes × menu and game, against `src/test/surfaceRouteReference.json` recorded on Base 18541670a (twice, identical).*
- [x] A request that lands on the page from inside the World Editor runs its unsaved-changes step; Settings never does. *`MainMenu.surfaceRequest.test.tsx` "runs the editor unsaved prompt…" and "opens Settings over the World Editor without asking", now through the host.*
- [x] The menu and the game no longer mount their own Settings, gate or guide, nor answer requests themselves. *Grep: neither view imports `SettingsModal`, `AiSetupGate`, `LlmSetupGuide` or a request hook; both register with `useViewRequests`.*

## Landed

Mutation-tested: seven guards (host Backup routing, the game leave before Backup, the tour's leave step, the readme waiting on the host gate, the game's preview values, the router's editor leave step, the game leave for menu surfaces) each turned their test red.

**Not verified**
- Restore Default Worlds refreshing the library through the host: wired in `App.tsx`, no test.
- No preview frames: the change moves where dialogs mount and adds no visual change.

**For you**
- Spec gap, not built: a `backup` or `aiSetup` *request* over the World Editor still closes the editor first, as on Base. The spec's "host dialogs open over the World Editor without closing them" would change that; `MainMenu.surfaceRequest.test.tsx:125` pins today's behavior. Worth a ruling before 08.
- In a game, Back Up opens over Settings on the menu after the leave, as Back Up does on the menu today.
