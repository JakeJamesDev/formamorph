# Test harnesses

These harnesses render real app views under the real providers. Pick the smallest one that holds what the test needs.

| Harness | Renders | Use it for |
|---|---|---|
| [`renderMainMenu`](./mainMenu.tsx) | The main menu alone, with App's providers | Library, menu dialogs and menu flows that never leave the menu |
| [`renderGameViewer`](./gameViewer.tsx) | The game view on a loaded world | Play and game dialogs |
| [`renderMiddlePanel`, `renderLeftPanel`, `renderInGame`](./gamePanels.tsx) | The three gameplay panels on a loaded world | Panel behavior without the whole game view |
| [`renderAppShell`](./appShell.tsx) | The whole App, opened on the main menu | Moves between screens, shared dialogs, surface requests, the back button, and menu render counts |

## The game view's turn end

In the app, a turn holds its choices until the narration's reveal has played and the action row has opened. Both take real time, and a test would wait for them on every turn.

- ⚡ **By default** `renderGameViewer` turns the narration reveal effects off, as a player can in Settings, and sets the action row's open time to zero. The choices show as soon as the model's answers are in, or once the After the AI scripts that change them have run.
- 🎞️ **`realRevealTiming: true`** brings back the app's own timing: the default effects and the full open time. Ask for it when the test is about the reveal, its pacing, or the order of the turn end.
- 📝 **Narration text** then shows through the character crawl. The turn end does not wait for the crawl, and the finished turn shows its stored text in full. Wait for the text on screen. The live text store (`getGameplayText`) can still be behind when a turn ends, so wait for it too.

No game view test file sets the reveal settings or the open time itself. The helper puts both back after each test. [`GameViewer.turnEndTiming.test.tsx`](../views/GameViewer.turnEndTiming.test.tsx) shows when the choices release in each case.

## Catalog text

[The shared setup](./setup.ts) starts the real English catalog, so a test asserts on the English a player sees.

- 🌍 `TEST_LANGUAGE` from [`testLanguage.ts`](./testLanguage.ts) is a second language that never ships. Switch to it with `i18n.changeLanguage` to prove text follows a language change.
- 🔁 The setup goes back to English after each test.
- 📖 [`src/i18n/README.md`](../i18n/README.md) covers adding a string.

## Element stacks

React's development build records a stack for each element it creates, and the recording costs mount and render time. [The shared setup](./setup.ts) turns the recording off.

- 🔇 **What is lost:** `captureOwnerStack()` returns an empty string. React's warnings and an error boundary's component stack read the same with the recording on or off.
- 🔊 **To turn the recording back on** for one run, set `FORMAMORPH_ELEMENT_STACKS=1`:

  ```powershell
  $env:FORMAMORPH_ELEMENT_STACKS = '1'; npx vitest run <file>; Remove-Item Env:FORMAMORPH_ELEMENT_STACKS
  ```

[`setup.elementStacks.test.tsx`](./setup.elementStacks.test.tsx) checks both states.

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
