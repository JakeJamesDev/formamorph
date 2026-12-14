# 14: Questions With Nothing Open

Status: ready-for-human
Blocked by: 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It adds names and pages to the request, not instructions. Request and exact-text tests check them, and ticket 17 tests the answers.

## What to build

An author with no item open asks "what items do I have?" and gets the real list. On Overview, Formaquestion knows the world's details.

- **Names:** the request holds one line for the open tab: what the list is, then the names, then a count when cut. The line is inside the world block's character budget. It takes no section and is not a source.
- **World details page (new):** name, description, tags, both readmes, allowed weather, start persona, default time and the world's own openings. It does not repeat the world prompts.
- **Equipment page (new):** every body with its slots and capacity, and every currency with what backs it.
- **Shared tabs:** Overview and Openings pin World details. Equipment and Currencies pin Equipment. Each is a source, and its link opens its tab.

Name lines and opening lines reuse what the registry and ticket 10 hold.

Spec: Q9; No open item; New pages; stories 7, 8, 20.

## Acceptance criteria

- [x] On each tab with a list, and no item open, the body holds the names, with a count when cut (`tabList.test.ts` has one line per tab and the cut; `helpSession.tabList.test.ts` reads the body)
- [x] With an item open, the item's page goes and the list does not (`helpSession.tabList.test.ts`; red when the list goes with an item open)
- [x] On Overview, Openings, Equipment and Currencies, the shared page is in the body and the sources, and its link opens the tab (`helpSession.openItem.test.ts`, `WorldEditor.helpFocus.test.tsx`, `WorldEditor.worldSourceOpen.test.tsx`)
- [x] Both pages have exact-text tests (`worldKinds/sharedPages.test.ts`)
- [x] A tab with no list sends nothing extra, and a new tab with a list fails a gate until it is covered, proved once (`TAB_LISTS` is keyed by `WorldEditorTabId`; a trial `quests` tab failed typecheck)
- [x] Read the World off, Open Screen off, Chat and Create send no list (`helpSession.tabList.test.ts`)
- [x] The guide and the GLOSSARY's World Index cover the list and both pages (`docs/Formaquestion.md`, `GLOSSARY.md`)
- [x] The temporary skips for ticket 14 are gone, and no temporary skip is left except one that names an open ticket (only tickets 11, 12 and 13 remain, and `GapTicket` names only them)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (`changelog.d/formaquestion-nothing-open.md`)

## Landed

- `tabList.ts` holds one list rule per editor tab. `WorldIndex.rows(kind)` gives each page's name and owner.
- `details` and `equipment` are world kinds in the registry, with no noun. `sharedFocus.ts` holds their focus, and `sharedPages.ts` their ids.
- The line is `{ line }` in the world block, not a source. Its names count as backing, so a list answer is not marked General Knowledge. The spec did not rule on this.
- A list names every page of the tab's kind, owned rows too. Linked Blueprint rows are not pages, so it does not name them.
- Ticket 12: the Placeholders list reads `page.placeholders`. A selected placeholder still sends the list until its kind registers a focus.
- Openings with nothing selected (narrow screens) reports no focus and sends no list.

**Not verified**

- No live AI answered with the list or either page.
- The 50 ms rebuild test on the largest bundled world failed under parallel load (61 to 64 ms). Alone it took 19 to 47 ms.

**For you**

- With nothing open on Items, ask "What items do I have?".
- On Overview, ask for a comment on your description, then open the World details source.
