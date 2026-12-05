# 03: Agreement Acceptance

Status: ready-for-agent
Blocked by: 02
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: It copies the policy store and its acceptance version, which exist in this repo. The route tests check the whole result.

## What to build

A person accepts the contributor agreement on their Formamorph account before their first correction (Q8).

- The server holds the agreement text and a version, in the way it holds policies.
- A route gives the text, the version, and the account's acceptance (version and date) when one exists.
- A route stores an acceptance for the current version.
- A send (ticket 02) without an acceptance of the current version gets a coded refusal that the client can turn into the agreement step.
- A new version makes every earlier acceptance out of date.
- The text is the proposal of the app repo's `CLA.md` as it stands. This ticket does not edit the agreement's legal wording and publishes nothing.

## Acceptance criteria

- [ ] The agreement route gives the text and version to a signed-out caller, and adds the acceptance for a signed-in caller who has one.
- [ ] An acceptance of an old version number is refused.
- [ ] A send before an acceptance is refused with the agreement code. The same send after an acceptance passes.
- [ ] After the stored version rises, the same account's send is refused again until it accepts the new version.
- [ ] Votes and reads need no acceptance.
- [ ] Reinstating the bug (the gate removed from the send) turns the gate test red.
- [ ] The ticket's `## Landed` section has a "Contract" part: the routes, the bodies and the refusal code.
