# 07: Browser Needs Version

Status: ready-for-human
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

- [x] Requests to the community server carry `X-Formamorph-Formats` — `clientIdentity.test.ts`; the live preview request carried it
- [x] A newer-format listing shows "Needs 3.x" with Download disabled; frames `.scratch/frames/browser-needs-light.png` and `.scratch/frames/browser-needs-dark.png` at the default width — frames `.scratch/newer-content-gate-07/frames/browser-needs-light.png` and `-dark.png`; they show "Needs a newer Formamorph"
- [x] Download's position and size match between a readable and a newer listing (measured) — DOM reads at 1440 wide: cards (world, entity) and details (world, entity) identical
- [x] A pending update above what the app reads shows as "Needs 3.x" — `listingNeed.test.tsx`: card, details, Supporter button; filters and sort read `offeredState` (Q63: the player's copy)
- [x] A format missing from the copy table shows "a newer Formamorph" — `listingNeed.test.tsx` and the frames
- [x] Changelog fragment written. It also covers ticket 06's server side: shipped apps get the Update Required dialog for content they cannot read — folded by prepare

For you: browse a newer-format listing and judge the wording.

## Landed

**Not verified**

- A real server round trip with the header. The live server rejects `X-Formamorph-Formats` in its CORS preflight, so the preview used a canned catalog (`fixture=newerFormat`).
- A "Needs 3.x" release number on screen. No release is known for a format above the app's own, so the line reads "Needs a newer Formamorph".

**For you**

- Browse a newer-format listing and judge the wording. `#dev?modal=community&tab=world&fixture=newerFormat`
- Approve the card look: the state is a small panel on the art, beside Download (portrait art: between the name and Download).
- Deploy FormamorphServer before you publish the app or the site. Until then the live server blocks every request that carries the new header.
