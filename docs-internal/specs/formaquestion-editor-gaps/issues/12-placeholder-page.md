# 12: Placeholder Page

Status: ready-for-human
Blocked by: 09, 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It copies ticket 09's effect page, and a gate fails when a kind of Pin source is missing.

## What to build

An author asks why a placeholder always shows one value, and the answer names what pins it.

- **Placeholder page (new):** type, values, weights, what each value pins, owner, Blueprint link, and "used by" with each Pin source: trait, location, World Option, stat descriptor or another placeholder's value.
- **Open placeholder:** the placeholder panels report their focus. A placeholder open inside its owner is the focus, and its page names the owner.
- **Links:** an owned placeholder's source opens its owner on the Placeholders tab. A global one opens on the Placeholders screen.

A page shows the authored values, never a Roll.

Two gaps from ticket 03 close here. Where a parent sets its own weights on a shared placeholder, this page gives those weights. A Copy of a nested placeholder stores no parent, so its owner's page shows its bare name. Show which placeholder it copies.

Spec: Q5, Q7; New pages; Source links; stories 3, 11, 12.

## Acceptance criteria

- [x] The page shows every fact above, with exact-text tests for each placeholder type (`placeholderPage.test.ts`)
- [x] Each kind of Pin source is listed, and a new kind fails a gate, proved once (a test lists each source; a sixth kind added to `PinSourceRef` failed typecheck in `placeholderPins.ts`)
- [x] With a placeholder open, global or owned, a question that does not name it has its page in the body and the sources (`helpSession.openItem.test.ts`, the placeholder and owned placeholder cases)
- [x] Both kinds of source link open the right place (`WorldEditor.worldSourceOpen.test.tsx`: shared, and entity, item and dictionary owners)
- [x] The GLOSSARY's World Index lists the placeholder page and no longer says that placeholders read as chips only (GLOSSARY diff)
- [x] The temporary skips for ticket 12 are gone (`GapTicket` no longer lists 12)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (`12-placeholder-page.md`)

## Landed

**For the next tickets**

- The page is in `worldKinds/placeholderKind.ts`, `placeholderFields.ts` and `placeholderPins.ts`. `cutList` in `usedBy.ts` cuts any list at 30.
- A nested global placeholder names its parent as its owner, such as "Placeholder of Look".
- The open-cases harness test now expects a focus for every open item, because no kind lacks one.
- The 50 ms rebuild test on Emberwatch read about 26 ms alone. The Placeholder pages are about 4 ms of that. Beside the full gate run it read over 50 ms more than once, so it can fail from load.

**Not verified**

- No live AI answered from the new page. The tests read the page text and the request body only.
- The source links were not clicked in a browser. View tests cover them.

**For you**

- In the World Editor, open a placeholder that a trait pins. Ask Formaquestion "Why is this always the same value?". Judge whether the answer names the pin.
