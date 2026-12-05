# 02: Strings, Corrections And Votes

Status: ready-for-agent
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: New tables through schema steps, and the contract that five later tickets build against. A wrong shape here shows only when those tickets start.

## What to build

The server knows the strings of the released catalogs and takes corrections and votes for them.

- **Snapshot upload** (staff only): replaces the stored strings with the body the spec fixes. A pending correction whose string is gone closes with the reason "text removed". A pending correction whose English differs from the new English stays, marked as written against older English.
- **Languages:** list the languages of the snapshot with their draft flag and reviewed share.
- **Strings of a language:** list with filters (state, has pending corrections) and search over English text, current text and key. One string's detail carries its pending corrections, most votes first, and the term list entries that its English contains.
- **Send a correction** (signed in): language, namespace, key, text (or plural forms), optional note. The server stores the English hash it was written against.
- **Validation is here and nowhere else:** the text keeps every placeholder of the English text, a plural string has every form the language needs, and the text differs from the current text. Each refusal is a coded error with its values.
- **Withdraw** a pending correction of your own.
- **Vote** for a pending correction and take the vote back. One vote per account per correction. No vote on your own correction.
- **My corrections:** every correction of the account with its status and, when declined, the reason.
- **Limits:** the account rate limiter and the blocked-address refusal, as Feedback filing uses.
- The server's developer docs gain the new routes.

Copy the route, controller and test shape of the Mention corrections and Feedback routes.

## Acceptance criteria

- [ ] A snapshot upload by a non-staff account is refused. By staff, the strings list equals the snapshot.
- [ ] A second snapshot without one string closes that string's pending corrections with the "text removed" reason.
- [ ] A second snapshot with changed English keeps the pending correction and marks it as written against older English.
- [ ] The list filters by state and by "has pending corrections", and the search finds a string by English text, by current text and by key.
- [ ] A send without a session is refused. A send with a session stores the correction as pending.
- [ ] A text without one of the English placeholders is refused with a code that names the missing placeholder.
- [ ] A plural correction without a form that the language needs is refused with a code that names the form.
- [ ] A text equal to the current text is refused.
- [ ] A second vote by one account on one correction does not count twice. Taking the vote back lowers the count. A vote on your own correction is refused.
- [ ] A person can withdraw their own pending correction and cannot withdraw another person's.
- [ ] Past the hourly limit, a send gets the limiter's refusal.
- [ ] For each permission test, reinstating the bug (the check removed) turns that test red.
- [ ] The ticket's `## Landed` section has a "Contract" part: every route, its body, its response and every error code with its `params` names.
