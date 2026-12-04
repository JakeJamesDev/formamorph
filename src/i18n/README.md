# Text in the catalog

Formamorph shows text through [i18next](https://www.i18next.com/). Code names a key; the text lives in a JSON catalog per language. English is a catalog like any other language.

## Where things are

| What | Where |
|---|---|
| 🇬🇧 English catalog | [`locales/en/<namespace>.json`](./locales/en/game.json) |
| 🌍 Other languages | `locales/<language>/<namespace>.json`, loaded when a player picks the language |
| 🔧 The shared instance | [`instance.ts`](./instance.ts) |
| 🚀 The app's start | [`app.ts`](./app.ts), imported first by `src/main.tsx` |
| 🔑 Key types | [`i18next.d.ts`](./i18next.d.ts) |
| 🧪 Test-only language `qaa` | [`src/test/locales/qaa/`](../test/locales/qaa/game.json) |

Each surface has its own namespace, so a bundle loads only its own text:

| Namespace | Holds |
|---|---|
| `shared` | Text of shared components that every surface uses |
| `game` | The game app |
| `site` | The account site |
| `landing` | The landing page |
| `shell` | The Electron shell's native dialogs |
| `errors` | Sentences for the server's error codes |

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

## Pass a value

Put each value in the text as a named placeholder, never by joining strings. A translator can then move it inside the sentence.

```json
{ "listing": { "byAuthor": "By {{author}}" } }
```

```tsx
t(($) => $.game.listing.byAuthor, { author: listing.authorName })
```

## Write a plural

Write one key per plural form with the `_one` and `_other` suffixes. Pass `count`, and read the key without a suffix. Each language holds the forms its own plural rules need.

```json
{ "library": { "worldCount_one": "{{count}} world", "worldCount_other": "{{count}} worlds" } }
```

```tsx
t(($) => $.game.library.worldCount, { count: worlds.length })
```

## Text outside React

A plain module or a toast reads the shared instance. A module-level constant becomes a function, so the text follows a language change:

```ts
import { i18n } from '@/i18n/instance';

export const groupNameTakenMessage = (): string => i18n.t(($) => $.game.library.groupNameTaken);
```

A component that shows such text calls `useTranslation()`, so it renders again when the language changes.

> ⚠️ A worker has its own copy of every module, and nothing starts the instance there yet. Pass the text in from the page.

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
- 🚫 Product and proper names (Formamorph, GitHub, Patreon, the platform names) stay in the template.
- 💥 A key the template names that the catalog lacks fails the build and the test in `landing/generate.test.ts`.

**See it:** `npm run dev:site`, then open `/landing/`. The page builds on each request. `npm run build:landing` writes `landing-dist/index.html`, which the deploy lays over the hosting folder.

## Tests

- 🧪 The shared test setup starts the real English catalog, so a test asserts on the English text as a player sees it.
- 🔁 To prove a switch, change to the test-only language and back. The setup returns to English after each test.

```tsx
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';

await act(() => i18n.changeLanguage(TEST_LANGUAGE));
```

- 🔍 A catalog edit runs the tests that import a source naming a changed key. A deleted, renamed, new or broken catalog file runs the tests of every source in its namespace, and the gate says why.
