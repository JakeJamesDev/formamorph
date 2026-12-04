# 10: Landing Pages Per Language

Status: ready-for-agent
Blocked by: 04, 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Clear scope on ticket 08's generator, checked by tests on generated output. The header's language rule crosses the site bundle, so it is not a low ticket.

## What to build

Each shipped language gets its own landing page at its own address (Q9, Q23).

- The generator writes one page per shipped language. English is at the root. Another language is under a path prefix named by its tag.
- When more than one language exists, each page links to every version, and names the English page as the default.
- With English only, the output holds no such links and no prefixed page.
- On a landing page the header follows the page's language, not the device's pick.
- The root never redirects by browser language.
- The account pages keep one address.

## Acceptance criteria

- [ ] With English only, the generated output is the same as after ticket 09.
- [ ] With the test-only language added in a test, the output holds a prefixed page in that language.
- [ ] In that test, each page links to both versions and names the English page as the default.
- [ ] The header on the prefixed page shows the page's language while the saved choice names another language, shown by a test.
- [ ] The header on an account page follows the saved choice, as after ticket 04.
- [ ] No redirect rule or function reads the browser's language. Name what you read to confirm it.
- [ ] The developer guide says how a new language gets its landing page.
