# 01: Server Tolerant Sign-In

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default rule. Clear-scope fix with a reproduction, and the route tests check the whole result. No migration or concurrency in this ticket.
Spec: ../spec.md (Q1, Q2, Q3, Q4, Q6, Q9); server spec: Sign-in lookup, The pick, `login`, `requestPasswordReset`

Repo: FormamorphServer

## What to build

A player signs in with the name in any capitals, with a space at either end, with a double space, or in its underscore form. The exact stored name signs in as it does today. The password comparison stays exact, and every refusal keeps the one "Invalid credentials" answer.

Sign-in gets its own lookup: every account whose stored name equals the typed text, or whose folded key equals the fold of the tidied typed text, in one query. The caller picks by Q3: the exact stored name, else the only unflagged account, else the only account, else none. The reserved-account check and the password comparison run on the picked account.

Forgot password by name uses the same lookup and pick. Its answer stays the same for a found and an unfound name.

The exact lookup that the delete, merge and supporter tools use does not change.

This ticket deploys on its own. Released clients send the typed name unchanged, so they gain the tolerant match at the deploy.

## Acceptance criteria

- [ ] An account "Jake James" signs in as "Jake James", "jake james", "Jake James" with a space at either end, "Jake  James" with a double space, and "Jake_James".
- [ ] A wrong password with each of those spellings returns 401 with the same body as an unknown name.
- [ ] The existing test that refuses the underscore form at sign-in asserts the new rule.
- [ ] With a flagged twin and an unflagged holder, each exact stored name reaches its own account, and an inexact spelling reaches the unflagged holder.
- [ ] In a twin group where every account is flagged, each exact stored name signs in and an inexact spelling returns 401.
- [ ] A flagged account stored with a double space signs in by its exact stored name.
- [ ] The reserved deleted-user name returns 401 in its stored form and in another capitalization.
- [ ] A username that is not a string returns 401.
- [ ] Forgot password by a name in other capitals sends the reset mail to that account's verified address.
- [ ] The delete, merge and supporter tools do not find an account by an inexact name.
- [ ] Each new sign-in test fails when the lookup goes back to the exact match.
