# 01: Gate Outcome Log

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the gate runner that every prepare, landing and self-run goes through. A mistake there can turn a green run red or break the lock, and this repo's gates do not run the hook tests.

## What to build

The gate runner keeps one line per run in a file that stays. Today the only record of a gate run is the session transcript and a log that the next run overwrites, so the red rate of main-checkout runs is not known.

- Each run appends one JSON line to a file beside the gate lock.
- The line holds: the start time, the kind of run (main checkout, ticket self-run, prepare), the branch or the scope size, the seconds the run waited for the lock, each gate's command name with its seconds and result, the total seconds, and the exit.
- The line holds no file content and no absolute path.
- A write that fails prints one line. It does not change the run's result or its exit.
- The file is not rotated.
- The workflow doc says where the file is and what a line holds.

**Where the code lives.** The gate runner, the prepare command, their tests, their mutation lists and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here, and the landing commit holds only this ticket file.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.

## Acceptance criteria

- [ ] A green run, a red run and a run that waited for the lock each append one line with every field above.
- [ ] A main-checkout run, a ticket self-run and a prepare each write their own kind.
- [ ] A run whose log cannot be written ends with the same exit and the same output as before, plus one line that names the failed write.
- [ ] No line holds an absolute path or file content. A test reads a written line and checks it.
- [ ] Two runs that end at the same moment both keep their line whole.
- [ ] The hook tests pass, and the run time is stated in the `## Landed` section.
- [ ] The mutation list for the gate runner has an entry for each new behavior, and each entry goes red.
- [ ] The workflow doc names the file and its fields.
- [ ] The `## Landed` section lists every changed file in the hooks folder, and shows one real line from a run on this machine.
