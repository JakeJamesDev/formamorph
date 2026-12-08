# 03: German Layout Pass

Status: done
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a `For you:` line (desktop-only rows the check cannot reach). Copies Spanish ticket 03: component fixes guided by the overflow report; each fix is checked by a re-run.

## What to build

Every player-facing screen fits its German text.

- Run `npm run test:e2e:overflow` with `OVERFLOW_LANG=de`, at desktop and mobile viewports.
- Fix each overflow in the component first. Long compounds may need wrapping or `hyphens: auto` with `lang="de"`. A shorter German wording is a last resort for a control that cannot grow. Write it through the draft tooling so it stays a draft.
- When a component fix lands, `en`, `ru` and `es` get full overflow runs at both viewports. With no fixes, they need no run.
- Screens the check cannot reach are checked by hand, as in the Spanish pass.

## Acceptance criteria

- [x] The overflow check runs clean in German outside its content-clamp allow list, at both viewports. Full run: 121 screens per viewport, 0 overflows, none unreached (23.5 min). The 43 screens the review fold-ins touch ran clean again on the final select code.
- [x] The landing notes list each shortened German string with its back-translation, or say there are none. None: see Landed.
- [x] A component fix keeps the other languages clean: the overflow check runs clean for `en`, `ru` and `es`. Full runs: 121 screens per viewport, 0 overflows (24–25 min each). The 43 touched screens ran clean again on the final select code.
- [x] Frames of each fixed screen before and after, at 1280 px and 390 px, light theme: `.scratch/german-translation-03/frames/03-<screen>-<width>-de-before.png` and `.scratch/german-translation-03/frames/03-<screen>-<width>-de-after.png`. Seven screens. `03-settingsendpoints-*-de-after.png` shows that Settings → Endpoints keeps its layout.

For you: in the desktop build, check that the engine status and CUDA rows fit in German.

## Landed

The first German run flagged 8 controls (desktop 13 overflows, mobile 26). Each is fixed in its component:

| Control | Fix |
|---|---|
| New-translation card, Use This Language for the Story | The button wraps to two lines |
| Settings row labels («Charaktererwähnungen») | `RowLabel` hyphenates long words |
| Formaquestion mascot slider labels («Nachschwingungen») | `WidgetLabel` hyphenates long words |
| World Editor Media, Publish Size label | The label wraps and hyphenates instead of truncating |
| Profile tabs («Benachrichtigungen») | The tab bar grows to two lines and hyphenates |
| Read-only notice («Schreibgeschützt») | Below `sm`, Duplicate & Edit shows its icon only, with the label as its tip, so the bar stays one line in every language (spec session ruling; en/ru/es rechecked on 9 prompt screens) |
| Endpoint route select | Two lines, sized to its tallest option, so a pick never moves the pickers below it (40 px on desktop and 58 px at 390 px for every German pick) |
| Preset header heading | Two lines before the ellipsis |

- **Hyphenation** is per component (spec session ruling). Every hyphenating label also carries `break-words`, so a long word still breaks where the browser has no hyphenation data.
- **Formaquestion Endpoint tab** (developer ruling): below `sm` the whole tab scrolls as one, through TextEndpointEditor's `parentScrolls`. Before this, the four stacked route pickers left the editor's field list about 40 px on a phone in every language, and German pushed Reset AI Endpoint out of the dialog. Settings → Endpoints keeps its own scroll area.

Shortened German strings: none.

**Not verified**

- The engine preset in the Formaquestion Endpoint tab below `sm`. Its `LocalModelPanel` keeps its own scroll area inside the tab's, and the browser never shows the engine there.
- Hyphenation in the Electron build. Playwright's Chromium hyphenates German. If Electron ships no hyphenation data, `break-words` breaks the word with no hyphen.
- The engine status and CUDA rows in German: desktop only.

**For you**

- In the desktop build, check that the engine status and CUDA rows fit in German.
- In the desktop build with App Language German, open Settings → Display. Check that «Charaktererwähnungen» breaks with a hyphen, not mid-word with none.
- In a desktop window under 640 px with the built-in engine active, open Formaquestion Settings → Endpoint. Check that the engine panel scrolls with the tab.
- Skim the after frames for anything that reads cramped: `.scratch/german-translation-03/frames/03-*-de-after.png`.
