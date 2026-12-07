# 23: Account Site

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the account site folder.

The site loads the `shared`, `site` and `errors` namespaces only. Its bundle boundary test must stay green. Sentences for server errors belong to the server spec; the site's own messages move here.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. (`site`; the guard is green on `site/`, and a review sweep found no string the guard cannot see.)
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. (`npx eslint site`: 0 errors; the two warnings are the Translate page's, not this line's.)
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. (JSX text, expression, prop, handler and plain module, each flagged by `i18next/no-literal-string` and restored.)
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. (`site`, the guard test and `src/i18n`: 591 tests green; the gate's affected tests green.)
- [x] The prompt request test stays green. (`GameViewer.uiLanguage.test.tsx`: 3 tests green.)
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. (Four entries; see below.)

For you: after the next site deploy, sign in on formamorph.ai and open each account page. Each must read as before.

## Landed

**Strings moved:** 171 keys into `site` (`tabTitles`, `layout`, `common`, `verification`, `account`, `allowance`, `register`, `login`, `rename`, `resetPassword`, `verifyEmail`, `ageGate`, `community`, `feedback`, `ownProfile`, `profile`, `supporters`, `notFound.body`). The client fallback after a server error moves (`(failure as Error).message || …`); the server's sentence still wins.

**Visible changes:** the allowance figures take `, number` (`{{percent, number}}%`, `About {{turns, number}}`). A count of 1,000 or more turns now shows grouped. No other English changed.

**Code changes beyond the reads:**
- `site/App.tsx`: each route's tab title is a function of `t`; the title effect follows the UI Language.
- `VerifyEmailPage`: a link with no token is its own `missingToken` state, worded at render, not a sentence held in state.
- `SiteAccountControls`: the theme buttons are one `ThemeButton` component with a typed `choice`, so the ids pass the guard. Same DOM.
- Site files read the instance through `useTranslation('site').i18n`: the boundary test allows no `@/i18n/instance` import.

**Tests edited:**
- `site/pages/AccountPage.test.tsx`: the coded refusal test switches to `qps` before it fills the form, so it now finds the fields and the button by their accented labels (`accentText`). The assertion is unchanged.
- `eslint.literal-guard.test.ts`: the "file on an off line" row used `site/main.tsx`, which this ticket turns on. It is now its own test through `withOn`: every line but 23 on, the file passes; with 23 on, it fails. The brand row gains `GitHub`.

**Guard exemptions added:**
- `NOT_WORDS` brand pattern: `GitHub` (the footer link; the landing footer keeps it English too).
- `TEST_SUPPORT`: `site/test/**` (only site tests import it).
- Reasoned disables: the wordmark in `SiteHeader.tsx`; the copyright line `· © 2026 Jake James` in `SiteLayout.tsx` (proper name, as the landing footer); `DEFAULT_FEEDBACK_BOARD` in `feedbackPath.ts` (a board id); the `?next=` query string in `useNextPath.ts`.
- No staff files: no site file holds staff text.

**Default names moved (Q8):** none. The site writes no default name.

**Copy faults:**
- `site.login.failed`, "Login failed": the UI says Sign In everywhere else.
- `site.register.registrationFailed`, "Registration failed": a bare noun phrase; the page says Create Account.
- `site.ageGate.unavailableTitle`, "Content warning unavailable": a title in sentence case.
- `site.ageGate.unavailableSubtitle`, "We need to check your account before showing this profile.": the gate also guards sign-in, Create Account, Community and Feedback, not only a profile.
- `site.community.unavailableTitle`, "Creation unavailable": a title in sentence case.
- `site.layout.deletionCanceledTitle`, "Account deletion canceled": a notice title in sentence case.
- `site.community.openInApp`, "Open in app": a button label in sentence case.
- `site.common.backToSignIn`, "Back to sign in", and `site.register.haveAccount` / `site.verifyEmail.signInToSend` "Sign in": link text in sentence case where the button says Sign In.
- `site.verifyEmail.yourAccount`, "Your account": link text in sentence case.
- `site.resetPassword.accountRequired`, "Username or email is required": other checks on the site say "Enter …".

**Text that stayed English, with its owner:**
- Server sentences: every `error.message` and `result.message` the pages show (sign-in, Create Account, password, email, reset, verify, age gate, profile). Server codes spec.
- Through other tickets' files: `usernameRuleHelp`, `usernameRenameIntro`, `useRenameSubmit` (`src/lib`), `supportersThanks` and `SupportersWall`, `EmailMarkerNotice`/`EmailMarkerLines`, `PatreonSection`, `DeleteAccountDialog`, `ProfileAvatarEditor`, `AgeGateDialog`, `UserCreationsTab`, `ProfileStats`, the community browser and the feedback components; `hostedUnconfirmedReason`, `formatResetTime` and the tier names (already in `shared`).
- `site/index.html`: `<meta name="description" content="Sign in to Formamorph.">` is static markup, one page for every language; it has no owner in this effort. The `<title>` is the brand alone, and the app sets it at once.
- Developer text: two `console.error` lines and the missing `#root` invariant in `main.tsx`.

**Guide entries added:** site files read the instance through the hook; a tab title per route as a function of `t`; a sentence held in initial state becomes a state kind; an id in a native element's handler moves into a typed component; a test fills a `qps` form through `accentText`.

**Size:** `site.json` grew from 1 KB to 10 KB. The landing and privacy pages' header loads it too, through `siteStart`. Ticket 25 may want to split the header's keys out.

**Not verified:** nothing unticked. No live render of the site pages in a browser: the unedited site tests render each page and assert its English.

**For you:**
- After the next site deploy, sign in on formamorph.ai and open each account page. Each must read as before.
