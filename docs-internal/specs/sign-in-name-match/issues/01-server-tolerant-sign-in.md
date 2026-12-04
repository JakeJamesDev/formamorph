# 01: Server Tolerant Sign-In

Status: ready-for-human
Base: 28d80f2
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

- [x] An account "Jake James" signs in as "Jake James", "jake james", "Jake James" with a space at either end, "Jake  James" with a double space, and "Jake_James". — `usernameKey.test.js`: signs in "Jake James" typed as each of six spellings.
- [x] A wrong password with each of those spellings returns 401 with the same body as an unknown name. — `usernameKey.test.js`: answers a wrong password for each spelling like an unknown name.
- [x] The existing test that refuses the underscore form at sign-in asserts the new rule. — `usernameKey.test.js`: the old test is now the spelling table.
- [x] With a flagged twin and an unflagged holder, each exact stored name reaches its own account, and an inexact spelling reaches the unflagged holder. — `usernameKey.test.js`: reaches each twin by its exact name.
- [x] In a twin group where every account is flagged, each exact stored name signs in and an inexact spelling returns 401. — `usernameKey.test.js`: refuses an inexact spelling when every twin is flagged.
- [x] A flagged account stored with a double space signs in by its exact stored name. — `usernameKey.test.js`: "Wren  Hal", and " Wren Hal " with edge spaces.
- [x] The reserved deleted-user name returns 401 in its stored form and in another capitalization. — `usernameKey.test.js`: refuses the reserved name, with a real hash in the row.
- [x] A username that is not a string returns 401. — `usernameKey.test.js`: object, array, number, boolean, null, missing.
- [x] Forgot password by a name in other capitals sends the reset mail to that account's verified address. — `passwordReset.test.js`: any spelling, twins, and an unclear name.
- [x] The delete, merge and supporter tools do not find an account by an inexact name. — `accountDeletion`, `mergeUsers` and `publishSupporter` test files, one test each.
- [x] Each test of an inexact spelling signing in fails with the exact match back. Each test for twins, odd spacing, the reserved name, a non-string name or a wrong password fails when the rule it guards is removed. (Q19) — Sixteen mutants, listed under Landed.

## Landed

Built beside the criteria:

- Reset budget key (Q13): every accepted spelling of a username shares one budget. `passwordReset.test.js` covers it, and an address keeps its own budget.

Mutants run, and the tests each one failed:

| Mutant | Tests that failed |
|---|---|
| Sign-in and reset use the exact lookup | Five inexact spellings, twins, lone flagged account, object, array, boolean; on reset: any spelling, twins |
| No exact-name priority | Twins, all-flagged group, both odd-spaced names; on reset: twins |
| No unflagged pick | Twins; on reset: twins |
| An unclear group picks its first row | All-flagged group; on reset: unclear name |
| A lone flagged account is never picked | Lone flagged account |
| No exact match in the query | Both odd-spaced names, index plan |
| No collapse before the fold | Both edge-space spellings, double space, twins; on reset: any spelling |
| No string guard | Object, array, number, boolean, null, missing |
| No reserved-account check | Reserved name in every spelling, and the older `accountDeletion` test |
| No password comparison | All six wrong-password spellings, twins, and three older tests |
| Reset uses the exact lookup | Any spelling, twins |
| Budget key without the `_` fold | One username budget |
| Budget key without the collapse | One username budget |
| Budget key without the lowercase | One username budget, both address budget tests |
| The key term cannot use its index | Index plan |
| `findByUsername` folded | The delete, merge and supporter tests |

Unchanged baselines that no mutant above fails: the plain exact-name sign-in, which the old lookup also accepts, and an empty or spaces-only name, which names nobody under either lookup.

Limit (Q14): the reset route trims the name. A flagged account stored with a space at an end gets no reset mail by name, as before. If a tidy twin holds the trimmed name, the mail goes to that twin's own address. Recovery by email works.

**Not verified**

- None.

**For you**

- None.
