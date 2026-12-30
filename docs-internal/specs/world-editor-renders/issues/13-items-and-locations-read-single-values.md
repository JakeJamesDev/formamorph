# 13: Items and Locations Read Single Values

Status: ready-for-human
Blocked by: 07, 11
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical move of readers to the hooks that tickets 10 and 11 built.

**What to build:** Typing in Items or Locations redraws only what shows the change. Slots, bodies, currencies, placements, connections, weather and routines are part of this (spec, D8).

- [x] No file of these areas holds a whole-world read. A component moves completely in one step and never mixes the two ways (D8). *An import walk from both tabs finds a whole-world read only in files of tickets 12, 14 and 15.*
- [x] Tickets 12, 13 and 14 can run at the same time, so each shared file has one owner. This ticket owns `RoutineTab`, `BodyLayoutEditor`, `ItemIconField`, `RemoveItemDialog`, `WeatherMaskButton` and `WorldWeatherFields`. It leaves the files that tickets 12 and 14 own. *All six files read single values.*
- [x] A file that only writes uses the stable actions context. *The adapters and panels take their setters from `useWorldActions()`.*
- [x] The inside of the Locations canvas keeps its own redraw rules (spec, Out of Scope). *Only the connected `LocationCanvas` wrapper changed.*
- [x] Rows for the two tabs in both layouts: type one letter in a field, and write to a list that the tab does not show. *`src/test/redrawRows/itemsLocations.rows.ts`. A whole-world read put back into `ItemTree` or the location list made its rows fail.*
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. *No step or assertion changed. The changes are below.*
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). *The table is below.*

## Landed

**Test helpers and mocks that changed**

- `src/test/authoredWorldMock.ts`: each form of a per-value hook reads its own mocked hook and falls back to the other.
- `src/test/redrawRows/itemsLocations.rows.ts` (new).
- `src/managers/LocationManager.test.tsx`: the mocked world can hold entities, parent locations and connections. One Known Here test is new.
- `src/managers/LocationCanvas.world.test.tsx` (new): the connected canvas follows a write.

**Redraws that stay**

- The location detail still redraws on an unrelated write. `PlaceholderField` reads the whole world there (ticket 15). The Location write row does not hold the detail still for this reason.
- The open location Pins tab also redraws on a write to items or bodies. `useTraitStore` subscribes to them. A hook that gives only the pin world removes this.

**No changelog fragment.** The unreleased line "The World Editor does less work for each letter you type" covers this change.

**Times on server-pc**

Seconds for each file. Both runs passed 350 of 350 tests.

| File | Base | Branch |
|---|---|---|
| `authoringTour` | 10.2 | 10.3 |
| `autoSave` | 7.9 | 7.9 |
| `fieldIdentity` | 16.5 | 16.4 |
| `findFocus` | 4.9 | 5.0 |
| `history` | 6.4 | 6.4 |
| `historyFieldPulse` | 10.2 | 10.0 |
| `openingsTab` | 9.9 | 9.7 |
| `scriptSurfaces` | 7.9 | 8.2 |
| `scriptsTab` | 16.4 | 16.5 |
| `tourStart` | 3.0 | 3.0 |
| `total` | 93.2 | 93.2 |

**Not verified**

- The running app. Only tests checked the change.

**Mutation check**

- M1 test: the connected location canvas > draws the world's locations and follows a write
- M2 test: Known Here on the Presence tab > names the parent location an entity is known through
