# 25: Upload to Steam and Check the Build

Status: ready-for-agent
Blocked by: 02 — Remove Links and Leftover References; 09 — Write the Content Survey and Review Notes; 10 — Keep Image Requests Safe; 12 — Hide Every Avatar Feature; 14 — Keep Steam Data in Its Own Folder; 17 — Update and Remove Workshop Worlds; 18 — Publish a World to the Workshop; 20 — Add the Content Rule on the Server; 24 — Build the Steam Levels Screen
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The remaining checks are on the Steam client, by the owner.
Spec: `docs-internal/specs/steam-build/spec.md` ("Order of work", step 6, and the person-only checks in "Testing Decisions")

## What to build

The finished build is on Steam, works on a clean PC and is ready for Valve's build review.

- One command prepares the upload. The owner runs it and signs in. No account name or key is in the repo.
- Write a short checklist for the Steam client on a clean PC: install, first start, the overlay, free turns, one real-money purchase and its cancellation, a Workshop upload and subscribe, and an uninstall that keeps the data.
- Check every survey sentence against the uploaded build. Fix a wrong sentence, or stop.
- The owner adds the terms of use to Steam's EULA section, and publishes at least one world, because Valve checks that the Workshop can be used.
- Check that the licensing items on the Steam release checklist are closed.
- Never change the app version. The owner does that.

Collect the checks that earlier tickets left to the owner, and put them in this checklist.

## Acceptance criteria

- [ ] The prepared upload holds the scanned app and nothing else.
- [ ] The checklist covers each person-only check in the spec and each open "For you" line of the earlier tickets.
- [ ] Each survey sentence has a check result against the uploaded build.
- [ ] An open licensing item is named to the owner.

For you: upload the build, run the checklist on a clean PC, make the purchase, then submit the build review.
