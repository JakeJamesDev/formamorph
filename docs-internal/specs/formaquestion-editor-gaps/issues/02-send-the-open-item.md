# 02: Send The Open Item

Status: ready-for-agent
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

- [ ] For each kind above, a question that does not name the item has its page first in the request body and in the sources
- [ ] An unnamed item, such as a dictionary entry with only keywords, is sent too
- [ ] The item never appears twice, and the block keeps its limits of five sections and 12,000 characters
- [ ] A question that names another item finds both
- [ ] With an item open, an app question gives the same general knowledge flag, guide links and follow-up page as with none open
- [ ] Read the World off, Open Screen off, Chat and Create send no pin. With every search source off, the pin still goes
- [ ] The in-game request body is byte-equal to the one before this ticket, with a focus set and without
- [ ] Each panel above has a test that it reports its open item
- [ ] The switch help lines, the guide's Formaquestion pages and the GLOSSARY say that the open item always goes
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
