# 05: Account Language Field

Status: ready-for-agent
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Adds a stored account field through a schema step, and its shape is the contract for tickets 06 and 07.

## What to build

The server stores one language tag per account, as Translation Setup defined it.

- A route the signed-in client calls to report its UI Language. The last report wins.
- With no stored value, a request's language serves that one request and is not stored.
- Staff can read an account's language. Other people never see it.
- The field deletes with the account.
- A glossary name that differs from the Daily Send's anonymous device-language value.
- Check whether the privacy policy's conditional wording about the account language must become present tense. If so, change it so it goes out with the next policy publish.
- The server's developer docs gain the route.

## Acceptance criteria

- [ ] Request tests: a report stores the tag; a second report replaces it; a malformed tag is refused with a coded error.
- [ ] Staff can read the value; another account cannot.
- [ ] Deleting the account deletes the value.
- [ ] Each test fails when its behavior is reverted.
