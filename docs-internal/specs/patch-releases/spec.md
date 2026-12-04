# Spec: Patch Releases

Status: ready-for-human

## Problem Statement

Every Formamorph release takes the same path, whatever its size. A release that only fixes bugs must still ship a written Release Summary, open What's New on every player's next start, and go through the Discord post, the feature screenshots and four social drafts. The release workflow refuses to build without the summary file.

For a bug-fix release this is the wrong weight. The developer writes and approves text that says little. The player gets a dialog that announces nothing new. The cost makes a quick fix release slower to ship than it should be.

## Solution

A release whose last version number is above 0 is a **Patch Release** (3.10.1). A release whose last number is 0 is a **Feature Release** (3.10.0). The version number alone decides.

A Patch Release is quiet:

- It ships no Release Summary, and the release workflow rejects one.
- What's New stays closed after the update. It opens by itself only for a player who never saw the Feature Release the patch belongs to.
- Opened by hand, What's New shows that Feature Release's summary. Recent Changes lists the patch's fixes, as it does today.
- The GitHub release body is the patch's changelog leads.
- The release skill writes a short Discord note and updates the F95Zone thread. It skips the summary, the screenshots, the social drafts and the engine pin check.

Feature Releases keep today's path with no change.

## Rulings

Settled in the grill on 2026-12-04.

- **Q1 Dialog**: a Patch Release does not open What's New by itself. It records itself as seen. This replaces Q11 of the What's New spec for patches.
- **Q2 Discord**: a Patch Release gets a short Discord note, not the full post.
- **Q3 F95Zone**: a Patch Release updates the thread in full: download links, title version, info lines and the changelog spoiler.
- **Q4 Definition**: the version number decides. A version whose last number is above 0 is a Patch Release. A release that needs the full treatment gets a minor bump.
- **Q5 Manual open**: on a Patch Release, the What's New tab shows the summary of its Feature Release (X.Y.0). The header shows the installed version.
- **Q6 Skipped Feature Release**: What's New opens once on a Patch Release when the player never saw that patch's Feature Release.
- **Q7 GitHub body**: the body of a Patch Release is its changelog leads plus the Full changelog link. The update banner shows no preview link for a pending Patch Release.
- **Q8 Timing**: the patch path lands first. 3.10.1 is the first release through it.
- **Q9 Summary file**: a Patch Release tag that has a summary file fails the release workflow.
- **Q10 Pre-releases**: a pre-release of a Patch Release (3.10.1-beta.1) follows the patch rule. Q16 of the What's New spec still applies to pre-releases of a Feature Release.
- **Q11 Engine pin**: the release skill skips the llama.cpp pin check on a Patch Release. Every other check, every gate and the smoke run stay.
- **Q12 Note wording**: the agent drafts the Discord note in the audience voice, naming the main fixes. The developer approves it.

## User Stories

1. As a player who updates from a Feature Release to its patch, I want no dialog on start, so that a bug-fix update does not interrupt me.
2. As a player who updates across a Feature Release straight to its patch, I want What's New to open once, so that I still learn what the Feature Release brought.
3. As a player in that case, I want the dialog to show the Feature Release's summary, so that the tiles describe real features.
4. As a player on a Patch Release, I want the footer version text to open What's New, so that I can read the summary again.
5. As a player on a Patch Release, I want the dialog header to show the version I run, so that I know the patch is installed.
6. As a player on a Patch Release, I want Recent Changes to list the patch's fixes, so that I can see what the patch changed.
7. As a player who opened What's New once on a Patch Release, I want it to stay closed on later starts, so that it never nags.
8. As a player who moves from one patch to the next (3.10.1 to 3.10.2), I want no dialog, so that each fix release stays quiet.
9. As a player who updates from a patch to the next Feature Release, I want What's New to open as it does today, so that I see the new summary.
10. As a new player whose first build is a Patch Release, I want only the First-Time Flow, so that no changelog greets me.
11. As an existing player with no seen record who starts a Patch Release, I want What's New to open once, so that the rule for missing records stays the same.
12. As a player who is offline on a Patch Release, I want the bundled Feature Release summary, so that the dialog still has content.
13. As a player who is online on a Patch Release, I want the Feature Release's GitHub text, so that corrections still reach me.
14. As a desktop player with a Patch Release pending, I want the update banner and Download to work, so that I can install the fix.
15. As a desktop player with a Patch Release pending, I want no broken preview link, so that the banner never offers a summary that does not exist.
16. As a pre-release player on a patch pre-release, I want the same quiet behavior, so that a test build of a fix does not open a dialog.
17. As a pre-release player on a Feature Release pre-release, I want its summary to open as today, so that I know what to test.
18. As a player who goes back to an older Patch Release, I want no dialog, so that a downgrade does not announce old news.
19. As a web or Android player, I want the same patch rule, so that every build behaves the same.
20. As the developer, I want a Patch Release to need no summary file, so that a fix ships without a writing step.
21. As the developer, I want the workflow to fail when a Patch Release has a summary file, so that one rule holds with no exceptions.
22. As the developer, I want the workflow to still fail a Feature Release with a missing or malformed summary, so that nothing changes there.
23. As the developer, I want the GitHub body of a Patch Release built from the changelog, so that the release page has notes I did not write twice.
24. As the developer, I want the workflow to fail a Patch Release whose version has no released changelog section, so that the body is never empty by mistake.
25. As the developer, I want a Patch Release with only maintenance entries to get the extractor's maintenance line as its body, so that the release still publishes.
26. As the developer, I want the release skill to recommend a patch bump for a fix-only batch, so that the version matches the path.
27. As the developer, I want the release skill to name any player-facing Added entry in a patch batch and ask, so that a feature does not ship silently.
28. As the developer, I want the release skill to skip the summary, the screenshots and the social drafts on a Patch Release, so that the ritual matches the release.
29. As the developer, I want a short Discord note drafted for my approval, so that players who reported bugs learn about the fix.
30. As the developer, I want the F95Zone thread updated on a Patch Release, so that its download links never point at an older build.
31. As the developer, I want the blog download links printed for a Patch Release, so that I can paste them as usual.
32. As the developer, I want the engine pin left alone on a Patch Release, so that a fix release carries no engine risk.
33. As the developer, I want fingerprints, help vectors, the ORT check, format releases, the gates and the smoke run to stay, so that a Patch Release is as safe as any other.
34. As the developer, I want the What's New dev route to cover a Patch Release state, so that the behavior is checkable offline.

## Implementation Decisions

- **One version rule.** A single pure function answers two questions for a version string: is it a Patch Release, and which version's summary does it use. A Feature Release, with or without a pre-release suffix, uses its own version. A Patch Release, with or without a suffix, uses X.Y.0. The app, the build and the release validator all load this one rule, so they cannot disagree. It follows the Release Summary parser's precedent: no imports, no DOM.
- **Open-once rule.** The per-device record and its meaning stay: the last version for which What's New was handled. On a Feature Release the rule is unchanged. On a Patch Release, What's New is due only when the record is missing on a non-fresh install, or when the record is below the patch's Feature Release. A pre-release of that Feature Release counts as below it. When a Patch Release is not due and the record is below it, the app moves the record up to the installed version without opening. A record above the installed version is never due on a Patch Release and stays as it is.
- **Version comparison.** The rule compares versions by semver order, pre-release suffix included. The app has no need for a dependency; the comparison covers the forms the project releases.
- **Summary source on a Patch Release.** The source chain stays in the same order: live GitHub body, cached body, bundled file. On a Patch Release each source is the Feature Release's: the GitHub release tagged for X.Y.0, its cached body, and the bundled X.Y.0 file. A source counts only when its title names X.Y.0. The load-time fetch asks for the same tag.
- **Bundled summary.** The build bundles the summary file of the version the rule names. A Patch Release build therefore bundles X.Y.0's file. When that file does not exist, the bundled source is empty and the existing no-summary behavior applies.
- **Dialog header.** The header keeps showing the installed version. The What's New tab shows the Feature Release's tiles with no extra label.
- **Update preview.** No change in code. A Patch Release body is not a Release Summary, so the existing rule hides the preview link. The banner shows the available version and Download.
- **Recent Changes.** No change. The window already includes the installed Patch Release's section.
- **Release validator.** For a Patch Release tag, the validator fails when a summary file for that version exists. It also fails when the changelog has no released section for that version. In body mode it prints the section's bold leads, by the existing release-note extraction, then the thematic break and the Full changelog link that a summary body ends with. A section with no player entries prints the extractor's maintenance line. A pre-release of a Patch Release has no released section, because the changelog never gets one for a pre-release. Its body comes from the In Progress section. For a Feature Release tag the validator is unchanged.
- **Release workflow.** Both validator calls stay where they are and pass the tag's version. The validator decides the path, so the workflow carries no version logic of its own. Itch uploads, pre-release flags and artifacts are unchanged.
- **Release skill.** The skill gains a patch path, chosen by the version picked in its first step:
  - Version step: a fix-only batch gets a patch recommendation. If a patch batch holds a player-facing Added entry, the skill names it and asks whether to take a minor bump.
  - Skipped: the Release Summary step, the llama.cpp pin step, the feature screenshots and the social drafts.
  - Changed: the Discord step writes a note of one or two lines in the audience voice that names the main fixes and ends with the usual links. The developer approves it before it goes to the scratch file.
  - Kept: the backlog check, the changelog audit and close, fingerprints, help vectors, the ORT check, content format releases, the gates, the smoke run, the blog download links, the F95Zone thread and the git hand-off.
  - The skill files are not tracked, so this edit is an out-of-repo step of the same unit of work.
- **Dev route.** The What's New dev states gain one for a Patch Release: installed version on a patch, tiles from the Feature Release summary.
- **Glossary.** Add **Patch Release** and **Feature Release**.
- **What's New spec.** Its Q11 and Q16 lines carry a pointer to this spec.
- **No export shape change.** Worlds and saves are untouched. The per-device record keeps its key and its value form.

## Testing Decisions

- A good test drives the seam and asserts what a player or the release workflow observes: whether the dialog opens, which summary shows, what the validator prints and how it exits. No test reads a private helper or the DOM structure of a tile.
- **Seam 1: What's New host.** Render it in jsdom with a fake release fetch and a set seen record, as the existing main-menu What's New test does. Cover:
  - Record on the Feature Release, installed patch: stays closed and the record moves to the patch.
  - Record below the Feature Release: opens once, then stays closed.
  - Record on a pre-release of the Feature Release: opens once.
  - Record on an earlier patch of the same series: stays closed.
  - Record above the installed patch: stays closed.
  - No record, intro already seen: opens once. Fresh install: stays closed.
  - Manual open on a patch: the Feature Release's tiles show and the header reads the installed version.
  - Source order on a patch: the Feature Release's GitHub body wins, then the cache, then the bundled file. A body titled for the patch version is not accepted.
  - A pending Patch Release shows no preview link.
  - A Feature Release still opens as before, including after a patch.
- **Seam 2: release validator.** Run the script on fixtures and read the exit code and the output, as its existing test does. Cover: a patch tag with a summary file fails; a patch tag without one passes; body mode prints the leads and the Full changelog link; a patch tag with no changelog section fails; a maintenance-only section prints the maintenance line; a patch pre-release tag follows the patch path; a Feature Release tag behaves as before, with and without a file.
- **Seam 3: version rule.** Table tests: stable and pre-release forms of a Feature Release and a Patch Release, the summary version each one uses, and the order between them.
- Prove each guard bites by reinstating the bug once: let a patch open the dialog, let the validator accept a patch summary file.
- Prior art: the main-menu What's New test, the release validator test, the Release Summary parser test.
- No probe runs, because no AI prompt changes.

## Out of Scope

- Any change to a Feature Release's path.
- A written summary or a dialog of its own for a Patch Release.
- A per-release override of the version rule (Q4).
- A label in the dialog that says the summary is from the Feature Release.
- Backfilling or changing released summaries.
- The Itch devlog, Patreon, X and Reddit for a Patch Release. The workflow's Itch build upload stays.
- Automating the Discord note or the F95Zone update.

## Further Notes

- **Export shape:** no world or save `.json` change.
- **Changelog:** the landing adds a ⚙️ entry for the release workflow change and one 👤 entry for the quiet fix update.
- **Copy:** the work adds no new label. If one becomes necessary, read `docs/Writing-Guide.md` first.
- **First use:** 3.10.1 is cut through this path right after the landing (Q8). 3.10.0's summary exists, so the manual-open case has content from the first patch.
- **Manual open after a downgrade:** a manual open still writes the installed version, as on a Feature Release. A player who goes back to an older patch and opens the dialog by hand sees it once more after they return to the newer release.
- **Older builds:** a build from before this change that updates to a patch has no patch rule. This cannot happen, because the rule ships inside the patch build that runs it.

## Landed

**Verified**

- Open-once rule on a patch: `whatsNewDue` table and three launch tests in `MainMenu.whatsNew.test.tsx`. The tests were red before the rule.
- Summary source on a patch (GitHub, cache, bundle, patch-titled body refused): `WhatsNewHost.patch.test.tsx`. Red before the change.
- Validator patch path: `validateReleaseSummary.test.mjs`. The summary-file guard was removed once and the test went red.
- Version rule: `releaseKind.test.ts`.
- Dev state: `#dev?modal=whatsNew&tab=patch` shows the header `v3.7.1` with the 3.7.0 tiles (DOM read).
- Pending patch shows no preview link: the existing "offers no preview link when the newest body does not parse" test covers it.

**Not verified**

- The build bundling X.Y.0's summary into a patch build. The change is one line in the Vite config and has no test, because the version is user-managed and no patch version exists yet. The 3.10.1 build is the first check.
- The release workflow on a real patch tag. 3.10.1 is the first run.
- The release skill's patch path. The skill is untracked and is edited after this landing.

**For you**

- A pre-release of a patch (3.10.1-beta.1) takes its GitHub body from the In Progress section. The grill did not cover this. Say so if you want another source.
- The player entry sits under Fixed in the changelog. Move it if you read the change as an addition.
- Open `#dev?modal=whatsNew&tab=patch` to see the dialog on a patch.
