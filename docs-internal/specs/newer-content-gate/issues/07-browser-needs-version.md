# 07: Browser Needs Version

Status: ready-for-agent
Blocked by: 02, 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: a header, a cached field and UI states that reuse ticket 02's locked/needs-version UI.

## What to build

The client tells the server what it reads, and the community browser shows what it cannot.

- Every request to the community server sends `X-Formamorph-Formats` from the gate module's map.
- Listing `format` flows through the catalog cache and listing details.
- A listing above what the app reads shows "Needs 3.x" with Update, and Download is disabled. The Download control keeps its size and place (no layout shift between listings).
- A pending update the app cannot read shows as "Needs 3.x", not as a failed update.
- The copy table maps formats to their first release, for the "Needs 3.x" text only; without an entry the text says a newer Formamorph is needed.

Spec: Q2, Q4, Q14, Q37; stories 3, 7, 12.

## Acceptance criteria

- [ ] Requests to the community server carry `X-Formamorph-Formats`
- [ ] A newer-format listing shows "Needs 3.x" with Download disabled; frames `.scratch/frames/browser-needs-light.png` and `.scratch/frames/browser-needs-dark.png` at the default width
- [ ] Download's position and size match between a readable and a newer listing (measured)
- [ ] A pending update above what the app reads shows as "Needs 3.x"
- [ ] A format missing from the copy table shows "a newer Formamorph"
- [ ] Changelog fragment written. It also covers ticket 06's server side: shipped apps get the Update Required dialog for content they cannot read

For you: browse a newer-format listing and judge the wording.
