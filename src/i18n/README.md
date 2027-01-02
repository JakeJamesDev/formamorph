# Text in the catalog

Formamorph shows text through [i18next](https://www.i18next.com/). Code names a key; the text lives in a JSON catalog per language. English is a catalog like any other language.

## Where things are

| What | Where |
|---|---|
| 🇬🇧 English catalog | [`locales/en/<namespace>.json`](./locales/en/game.json) |
| 🌍 Other languages | `locales/<language>/<namespace>.json`, loaded when a player picks the language |
| 🔧 The shared instance | [`instance.ts`](./instance.ts) |
| 🚀 The app's start | [`app.ts`](./app.ts), imported by `src/main.tsx` ahead of the app code |
| 🌐 The account site's start | [`site.ts`](./site.ts), imported first by `site/main.tsx` |
| 🔑 Key types | [`i18next.d.ts`](./i18next.d.ts) |
| 🧪 Test language `qps` | Built in memory from English by [`generatedLanguage.cjs`](../../electron/generatedLanguage.cjs), in tests and dev builds only |
| ✍️ Hand-written test language `qaa` | [`testLocales/qaa/`](./testLocales/qaa/game.json), for the catalog tooling's drafts, review marks and export |
| 🚪 Screen group gates | [`LazyNamespaces.tsx`](./LazyNamespaces.tsx) |

Each surface has its own namespaces, so a bundle loads only its own text:

| Namespace | Holds | Loads |
|---|---|---|
| `shared` | Text of shared components that every surface uses | 🚀 At start |
| `game` | The game app's screens that open from the main menu, and text that plain modules or several screens show | 🚀 At start |
| `errors` | Sentences for the server's error codes | 🚀 At start |
| `play` | The game view and its panels | ⏳ After the first screen |
| `editor` | The World Editor, its managers, the prompt editor and the Test Bench | ⏳ After the first screen |
| `settings` | The Settings window | ⏳ After the first screen |
| `help` | The Formaquestion window and the authoring tours | ⏳ After the first screen |
| `site` | The account site | 🚀 At the site's start |
| `landing` | The landing page | 🏗️ At build time |
| `shell` | The Electron shell's native dialogs | 🚀 At the shell's start |

### Which namespace a file writes into

Each area of the Catalog Move writes into one namespace:

| Area | Moved by | Namespace |
|---|---|---|
| UI primitives, the confirm dialog, drag and drop, the toast, import and storage helpers | 04 | `shared` |
| Files directly in `src/components/` | 05 | `game` |
| `src/components/aiSetup/` | 05 | `game` |
| Settings files in `src/components/modals/` | 06 | `settings` |
| Every other file in `src/components/modals/` | 07 | `game` |
| `src/components/game/`, `src/components/aiContext/` | 08 | `play` |
| `src/views/GameViewer.tsx` | 09 | `play` |
| The main menu, `src/components/menu/` | 10 | `game` |
| The community browser, `src/components/community/`, `src/components/events/`, publishing | 11 | `shared` for the files the account site reaches (`shared.community`, `shared.feedback`, `shared.events`); `game` for the rest |
| The other views, `src/components/library/`, `road/`, `whatsNew/`, `presetHeader/` | 12 | `game` |
| `src/views/WorldEditor.tsx`, `src/views/worldEditor/`, `src/components/editor/` | 13 | `editor` |
| `src/managers/` | 14, 15 | `editor` |
| `src/components/prompt/`, `src/lib/chipValues/` | 16 | `game`; `editor` for `PlaceholderField` and `PlaceholderPaletteBar` |
| Formaquestion, the authoring tours, `src/lib/docs/` | 17 | `help`; `game` (`game.formaquestion`, `game.modelDownloadBar`) for the files an import path reaches outside the help gates |
| `src/lib/testBench/` | 18 | `editor`; `game` for `openingPick.ts`, which the code area and the Library also read |
| `src/lib/` | 19, 20, 21 | `game`; `shared` for a file whose text a site page shows (`hostedAi/unconfirmedCopy`, `catalogKinds`, `feedbackPresentation`, `contentFormat`) |
| `src/services/`, `src/contexts/`, `src/hooks/`, the entry files | 22 | `game` |
| `site/` | 23 | `site` |
| `electron/` | 24 | `shell` |

- 🚪 Only code behind a group's gate reads `play`, `editor`, `settings` or `help`.
- 🧭 A file writes a group's namespace only when an import trace from `src/main.tsx` proves that every path to it passes a gate that waits for the group. Any other file of the area writes into `game`: a plain module counts like a component. So does text that several groups show.
- 🔎 Known case: Formaquestion's plain modules (`helpSpeaker`, the help presets, the mascot store and card) are imported by the app shell, the game view and the main menu, so their text goes into `game.formaquestion`. The window's components and the authoring tour write `help`.
- 🔎 Known case: the main menu shows `PromptDiff` and `MarkdownRenderer` from `src/components/game/`, so their text goes into `game`. Before a file takes a group's namespace, check every place that renders it.
- 🔎 Known case: the prompt editor (`PromptField`, the chips, Chip Options, the code area) also renders in Settings, Formaquestion, the game view and the main menu's feedback dialogs, so its text goes into `game.promptEditor`. Only the two files that every path reaches through the World Editor or the Library's editor dialogs write `editor`.
- 🧭 **The namespace follows where a file renders, not which ticket owns it.** Ticket 06 owns the Settings files, but the main menu, the game view, the World Editor and the dialog host also show some of them, so those write `game`. A copy module that several of them read splits per key: a key a `game` file reads goes to `game` (`game.settingsCopy.*`).
- 🌐 Text that a site page can show writes into `shared`, whatever its area, because the site loads no `game`. An error counts when it reaches a site page through a service the site calls (`toastError` after the site's device download). A file the site only imports, whose text no site page renders, stays in `game`: name the reason in the ticket's report. Known cases: `EmailMarkerNotice`, `PatreonSection`, `RoleBadge`, `SupporterBadge`, `SupportersWall`, `UserAvatar`, `WorldDetails`, `DeleteAccountDialog`, `ProfileAvatarEditor`, `AvatarCropDialog`, `MyFeedbackSection`, `MyFeedbackTab`, `SimilarQuestions`, `feedbackTabs`, and the community browser with the feedback threads, whose site pages import them. Follow every import, not only the site's own: the site reaches `SimilarQuestions` through its feedback route.

### Screen groups load later

The app starts with `shared`, `game` and `errors` in its main bundle. Each group's English is its own chunk, so the first screen never loads the World Editor's text.

- ⏳ Once the first screen has rendered, the app loads every group's namespace in the background.
- 🚪 Each group's entry waits for its namespace before it renders: nothing shows until the English is in, never a raw key.
- 🔁 A chunk that fails to load gets one more try by itself. If that fails too, the gate shows the error card ([`TextLoadFailedCard`](../components/TextLoadFailedCard.tsx)) with **Try Again**, never raw keys.

| Gate | Waits for |
|---|---|
| The game view in `src/App.tsx` | `play` |
| The World Editor in `src/views/WorldEditor.tsx` | `editor`, `help`, `play` |
| The Settings window in `src/contexts/DialogHostContext.tsx` | `settings` |
| The Formaquestion window in `src/App.tsx` | `help`, `settings` |
| The Library's entity and dictionary editors in `src/components/modals/` | `editor` |

A new entry point into a group wraps itself the same way:

```tsx
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';

<LazyNamespaceGate namespaces={['editor']}>
  <WorldEditorInner {...props} />
</LazyNamespaceGate>
```

- 🧪 The shared test setup holds every namespace in memory, so no test waits on a gate.
- 🧭 **A group's files that another screen also shows get a gate at that screen's entry, not a second namespace.** The Library opens the editor's managers and `src/components/editor/` rows in its own dialogs on the main menu. Those dialogs wrap themselves in an `editor` gate, so the whole folder writes `editor`. Before a file takes a group's namespace, trace every import path to it: each one must pass a gate that waits for the group. Where an entry needs more than one small edit, the file writes `game` instead.

### The account site loads three namespaces

The account site under `site/` may load **`shared`, `site` and `errors` only**. Its catalog start, [`siteStart.ts`](./siteStart.ts), names those three in its imports and globs. The account pages and the header entry share it.

- 🚫 Never import `game`, `landing` or `shell` from a module the site reaches, and never glob them with a `*` namespace.
- 🛡️ [`site/bundleBoundary.test.ts`](../../site/bundleBoundary.test.ts) follows every import and glob from the site's files, relative ones included, and fails on any other namespace.
- 🔁 The site and the web app share one origin on formamorph.ai, so they read the same saved choice.
- 🧩 A site file imports no `@/i18n/instance`: the boundary test allows `@/i18n/site` only. An effect or a callback reads the instance from the hook, `const { t, i18n } = useTranslation('site')`, and lists `i18n` in its dependencies; the instance never changes, so the effect runs no more often (`SiteAgeGate`, `RegisterPage`).
- 🏷️ A tab title per route is a function of `t` in the route table (`title: (t) => t(($) => $.site.tabTitles.signIn)`). The effect that sets `document.title` passes `i18n.getFixedT(null, 'site')` and lists `i18n.language`, so the title follows a language switch (`site/App.tsx`, `ProfilePage`).

## Add a string

1. Write the English text in the namespace's file. Follow the [Writing Guide](../../docs/Writing-Guide.md).
2. Read it with a selector. The selector's argument is always `$`, and the path always starts with the namespace.

```tsx
import { useTranslation } from 'react-i18next';

const { t } = useTranslation('game');
return <FieldError>{t(($) => $.game.library.enterGroupName)}</FieldError>;
```

A misspelled or removed key fails typecheck:

```text
error TS2551: Property 'enterGroupNam' does not exist on type ... Did you mean 'enterGroupName'?
```

## Name a key

- Group keys by screen or feature, then name what the text does: `library.enterGroupName`, `library.groupNameTaken`.
- Use camelCase.
- ⚠️ **Never build a key at runtime** (`$.game.status[kind]`). The test gate finds the tests a catalog edit can break by searching the code for each changed key. The search cannot see a key built at runtime, so its tests do not run. Write each key out, for example in a `switch`.
- 🔀 A label that varies on two axes (scope × kind) is one `switch` over `` `${scope}:${kind}` as const ``, one written-out selector per case. The guard passes the case literals by their template-literal union (`scopedKind` in `codeCards.ts`).

## Pass a value

Put each value in the text as a named placeholder, never by joining strings. A translator can then move it inside the sentence.

```json
{ "listing": { "byAuthor": "By {{author}}" } }
```

```tsx
t(($) => $.game.listing.byAuthor, { author: listing.authorName })
```

### A number in a sentence

Write `, number` after a placeholder that holds a quantity. Pass the raw number; the catalog formats it.

```json
{ "loadGame": { "gameTime": "{{hours, number}}h {{minutes, number}}m" } }
```

```tsx
t(($) => $.game.loadGame.gameTime, { hours, minutes })
```

- 🌍 The number takes the [format locale](#format-a-date-a-number-or-a-list): `1,000` for English on a US device, `1.000` on a German one.
- 🚫 Never pass a number you formatted yourself: a string loses the plural choice.
- 🚫 Never write `{{count}}` alone: it shows the raw number, with no grouping.
- ⚙️ `, number` takes no options. It shows every decimal of the value, so round in code where a sentence needs a rounded number.
- 🔢 A value that is not a quantity, such as a year or an id, keeps a bare placeholder.
- 🎯 A number with fixed decimals (`6.2s`, `1.0×`) cannot use `, number`. Format it with `formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })` and pass the result as a bare value (`"{{seconds}}s"` in `requestLineText.ts`).
- 💥 The catalog test of each surface fails on `{{count}}` without `, number`. Other names it cannot tell from a year or an id, so review checks those.

Some sentences are built from parts in code. Each part becomes a whole sentence:

| In the code | In the catalog |
|---|---|
| A fallback inside a sentence: `“${world ?? 'another world'}”` | Two whole sentences. The second ends in `Unnamed` (`switchWorlds`, `switchWorldsUnnamed`). Pick one with `world != null`, so an empty name still takes the first. |
| An optional tail: `3 saves` plus ` · Last played …` when a date exists | Two keys, each a whole line (`folderSaves`, `folderSavesLastPlayed`) |
| A value with units: `` `${hours}h ${minutes}m` `` | Its own key (`gameTime`). Pass its result as a value into the sentence that shows it. |
| A label with and without the item's name: the `Export save` tooltip, the `Export save “…”` button name | Two keys. The named one ends in `Named` (`exportSave`, `exportSaveNamed`). |
| A dialog title beside its sentence | The title key ends in `Title` (`worldNotInstalledTitle`, `worldNotInstalled`) |
| A noun a shared helper puts in its own sentences (`Imported 3 worlds.`) | One whole sentence per kind, held by the helper (`import.imported.world`). See [Pass a noun or a sentence to a shared helper](#pass-a-noun-or-a-sentence-to-a-shared-helper). |
| Punctuation around a caller's text (`${reason}.`, `${subject}: `) | One key that wraps the value (`"{{reason}}."`), so a language can change the mark |
| An exact-one sentence that uses a word, not the number (`Updated one world.`) | Its own key beside the plural key (`updatedOneWorld`, `updatedWorlds`). Never put the word in `_one`: some languages' `one` form also covers 21 and 31. |
| A label with a colon and a space before a value (`This world: `) | The key holds the colon (`"{{side}}:"`); the space stays in the JSX |
| Code syntax that holds `{{…}}` (`{{name:type=default}}`) inside a sentence | Pass it as a value (`{{slotSyntax}}`). Written into the catalog, i18next reads it as a placeholder. |
| A component that reads its own namespace and `shared.buttons` | `useTranslation(['game', 'shared'])` |
| Several optional parts joined inside one line (`12 (8 full, 4 summarized, 1 dropped)`) | One key per part and one key for the frame (`"{{total, number}} ({{parts}})"`). Join the parts that show with `formatList(parts, 'unit')` (`contextWindow.turnsBreakdown`). |
| A whole-number percent rounded with `toFixed(0)` | Pass `Number(value.toFixed(0))` to a `, number` placeholder, so the rounding stays the same (`contextWindow.tokens`) |
| A table of labels (`const LABELS = { allow: 'Allowed' }`) | Each entry holds a written-out selector function: `allow: (t) => t(($) => $.game.vrmFileDetails.allowed)` |
| Several sentences in one component that splice the same kind word (`Download ${noun}`, `Hide this ${noun}`) | One function switches over the kind and returns a table of getters, one written-out selector each (`kindLines(t, kind).download` in `RemoteWorldCard`, `kindCopy(kind)` in `PublishModal`). Keys: `<group>.kinds.<kind>.<sentence>`. |
| A word beside a number that shows in its own element (`<span>12</span><span class="sr-only">followers</span>`) | A plural key with no number in its text (`followersWord_one`: `follower`). Pass `count` for the choice only (`ProfileStats`). |
| A source word inside several sentences (`Drag ${name} from ${sourceLabel(source)}`) | One whole sentence per source, picked in one helper (`sourceSentences` in `EnterWorldLibrary.tsx`) |
| A count sentence whose English uses the plural for one (`1 of 1 entities included`) | A plural key with both English forms as written. Report the `_one` form as a copy fault. |
| A row of counts joined by a mark (`3 new · 1 kept`) | One plural key per part, and the mark as its own key that the code joins with (`profileMerge.separator`) |
| A sentence with markup and a plural (`rewrites the prompt below … <strong>…</strong>`) | Plural keys with tags; pass `count` to `<Trans>` (`mainMenu.customPromptsDescription`) |
| A component that renders itself inside a sentence: a user name, a listing button | A self-closing tag mapped to the element: `"<user/> updated their world <listing/>"` (`notificationsTab.updatedWorld`) |
| A file name a skipped part lives in (`the lorebook in ${file}`) | A flag on the skipped entry (`lorebook: true`); the shared helper holds the whole sentence (`shared.import.couldNotImportLorebook`) |
| Verbs and pronouns that agree with a joined list's length and a second count (`{names} stay … because {uses} use them`) | One whole key per combination, not a plural: some languages' `one` form also covers 21 (`intoOneUseMany` in `BlueprintRefusalNotice`) |
| An undo History label with a name, and a fallback when it has none (`Add Avatar: ${name \|\| 'Unnamed'}`) | Two keys per label (`addAvatar`, `addAvatarUnnamed`), picked in one `switch` helper and read with `i18n.t` when the step is recorded (`stepLabel` in `AvatarStore`) |
| A default object the app builds from code and copies into storage (the default mascot rig) | A function that builds it at the call and keeps one copy per UI Language (`defaultMascotRig()`), so a stored copy holds the names of the moment (Q8) |
| A registry whose English title the help prompt reads and whose screen shows it (the tour steps) | The entry keeps `title: fixedEnglish(…)` and gains `heading: () => i18n.t(…)`; one test pins them equal in English (`steps.labels.test.ts`) |
| Example content a button writes into the player's data (Use Example) | Getters read at the click, one whole key per name and description (`TIDEWELL.name`) |
| A display helper that bakes a fallback into its result, which a sentence now needs raw | A twin that returns the name or `undefined`, so code picks the named or unnamed key (`entryNamed` beside `entryName` in `layeredRig.ts`) |
| A sentence built from interactive tokens (`Modify [Stat] by [Amount]`) | One `<Trans>` key per sentence shape, one self-closing tag per token: `"<lead/>modify <stat/> by <amount/> <duration/>."` with `components={{ stat: <SentenceToken …/> }}`. A phrase shown as token text is its own whole key. When the English word order changes with the tokens that show, each shape is its own key (`modifierSentence`, `routineRow`). |
| A clause shared by several reasons (`${stays}, because …`) | One whole sentence per pair, under one group per clause (`worldStatTree.ownerStat.readBy`), never the clause passed into the reason as a tag |
| An undo-history label (`step(\`Add Weather Mask: ${subject}\`)`) | One whole key per label, read with `i18n.t` at the call: `"Add Weather Mask: {{subject}}"`. The label keeps the language of the moment it was made. A label per kind goes through a switch (`mediaPicker.entryKinds.<kind>.renameStep`). |
| An error message a toast shows (`toastError(new Error('…'))`) | The message reads a key, though the guard passes it as a thrown error (`weatherMaskEditor.pictureDidNotLoad`) |
| A service's fallback sentence for a failed request (`unwrap(response, 'Failed to load events')`) | The fallback reads a key at the call (`shared.services.events.failedLoadEvents`). The server's own sentence still wins when it sends one. A staff-only call in a mixed service keeps its English with a `staff-only text (Q9)` disable |
| A log line with a fallback name that also fills a stored field (`name ?? 'save'`) | Keep the raw name beside the fallback. The stored field takes the fallback key; the log line picks a named or an unnamed whole sentence (`loadedLine` in `GameplayContext`) |
| A phrase that several sentences splice in (`only ${PLACES} take blueprint chips`) | Each sentence holds the phrase as written (`bench.rules.blueprintRefusedField.chip`, `.pin`) |
| A noun phrase that code builds once and many sentences name (`“Mira” (Before AI) on “Hand”`, `“Group” on “Mira”`) | Its own key, passed as a value (`bench.rules.scriptRef.*`, `bench.rules.traitGroup.groupOn`). A fallback inside it gets its own key (`unnamedWorld`) |
| Sentences joined with a mark that code adds (`[a, b].join('. ')`) | A key that wraps the two (`"{{text}}. {{next}}"`, `bench.scriptCheck.thenAlso`); join with a reduce |
| A clause picked by kind inside one sentence (`${ref} ${FAILURE[kind]}, ${STAT_LEFT[kind]}`) | One whole sentence per combination, picked in a `switch` (`bench.scriptCheck.failure.<kind>.<left>`) |
| A count headline shown only for two or more (`${count} aliases begin …`) | A plural key with both forms as written. `_one` is unreachable; it is not a copy fault |
| A label shown in parts that a list styles one by one (`<muted>Edit</muted> Stat`) | One whole key per action and kind through a `switch` (`Edit Stat`); a name and a field wrap it by keys (`"{{action}} {{name}}"`, `"{{label}}: {{field}}"`), so the joined flat label still translates (`stepLabelParts` in `editorHistoryLabels.ts`). A label built from a phrase key and a name meets only in the wrap key, never a space or colon joined in code; the phrase cannot agree with the name, so the wrap keys carry a translator note on the copy fault list |
| A sentence held in initial state (`useState({ name: 'spent', message: 'That link is missing …' })`) | A state kind of its own (`missingToken`), worded at render, so the text follows a language switch (`VerifyEmailPage`) |
| A reason list whose first item starts the sentence (the reader upper-cased it) | A `Lead` key beside each form (`begins`, `beginsLead`). The producer returns the shown list with the first item already in its lead form (`shown` in `locationPresenceReasons.ts`). A lead that opens with an author's name capitalizes the name's first letter, as the reader did. |

### Bold text or a link inside a sentence

Keep the sentence one key and mark the part with a named tag. Render it with `Trans`, which takes the same selector:

```json
{ "memoryManager": { "everyEntryHidden": "Every entry here is hidden. Turn on <strong>Show Hidden Entries</strong> to see them." } }
```

```tsx
import { Trans, useTranslation } from 'react-i18next';

const { t } = useTranslation('game');
<Trans t={t} i18nKey={($) => $.game.memoryManager.everyEntryHidden} components={{ strong: <strong /> }} />
```

- 🏷️ A tag may hold a value: `"<site>{{site}}</site>"` with `values={{ site }}` and `components={{ site: <ExternalLink href={url} /> }}`. The element gets the tag's content as its children.
- 🔗 A link the caller builds from its text (`account('your account')`) becomes a small component that passes the tag's children to the caller's slot: `components={{ account: <SlotLink slot={account} /> }}` in `EmailMarkerNotice`.
- 📛 Proper names and license names (people, projects, websites, `CC BY 3.0`) stay in code as `fixedEnglish('…')` values. The sentence around them is a key.
- 🧷 A value that author or player text fills, such as a trait name, goes in as the child of a self-closing tag, not as a placeholder inside a tag: `"Applied <value/>."` with `components={{ value: <strong>{name}</strong> }}`. `Trans` then never parses the value as markup (`SetupTraitList.tsx`).

### A list joined with commas

`formatList(values, 'unit')` gives `a, b, c` in English, equal to a `join(', ')`. Use it where the inline text had no "and" or "or".

A list of elements, such as bold names, goes through `formatListParts(nodes)`. It returns the items in order with the list's words between them, ready to render: `joinedList` in `src/components/editor/` is the example. Its English is the format's: `A, B, and C`, with the serial comma.

### Labels the help prompt also reads

Some tab constants feed the surface labels, which go into the Formaquestion request. Such a constant keeps its labels as fixed English for the prompt, and the screens read the catalog through a function:

```ts
export const TOOL_EDIT_TABS = [{ value: 'definition', label: fixedEnglish('Definition'), icon: FileText }, …] as const;

export function toolEditTabLabel(tab: ToolEditTab): string {
  switch (tab) {
    case 'definition': return i18n.t(($) => $.game.toolsView.tabs.definition);
    …
  }
}
```

- 🧪 One test pins that each English catalog text equals its fixed label (`toolsView.test.ts`).

### Pass a noun or a sentence to a shared helper

A shared helper never puts a caller's word into its own sentence. The caller passes one of two things:

| The caller passes | When | Example |
|---|---|---|
| 🏷️ A kind | The helper builds the sentence. It holds one whole sentence per kind, chosen in a `switch`. | `importReportToast(ok, skipped, 'save')` reads `shared.import.imported.save` |
| 📝 A finished sentence | The caller owns the words. It reads its own key and passes the result. | `<ConfirmDialog title={t(($) => $.game.loadGame.deleteSaveTitle)} … />` |

- ➕ **A new kind** is a new member of the helper's kind type (`ImportNoun`) plus its sentences in `shared.json`. Typecheck then names every `switch` that lacks it.
- 🔢 A count a helper adds goes in as a value of the helper's own plural key (`lorebooks` in `importReportToast`), never as text the caller joined.
- 🔤 Defaults: a component's default label reads its own namespace when the caller passes nothing (`confirmLabel ?? t(($) => $.shared.buttons.confirm)`). Drop the default from the parameter list, since a default there runs outside the component's `t`.
- 🧩 A component that names a caller's list in its sentence (`Collapse all {noun}`, `No {noun} yet.`) takes a kind union (`CollapseNoun`, `ListNoun`, `EmptyListNoun`), the same as a helper. A prop that took a lowercase noun becomes a `kind` prop (`CompatibleWorldsSection`'s `CompatibleKind`); a type guard on the caller's check narrows its kind.
- 🧱 The dialog buttons Close, Cancel and Confirm are one key each in `shared.buttons`. Read those keys; do not write a second copy.

### Bold, code or a link inside a sentence

A sentence with a styled word or a link stays one key. Mark the part with a named tag, and map each tag to an element in `<Trans>`:

```json
{ "license": "These are NVIDIA’s CUDA libraries, under NVIDIA’s license. <ext>CUDA EULA</ext>" }
```

```tsx
import { Trans } from 'react-i18next';

<Trans t={t} i18nKey={($) => $.game.cudaEngineRow.license} components={{ ext: externalLink(CUDA_EULA_URL) }} />
```

- ⚠️ **Never name a tag after a void HTML element** (`link`, `img`, `br`, `input`, `meta`, `hr`). `<Trans>` reads it as empty, so `<link>text</link>` renders an empty link with the text after it. Use `ext`, `anchor`, `strong`, `code` or a name of your own.
- 🧱 Map tags to native elements, or to components that render their children.
- 🔤 Values inside a tag (`<url>{{url}}</url>`) render as text, never as markup.
- 📋 Code, URLs and settings names inside a tag stay as written; a translator leaves them alone.

## Write a plural

Write one key per plural form with the `_one` and `_other` suffixes. Pass `count`, and read the key without a suffix. Each language holds the forms its own plural rules need. The count shows as `{{count, number}}`: the plural form reads the raw number, and the sentence shows it in the region's format.

```json
{ "library": { "worldCount_one": "{{count, number}} world", "worldCount_other": "{{count, number}} worlds" } }
```

```tsx
t(($) => $.game.library.worldCount, { count: worlds.length })
```

## Review status

Each language other than English has a status file, `status.json`, beside its catalog files. It records, for each string, whether a person reviewed it.

| State | Means |
|---|---|
| ✏️ `draft` | Written by the AI, read by nobody. A translation with no status entry is a draft. |
| ✅ `reviewed` | A person read it against its English text. |
| 🔁 `needs-review` | The English text changed after the last review. |

- 🔢 Each entry stores `draft` or `reviewed` and a hash of the English text the translation was made from. A string reads `needs-review` when that hash differs from the hash of the current English text. Nobody writes `needs-review`.
- 🔣 The plural forms of one key are one string.
- 🤖 **The tooling writes the file. Never edit it by hand.**
- 💥 The check fails, and names the key, when a status entry or a translation names a key that English does not hold, or a status entry names a string the language does not translate. Remove a key from every language when you remove it from English.
- 📚 The **term list** of a language is its `terms` namespace: game terms with their fixed translation, one key per term. The English `terms.json` holds the English terms.
- 🚫 `status.json` and `terms.json` are not UI text. The app and site globs skip the files in [`nonUiCatalogFiles.mjs`](./nonUiCatalogFiles.mjs), so neither ships in a build.

The tooling lives in [`scripts/catalog/catalogTools.mjs`](../../scripts/catalog/catalogTools.mjs). Run it from the repo root:

| Command | Does |
|---|---|
| `node scripts/catalog/cli.mjs status qaa` | Prints the state of every string the language translates |
| `node scripts/catalog/cli.mjs summary` | Prints, per language, whether it holds a draft string and its reviewed share. The share leaves out the term list. |
| `node scripts/catalog/cli.mjs mark qaa reviewed game:loadGame.title` | Records a state against the current English. `--all` marks every string of the language. |
| `node scripts/catalog/cli.mjs snapshot --out .scratch/snapshot.json` | Writes the server's upload body for the shipped catalogs |
| `node scripts/catalog/cli.mjs export` | Writes the accepted corrections into the catalogs and writes a change report. See [Release the corrections](#release-the-corrections). |
| `node scripts/catalog/cli.mjs upload` | Uploads the snapshot of the committed catalogs and prints how many corrections shipped |
| `node scripts/catalog/cli.mjs missing` | Prints, per open language, the strings with no translation: English text, the plural forms to write, and the term list entries each one contains |
| `node scripts/catalog/cli.mjs draft de --from .scratch/catalog-drafts/de.json` | Writes drafted text and marks each string `draft`. A draft that fails a check is not written and is listed. |
| `node scripts/catalog/cli.mjs backtranslate` | Prints the report's changes that still need a back-translation. `--from <file>` fills them. |

`missing` and `draft` take `--english <folder>` and `--folder <folder>` to work on a copy instead of the repo's catalogs. Repeat both flags, in the same order, to name a copy of each root.

📦 **The app gets the summary at build time.** The `virtual:language-summary` module from [`languageSummaryPlugin.mjs`](../../scripts/catalog/languageSummaryPlugin.mjs) runs `languageSummary` over every shipped language folder, plus the test languages outside production builds. [`languageSummary.ts`](./languageSummary.ts) reads it for the App Language picker. The app makes no request for it. It counts the app's catalog only, so a build needs no server repo.

### The server's catalog

The server writes its mail and inbox notices from its own catalog, `locales/<language>/server.json` in the FormamorphServer repo, namespace `server`. The tooling reads it as a second root.

| | |
|---|---|
| 📁 Where | The `FormamorphServer` folder beside this repo's main checkout. Set `FORMAMORPH_SERVER_DIR` to use another folder. |
| 🧰 Commands | `status`, `summary`, `mark`, `snapshot`, `export`, `upload`, `missing` and `draft` cover both roots. |
| ✍️ Writes | A `server` string goes into the server repo: drafts, exported corrections, and its own `status.json` beside `server.json`. |
| 📚 Terms | Server drafts use this repo's term list. |
| 💥 No server repo | Every command but `backtranslate` and a copy run stops with an error that names the folder it looked for. |
| 🔒 Upload | Refuses while either repo has uncommitted catalog changes. |

- 🌐 The app and the account site send the applied UI Language as `Accept-Language` on every request to the Formamorph API, from [`clientIdentity.ts`](../lib/clientIdentity.ts). So signed-out mail, such as a verify or reset mail, follows the UI Language.
- 🚚 The server deploys without a client build: commit the server catalog in the server repo, then deploy the server.

### Open a language

Only staff opens a language. To open one, add three files under `src/i18n/locales/<code>/`:

| File | Holds |
|---|---|
| 📁 the folder | Named by the language code, for example `de` |
| 📚 `terms.json` | `{}`, an empty term list. The draft step drafts the terms first, from the English `terms.json`. |
| 🔢 `status.json` | `{}`, an empty status file. The tooling fills it. |

Every folder under `locales/` except `en` is an **open language**: the next draft step drafts it. The test language `qaa` lives under `testLocales/`, so a release never drafts it.

⚠️ A language ships as soon as its folder exists. Land the folder together with its full draft, never empty, or players get that language with mostly English text.

#### New language checklist

Russian was the first language opened this way. Follow these steps for the next one:

1. 📚 **Terms first.** Draft the term list. Give each term an English back-translation and a one-line reason. Get the developer's approval before the full draft runs, because every string follows these terms.
2. 🗣️ **Register.** Decide the form of address, the button form and which names stay in Latin script. Add a row to [Language notes](#language-notes).
3. ✍️ **Full draft.** Draft every client namespace, then run `missing` until each list holds only `server` strings. The terms go first, through `draft` like any string, so `status.json` records them.
4. ✉️ **Server text.** Draft the server catalog too (see [The server's catalog](#the-servers-catalog)). Mail and inbox notices come from it, not from the app. `missing` is then empty.
5. 🔤 **Fonts.** Check that the app fonts cover the language's letters. A font with no coverage is marked in the font picker and falls back to Inter. A non-Latin script may need a new subset import.
   - 🔎 A variable face's CSS lists its `unicode-range`. A static face's CSS (`latin-400.css`) lists none, so read the glyph map of its `.woff` file instead.
6. 📏 **Layout.** Run `npm run test:e2e:overflow` with `OVERFLOW_LANG=<code>`. Fix the component first. Shorten a translation only where a control cannot grow, and list each shortened string with its back-translation.
7. 🌐 **Landing page.** The generator writes `/<code>/` by itself. Check that the page reads well.

You don't need to change anything for the App Language picker, the draft mark or the new-translation card. They work for every open language.

#### Language notes

| Language | Address | Buttons and menus | Stays in Latin |
|---|---|---|---|
| 🇷🇺 Russian (`ru`) | «вы», lowercase | Infinitive («Сохранить») | Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, model and engine names |
| 🌎 Spanish (`es`) | «tú»; quotes “ ”, never «» | Infinitive («Guardar»), sentence case («Editor de mundos») | Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, model and engine names, endpoint, lorebook, preset, prompt, script, token |
| 🇩🇪 German (`de`) | «du»; quotes „ “ | Infinitive («Speichern»), sentence case with capitalized nouns («Neue Welt erstellen») | Formamorph, Formaquestion, Morphie, Steam, Patreon, GitHub, VRM, CUDA, model and engine names, Avatar, Chip, Community, Engine, Like, Lorebook, Prompt, Slot, Token |

### Draft the missing strings

Before each release, a Claude Code session drafts every string that has no translation, in each open language. It needs no API key.

1. **Read the missing list:** `node scripts/catalog/cli.mjs missing`.
2. **Write the drafts** into a file, one list per language, then write them:

   ```json
   [
     { "namespace": "terms", "key": "save", "text": "Spielstand" },
     { "namespace": "game", "key": "loadGame.folderSaves", "forms": { "one": "{{count}} Spielstand", "other": "{{count}} Spielstände" } }
   ]
   ```

   ```powershell
   node scripts/catalog/cli.mjs draft de --from .scratch/catalog-drafts/de.json
   ```

   - ✏️ Each written string is marked `draft`.
   - 🔣 A plural string lists the forms to write. A string that has some forms gets only the absent ones; the present ones stay.
   - 🚫 A string that has text is never drafted and never overwritten, whatever its state.
   - ❌ A draft that drops a placeholder of the English, or lacks a form the language needs, is not written. The command lists it with the reason and exits with 1.
3. **Run `missing` again.** It prints an empty list for each language when every draft was written.

### Release the corrections

Accepted corrections reach players in the next release. Run these steps in order before the build:

1. **Draft.** Draft the strings that have no translation yet. See [Draft the missing strings](#draft-the-missing-strings).
2. **Export.** Write the accepted corrections into the catalogs:

   ```powershell
   $env:FORMAMORPH_API_BASE = "https://api.formamorph.ai"
   $env:FORMAMORPH_STAFF_TOKEN = Read-Host "Staff session token"
   node scripts/catalog/cli.mjs export
   ```

   - `--skip 12,31` leaves those corrections out. The report lists them as skipped.
   - `--from <file>` reads a saved list instead of the server.
   - `--report <file>` moves the report. It goes to `.scratch/catalog-export/report.json` by default.
3. **Back-translate.** A Claude Code session writes an English back-translation for each `changed` entry outside English:

   ```powershell
   node scripts/catalog/cli.mjs backtranslate
   node scripts/catalog/cli.mjs backtranslate --from .scratch/catalog-export/back.json
   ```

   - The first line prints the changes that need one. The file maps each entry's `id` to its back-translation.
   - An English change gets none: its new text is already English, so its `backTranslation` stays empty.
   - The command exits with 1 and names the ids while any change still lacks one.
4. **Read the report.** It has one entry per accepted correction:

   | Outcome | Meaning |
   |---|---|
   | `changed` | The text was written and the string is now `reviewed`. Old and new text are both listed. |
   | `reviewed-no-change` | The catalog already holds the text, so only the state changed. A reviewer's "shown text is right" lands here. |
   | `not-written` | The correction no longer fits. The `reason` says why: the key is gone, English changed, the server sent no English for the decision, or a placeholder is missing. |
   | `skipped` | You left it out with `--skip`. |

   ⚠️ A translation decided against other English is never written. It stays accepted until the next snapshot upload (step 8), which returns it to the reviewers' queue.
5. **Update the named tests.** A changed English sentence lists the tests that its key reaches. Fix any test that asserts on the old text.
6. **Commit** the catalogs and status files, in this repo and in the server repo.
7. **Build** the release.
8. **Upload the snapshot:**

   ```powershell
   node scripts/catalog/cli.mjs upload
   ```

   The upload refuses while the catalogs of either repo have uncommitted changes. It prints how many corrections shipped. A translation ships only when the snapshot holds its text as `reviewed`, so upload after the export's commit, never before.

🔒 `Read-Host` keeps the token out of your PowerShell history. The wrappers read it from the environment only, and never print it or write it to the report.

## The contributor screens

A player corrects catalog text on **Correct Formamorph's Text**. It has two tabs: **All Text**, a list of every string with the selected one beside it, and **My Corrections**, each correction the player sent with its outcome.

| Where | How to open it |
|---|---|
| 🎮 The app | The **Correct Text** button in the Feedback window |
| 🌐 formamorph.ai | `/translate` and `/translate/mine`, by address only for now |
| 🧪 Dev route | `#dev?modal=corrections&tab=strings` (or `mine`). Add `fixture=corrections` for canned text and corrections. |

### Where the code is

| What | Where |
|---|---|
| 🔌 Every server call | [`CorrectionService.ts`](../services/CorrectionService.ts) |
| 🧩 The shared screens | [`components/corrections/`](../components/corrections/CorrectionsScreen.tsx) |
| 👍 The vote button | [`CorrectionVoteButton.tsx`](../components/corrections/CorrectionVoteButton.tsx) |
| 📋 Other people's corrections | [`OtherCorrectionsList.tsx`](../components/corrections/OtherCorrectionsList.tsx) |
| 🚪 The steps before an action | [`correctionAccess.ts`](../components/corrections/correctionAccess.ts) and [`CorrectionAccessStep.tsx`](../components/corrections/CorrectionAccessStep.tsx) |
| 🎮 The app's dialog | [`CorrectionsDialog.tsx`](../components/menu/CorrectionsDialog.tsx) |
| 🌐 The site's page | [`TranslatePage.tsx`](../../site/pages/TranslatePage.tsx) |

- 🧱 The screens hold no game code. The site loads them as a lazy chunk, and [`site/bundleBoundary.test.ts`](../../site/bundleBoundary.test.ts) keeps that chunk to its allow list.
- 🔤 Their text is in `shared` (`shared.corrections.*`). Each server refusal code has its sentence in `errors`.
- 🔁 Import a file of the folder with an `@/` path, not a relative one. The boundary test follows `@/` imports only.
- 🛡️ The literal guard's `translation-corrections` line covers the folder, the app's dialog, the pick host, the Admin Panel's Reviewers tab with its Flagged People, and the site's two pages.

### The steps before an action

An action that needs an account goes through up to three steps first:

1. 🔑 **Sign in**, when no session is held. The surface opens its own sign-in.
2. 🔒 **Privacy Policy**, when the account has not accepted the current one.
3. 📝 **Contributor agreement**, before a send only, when the account has not accepted the current version.

- ✅ A step passed once is not asked again in the same session, so a second send goes out at once.
- 🛑 A send refused for a step goes back through the steps one time. A second refusal shows the server's sentence.
- 🎮 In the app, the app's own Privacy Policy prompt answers a refusal, so the screens draw no second prompt.
- 🔗 The agreement's relative `LICENSE` link opens the license of the public repository.

### The text pick

A player right-clicks a catalog text, or holds it on a touch screen, and chooses **Correct Text**. The correction dialog opens for that string.

**How it finds the key.** The pick works from the words on screen back to the key, so no call site needs a wrapper.

1. 🖱️ One listener on the document catches the right-click or the hold. A render never runs pick code.
2. 🔎 It reads the text of the element under the pointer, then of each parent, and takes the first one that fits a key. It stops at a parent that holds two texts side by side, such as a name above a date line.
3. 📚 The index holds every loaded namespace of the language on screen, with English for a key that language lacks. A sentence with values (`Delete “{{name}}”?`) matches any value; a `count` or `number` value matches digits only. Plural forms fold into their key.
4. ⏳ The index is built on the first pick and again after a namespace or a language arrives, so a screen group's text is pickable once its namespace loaded.
5. 👥 Text that fits several keys opens a choice first. Text that fits none gets no row, and the browser's own menu opens.

**Make a screen pickable:**

- ✅ Draw the catalog text whole in one element: `<p>{t(...)}</p>`. Values inside the sentence are fine.
- 🚫 Don't split one sentence across sibling elements, and don't build it from two keys side by side. The pick reads neither.
- 📋 A surface with its own context menu places `<CorrectionMenuSection />` right above the item's own actions. It draws nothing when the text fits no key.
- 🙈 `data-correction-skip` takes an element out of the pick. Text fields are always out, so they keep their own menu.
- 🧭 Tooltips, screen reader labels and toasts can't be right-clicked. Correct them from All Text.

| What | Where |
|---|---|
| 📚 The index | [`catalogIndex.ts`](../lib/correctionPick/catalogIndex.ts) |
| 🖱️ The listeners and the hold | [`pick.ts`](../lib/correctionPick/pick.ts) |
| 📋 The menu row | [`CorrectionMenuSection.tsx`](../components/corrections/CorrectionMenuSection.tsx) |
| 💬 The dialog | [`CorrectionPickDialog.tsx`](../components/corrections/CorrectionPickDialog.tsx) |
| 🎮 The app's host | [`CorrectionPickHost.tsx`](../components/menu/CorrectionPickHost.tsx) |
| 🧪 Dev route | `#dev?modal=correctionPick&fixture=corrections&tab=corrections` (or `none`, `several`, `agreement`) |

### A refused send

| The server says | The screen offers |
|---|---|
| `CORRECTION_ALREADY_PENDING` | **Replace It**: withdraw the pending correction, then send. When it has votes, the line says they don't move to the new text. |
| `CORRECTION_DUPLICATE` | **Vote for It** on the correction with the same text |
| Any other code | Its sentence from `errors`, with its values |

## Review

A reviewer accepts or declines the corrections of one language. Staff reviews every language.

| Where | How to open it |
|---|---|
| 🎮 The app | The **Review** tab of Correct Formamorph's Text. It shows only for a reviewer or staff. |
| 🌐 formamorph.ai | `/translate/review`, with the same rule |
| 🛡️ Who reviews | Admin Panel › **Reviewers**: staff adds or removes a reviewer per language |
| 🧪 Dev route | `#dev?modal=corrections&tab=review` with `fixture=corrections` (staff), `fixture=correctionsReviewer` (an English reviewer) or `fixture=correctionsNoRole` (no queue). `#dev?modal=adminPanel&tab=reviewers&fixture=corrections` lists canned reviewers. |

### How the queue works

- 📋 The queue lists the strings with pending corrections, most votes first, in the server's order. A reviewer of several languages picks one.
- 🖱️ The pane beside it shows the English, the text shown now, and the corrections as one choice. Changed words are marked: added words are highlighted, removed ones struck through.
- ✏️ A choice fills **Text to Accept**. The text as written accepts that correction. An edit keeps its author and needs the contributor agreement. **Your Own Text** accepts the reviewer's text with no author.
- 🧾 **Decline All** needs a reason. Four ready reasons fill the field; none sends by itself. On an accept the reason is optional and goes to the declined corrections.
- ☑️ **Shown Text Is Right** works on a draft or a text marked for review. On English it stays off, with the reason in a tip.
- 📌 A handled row stays in place, marked, until the reviewer leaves the tab or the language. The next row is then selected, so the buttons and the rows never move.
- ↩️ **Undo** on a handled row reverses that decision while it is not in a release. When a string already has an accepted text, the refusal offers to undo that one.
- 📨 My Corrections says when another text was accepted instead, and shows the author's text when a reviewer edited it.

| What | Where |
|---|---|
| 🗂️ The queue and its pane | [`ReviewQueue.tsx`](../components/corrections/ReviewQueue.tsx), [`ReviewDetail.tsx`](../components/corrections/ReviewDetail.tsx) |
| 🔤 The word marks | [`wordDiff.ts`](../components/corrections/wordDiff.ts) |
| 👤 Who sees the tab | [`reviewerRole.ts`](../components/corrections/reviewerRole.ts) |
| 🛡️ The staff tab | [`ReviewersTab.tsx`](../components/menu/ReviewersTab.tsx) |

### Flags, blocks and credits

- 🚩 **Flag** sits on each correction's author in the review pane. It opens a note for staff, which is optional. A reviewer sees no Flag on their own correction.
- 🛡️ **Flagged People** in the Admin Panel's Reviewers tab lists each flagged person with their flags and every correction they sent. Staff can **Block**, **Unblock** and **Clear Flags**. Block and Clear Flags ask first.
- ⛔ A blocked person can still read and withdraw. A send, a vote, and a reviewer's own or edited text get the server's refusal in words.
- 🏷️ **Show My Username in the Credits** appears in My Corrections once a correction of the person's is accepted. It is off until they turn it on, and it holds for every language.
- 🙌 The names show in the Credits dialog's **Text Corrections** tab and at `formamorph.ai/translate/credits`. A language with no name has no list. The tab is absent when no language has a name, and it follows the Supporters tab's community and age gate.

| What | Where |
|---|---|
| 🚩 The flag dialog | [`FlagDialog.tsx`](../components/corrections/FlagDialog.tsx) |
| 🛡️ Flagged people | [`FlaggedPeople.tsx`](../components/menu/FlaggedPeople.tsx) |
| 🙌 The credits lists | [`CorrectionCredits.tsx`](../components/corrections/CorrectionCredits.tsx), [`CreditsDialog.tsx`](../components/modals/CreditsDialog.tsx), [`TranslateCreditsPage.tsx`](../../site/pages/TranslateCreditsPage.tsx) |
| 🧪 Dev routes | `#dev?modal=adminPanel&tab=reviewers&fixture=corrections`, `#dev?modal=credits&tab=corrections&fixture=corrections`, `#dev?modal=corrections&tab=mine&fixture=corrections` |

## Format a date, a number or a list

[`formatLocale.ts`](./formatLocale.ts) is the only way to format a date, a number or a list. Never call `toLocaleString`, `toLocaleDateString`, `toLocaleTimeString` or a `new Intl.*Format` yourself, with a locale or without one. This holds for `src/` and `site/`. The desktop shell cannot load the module: it formats the numbers of its sentences with the same rule (see [The desktop shell](#the-desktop-shell)).

```ts
import { formatDate, formatList, formatNumber } from '@/i18n/formatLocale';

// An English UI on a device set to Germany:
formatDate(joined, { dateStyle: 'medium' });   // 4 Dec 2026
formatNumber(tokens);                          // 1.234
formatList(names, 'disjunction');              // a, b or c
```

- 🔢 A number inside a catalog sentence goes through the same module: write `{{value, number}}` in the sentence (see [A number in a sentence](#a-number-in-a-sentence)).
- 📅 A month and year written from a hand list (`['Jan', …]`) becomes `formatDate(Date.UTC(y, m, 1), { month: 'short', year: 'numeric', timeZone: 'UTC' })` (`formatReleased` in `localModels.ts`).

The **format locale** takes its words from the UI Language and its patterns from the device region:

| UI Language | Device region | Format locale | Why |
|---|---|---|---|
| `en` | Germany | `en-DE` | The pair is a standard locale: English month names, German date order and separators |
| `fr` | Japan | `fr` | No standard pair, so French patterns |
| `qps` | any | `en` | The platform does not know the language |

- 🌍 The device region comes from the desktop shell's `regionLocale`, else the device's first language tag.
- 🔒 **Text a model, a save, a world file or the server reads keeps a fixed form.** Pass `FIXED_FORMAT_LOCALE` as the last argument. The equip refusal in `src/lib/inventory/settle.ts` is the example: a list builder that serves both the screen and such a reader takes a `locale` argument.
- 👷 A worker sees neither the UI Language nor the desktop region. Send `formatLocale()` with each message and call `pinFormatLocale` in the worker, as the Test Bench worker does. For its text, see [Text in a worker](#text-in-a-worker).
- 🔤 Sorting (`localeCompare`, `Intl.Collator`) is not a format. It keeps its own rules.
- 🧪 Tests run with the device region `en-US`, set by the shared setup. A test that needs another region calls `setDeviceRegionForTests('de-DE')`; the setup sets `en-US` again after it.

## Text outside React

A plain module or a toast reads the shared instance. A module-level constant becomes a function, so the text follows a language change:

```ts
import { i18n } from '@/i18n/instance';

export const groupNameTakenMessage = (): string => i18n.t(($) => $.game.library.groupNameTaken);
```

A component that shows such text calls `useTranslation()`, so it renders again when the language changes.

- ⏱️ Text that an effect builds when it fires (a toast, a stored error) reads `i18n.t`. Never add `t` to an effect's dependencies: the effect then runs on renders it did not run on before, and the timing of what it starts changes. The AI setup window (`useAiSetupNotices`) is the example: a `t` dependency moved a capability probe and broke the byte-equal request test.
- 🏷️ A default name that the app writes into stored data reads the catalog when the record is made (Q8): a function (`newWorldName()`, `autosaveName(turn)`), or a getter field on a typed constant (`fallbackName` in `defaultAvatar.ts`). A test that compared to the old constant compares to the English literal. Where a worker also builds the record, it keeps a fixed English twin (`firstRoutine` beside `newFirstRoutine` in `entityKind.ts`).

### A table of copy

A module that holds a table of sentences (labels, descriptions, options) keeps its shape. The table becomes a function, and each text field becomes a getter with its own written-out selector. Only the fields a caller reads resolve, so a row that reads one label does not read the whole table.

```ts
export const settingsCopy = () => ({
  theme: {
    get label() { return i18n.t(($) => $.settings.copy.theme.label); },
    get description() { return i18n.t(($) => $.settings.copy.theme.description); },
  },
} as const satisfies Record<string, SettingCopy>);

settingsCopy().theme.label; // a caller, where it used SETTINGS_COPY.theme.label
```

- 🔑 A lookup by a caller's key (`settingsCopy()[key]`) is fine: every selector in the table is written out.
- 🆔 Ids in the table (`value: 'light'`) stay as they are. The guard passes a `value` key.
- 📌 A constant table that another area's file reads stays a constant: only its text fields become getters (`panelTabs.ts`, `glyphMap.ts`).
- 🧩 A spread of such a constant into props reads each getter at render time, so `<StoryCard {...ENGINE_CARD_COPY} />` needs no edit in the caller's file.
- 🧾 A table typed by a shared interface keeps the type: the function returns getters `as const satisfies TransitionCopy` (`layerTransitionCopy()` in `LayeredImageParts`).
- 🏷️ A plain function that returns `<Trans>` takes `t: TFunction<'editor'>` from its component, or passes `i18n.getFixedT(null, 'editor')`. A bare `i18n.t` fails typecheck as `Trans`'s `t` (`entityStatPanels.tsx`).
- 🧾 Options built at load from a label table (`CATEGORIES.map((c) => ({ value: c, label: LABELS[c] }))`) give each option a `label` getter, so the label resolves at render (`CATEGORY_OPTIONS` in `feedbackPresentation.ts`).
- 🧩 A table that spreads another module's getter rows keeps them live: `{ ...KIND_LABELS, contest: { get one() { … } } }`. Its fixed twin spreads the other module's fixed twin (`FIXED_BROWSE_TAB_LABELS` spreads `FIXED_KIND_LABELS`).

### A label that a prompt also reads

Some labels also feed text the AI reads, such as the surface labels in Formaquestion's prompt words. The label field keeps a fixed English copy, and the screen reads a catalog key through a `switch`:

```ts
{ value: 'display', label: fixedEnglish('Display') }

export function settingsTabLabel(tab: SettingsTabId): string {
  switch (tab) {
    case 'display': return i18n.t(($) => $.settings.tabs.display);
  }
}
```

- 🧪 A test pins that each catalog label equals its fixed copy in English (`settingsTabs.test.ts`), so the two cannot drift apart.
- 🗂️ When renderers get the tabs from a function such as `entityPanelTabsFor(advanced)`, that function returns the catalog names: `withTabLabels(tabs, entityPanelTabLabel)` from `src/views/tabLabels.ts`. The renderers need no edit. A renderer that reads the constant itself passes it through `withTabLabels` (`EntityEditorModal`).
- 📇 **On an exported row object** (a registry a worker or a prompt reads), the row's `label` stays fixed English and screens read a `…RowLabel(id)` switch, pinned equal in English (`builtinRowLabel` in `builtinPlaceholders.ts`).
- ⏳ **A prompt reader that reads a table at module load** gets its own `fixedEnglish` copy, pinned by a test; the table keeps its name with getter fields for the screens (`CLOSE_APP_TITLE` beside `CLOSE_APP_PROMPT` in `leavePrompts.ts`).
- 🪞 **A getter table a prompt also reads** gets a `FIXED_…` twin of the same shape for the prompt reader (`FIXED_WEATHER_NAMES` beside `WEATHER_LABELS`). `src/lib/fixedLabels.test.ts` pins each pair equal in English and different in the test language.
- 🕰️ **A formatter that both a prompt and a screen call** keeps its fixed English function for the prompt and gains a `…Label` twin per screen reader. One test pins each twin equal to its fixed form over a grid of inputs (`clockLabel` beside `formatClock`, `gameClock.labels.test.ts`).

### Text in a worker

A worker has its own copy of every module, so the page's instance is not there. A worker whose code reads the catalog starts its own: [`workerStart.ts`](./workerStart.ts) starts it with English `shared`, `game` and `editor`, the Test Bench worker's namespaces.

- 📨 The page sends `uiLanguage: i18n.language` with each message. The worker awaits `pinUiLanguage(uiLanguage)` before it answers, one message at a time, so no answer holds raw keys.
- 🛟 A language with no catalog, or a chunk that fails to load, answers in English.
- 🔁 The hook that sends the messages takes the language as an effect dependency, so a switch runs the work again in the new language (`useBenchPass`).
- 🧾 Text the page builds from the same data follows the switch too: add the language to each memo that words it, with a reasoned `react-hooks/exhaustive-deps` disable (`useTestBench`).
- 🏷️ A text that the page stores to compare later, such as the Bench's seen findings, stores the language with it. Under a new language a known item is not new; the first answer in that language re-baselines the record, and a known item that answer lacks waits on a `relearn` list until it next appears (`withLanguage` in `seenState.ts`).
- 📏 Cost for the Test Bench worker: about 300 KB of bundle, 3 ms of start and 1 MB of heap.
- 🧪 `benchWorker.language.test.ts` builds the worker and runs it with no document, in English, the test language and a language with no catalog.
- A new worker that needs other namespaces gets its own start module with its own globs, and a row in `nonUiCatalogFiles.test.ts`.

### A reason a script reads and a log line the player reads

Some text is an API value as well as screen text. A script reads a money refusal's `reason` and may compare it, so it stays fixed English; the Logs panel shows the same refusal in the UI Language.

- 🧩 The result carries a kind and its values (`RefusalWhy` in `src/lib/currency`). One function writes the fixed English for the script (`refusalReason`), another the catalog line for the log (`refusalLine` in `passMoney`), each through a written-out `switch`.
- 🧪 A test pins that the English log line equals the label and the fixed reason (`src/lib/inventory/fixedCopy.test.ts`).
- 🏷️ A log line that echoes a model reply names the operation by its protocol word and the item as the reply wrote it, through one key that wraps them: `inventoryLog.label` is `{{op}} "{{item}}"`. A line that already is a whole sentence goes in as a value (`inventoryLog.pass.undone`: `… skipped {{label}}: {{line}}`).
- ✂️ A sentence that a log line, a refusal or an error ended with a fallback word (`?? 'without a State'`) becomes two whole keys, one per case.

### A code report the editor shows and the help AI reads

The script editor shows code findings and Test Code run lines in the UI Language. The help AI's `test_code` tool reads the same lines, which must stay English.

- 🔤 The builders take a `CodeText` (`TFunction<'game'>`) and read every line through it. The editor passes nothing and gets `uiCodeText()`; the help tool passes `englishCodeText()` (`statCodeAnalysis.ts`, `helpCodeTestRun.ts`).
- 📁 Text the tool path reads lives under `game.codeReport`. A sentence that names the kind of script is one key per `CodeSurfaceKind`, not a spliced noun.
- 🧪 `src/lib/codeReport.test.ts` runs the tool under the test language and expects the same bytes, one case per kind of line. A sha256 pin on `game.codeReport` fails on any English edit there: change the text on purpose, then set the new hash.

### Text a worker produces

The JSON file worker never reads the catalog. It keeps a fixed English developer message; the page words what the player reads from a kind and its values.

- 🏷️ **A refusal the worker throws** carries its kind in `error.name` (`NotABackupError`), which `createWorkerClient` keeps. The page function that calls the worker maps the name to a key (`backupFileProblem` in `backupIndex.ts`, read by `readBackupIndex`). No message shape changes.
- 🪞 **An error class that page code and the worker both build** keeps a fixed English constructor message. On the page, its `message` is a getter over the catalog sentence, so every reader (`toastError`, `describeError`) shows it with no edit (`NewerContentError` in `contentFormat.ts`).
- 📦 **A screen label in a module the worker loads** moves to a page-side sibling module, so no worker path can read it (`WEB_LINK_ERROR` in `imageBytes.ts` became `webLinkError()` in `imageSource.ts`).
- 🧭 A worker-reached module may hold catalog functions the worker never calls. Name the path in the report.

## Server error codes

A server error can carry a stable `code` and flat `params` beside its English sentence. The response-error module, [`responseError.ts`](../services/responseError.ts), shows the `errors` sentence for a code it knows, in the game app and on the account site alike.

| The body has | The player sees |
|---|---|
| A known `code` with every value it needs | The catalog sentence, values filled in |
| An unknown `code`, or none | The server's English sentence, as sent |
| A known `code` with a value missing or of the wrong type | The server's English sentence |
| A validation `errors[]` item with a code | Its own catalog sentence; an item without one keeps its `msg` |

**Add a code:**

1. Write the sentence in [`locales/en/errors.json`](./locales/en/errors.json). The key is the server's code, verbatim. This is the one exception to camelCase: the code is the wire contract. Copy the server's English sentence word for word, so an English player sees no change.
2. Name each value as the server's `params` names it. A plural sentence takes `count` and the `_one` and `_other` suffixes.
3. Add one entry to `KNOWN_CODES` in the module: the code, the values it needs, and a written-out selector such as `$.errors.NEW_PASSWORD_TOO_SHORT`. Never look the key up from the code at runtime.
4. Test both English and the test language in [`responseError.test.ts`](../services/responseError.test.ts). The test language builds the sentence from English.

- 🔢 `count` must be a finite number. Any other value may be a string or a finite number.
- 🚫 Never parse the server's English sentence for values. They come from `params` only.

## The desktop shell

The Electron main process shows its own native dialogs. Their text is in the `shell` namespace, but it reaches the screen another way than app text.

| | App text | Shell text |
|---|---|---|
| Runs in | The page, through Vite | The main process, plain CommonJS with no bundler |
| Instance | The shared `i18n` | Its own i18next instance from [`shellLanguage.cjs`](../../electron/shellLanguage.cjs), `shell` namespace only |
| Device list | `navigator.languages` | The operating system's preferred languages |
| Saved choice | `FORMAMORPH_uiLanguage` in local storage | A copy in `ui-language.json` in the profile folder |
| Key types | Checked by typecheck | Not checked: the `.cjs` files have no types, so check the key against `shell.json` |

- 🔁 The app sends its saved choice to the shell at each start and at each change. The shell picks again at once with the same rule.
- 🚪 The shell reads the copy on disk before the first dialog can open, so a dialog with no window follows it, the launcher handoff notice included.
- 📦 The packaged app ships `src/i18n/locales/*/shell.json` through the `files` list in `electron-builder.yml`, at the same relative path, inside `app.asar`. Only those files ship from `src/`.
- 🧪 Unpackaged starts also build the test language `qps` from English, and read the hand-written `qaa` from `testLocales/`.
- 🌍 The shell passes the operating system's regional-format locale to the app as `window.formamorphDesktop.regionLocale`, empty when unknown.
- 🔢 `{{value, number}}` in a shell sentence takes the page's format rule, [`formatLocaleRule.cjs`](../../electron/formatLocaleRule.cjs): the UI Language with the operating system's region.
- 🚫 Menu items that Chromium labels itself, such as Cut, Copy and Paste in the right-click menu, follow the operating system. They are not in the catalog.

A module reads a sentence with `shellT`. It reads this process's shell text: the one main sets at start with `useShellText`, else English.

```js
const { shellT } = require('./shellLanguage.cjs');

throw new Error(shellT(($) => $.shell.modelFolders.cannotWrite, { dir }));
```

| The text | How it moves |
|---|---|
| 🪟 A native dialog, a menu label | `shellT` where the options are built |
| 📨 A sentence the page shows as it is: a thrown IPC error, the engine state's `error`, the local endpoint's error body | Written in the shell's language at that moment. The IPC and HTTP shapes the page reads stay. An error already in state keeps the language it was written in. |
| ⚙️ A sentence of the engine host, which is its own process | The host has its own shell text (`createPinnedShellText`): English until main sends `{ language, formatLocale }`, at the fork and at each change (`llmEngine.setLanguage`) |
| 📞 A sentence a caller hands a helper | A function the helper calls at the throw: `busyMessage: () => shellT(…)` in `createDownloader` |
| 🔁 A sentence with an optional part (`exit code 3`, `exit code unknown`) | One whole key per form, picked in code |
| 🆔 An exit code, a port or an HTTP status | An id, not a quantity: a bare placeholder with `String(value)`, so it takes no grouping |
| 🔒 A sentinel that code compares (`DOWNLOAD_PAUSED`, `MOVE_CANCELED`), an invariant, llama-server's own log lines and arguments | Stays English |

- 🧱 **Ids in the shell take a reasoned disable.** Plain CommonJS has no types, so no id passes by its union. Paths, files, hashes, child processes and headers pass by callee, and a few keys pass by name (see [Exempt a string](#exempt-a-string)). Other ids take a disable with the reason (`-- an engine status id`).
- 📚 The shell's catalog code (`shellLanguage`, `uiLanguage`, `generatedLanguage`, `formatLocaleRule`) is in no line of the guard, like `src/i18n/`.

## The landing page

The formamorph.ai landing page is built from [`landing/template.html`](../../landing/template.html) and the `landing` namespace by [`landing/generate.mjs`](../../landing/generate.mjs). There is no hand-written `hosting/index.html`. The privacy page stays hand-written.

**Change landing page text:** edit [`locales/en/landing.json`](./locales/en/landing.json). Layout, links and classes change in the template.

| In the template | Gives |
|---|---|
| `{{$.landing.hero.play}}` | The text, HTML-escaped, in a tag or an attribute |
| `{{json $.landing.downloads.note}}` | The text as a JavaScript string, for the page's inline script |
| `{{$.landing.tour.heading <accent>=<span class="grad-text">}}` | The text with each named tag swapped for the element the template gives |

- 📝 Write the catalog text as plain characters: `—`, not `&mdash;`, and no line breaks. The generator escapes it.
- 🏷️ A sentence with a link or a styled word stays one key. Mark the part with a named tag (`<guide>how to install it</guide>`); every attribute stays in the template.
- 🔢 A value the page's script fills in is a named placeholder, as in the app: `{{tag}}` in `downloads.versionNote`.
- 🚫 Product and proper names (Formamorph, GitHub, Patreon, the platform names) stay in the template. When a sentence holds one, the template gives it as a named value: `{{$.landing.meta.title name=Formamorph}}` fills `{{name}}`, so a language can place the name.
- 🧭 The header's text lives in the `site` namespace (`site.header.*`). The React header and the page's static fallback header both read it, as `{{$.site.header.signIn}}` in the template.
- 💥 A key the template names that the English catalog lacks fails the build and the test in `landing/generate.test.ts`.

### A page per language

The generator writes one page for each language that has both a `landing.json` and a `site.json` under `locales/<language>/`.

| Language | Address | File in `landing-dist/` |
|---|---|---|
| 🇬🇧 English | `/` | `index.html` |
| 🌍 Another language | `/<language>/` | `<language>/index.html` |

**Give a new language its landing page:** add `locales/<language>/landing.json` and `locales/<language>/site.json`. Nothing else changes: the deploy copies the whole folder, and a key the language lacks falls back to English.

- 🔗 With more than one language, every page lists every version in `<link rel="alternate" hreflang>` tags, with `x-default` on the English root. With English only, none is written.
- 📄 The template's page values fill in per language: `{{page.lang}}`, `{{page.dir}}`, `{{page.url}}` (canonical address), `{{page.root}}` (that page's path) and `{{page.alternates}}`.
- 🏠 The root stays English for everyone. Nothing redirects by browser language.
- 🗣️ The header on a landing page or the privacy page follows the page's `<html lang>`, not the saved choice: [`siteHeader.ts`](./siteHeader.ts) starts it. The account pages keep one address and follow the saved choice through [`site.ts`](./site.ts).

### Script text

The tour and hero scripts under `hosting/site/` hold no sentences. The template's `<script data-landing-text>` block hands them their text as `window.FM_LANDING_TEXT`, one `{{json …}}` marker per key.

- ➕ **Add a line:** write the catalog key, add its marker to the block, then read it in the script.
- 📍 Ids, hotspot positions, swatch colors and stat changes stay in the scripts.
- 🌍 Stat names and the new item in [`hero-turn.js`](../../hosting/site/hero-turn.js), and the stat descriptors in the captured `shots/hero/layout.js`, stay English. They come from the bundled world and match the screenshots.
- 📸 The screenshot capture reads the hero story from the English page through [`scripts/lib/heroTurn.mjs`](../../scripts/lib/heroTurn.mjs). Recapture the hero after you change that text.
- ⚠️ **Known limit:** the hero colors dialogue only between straight double quotes (`"…"`). A language with other quote marks shows its dialogue in the narration color.
- 🧱 The narration is one key per paragraph. The hero places each paragraph where the English capture measured it.

**See it:** `npm run dev:site`, then open `/landing/`, or `/landing/<language>/` for another language. The page builds on each request. `npm run build:landing` writes every page to `landing-dist/`, which the deploy lays over the hosting folder.

## Which language shows

Each device picks its **UI Language** at start. The rule is [`pickUiLanguage`](../../electron/uiLanguage.cjs), one pure function with no imports, so the Electron main process can load it as well as the web bundles. [`uiLanguage.ts`](./uiLanguage.ts) re-exports it for the web bundles.

| Order | Source |
|---|---|
| 1️⃣ | The saved choice on this device (`FORMAMORPH_uiLanguage` in local storage) |
| 2️⃣ | The platform value: an empty slot for now, for Steam's game language later |
| 3️⃣ | Each entry of the device's language list, in order |
| 4️⃣ | English |

- 🔍 Each source matches its exact tag first, then the language without its region: `fr-CA` gets `fr`.
- 🚫 A source that names no shipped language is skipped. A saved choice that is not shipped stays stored for a later release.
- 🔁 A change applies at once and loads that language's catalog on demand: call `setUiLanguage(tag, SHIPPED_UI_LANGUAGES)`.
- 🌐 The root element gets the language's `lang` and `dir`. Layouts do not mirror yet.
- 🧭 The UI Language and the AI Language never set each other.
- 🙈 Settings shows the **App Language** picker ([`UiLanguageRow`](../components/modals/UiLanguageRow.tsx)) only when more than English ships. Exports never carry the choice.

> ⚠️ `uiLanguage.cjs` is CommonJS because the Electron main process loads it without a bundler. Keep it free of imports. The Vite dev server wraps it through the `SHARED_CJS` list in [`scripts/sharedCjs.mjs`](../../scripts/sharedCjs.mjs). The app's and the site's Vite configs both use that plugin; a new Vite config that imports it needs it too.

### Set it in development

A dev build also ships the test language `qps`, built from English, and the hand-written `qaa`.

| Route | Does |
|---|---|
| `#dev?uiLanguage=qps` | Saves `qps` as the choice and switches to it. The choice holds across reloads. |
| `#dev?uiLanguage=none` | Clears the saved choice. |
| `#dev?probe=uiLanguage` | Pins a readout: the picked language, the root `lang`/`dir`, the saved choice, the device list and the shipped list. |

From the console: `window.__fmDev.goto(undefined, { uiLanguage: 'qps', probe: 'uiLanguage' })`.

## The literal guard

The literal guard keeps inline English out of the three client surfaces: the game app (`src/`), the account site (`site/`) and the desktop shell (`electron/`). It is an ESLint rule, so it runs in `npm run lint` and in the ticket gates' changed-file lint. Its config is [`eslint/eslint.literal-guard.js`](../../eslint/eslint.literal-guard.js).

- 🎯 In every file of the three surfaces, every string with a letter is an error unless an exemption names it: JSX text, expressions in JSX, props, handlers, plain modules, templates.
- 🔕 Outside them (the landing page, scripts, tests), it does not run.
- 🧾 A disable comment needs a reason: `// eslint-disable-next-line i18next/no-literal-string -- <why>`. Without one, the lint fails.

It is [`eslint-plugin-i18next`](https://github.com/edvardchen/eslint-plugin-i18next) in its `all` mode, wrapped, plus three selectors of our own.

- 🪝 **The wrapper narrows the callee exemption.** The plugin skips every string under an exempt call, a callback's body included. The wrapper exempts the call's own arguments only, so `contents.on('crashed', () => dialog.showMessageBox(win, { title: 'Stopped Working' }))` fails. It keeps the plugin's rule name, so a disable still names `i18next/no-literal-string`.

The plugin alone skips these places by design, and no option changes that:

| Place | Example | Why the plugin misses it |
|---|---|---|
| 🔠 Under an all-caps name | `const LABELS = { load: 'Load' }` | It reads an all-caps name as a constant and skips everything inside |
| ↩️ A default value | `({ title = 'Load Game' })` | It skips every default |
| 🧱 A native element's attribute | `<button onClick={() => toast('Saved')}>` | On a plain HTML tag it reads only `alt`, `title`, `placeholder`, `aria-label` and `value` |

The selectors use the same word patterns, callees, attributes and object keys as the plugin. One plugin exemption has no selector form: a string a union type names passes the plugin (`variant: 'ghost' | 'link'`), but not the selectors. So under an all-caps name, `const TABS: Tab[] = ['saves']` fails; mark it with a disable comment and its reason.

### Exempt a string

Text the player never reads passes by rule. Add to the lists in [`eslint/eslint.literal-guard.js`](../../eslint/eslint.literal-guard.js) only when a whole kind of string is not player text:

| Exemption | Passes | List |
|---|---|---|
| 📞 Callee | `console.*`, `logger.*`, the built-in errors (`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `AggregateError`), `DOMException`, the backup scanner's parse errors, `t()`, `cn()`, `fieldPath()`, `fieldFrame()` and `fieldHolds()`, storage and DOM calls, a clipboard format (`getData('text')`), a funnel step id (`sendFunnelStep`), a Formaquestion gap note (`temporarySkip`), a skipped field's reason (`skip`), a failed Script landing's console label (`reportChainFailure`, `landsNothing`), a request's query parameters (`params.set`, `query.set`, `searchParams.set`), the desktop shell's paths, files, hashes, child processes and headers (`path.*`, `fs.*`, `crypto.*`, `digest`, `spawn`, `execFile`, `fork`, `setHeader`, `setEncoding`). Only the call's own arguments pass, never a function inside them | `DEVELOPER_CALLEES` |
| 🏷️ Attribute | `className`, `id`, `key`, `data-*`, `href`, `variant`, `size`, `placement`, SVG's `preserveAspectRatio`; a destructured layout prop's default (`({ align = 'center' })`) passes too | `DEVELOPER_ATTRIBUTES` |
| 🗝️ Object key | `id`, `value`, `type`, `kind`, `route`, `displayName`, all-caps keys, `--` custom properties, inline-style properties (`el.style.width = …`, `Object.assign(el.style, { clipPath })`, a Web Animations `easing`, `animationDelay`, `borderColor`), a MutationObserver's `attributeFilter`, a request's `method` and `Authorization`, a worker message's `cmd`, a JSON Schema's `required`, the desktop shell's `backend`, `phase` and `origin` ids and a child process's or file's `stdin`, `stdio` and `flags`. A `status` or `state` is checked, because a status line can be player text. | `DEVELOPER_PROPERTIES` |
| 🏷️ Class field | `displayName`, and an error class's `name` (`override name = 'LoadError'`) | `class-properties` |
| 🔤 Word pattern | No letter, camelCase and dotted keys, routes, paths, URLs, MIME types, class lists, CSS lengths and functions, a color from theme properties (`hsl(var(--primary))`, `color-mix(in oklab, var(--a) 60%, var(--b))`), a brand or product name alone (`Patreon`, `CUDA`, `Formamorph AI`, `HTTP`), a `FORMAMORPH_` storage key, an `X-Formamorph-` header, a data URL's head, a template part that holds only escapes (`\n`, `\u0000`), the suffix of a prefixed storage key (`${APP_ID}_revealFade`) | `NOT_WORDS` |
| 🏷️ Element | The text of `code`, `pre`, `kbd` and `style` | `jsx-components` |
| 📌 Marked helper | `fixedEnglish('…')` from [`fixedEnglish.ts`](../lib/fixedEnglish.ts): text that stays English by ruling, such as a prompt's copy of a sentence, or a path segment a server stores (`'library'` in an image's save path) | |

- 🆔 **An id array passes by its type too.** When the union behind it is not exported, type it from the prop that takes it: `ComponentProps<typeof LinkExplanation>['choices']`. An all-caps name skips this check, so name the array in camelCase.
- 🧱 **A disable on one JSX attribute** goes on its own line inside the opening tag (`// eslint-disable-next-line … -- why`), or as `{/* … */}` above the element.
- 🙈 **A display word that a union type names passes the guard and still shows.** `mark?: 'Pinned' | 'No Values'` was rendered as text. Make the union ids (`'pinned' | 'noValues'`) and map each id to its key in the component that shows it.
- 🧭 **Code never finds an element by its English label.** Give the element a data attribute and select that (`button[data-edit-fullscreen]`).
- 🎯 **An event name passes by its type.** Give the list its event-map type (`readonly (keyof WindowEventMap)[]`) and the plugin's type check passes each name. No word list holds event names.
- 🏷️ **`as const` is not a type.** An id array passes only with a declared union type (`const boundFacets: readonly Exclude<StatFacet, 'value'>[] = […]`).
- 🆔 **A function argument passes by the parameter's type** when that type is a union of literals: `select('items', id)` passes once `select` takes `tab: RevealTab`. A `string` parameter, a state setter (`setTab('overview')`) and the guard's own selectors do not check types.
- 🗂️ **A record's field name passes through a typed wrapper.** A generic setter (`setField<K extends keyof T>('name')`) does not pass by type. A local wrapper with a `keyof` parameter does: `const itemFrame = (field: keyof Item) => fieldFrame(field)` in `ItemManager`. Otherwise use a disable with the reason `history field path, not text`.
- 🧹 **A disable without a reason fails.** That holds for every rule, a `react-hooks/exhaustive-deps` disable included.
- 🔑 **A storage key under an all-caps name** passes when it starts `FORMAMORPH_` (`const KEY_OPEN = 'FORMAMORPH_canvasKeyOpen'`). Any other key (`'fm.catalogDownloads'` under an all-caps name) needs a disable with its reason.
- 🏷️ **An error class's name is a class field.** Write `override name = 'PatreonError'`, not `this.name = …` in the constructor: the guard passes the field.
- 🌐 **`fixedEnglish` works in a file the account site imports.** It is an identity function that imports nothing, so `site/bundleBoundary.test.ts` counts it as one module. Prefer it to a reasoned disable.
- ⏱️ **A word pattern matches each string one way.** Nested quantifiers (`(…+)+`) backtrack on a long value such as a base64 font, and the lint never ends. Each new pattern gets a test row with a long value (`reads a long base64 value in linear time`).
- 🧯 **An error class of our own is checked; a built-in one is not.** `new WrittenImportError('…')` fails, so its message moves. `new Error('…')` passes, so an `Error` message that a toast or an error row shows moves by hand (`new Error(i18n.t(($) => $.game.imageGen.comfyNoCheckpoints))`); a developer invariant stays inline. A class whose message no player reads joins `DEVELOPER_CALLEES` by name with its reason.
- 🎛️ **An id in a native element's handler** (`<button onClick={() => setTheme('light')}>`) fails the native-attribute selector, which checks no types. Move the button into a small component with a typed prop (`<ThemeButton choice="light" …>` in `SiteAccountControls`); the plugin passes the prop by its union.
- 🧷 **An id list that defines its union** (`export const STATES = ['ready', 'locked'] as const`) fails the all-caps selector, which checks no types. Use one reasoned `/* eslint-disable no-restricted-syntax -- … */` / `/* eslint-enable … */` pair around it; a list typed by its union passes once it has a camelCase name.
- 🔀 **Two rules report.** The plugin reports as `i18next/no-literal-string`; the guard's own selectors (an all-caps name, a default value, a native element's attribute) report as `no-restricted-syntax`. A disable names the rule that fired, or the lint reports it unused.

Whole paths stay out of the guard:

- 🛠️ Developer-only screens and data: `DEV_ONLY` (the dev router, the design-system showcase, dev fixtures, dev-build tools, the desktop perf meter).
- 🤖 AI prompt text: `PROMPT_COPY`. It holds Formaquestion's prompt modules too, whose tool descriptions and tool results only the model reads.
- 📖 The bundled help topics: `ENGLISH_GUIDE` (Q15). The guide stays English.
- 🌊 The sample world that fills the chip preview: `SAMPLE_WORLD`. It is world content, so it stays English like the bundled worlds. Labels around the preview still move.
- 📦 Third-party code copied into the repo, in which no string is text: `VENDORED` (animate-ui's icons).
- 🗣️ Rules, word lists, tokenizers and probe text of the English-only speech and mention models: `ENGLISH_MODEL_DATA`. They follow the model's language, not the UI Language. A status or error sentence in those folders still moves.
- 🧬 Rewrites of script code, in which every string is code: `CODE_TEXT`.
- 🛡️ Staff-only screens: `STAFF_ONLY`. A file joins once every place that renders it checks for staff.
  - A staff control inside a player file stays inline with a disable whose reason starts `staff-only text (Q9)`. Around a block of JSX, use one `{/* eslint-disable … -- staff-only text (Q9): … */}` / `{/* eslint-enable … */}` pair.
- 🗂️ The catalog's own code, which holds language tags, namespace names, catalog globs and format options: `CATALOG_CODE`. A file there that shows a sentence leaves the list.
- 🧪 Tests, and test support that only tests import (`TEST_SUPPORT`: the turn pipeline's test inputs and fake ports, the fake llama-server).

For one string that fits no rule, use a disable comment with its reason.

- 🏷️ A brand or product name passes only alone. A sentence that holds one moves, with the name inside the sentence. Add a new name to its `NOT_WORDS` pattern with a test row.
- 📝 Sample text that is no language, such as the lorem ipsum of the theme preview, stays inline. Put one reasoned `eslint-disable` / `eslint-enable` pair around a block of it, not a comment per line; in JSX, write each as `{/* eslint-disable … -- reason */}`. A line that mixes sample text with an instruction the player reads moves as one key.

## Tests

- 🧪 The shared test setup starts the real English catalog, so a test asserts on the English text as a player sees it.
- 🔁 To prove a switch, change to the test language `qps` and back. The setup returns to English after each test.
- ♻️ A test that calls `vi.resetModules()` gets a fresh instance that nothing started, so a catalog read returns `''`. Re-init or mock the instance in that test; keep the message inline only when it is developer text (`embeddingWorkerClient.test.ts`).
- 🖱️ A test that fills a form under `qps` finds each control by its accented label: `accentText('Current Password')` from `electron/generatedLanguage.cjs` (`AccountPage.test.tsx`).
- 🔤 `qps` is English with every letter accented (`Load Game` reads `Ļöáð Ĝáḿé`). Placeholders, `$t(…)` nesting and named tags stay as written. No test writes a test-language file.

```tsx
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';

await act(() => i18n.changeLanguage(TEST_LANGUAGE));
```

- 🔍 A catalog edit runs the tests that import a source naming a changed key. A deleted, renamed, new or broken catalog file runs the tests of every source in its namespace, and the gate says why.
