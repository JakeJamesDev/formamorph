# 01: Literal Guard

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It adds a rule to the lint that every gate run goes through. A wrong scope turns unrelated gate runs red, or passes while it checks nothing.

## What to build

A lint guard that fails on inline player-facing text in every form, on a list of areas.

- Test the ESLint plugin for i18next in the mode that reads every string literal. Confirm its package identity and version from the registry first.
- **The bar:** on the Catalog Pilot's two files as they were before the move (read them from git history), the guard flags all 47 strings of the pilot's report.
- If the plugin cannot meet the bar, stop and report. Do not write a custom rule unasked.
- The guard runs in the project lint and in the changed-file lint, as the hardcoded-string check does today.
- **The area list has one line per ticket of this spec, 05 to 24,** each with its ticket number and off. The pilot's two files are on from the start. A later ticket turns on its own line only.
- **Exemptions are named** in the config: callees (console, logging, thrown developer errors), attributes (class names, ids, test ids), word patterns (keys, routes, protocol values), and one marked helper for a fixed English string such as a prompt copy.
- Developer-only paths are exempt by path: the dev router, the design-system showcase, dev fixtures, and tools behind the developer flag.
- Where the guard covers the pilot's two files, the old check stops covering them.

## Acceptance criteria

- [x] The guard flags all 47 pre-move strings of the pilot's two files. The ticket records the run. *(Landed: "The bar run".)*
- [x] The guard passes on the pilot's two files as they are today. *(`eslint` on both files: no finding. One reasoned disable on `saveNoun`, see Landed.)*
- [x] The ticket reports the false alarms per file on those two files, and the exemption each one needed. *(Landed: "False alarms".)*
- [x] A string of each form fails the lint when put back in a covered file: JSX text, an expression in JSX, a prop, a handler, a plain module. *(Landed: "The bite run"; also `eslint.literal-guard.test.ts` › "fails on …".)*
- [x] A covered file fails with a disable comment that has no reason. *(Bite run, and four test rows: no reason, empty reason, block, line.)*
- [x] The area list holds one off line per ticket 05 to 24, and a file outside every on line gets no finding. *(Lines 04 to 24, per the spec session's ruling. Tests "holds the pilot, on, and one line per ticket 04 to 24", "gives no file to two lines", "passes a file on an off line / in no line".)*
- [x] The changed-file lint for a file outside every on line takes no measurably longer. Give both times from one session. *(Landed: "Time".)*
- [x] The guide says how to exempt a string and how a ticket turns on its line. *(`src/i18n/README.md`, "The literal guard".)*
- [x] An all-caps const with a sentence fails in a covered file. *(Added by the spec session. Bite run, and test rows "an all-caps const", "an all-caps label table".)*
- [x] A default value with a sentence fails in a covered file. *(Added by the spec session. Bite run, and test rows "a default value", "a default parameter".)*

## Landed

### 📦 What landed

- [`eslint.literal-guard.js`](../../../../eslint.literal-guard.js): the area list (`LITERAL_GUARD_AREAS`, the record of ownership), the exemption lists, the three selectors, the disable-reason rule, and the config blocks.
- `eslint-plugin-i18next` 6.1.5 (registry: latest; repo `edvardchen/eslint-plugin-i18next`), `mode: 'all'`, templates checked, type info on.
- [`eslint.raw-text-size.js`](../../../../eslint.raw-text-size.js): the raw-text-size selectors, now one list that the root config and the guard both read.
- [`src/lib/fixedEnglish.ts`](../../../../src/lib/fixedEnglish.ts): the marked helper.
- The pilot's two files left `hardcodedStringAreas`; the old check lists no area.
- The disable-reason check is a 20-line rule in the guard module, not a second package.

### 🎯 The bar run

The pre-move files from `14b1c93f2^`, linted at their real paths through the repo config (`eslint --stdin --stdin-filename`): **51 findings, all from the plugin.** They cover all 47 places of the pilot's report. The other 4 are a second fragment of a sentence already counted (`'s'` of `save{s}`, and the second half of the blocked-world sentence) and the two words of `saveNoun` (`'save'`, `'saves'`), which the pilot left inline for ticket 04.

| File | Findings | Places of the 47 |
|---|---|---|
| `LoadGameDialog.tsx` | 42 | 38 |
| `SaveList.tsx` | 9 | 9 |

The plugin's default options missed one place: `OK` (its default word list skips all-caps words). The guard's own word list does not.

### 🔕 False alarms

With the plugin's defaults in `all` mode, untyped, on the pre-move files; each one passes in the landed config:

| File | String | Exemption |
|---|---|---|
| `LoadGameDialog.tsx` | 10 console messages (`'Error loading saves:'` …) | Callee `console.*` |
| `LoadGameDialog.tsx` | `'null'` in `JSON.parse(…)` | Callee `JSON.*` |
| `LoadGameDialog.tsx` | `'FORMAMORPH_save_'` in `key.replace(…)` | Callee `replace` |
| `LoadGameDialog.tsx` | `'exportSave'` | Word pattern: camelCase key |
| `LoadGameDialog.tsx` | `'save'` ×2 (`lockedFormat`, `stampContent`), `'menu'` ×2, `'import-save'` | Type info: each is a union-typed argument |
| `LoadGameDialog.tsx` | `"outline"`, `"ghost"`, `"sm"` | Attributes `variant`, `size` |
| `SaveList.tsx` | `kind="save"` on `NeedsVersion` | Type info: union-typed prop |
| `SaveList.tsx` | `"ghost"` ×2, `"sm"` ×2 | Attributes `variant`, `size` |

Today's files: the one finding was `saveNoun` (`{ one: 'save', many: 'saves' }`), real text that ticket 04 moves with the import helpers. It carries a reasoned disable that ticket 04 removes.

### 🧱 The selectors (spec session ruling: option b)

The plugin skips three places, and no option changes it (rule source, 6.1.5): any string under an all-caps declarator, any default value, and every attribute of a native HTML element except `alt`, `title`, `placeholder`, `aria-label` and `value`. The ruling named the first two; the bite run found the third (`<button onClick={() => setMessage('…')}>` passed), and the same selector form closes it.

- Each selector carries the plugin's word patterns, callees, attributes, object keys and component list, built from the same arrays. Exempt paths apply through the block's `ignores`.
- **Not expressible in config:** the plugin's type check. A string that a union type names passes the plugin but not a selector. Under an all-caps name or in a default, such a value fails (`const TAKES_CONTENT: readonly Action[] = ['install', …]`).
- Selector false alarms: 0 on the pilot's two files (pre-move and today). On [`SupporterListingButton.tsx`](../../../../src/components/community/SupporterListingButton.tsx), an all-caps label table file: 20 findings in `LABELS` and `TIPS`, all real text; 4 false alarms, the union-typed `TAKES_CONTENT` array on line 63. A class table in `StatusPill.tsx` showed a gap in the class-list word pattern (a `/` in the first token); fixed and pinned by a test row.

### 🦷 The bite run

Each form put back into today's `LoadGameDialog.tsx` in memory, linted at its real path through the repo config; unchanged: no finding.

| Form | Finding |
|---|---|
| JSX text | 544 `i18next/no-literal-string` |
| Expression in JSX | 477 `i18next/no-literal-string` |
| Prop (`tip`) | 107 `i18next/no-literal-string` |
| Handler | 258 `i18next/no-literal-string` |
| Plain module | 46 `i18next/no-literal-string` |
| All-caps const | 46 guard selector |
| Default value | 60 guard selector |
| Handler on a native element | 547 guard selector |
| Disable with no reason | 341 `literal-guard/disable-needs-reason` |

The tests bite too: with the default-value selector and the reason rule removed, 7 of 62 tests went red (before the review's added rows).

### ⏱️ Time

The ESLint CLI on `src/components/modals/MenuModal.tsx` (on no line), base config against the new one, four alternating runs in one session: base mean 10,589 ms, new mean 10,758 ms (+1.6%). The runs spread over about 3 s, so the difference is in the noise. `eslint.literal-guard.test.ts`: 76 tests in about 5 s; the typed row uses a one-file fixture project.

### 🔍 Review fold-ins

- Narrowed: the key word pattern no longer passes `loading...`; `status` and `event` keys and the `set` and `emit` callees no longer exempt their values. Each has a failing test row.
- The reason check matches ESLint's own split (`\s-{2,}\s`), so `--why` with no space fails.
- Repeated globs became shared constants (settings modals, shared helpers, community menu and views, pilot files).
- Area tests run through ESLint's matcher: braces, character classes and ignores, one row each. The exempt-path test names its files by hand.
- Left as is: the class-list pattern still passes a lowercase phrase whose later words all hold a dash (`see top-right`); short method callees (`get`, `has`, `on`) still exempt any method of that name.

### 📋 Exemptions added

- Paths: `DEV_ONLY` (9 globs: dev components and samples, the design-system showcase and folder, the modifier display prototype, dev fixtures, the UI-language dev route), `PROMPT_COPY` (`GamePrompts.ts`, `ExperimentalPrompts.ts`), `STAFF_ONLY` (empty), tests.
- Rules: `DEVELOPER_CALLEES`, `DEVELOPER_ATTRIBUTES`, `DEVELOPER_PROPERTIES`, `NOT_WORDS`, and `fixedEnglish`.

### ⚠️ For the area tickets

- 24 turns on `electron/**`, which the root config ignores today, and `electron/` is outside the tsconfig, so type info needs a project there.
- 23: `site/` is in the tsconfig, so type info works.
- The old check's script, config and fixtures stay until ticket 25.

**Not verified:** nothing.

**For you:** nothing a player sees.
