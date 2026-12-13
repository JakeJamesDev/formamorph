# Help Pack

The help pack is the one file the Discord bot reads from the app repo at a release tag (Q10, Q21, Q22, Q27, Q34). The bot fetches it from the newest `v*` tag; it never reads main.

| | |
|---|---|
| 📄 Path | `src/lib/formaquestion/helpPack.json` |
| 🛠️ Built by | `npm run build:help-pack` (release step 4c). It rebuilds the section vectors first and fails when a section has no vector for its current text. |
| 🧾 Source | `src/lib/formaquestion/helpPack.ts` (types `HelpPack`, `HelpPackSection`) |
| 📦 Size | About 5.5 MB at 765 sections. |

## Top level

| Field | Type | Holds |
|---|---|---|
| `formatVersion` | number | `1`. A change the server cannot read raises it. |
| `appVersion` | string | `package.json` `version` at the tag, such as `3.11.0`. |
| `model` | string | The embedding model of every vector: `JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph`. The bot embeds the query with the same model, and puts the text that the model expects before it. A section has no such text. |
| `dims` | number | Values in one vector: `1024`. |
| `systemPrompts` | object | `answer` and `lookup`, below. |
| `changelog` | array | The last 10 released versions, newest first, across every minor series. |
| `sections` | array | Every guide section, in contents order. The changelog page is not a section. |

## `systemPrompts`

The app's default help prompts, rendered as the app sends them for the default mascot: Morphie's name and default voice filled in, English, no language directive. They are verbatim. The bot adds its Discord rules and the Q28 not-in-guide override after them.

- `answer`: the prompt of an answer request with the guide sections in the message.
- `lookup`: the prompt of an answer request whose model reads more sections through a lookup tool.

Both keep the app's not-in-guide rule. It tells the model to write `[NOT IN GUIDE]` on the first line and answer from general knowledge. On Discord that rule is replaced by the handoff (Q3, Q28).

## `changelog[]`

| Field | Type | Holds |
|---|---|---|
| `version` | string | `3.11.0` |
| `tagline` | string | The one-line summary of the release. |
| `markdown` | string | The release's body: its `###` groups and bullets. |

## `sections[]`

| Field | Type | Holds |
|---|---|---|
| `id` | string | `<page>#<anchor>`. Part N (N ≥ 2) of a split section adds `-part-N`. Unique. |
| `page` | string | The wiki page name, such as `How-to-Play`. |
| `heading` | string | The heading as plain text. |
| `label` | string | The heading, plus ` (Part N)` for a part of a split section. |
| `trail` | string[] | The headings above this one on its page, outermost first. |
| `text` | string | The section's markdown, heading line included. |
| `wikiUrl` | string | The wiki link of the section: the app's wiki-target rule. A repeated heading has its own anchor (`#setup-1`). Every part of a split section links to the heading of the whole section. |
| `vector` | string | Base64 of `dims` little-endian float32 values, normalized. The app ships one byte per value, so each float32 value is one of 255 steps of its vector. Built from one line of page title and headings, then `text`. |
