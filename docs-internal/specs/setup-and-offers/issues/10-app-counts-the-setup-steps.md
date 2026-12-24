# 10: App Counts the Setup Steps

Status: ready-for-human
Blocked by: 03, 06, 09
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read: the privacy policy must be true and plain. The sending rules copy the offer totals.

**What to build:** the app sends each setup step once per device, the Usage tab shows them, and the privacy policy names them (Q4; spec, Totals and Privacy policy). Ticket 09 has the names.

- [x] Each step in ticket 09's table is sent when the player reaches it, once per device, with no body, header or credential. A failed send is dropped. Evidence: `FirstRunStep.ai.test.tsx`, `FirstRunStep.test.tsx` and `MainMenu.semanticModelNotice.test.tsx` read the posted names. `funnel.test.ts` covers once per device, no body, header or credential, and the dropped send.
- [x] Desktop setup and one-step setup send under their own source. A desktop flow that starts at step 3 is still desktop setup. Evidence: "counts a flow that shows the world alone as desktop setup" and the `web_setup` tests.
- [x] Escape counts as browse. Going back and choosing again adds only a step that was not sent before. Evidence: "counts Escape on step 1 as browse" and "adds only new steps when the player goes back and chooses again". One handler answers Escape on every step, by reading.
- [x] A dev server, a debug build and a build with no community server send nothing. Evidence: `funnel.test.ts`, "sends nothing outside a production build" and "sends nothing in a build without hosted AI".
- [x] The offer's own steps are unchanged, and the low-VRAM card in setup still counts as an offer from setup. Evidence: "still counts the Formamorph AI card on step 1 as an offer from setup".
- [x] The Usage tab shows the setup steps in a group of their own, with an empty state. Evidence: two tests in `UsageTab.test.tsx`, and the preview with sample data at 1280 and 375 px.
- [x] The privacy policy's section on counting names the setup steps and the notice, and says what is not stored. It asks for no new accept. Evidence: the section, the retention line and the date match the server's approved text word for word. No accept prompt changed.
- [x] One changelog fragment. Evidence: `docs-internal/changelog.d/setup-and-offers-10.md`.

For you: read the changed section of the privacy policy before the release.

## Landed

Two reviewer agents reviewed the build (standards, spec). Their findings are folded in. The spec review found nothing that blocks.

- The player's last answer counts, not each click (D52 to D55).
- The Semantic Model line can start off. A player who turns it on and off again there counts as turned off.
- The setup table has an Of Shown column, as Offer Steps has.

**Not verified**

- No count was sent to a real server. The tests use a stand-in for `fetch`, because the server is not deployed.
- The Usage tab was not opened in the Admin Panel, which needs a staff account. The preview used the Design System page, which draws the same panel.
- The privacy page was not looked at in a browser. Its words were compared with the server's file.

**For you**

- For you: read the changed section of the privacy policy before the release.

> ## Counting setup steps and offers
>
> The app adds one to a **daily total** for some of the steps you reach. Each step counts once per device. The total is a number per step per day. These steps count:
>
> - **First-time setup:** setup opened, you chose to download an AI model, to decide later, to play on the Demo AI or to wait for your model, and you started Emberwatch or went to browse worlds.
> - **The Semantic Model, in setup and in the notice on the main menu:** the notice was shown, you kept the model or turned it off, or its download failed.
> - **The Formamorph AI offer:** the offer was shown, you opened the levels, you chose Patreon, or you finished the checklist.
>
> **We store no address, no Install id, and no account with it.** We also don't store which model you chose or which world you play. Nothing in a total says who you are. We use the totals to learn where new players stop and whether the offer works.

The new line under "How long we keep things":

> - **Totals of setup steps and offers:** kept, with no end date.

- For you: deploy the server before this app release. An older server refuses the new step names, and the app sends each one only once.
- For you: the public page is behind the server's policy in two other places. It lacks "It also records contest results, username changes, and account deletions." under moderation records, and its paragraph about keeping a username has older words. Its new date makes it look current.
- For you: the Setup Steps table. Frame: `.scratch/setup-and-offers-10/frames/usage-setup-steps-1280.jpg`.
