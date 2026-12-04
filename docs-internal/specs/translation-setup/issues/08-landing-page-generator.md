# 08: Landing Page Generator

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It carries a `For you:` line (the deployed page) and changes the deploy step, which the gates do not run.

## What to build

The landing page is built from one template and the landing namespace (Q22). A visitor sees the same English page as today.

- A generator reads the template and the English landing namespace and writes the page.
- Move the text of the hand-written page into the landing namespace. The text in the tour and hero scripts stays where it is; ticket 09 moves it.
- The generator runs in the deploy step and in the site's dev preview.
- English stays at the root (Q23).
- Prove the generated English page equal to the hand-written page, then remove the hand-written page. The template is the source from then on.
- Screenshots and the legal pages stay as they are.

This ticket owns the generator and the template. Tickets 09 and 10 extend them.

## Acceptance criteria

- [x] The generated English page equals the hand-written page byte for byte, or the ticket lists each difference and why a visitor cannot see it. Three differences, listed under Comparison below.
- [x] The comparison is recorded in the ticket with the commit of the hand-written page it used. `hosting/index.html` at `1c19de61a`; see Comparison.
- [x] After the removal, a test fails when the template names a key that the landing namespace lacks. `landing/generate.test.ts` "fails for each key the template names that the namespace lacks" drops each of the template's keys in turn; removing the generator's missing-key throw turns it red.
- [x] The dev preview serves the generated page. `npm run dev:site`, `/landing/`: DOM read gave the catalog title and tour heading, no `{{$.` marker, 6 tour steps, the hero stage, and "Desktop and Android v3.10.1 — free on GitHub"; no console errors.
- [x] The deploy step builds the page before it copies the hosting folder. Name the step and how you checked it without a deploy. `.github/actions/deploy-site/action.yml`, step "Build the account pages and the landing page" runs `npm run build:landing` before "Assemble the upload root" copies `hosting/`, then `landing-dist/`, then `test -s out/index.html`. Ran `npm run build:landing` and the assemble lines into `.scratch/out` with `versionSiteImages.mjs`: the root `index.html` is the generated page with `/site/shots-<hash>/` paths, and the privacy page is kept.
- [x] Redirect and header rules still apply to the generated page. Name what you read to confirm it. Read `hosting/_redirects` and `hosting/_headers`: no rule names `/` or `index.html`, and the page still lands at `out/index.html`, the path the hand-written page had, so the same (absent) rules apply.
- [x] The developer guide says how to change landing page text. `src/i18n/README.md`, section "The landing page".

For you: after the next site deploy, open formamorph.ai and confirm the landing page looks and behaves as before, with the tour and the hero included.

## Comparison

`git show 1c19de61a:hosting/index.html` against `npm run build:landing` output, by a script that parses both with jsdom and walks the whole document, head included: element order, every attribute, comments, text with HTML whitespace collapsed, and `<script>`/`<style>` text exactly. Result: 250 nodes each, one difference. A byte diff shows three:

| # | Difference | Why a visitor cannot see it |
|---|---|---|
| 1 | The hero tagline's four hard-wrapped lines are one line. | Whitespace inside text; the tagline has normal `white-space`, so the browser collapses it. The node walk reads them equal. |
| 2 | Footer: `&mdash;` plus a line break before the guide link is `—` plus one space. | Entity spelling and whitespace inside text; the node walk reads them equal. |
| 3 | The inline download script reads its two notes from `VERSION_NOTE` and `NOTE`, filled from the catalog, and fills `{{tag}}` at run time. | Script source, not rendered text. Running both pages' scripts in jsdom against a stubbed release and an offline fetch gave the same note text and the same four buttons and links. |

The only `white-space` value in the page's styles is `nowrap`, on elements the hero script builds; it collapses whitespace too, and no `pre` or `textarea` exists.

## Landed

**Not verified:**
- The live deploy. The assemble lines ran locally without the app zip or the upload; the For-you line covers the live page.
- Four `e2e/site-navigation.spec.ts` cases on the account `/login` page failed (Sign In link not found after Sign Out on 5295). This branch changes nothing under `site/` and no route but `/landing/` and `/privacy`; not rerun on main to confirm they fail there too. The landing and privacy cases of `landing.spec.ts` and `site-navigation.spec.ts` passed (60).

**For you:**
- After the next site deploy, open formamorph.ai and confirm the landing page looks and behaves as before, with the tour and the hero included.
- The main checkout's untracked `.claude/launch.json` entry `site` (port 5185) runs `serveSite.mjs --root hosting` without `npm run build:landing` first, so `/` serves an old `landing-dist/` or 404s. Add the build to that entry.

**Notes for later tickets:**
- The static fallback header in the template (Community, Feedback, Sign In, its nav label) now holds the same English as the React site header, in the landing namespace. Ticket 10 decides how the two meet.
- The title and the social titles keep "Formamorph — " in the template before `meta.title`, so the separator's place is fixed for every language. Ticket 10 may move the whole title into the catalog with a `{{name}}` value.
- The generator refuses a tag that is unmapped, unclosed or out of order, and any tag in a `{{json …}}` string. Ticket 09 can reuse `{{json $.landing.…}}` to hand the tour and hero scripts their text.
