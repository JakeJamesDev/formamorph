# 02: Remove Links and Leftover References

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The text that stays is existing copy, filtered by a mark.
Spec: `docs-internal/specs/steam-build/spec.md` ("Setup, help and policy" and stories 49 and 52)

## What to build

Nothing in the Steam build mentions Patreon, GitHub, Formamorph accounts, 18+ content or Avatars.

- Help topics, What's New, credits and settings are filtered by a mark on the source. There is never a second copy of a text.
- Formaquestion answers from the filtered topics only, its search data included.
- Only addresses on a short allowed list open. A link in a world, a character card or AI text shows as plain text. Help pages carry no wiki address.
- The desktop shell enforces the same list, so a link that the app missed still can't open.
- The report action copies the error details and opens the game's Steam discussions. The game's Steam address comes from one setting.
- The build scan also forbids Patreon page addresses.

The 18+ rule for Formamorph AI is not a leftover. Ticket 21 adds its text.

## Acceptance criteria

- [ ] A test walks every help topic, What's New entry, credit and settings text of a Steam build and finds none of the forbidden subjects, in every interface language.
- [ ] Formaquestion finds no filtered topic.
- [ ] A link to an address that is not on the list shows as plain text in a world, a card and narration. The shell refuses to open it.
- [ ] The report action copies the details and opens the discussions address.
- [ ] The packaged app holds no Patreon page address, and the scan fails when one is put back.
