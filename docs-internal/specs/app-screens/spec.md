# Spec: App Screens

Status: done
Status note: 2026-12-01 · tickets 01–12 · last landing 77fc0ff5c · Review: spec text corrected; gaps 11 and 12 fixed in tickets; 6 gaps deferred to the backlog. · Gates green on 2026-12-01.
Spec session: app-screens — spec

Follows the World Editor keystroke investigation (commit ce221afd7). That commit stopped the main menu from re-rendering on every world edit. This effort removes the cause: full-screen surfaces that live inside the main menu, which stays mounted and running beneath them.

## Problem Statement

The World Editor, Community Creations and Character Customization fill the whole window, yet each is a child of the main menu. While a player edits a world or browses the community, the main menu underneath keeps running: it polls, listens, re-renders on its own state, and holds the dialogs that open over those surfaces. On a large world, every keystroke in the editor redrew the hidden library, Settings and the Community browser. The menu also owns work that belongs to the whole app (sign-in listeners, unread counts, the update checker, default-world seeding, the toast container, the startup sequence), so that work exists only while the menu is mounted. The game mounts its own second copies of Settings, the AI setup gate, the Feedback form and the setup guides, which drift apart from the menu's copies. A player in a game who asks for Profile or the Feedback hub is told to leave the game first, only because the game does not mount them.

## Solution

The World Editor, Community Creations and Character Customization become screens of their own, beside the main menu and the game. While one is open, the main menu stays alive but inactive: it keeps its state (the library's scroll, its tabs), runs no effects, and never renders during the player's input. Closing the screen shows the menu as the player left it, with the selected world's card brought up to date.

Dialogs that can open over any screen move to one dialog host above every screen: Settings, the AI setup gate, the Feedback form and hub, Profile, the setup guides, What's New, the startup notices, error details and the toasts. The menu and the game both use it, so each dialog exists once.

Work that belongs to the whole app moves out of the main menu into App-level owners, so it runs the same whatever screen is showing.

The screens keep today's zoom open and close. What changes for players:
- Profile, the Feedback hub and Sign In open over a running game, the World Editor and Community Creations, without leaving them.
- Backup and Restore show in Settings wherever Settings opens. Start Authoring Tour from Settings asks about unsaved edits first.
- Every way into Community Creations passes the age gate, including the associated-world jump from an imported component, which skips it today.
- Default worlds are seeded and updated once per launch, so "Updated N default worlds" no longer repeats each time a player returns from a game.

## User Stories

1. As a world author, I want typing in any World Editor field to never redraw the main menu, so that editing a large world keeps up with my keys.
2. As a world author, I want the library to show the same tab and scroll position when I leave the World Editor, so that I don't lose my place.
3. As a world author, I want the selected world's card to show my edits when I leave the World Editor, so that the library is never stale.
4. As a world author, I want Exit Without Saving to leave the card as it was on disk, so that abandoned edits never appear in the library.
5. As a world author, I want a world card's source warning to clear after I repair its sources in the World Editor, so that the card shows the repair.
6. As a world author, I want the World Editor to zoom open over the library and zoom closed back to it as it does today, so that the app feels the same.
7. As a world author, I want Settings, Profile, the Feedback hub and Sign In to open over the World Editor without closing it, so that I never leave my world to check something.
8. As a world author, I want a request that opens another screen or a game surface from inside the editor to ask about unsaved edits before the editor closes, so that I never lose work.
9. As a world author, I want the Android back button to ask about unsaved edits before leaving the World Editor, so that back never drops my work.
10. As a world author, I want Play from the World Editor to close the editor and start entering that world, so that testing a world stays one click.
11. As a world author, I want the Authoring Tour to open on a new blank world in the World Editor as it does today, so that the tour keeps working.
12. As a world author, I want Start Authoring Tour in Settings to ask about my unsaved edits before it replaces my world with a blank one, so that the tour never drops work.
13. As a world author, I want Backup and Restore in Settings over the World Editor, so that I can back up without leaving.
14. As a world author, I want a restore to update the library, so that restored worlds are there when I leave the editor.
15. As a world author, I want toasts raised inside the World Editor (save results, errors) to show, so that I always see what happened.
16. As a world author, I want Help (Formaquestion) to know I am in the World Editor and on which tab, so that its answers and Take Me There still work.
17. As a world author, I want the Enter Fullscreen window for a text field to work as it does today inside every screen, so that long text stays easy to edit.
18. As a player, I want Community Creations to open with the age check first, every way it opens, so that the gate can't be skipped.
19. As a player, I want the library to show worlds, entities and dictionaries I downloaded when I leave Community Creations, so that new items are there at once.
20. As a player, I want a notification, a deep link, a locked Supporter Mascot or an imported component's associated world to open Community Creations on that listing, so that jumps keep working on every screen.
21. As a player, I want Profile, Sign In and the age gate to open over Community Creations, so that I can act on a listing without leaving it.
22. As a player, I want Community Creations to zoom open and closed as it does today, so that the app feels the same.
23. As a player, I want the Android back button to close Community Creations, so that back behaves as in every other screen.
24. As a player, I want Character Customization to open as a screen during world entry and return to the entry flow when I finish or go back, so that entering a world works as today.
25. As a player, I want Character Customization to wait while the world's Introduction is showing, so that entry keeps its order.
26. As a player, I want Take Me There to the avatar surface to open Character Customization for my default avatar and return me to the menu, so that I can change it outside world entry.
27. As a player, I want toasts raised in Character Customization to show, so that a failed save is never silent.
28. As a player, I want Profile, the Feedback hub and Sign In to open over a running game, so that I don't have to leave my game.
29. As a player, I want Community Creations, Character Customization and Backup to still ask before leaving a game, so that I never leave a game by accident.
30. As a player, I want one Settings window that looks and behaves the same from the menu and from a game, so that I learn it once.
31. As a player, I want Settings opened from a game to preview prompts with my game's live values, so that previews stay meaningful in play.
32. As a player, I want one AI setup gate that opens at first run on the menu and on play when the AI can't be reached, so that setup is the same everywhere.
33. As a player, I want the game's opening dialogs (the readme, the demo AI line) to wait for the AI setup gate as they do today, so that entry keeps its order.
34. As a player, I want one Feedback form, so that Send Feedback from the game and from the hub behave the same.
35. As a player, I want the startup steps (intro, AI setup, first-run step, What's New, the event poster, the CUDA notice, the menu tutorial) to come one at a time in today's order, so that launch stays calm.
36. As a player, I want the version buttons in the menu footer to open What's New as today, so that release notes stay one click away.
37. As a player, I want toasts to show on every screen, so that no message is lost while a screen covers the menu.
38. As a player, I want the update check to keep running while I edit a world or browse the community, so that a download in progress keeps its progress.
39. As a player, I want default-world seeding and updates to happen once per launch, so that I don't see "Updated N default worlds" each time I return from a game.
40. As a player, I want the intro to wait for the library as it does today, so that the first frame after the intro is a full library.
41. As a player, I want unread counts and event polling to keep running on every screen, so that badges are right when I return to the menu.
42. As a player, I want signing out on another tab or device to update every screen, so that no screen acts on a dead session.
43. As a player, I want a tutorial popover on the menu to stay at its step when I come back from a screen, so that a tour is not restarted.
44. As a player, I want Load Game and Save Game to keep behaving as they do on each side, so that loading and saving are unchanged.
45. As a player, I want the in-game World Editor to stay a window over the game, so that the game behind it keeps its state.
46. As a developer, I want dev-router routes for the World Editor, Community Creations and Character Customization to open their screens once per route change, so that a route never re-opens a screen I closed or reloads a world I edited.
47. As a developer, I want the dev editWorld hook to open the World Editor screen on a stored world, so that profiling and repros keep working.
48. As a developer, I want each screen to report itself to the surface registry as a screen, and the in-game World Editor as a dialog, so that Help and the docs map see the right surface.
49. As a developer, I want one App-shell test harness that drives screens and dialogs the way a player does, so that screen changes are tested at one seam.

## Implementation Decisions

**Screens sit beside the main menu and the game.** App's screen state and back history gain three screens: World Editor, Community Creations and Character Customization. A screen opens over the main menu only. From a game, a request for Community Creations, Character Customization or Backup still asks to leave the game first. The in-game World Editor stays a window inside the game and is not a screen (Q9).

**The main menu is kept alive and inactive.** While a screen is open, the main menu is wrapped in React's Activity in hidden mode (React 19.2 or later; the project runs 19.3). Hidden mode keeps state, removes the menu's effects, hides its DOM including content it portals out (verified in 19.3.1), and renders its updates only at idle priority. Because effects, mounted-refs and imperative handles inside the menu are torn down while hidden, no flow that a screen starts or ends may call into the menu or wait on it. Everything such a flow touches lives at App level (the next decisions).

**App-level owners (Q12).** These leave the main menu and run on every screen:
- **Session:** auth session listeners (ended, changed, adopted, sign-in succeeded) and the profile check.
- **Counts and polls:** unread message, follow, feedback and staff counts, and the active-events poll with its announceable events. The one-time unread-message toast still shows only on the menu and its screens; a message that arrives mid-game counts at once and toasts when the menu shows. The unread backlog is announced once per launch or sign-in, as its code intends, no longer again after every game (the same remount side effect story 39 removes for default worlds). The contests list reads once at launch and then follows the events cache, which the App-level poll keeps fresh (T02-1, T02-2).
- **Updates:** the update checker and its download progress.
- **Library store:** the worlds, entities and dictionaries lists; default-world seeding and the bundled-world update, run once per launch; the first library load and the library-ready signal the intro waits for; the world-saved and entity-storage subscriptions; the refresh a closing screen asks for. The main menu reads and renders the lists; it no longer loads them. The store exposes a refresh and setter-style updaters for the three lists, which the menu calls for its optimistic edits (import, copy, delete). Each time the menu mounts or shows, it asks the store for a plain metadata refresh, with no seeding and no toast, so in-game edits to existing worlds show on return. The first-run "Loaded default worlds" toast and the seeding failure toast move with seeding and stay first-run only. The Models list and its bundled-avatar seed stay in the menu (T03-1 to T03-5).
- **Selected world and world entry:** the selected world, its source-block check, and the world-entry flow (traits, cast picks, persona, Character Customization step, the Introduction, Quick Start). Play from the World Editor, the Authoring Tour's Play and Quick Start go through this owner, never through a ref into the menu. Close and Play from the editor update the selected world from the editor's committed world, read after the store settles; the source-block check re-runs when the editor screen closes.
- **Community entry:** the age-gate wrapper for every way in, the pending listing, the listing request from other surfaces, the deep-link handoff, and the listing and feedback openers lent to App-level dialogs.
- The selected world's details dialog is open by entry-owner state, so a blocked Enter World, tour Play or Play from the editor opens it without calling into the menu (T07-1). Until Character Customization becomes a screen, the menu stays out while the entry flow's Avatar step shows, as today (T07-2). Until Profile and the Feedback hub move to the host, the menu registers one bridge with two steps, "close for a listing" and "open Feedback" (T07-3). The feedback opener is lent only while the menu has registered that bridge and no game shows, so the hub still opens over the World Editor without closing it, as today (T07-4). The associated-world jump changes only by passing the age gate; the import review stays open behind the browser, as today (T07-5).
- **Requests:** answering Settings requests and surface requests.

The main menu keeps only its library page's own effects (tabs, tiles, the menu tutorial, dev hooks), which re-run safely on show.

**One dialog host above every screen (Q2, Q6).** One host, always mounted above every screen, owns: Settings, the AI setup gate, the LLM setup guide, the Feedback form and hub, Profile and its account dialogs, What's New, the first-run step, the event poster, the CUDA notice, the profile-merge offer, error details and the toasts. The age gate, Sign In and the public user profile are already App-level and stay there. The one toast container keeps the library defaults the menu and game use today; the World Editor's own toast options belong to its non-embedded form, which no shipping path mounts (T04-a). The menu and the game stop mounting their own copies.
- **Startup sequence.** The host owns the startup order: intro, AI setup gate, first-run step, What's New, then the event poster, the CUDA notice and the menu tutorial, each held until the one before it is done. The whole chain holds while a game or a screen shows and resumes when the menu shows; the CUDA notice, the event poster, What's New and the profile-merge offer never appear over a screen (T06-2, T08-2). The one-time unread toast still shows over a screen (T08-3).
- **A screen request over the World Editor (T08-1).** A request that opens Community Creations from over the editor runs the age gate first, then the editor's unsaved-changes step, then the editor zooms closed and the browser opens. A decline keeps the editor open with nothing lost; a Cancel on the unsaved prompt opens nothing.
- **Account dialogs (T06-1, T06-3, T06-4).** The host lends one feedback opener everywhere, the Feedback hub; the game's own lend of the Feedback form goes. Profile, the Feedback hub and Sign In become dialogs any view hosts, so Take Me There opens them over a game; What's New and the profile-merge offer still land on the menu, and the staff panel stays a menu dialog. A listing link in Profile over a game runs the leave-game prompt; on cancel nothing waits, and Profile stays open over the game. The menu footer's version buttons ask the host to open What's New.
- **Extras from the active screen.** Where the two sides pass different props today, the active screen or the game supplies its extras: the game supplies live prompt preview values and the open world for tools; the menu side supplies the worlds-restored refresh. Settings without an extra hides that control, as today.
- **Settings extras over the editor (Q14).** Backup and Restore show wherever Settings opens. The host owns the Backup and Restore dialog: over the menu and the World Editor a click opens it in place; in a game a click runs the leave-game prompt first, then opens it on the menu (T05-1). Start Authoring Tour runs the active screen's leave step (the editor's unsaved-changes prompt) before it loads a blank world, and stays hidden in a game, which supplies no tour extra (T05-2). Restore Default Worlds refreshes the library store on every side (T05-3).
- **Interim split until the startup sequence moves (ticket 06).** The menu keeps the first-run gate trigger and asks the host for the gate; the first-run step reads the host's gate state (T05-4). The App router answers Settings, AI setup and Backup itself; every other landing goes to the active view's handler. The menu's editor bridge carries the editor's leave step and the tour start until the editor becomes a screen (T05-5).
- **The AI setup gate in game.** The game asks the host for the gate with its play reason and reads the gate's open state, so the game's readme and demo AI line still wait for it.
- **Over every screen (Q10, Q13).** Host dialogs open over the game, the World Editor and Community Creations without closing them, Backup and AI setup requests included (ticket 06; until then those requests close the editor first, as before this effort). Only a request for another screen or a game surface closes a guarded screen, after its leave step.
- **Load and Save Game stay with each side (Q11).**

**Surface requests are answered at App level.** One router decides, for each request, whether the host opens a dialog, a screen opens, the active screen or the game handles a landing of its own (library card tabs, the Load dialog, the intro, the editor's tabs; in game the side-panel tabs, export, location, AI Context, Demo AI), or the current screen must be left first. A screen that guards leaving exposes its leave step to the router.

**Each screen owns its leave step.** Android back runs the active screen's leave step: the World Editor's unsaved-changes prompt, Community Creations' close, Character Customization's back.

**Surface registry.** The registry learns that the three screens are screens, by how they are hosted, not by id. The in-game World Editor keeps reporting the same id as a dialog. The main menu's own layer sits inside the Activity boundary, so the menu stops reporting itself while hidden and reports again on show.

**Character Customization (Q4, Q15).** It opens as a screen from two places: the world-entry flow, which keeps its state at App level, waits while the Introduction shows, and takes the screen's finish, back and abort; and a request for the avatar surface, which opens it on the default avatar and returns to the menu. On that path, Finalize stores the chosen avatar as the device's default avatar and returns to the menu; Back and Abort return to the menu with nothing stored (T10-2). Character Customization gains the shared zoom, which it lacks today; this is the one visual change the effort makes, and it gets a changelog line (T10-1).

**The zoom stays (Q3).** The screens open and close with today's center zoom, from a shell the three screens share. The main menu stays visible under a screen until its open zoom ends, and shows again when its close zoom starts. A closing screen stays mounted until its zoom ends. Escape runs the open screen's leave step when no layer sits above it, as the dialogs did; ticket 09 adds it to the shared shell for every screen, the World Editor included (T09-1). Escape does what the screen's Android back does; a request for another screen or a game surface runs the screen's leave step, which may differ (Character Customization: Escape and back run Back, or Abort on its first step; a request runs Abort, so no entry stays in progress under the new screen) (T10-3). A full page of skeletons is the live page size, which varies with width (T09-2).

**Screen state as built.** The screens provider holds a phase per screen (opening, open, closing), so one screen can close while another opens; the menu is hidden only while a screen is open. The shell takes a back step (Escape and Android back) and each screen registers its leave step (requests). Escape over a dialog on a screen closes only that dialog. All screens clear at once when a game shows, since Finalize starts a game with Character Customization open. Community Creations stays mounted while closed, so its catalog and filters carry over, and it reads as open through its close zoom, so its grid and pinned review group keep their rows. A community request goes straight to the entry owner, which runs the age gate once. A hidden Activity keeps open Radix layers in the DOM, so open-dialog queries such as the back handler skip hidden ones. Menu effects that Activity re-runs on show (the tutorial's step, dev routes) act once per change.

**Dev routes.** Dev-route effects that open a screen or a dialog, or load a world (the tour route, the layered-editor route), run once per route change, never again when the menu shows. The dev editWorld hook opens the World Editor screen.

**Out of the screen model (Q8).** The Enter Fullscreen window stays a field-level window over the screen it belongs to.

**Export shape.** No world or save file shape changes.

## Testing Decisions

- A good test drives the app the way a player does (clicks, surface requests, the back action) and asserts on what the player sees and on calls at service edges. It never asserts on which component holds state or on effect counts inside a component.
- **One new seam: an App-shell harness.** It renders the real App with its providers, with services mocked at their edges: storage stays real over fake IndexedDB, as in the existing harnesses; auth, messages and events answer through a stubbed `fetch`; the update bridge is a fake Android update plugin behind the same update-bridge seam (a fake desktop bridge would turn the run into the desktop build and start its local engine); AI reachability uses the existing reachable-endpoint stub. Call records are spies on the storage services plus the fetch log by path (T01-b). The harness list lives in a README beside the harnesses (T01-a). It sits beside the existing main-menu and game harnesses, which keep serving their screen-level tests.
- **Typing bar:** zero main-menu renders while typing in a World Editor field, counted through the App-shell harness after every pending update (idle work included) has flushed.
- Behaviors to cover at that seam:
  - opening each screen hides the menu, and closing it shows the same tab and the updated card;
  - Exit Without Saving leaves the card as on disk; a source repair clears the card's warning;
  - Play from the editor enters the world; the Authoring Tour opens on a blank world;
  - Settings, Profile, the Feedback hub and Sign In open over the editor and Community Creations without closing them;
  - a request for another screen or a game surface runs the editor's unsaved-changes step first; Start Authoring Tour from Settings runs it too;
  - Android back runs each screen's leave step;
  - toasts raised on every screen are visible, and only one toast container exists in any state;
  - Settings opened from the menu and from the game is one dialog, with each side's extras;
  - Profile, the Feedback hub and Sign In open over a game without the leave prompt, and Community Creations still asks;
  - the startup steps appear one at a time in order, and the game's readme waits for the AI setup gate;
  - default-world seeding runs once per launch across screen changes and game round trips; the intro waits for the library;
  - polling and auth listeners keep running while a screen is open;
  - every way into Community Creations passes the age gate, the associated-world jump included;
  - Character Customization opens from entry (waiting for the Introduction) and from an avatar request (returning to the menu);
  - a dev route does not re-open a screen or reload a world after the menu shows again;
  - the surface registry reports each screen as a screen and the in-game World Editor as a dialog;
  - an Enter Fullscreen window opens and closes inside each screen;
  - a menu tutorial popover keeps its step across a screen round trip.
- Motion: the zoom is checked with Playwright per-frame sampling in the e2e suite, against today's build as the reference: the same duration and origin, and the library visible beneath the screen for the whole zoom in both directions.
- Prior art: the main-menu harness and its tests (age gate, authoring tour, entry, landing, first run, CUDA notice), the game harness, the GameData actions test for read-at-call-time behavior, and the existing e2e specs.

## Out of Scope

- The in-game World Editor's presentation (stays a window over the game).
- The Enter Fullscreen window.
- Load Game and Save Game.
- Game-only dialogs (readme, entity, location, AI Context, read-aloud, export).
- Memoizing the World Editor's own render (the remaining per-keystroke cost after ce221afd7).
- Visual changes to any surface, except Character Customization's new zoom (T10-1) and Community Creations' steady close and full-page skeletons (ticket 09, T09-2).

## Further Notes

- Grill rulings: Q1 keep alive under Activity · Q2 App-level dialog host · Q3 keep the zoom · Q4 Character Customization included · Q5 screens are App-owned · Q6 the host replaces the game's copies · Q7 one spec, staged tickets · Q8 Enter Fullscreen stays field-level · Q9 in-game editor stays a window · Q10 account dialogs open over a game · Q11 Load and Save stay per side · Q12 app-wide work moves to App · Q13 host dialogs open over every screen without closing it · Q14 Backup and Restore everywhere, Start Authoring Tour asks first · Q15 the standalone avatar path stays, as the same screen.
- Measured before this effort (City Rampage, one number field): production 21 → 14 ms per keystroke and dev 155 → 65 ms after ce221afd7. The dev spikes come from React 19.3's once-a-second owner-stack reset in development builds.
- Ticket order. Each ticket leaves main working:
  1. App-level owners for session, counts, updates and the library store, plus the dialog host with the toast container, moved off both the menu and the game together, so no state ever mounts two Settings or two toast containers. Until the editor becomes a screen, the router reaches the editor's leave step through a bridge the menu registers.
  2. Selected world, world entry and community entry move to App.
  3. The World Editor becomes a screen; the bridge goes.
  4. Community Creations becomes a screen.
  5. Character Customization becomes a screen.
- Unverified, to check in the ticket that meets it: whether an open Radix modal in the hidden menu (a world dialog that opened the editor) keeps its focus trap and pointer lock across hide and show.
- Proposed glossary entries for GLOSSARY.md once the effort lands: **Screen** (a full-window Surface that hides the main menu while open) and **Dialog Host** (the one layer above every screen that owns the shared dialogs).
