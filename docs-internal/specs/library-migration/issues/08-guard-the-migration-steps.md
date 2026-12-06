# 08: Guard The Migration Steps

Status: ready-for-agent
Blocked by: 04, 05, 06, 07
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet at medium: it copies an in-repo example, the lint rule that holds the routine decision, and the gates check the whole result (the type check and the lint run fail on a miss).

## What to build

A caller cannot build its own migration chain again (Q9).

- Steps inside the migration module lose their export where no other module needs them. The compiler then refuses an outside caller.
- Steps that live in their own files get a lint rule that restricts their import. The rule has a named allowlist: the migration module, each step's own file and tests, and location galleries for the image step.
- The dictionary steps are covered as well as the entity steps.

## Acceptance criteria

- [ ] No production file outside the allowlist imports a single entity or dictionary step.
- [ ] Each step in the migration module that only the module uses is not exported.
- [ ] A planted import of a restricted step in a production file fails the lint run; the output is quoted in the Landed section, and the planted import is removed.
- [ ] The location gallery import of the image step passes the lint run.
- [ ] The rule's message names the entry to call.
- [ ] The stored read's doc comment no longer restates the chain.
- [ ] No behavior changed. World and save `.json` shape unchanged.
- [ ] No changelog fragment.
