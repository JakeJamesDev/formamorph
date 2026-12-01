# Test harnesses

These harnesses render real app views under the real providers. Pick the smallest one that holds what the test needs.

| Harness | Renders | Use it for |
|---|---|---|
| [`renderMainMenu`](./mainMenu.tsx) | The main menu alone, with App's providers | Library, menu dialogs and menu flows that never leave the menu |
| [`renderGameViewer`](./gameViewer.tsx) | The game view on a loaded world | Play and game dialogs |
| [`renderMiddlePanel`, `renderLeftPanel`, `renderInGame`](./gamePanels.tsx) | The three gameplay panels on a loaded world | Panel behavior without the whole game view |
| [`renderAppShell`](./appShell.tsx) | The whole App, opened on the main menu | Moves between screens, shared dialogs, surface requests, the back button, and menu render counts |

## The App shell

`renderAppShell` starts past the intro, the age gate and the first-run step, with the library read from storage.

- 💾 **Storage** is real, over fake-indexeddb, and starts empty each test. Pass `worlds`, `entities` and `dictionaries` to seed it. `storage` holds a spy on every service method; `beforeRender` gets those spies before the App mounts, to hold a launch call.
- 🌍 **Bundled worlds** are left out as deleted. List ids in `bundledWorlds` to have the launch seed and update those for real.
- 🎬 **The intro** is skipped. Pass `intro: true` to launch with it due.
- 🌐 **Server, auth and events** answer through a stubbed `fetch`. `fetchLog` and `requests(prefix)` list what was sent: community-server paths without the origin, other hosts by full URL. Pass `answer` to reply to a path; pass `signedIn` for an account.
- ⬇️ **Updates:** `updateBridge: true` plants a fake update plugin, recorded in `update`.
- 🤖 **The AI probe** gets an empty model list, which reads as a reachable server.
- 📱 **Android:** `android: true` wires the back button; `pressBack()` presses it.
- 🧭 `requestSurface(route)` sends a Take Me There request. `surfaces()` reads the surface registry.
- 🔁 `menuRenders()` counts commits that rendered inside the main menu. `entryFlowRenders()` does the same for the world-entry flow. Call `resetRenderCounts()` right before the interaction you measure, and `settle()` after it so idle work is counted too.

The calling test file still mocks `@/views/VRMViewer`, which jsdom cannot run, and imports the harness before anything that imports the App. [`App.shell.test.tsx`](../App.shell.test.tsx) shows each part in use.
