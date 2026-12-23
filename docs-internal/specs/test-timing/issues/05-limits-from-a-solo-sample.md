# 05: Limits From a Solo Sample

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a measurement with a stated method, and one more entry of the kind ticket 03 made.
Spec: `docs-internal/specs/test-timing/spec.md` (Kinds and starting limits; Build order, step 2; Q16, Q19, Q22)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The limits rest on files that ran alone, not on suite times. FormamorphServer joins, with its own kinds and limits.

The sample takes at least 10 files of each kind in formamorph, or all of them where fewer are left. It takes none from the trial's files or from its check group. Before the run, the session gives a time and waits for the user's go-ahead.

## Acceptance criteria

- [ ] The command works on a FormamorphServer test file, and no file in that repo changes.
- [ ] A table in `## Landed` shows, for each kind and repo: the files sampled, the solo times beside the suite times, the limit before and after, and how many sampled files are over.
- [ ] The startup limit is set from the sample, for each kind.
- [ ] The CPU use that means "not settled" is set from at least 5 files that ran on both a quiet and a busy machine. The busy runs come from real work on the machine, not from a stress tool.
- [ ] The final limits are replayed over formamorph's history, scaled to solo times, and the number of tests and files over is reported.
- [ ] The user has approved the final limits, and the spec's table holds them.
