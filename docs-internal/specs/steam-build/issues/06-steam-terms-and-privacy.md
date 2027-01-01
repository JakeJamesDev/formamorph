# 06: Write the Steam Terms and Privacy Policy

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: players read both pages, and the owner approves the words.
Spec: `docs-internal/specs/steam-build/spec.md` ("Setup, help and policy" and the 18+ check; Q27 and Q33)

## What to build

The Steam build has terms of use and its own privacy policy, on public pages.

- **Terms:** Formamorph AI is for players aged 18 or older, as the AI provider's terms require. They say what a player may not ask the AI to write.
- **Privacy policy:** the Steam account ID, AI requests, usage records, payment records, and the IP address sent to Steam for a browser payment. An AI company receives the requests. Model and engine downloads contact other hosts. It says how to have Steam account data deleted, and that Steam's own age limit applies to the game.
- Neither page mentions Patreon or a Formamorph account, and neither links to a page that does. The terms name sexual content once, as a ban. The privacy policy doesn't mention it. The site's normal header and footer may need a plain form for these two pages.
- Use the same policy versions and "ask again after a change" rule that our existing policies use.
- Name no AI provider. Use a facts list in the owner's words, and the Writing Guide.

Check each statement about data against the server code or the spec. This is not legal advice, and the landing message says so.

## Acceptance criteria

- [x] Both pages open on the site, and no link on them leads to Patreon, a community page or another store. Evidence: `scripts/steamPolicies.test.mjs` checks every link and resource; both pages returned 200 from the local site server.
- [x] Each data item in the spec's list is on the privacy page. Evidence: read against the ticket list and the spec by the review.
- [x] Both pages state the 18+ rule and its reason. Evidence: "You Must Be 18 or Older" on the terms, "Formamorph AI Is for Players Aged 18 or Older" on the privacy policy.
- [x] Each page has a version that the server can store. Evidence: an integer in `<meta name="policy-version">`; the test compares it with the shown version.

For you: approve the words of both pages before they go live.

## Landed

**Not verified**:
- The pages on formamorph.ai itself. `scripts/checkLiveSite.sh` checks both after the next site deploy.
- The statements about Steam sign-in, accepted terms, free turns and payments. No server code exists for them yet; they follow the spec and tickets 07, 19 and 22.
- The legal period for payment records. This is not legal advice.

**For you**:
- The owner approved the words of both pages, the corrections from the review and the payment-record text.
- Ticket 07: the privacy policy promises that a deletion removes the usage records and the refusal totals. `forgetUser` in the server only unlinks them today.
- Ticket 07: a borrower's record holds the owner's Steam ID. Nothing says what happens to it when the owner asks for a deletion.
- Ticket 22: what is stored about a payment must match the privacy policy. Steam's reports may also name a country or US state, which the policy doesn't list.
- `hosting/privacy/index.html` says that Cloudflare handles every request to our server. A live check showed that `api.formamorph.ai` isn't behind Cloudflare.
