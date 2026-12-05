# 10: Export Accepted Corrections

Status: ready-for-agent
Blocked by: 01, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It writes the catalog files that ship and it reads the per-key test selection. A wrong write passes the gates when no test asserts on that sentence.

## What to build

Before a release, one script writes the accepted corrections into the catalogs and shows the developer what changed (Q5, Q15).

- **Export function** (in the tooling module of ticket 01): take accepted corrections, write each into its catalog, mark it `reviewed` against the current English hash, and return a change report.
- **An accepted English correction** changes the English catalog. The other languages' strings for that key then read `needs-review` by hash, with no extra step.
- **The change report:** one entry per change with language, namespace, key, old text, new text and an empty back-translation field. Ticket 11 fills that field. The report is a file in the scratchpad or `.scratch/`, never a tracked file.
- **Leave a change out:** the wrapper takes the ids to skip, and the report lists them as skipped.
- **Affected tests:** for each changed English sentence, name the tests that the key maps to, through the existing per-key test selection.
- **A correction that no longer fits** (its key is gone, or its text now fails the placeholder check against the current English) is not written. The report names it with the reason.
- **Two wrappers that talk to the server,** with a staff sign-in: one reads the accepted-not-shipped list, one uploads the snapshot. They read the server address and the sign-in from the environment. A test never uses a production key or `api.formamorph.ai`.
- **The guide:** the translation guide for developers gains the release steps in order: draft, export, read the report, update the named tests, commit, build, upload the snapshot.

## Acceptance criteria

- [ ] An export of one accepted correction for the test language changes that key's text, marks it `reviewed`, and touches no other key.
- [ ] An export of a plural correction writes every form.
- [ ] An export of an accepted English correction changes the English catalog, and the status of the same key in the test language reads `needs-review` afterward.
- [ ] The report has one entry per change with old and new text, and one per skipped id.
- [ ] A correction for a removed key, and one that drops a placeholder of the current English, are not written and are in the report with the reason.
- [ ] For a changed English sentence, the report names the same test files that the per-key test selection gives for that key.
- [ ] Running the export twice with the same input changes nothing the second time.
- [ ] The wrappers, run against the server's local test instance with a canned accepted list, write the same files as the function test. No production address is in any test or fixture.
- [ ] Reinstating a bug (the placeholder check skipped at export) turns its test red.
