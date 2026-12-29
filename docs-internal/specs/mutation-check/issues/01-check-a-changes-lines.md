# 01: Check a Change's Lines

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the spec settles the design, and a fixture with a known weak and a known strong test proves the result. It adds a new command and changes no gate or test selection.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q3, Q8 to Q11, "What gets broken", "Which tests run", "Stop Gate for the First Ticket")

## What to build

One Formamorph command that takes a base and a list of changed lines, breaks each line once, runs the tests and prints what the tests missed. It then goes to server-pc by hand, to prove the server choice before anything is built on it.

- Input and output follow the spec's contract: one JSON input, then one marked JSON line per checked fault and per skipped line, printed at once.
- The command owns everything about Stryker: the fault types, the added removed-call faults, the checker plugin that keeps one fault per line, the ignore plugin, the test choice, high-risk modules first, the 30-second allowance and the sandboxes.
- A retry input runs only the given findings, with the given test files added.
- It reuses the kept-protection script's `isScanner` rule and the test ledger's area match. Neither list gets a copy.
- Every Stryker package that the command imports is a declared dev dependency at the version of Stryker itself.

**Order:** do the server measurement as soon as the command checks one commit correctly. If the stop gate fails, stop and send the numbers to the spec session.

**Server measurement:** use a separate folder on server-pc, by hand, with no change to the gate lane or its script. Before the first timed run, tell the user the expected time and wait for a go. Do not time while another session's gate run holds the claim. The commits are the eight in the spec's trial table. The trial scripts are in the author's temp folder and can be gone; the spec has every setting that matters.

## Acceptance criteria

- [ ] On the fixture module, the weak line prints as missed and the strong line as caught.
- [ ] Each checked line runs exactly one fault. The same line gets the same fault on a second run.
- [ ] A removed plain call, `await` call, `void` call and optional call are each a fault. A Stryker version whose fault list moved stops the command with an error that says so.
- [ ] A line in `src/views`, a class name, a log call and a line whose faults all run at load are each skipped with the right cause. Lines with no possible fault are one count per file.
- [ ] A module with no test named after it gets the tests that import it. Lines that no chosen test reaches are marked, so that the report can group them per file.
- [ ] With no test to run, Stryker does not start.
- [ ] A test that fails before any fault is tried ends the run with that test's name.
- [ ] A timeout and a tool error each have their own status.
- [ ] A stopped run has already printed its finished results. The next run clears the sandbox it left.
- [ ] In a ticket worktree on Windows, no sandbox and no link to `node_modules` is made inside the worktree.
- [ ] A retry input runs only its findings, and a fixed test turns the finding into a caught fault.
- [ ] The Landed section answers the four points of the stop gate, with a table of times per commit and worker count, and says pass or fail for each.
- [ ] The measured worker count, or the failure, is sent to the spec session.

For you: if no worker count passes, choose between the gate queue and the main PC. Ticket 02 waits for that.
