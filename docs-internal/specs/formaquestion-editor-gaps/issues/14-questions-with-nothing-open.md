# 14: Questions With Nothing Open

Status: ready-for-agent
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

- [ ] On each tab with a list, and no item open, the body holds the names, with a count when cut
- [ ] With an item open, the item's page goes and the list does not
- [ ] On Overview, Openings, Equipment and Currencies, the shared page is in the body and the sources, and its link opens the tab
- [ ] Both pages have exact-text tests
- [ ] A tab with no list sends nothing extra, and a new tab with a list fails a gate until it is covered, proved once
- [ ] Read the World off, Open Screen off, Chat and Create send no list
- [ ] The guide and the GLOSSARY's World Index cover the list and both pages
- [ ] The temporary skips for ticket 14 are gone, and no temporary skip is left except one that names an open ticket
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
