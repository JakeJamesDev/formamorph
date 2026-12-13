# 02: Send The Open Item

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because a clear-scope feature that request-body tests can check. No prompt text changes.

## What to build

An author with an item open asks "what does this do?", and the answer comes from that item. Its page always goes first when the plan sends the world block, and it is in the source list.

- **Kinds:** stat, trait, entity, location and dictionary entry work today as a focus. Item, World Option, World Tool and world script join them. Effects, placeholders and dictionary books wait for their pages (tickets 09, 12 and 08).
- **Nested panels:** an entity's own stat or trait, and a book's entry, are the focus while they are open.
- **Unnamed items** count. The focus registers by kind and id, and the shown name comes from the page.
- **One mapping** from focus kind to world source kind. Ticket 05 grows it into the kind registry.
- **App questions** keep the general knowledge flag, the nearest guide links and the follow-up's guide page. The spec gives both rules.
- **Long page:** send the page's first part for now. Ticket 05 makes this the open tab's part, because the tab headings land there.

Spec: Q6, D1 to D3; The open item; stories 1 to 4, 6, 9, 46, 47.

## Acceptance criteria

- [x] For each kind above, a question that does not name the item has its page first in the request body and in the sources (first among the world sources, and last in the world block, where the layout probe placed it; `helpSession.openItem.test.ts`, 10 kinds)
- [x] An unnamed item, such as a dictionary entry with only keywords, is sent too (same test, the entry with only keywords)
- [x] The item never appears twice, and the block keeps its limits of five sections and 12,000 characters (same file, "the open item beside the search")
- [x] A question that names another item finds both (same file, Mara open and Bram named)
- [x] With an item open, an app question gives the same general knowledge flag, guide links and follow-up page as with none open (same file, each compared with the same question and no item open)
- [x] Read the World off, Open Screen off, Chat and Create send no pin. With every search source off, the pin still goes (same file)
- [x] The in-game request body is byte-equal to the one before this ticket, with a focus set and without (`helpSession.parity.test.ts`, `game-focus` and `game-lean`, captured on the base commit)
- [x] Each panel above has a test that it reports its open item (`WorldEditor.helpFocus.test.tsx`, and `EntityEditorModal.tabs.test.tsx` for the library)
- [x] The switch help lines, the guide's Formaquestion pages and the GLOSSARY say that the open item always goes (`help.json`, `Formaquestion.md`, `Formaquestion-Settings.md`, `GLOSSARY.md`)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (`formaquestion-open-item.md`)

## Landed

Request layout, from `npm run probe:world-layout`: 48 cases, 5 runs per arm on the cloud model, facts given.

| Arm | All fact groups | Real pages | Stand-in pages | App | Not listed | Other item |
|---|---|---|---|---|---|---|
| Open item first in the world block (control) | 181/195 (93%) | 107/115 | 74/80 | 15/15 | 15/15 | 15/15 |
| **Open item last in the world block (kept)** | **186/195 (95%)** | 108/115 | 78/80 | 15/15 | 15/15 | 15/15 |
| Its own block after the screen line | 179/195 (92%) | 105/115 | 74/80 | 15/15 | 15/15 | 15/15 |
| Its own block, one guide section | 185/195 (95%) | 107/115 | 78/80 | 0/15 | 15/15 | 14/15 |

- The lead over the control is 5 answers of 195, and most of it comes from the stand-in pages.
- One stand-in case, `opening-rarest`, had a broken tab title in the batch. Its numbers come from a rerun of all four arms with the right title.
- A one-run screen dropped three more arms: the world block first (31/39), no guide sections (app 0/3), and new words on the screen line (34/39).
- One more run on the app's own requests after the change gave 37/39, with the app group at 3/3.
- Every arm kept the guide as it goes with Sort Questions off. The kept layout cuts no guide section.
- In the library's Entity and Dictionary Editors, no page goes, because their draft can share ids with the world under them. The name still goes.

**Not verified**

- Nothing from the criteria.

**For you**

- Open a nameless dictionary entry in the World Editor and ask "what does this do?". The answer should come from the entry, and the entry should be among the sources.
