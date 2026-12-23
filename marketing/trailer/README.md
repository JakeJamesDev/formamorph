# 🎬 Formamorph Trailer

The store trailer, built as code with [Remotion](https://www.remotion.dev/). Every scene is a React component. Renders go through headless Chrome to MP4.

This is its own package. It has its own dependencies and scripts, and the app's typecheck, lint, test and build skip it.

## Install

```bash
cd marketing/trailer
npm install
```

The first render downloads Remotion's own headless Chrome.

## Preview

```bash
npm run studio
```

The studio opens in the browser. Pick **TrailerWide** or **TrailerTall** and scrub the timeline. Edits reload live.

Review shot order, copy and new motion in the studio, before a full render.

## Render

```bash
npm run render
```

This checks both cuts, then renders them to `out/`:

1. 🔎 The copy, on-screen, card hold and camera checks run for every requested cut. They need no encode.
2. 🔁 The loop check compares two stills of each cut: frame 0 and frame 359.
3. 🛑 If a line prints `FAIL`, the command exits with code 1 and encodes nothing.
4. 🎬 The command encodes each cut, then checks each file.

A full render takes minutes and loads the CPU, so split the work:

- 🎫 While you build one change (a ticket), run `npm run check` and `npm run sheet`.
- 🖥️ Do the full render once per round, on the main branch, after the changes land.

| Composition | File | Size | Rate |
|---|---|---|---|
| TrailerWide | `out/TrailerWide.mp4` | 1920x1080 | 60 fps |
| TrailerTall | `out/TrailerTall.mp4` | 1080x1920 | 60 fps |

The wide cut also writes its poster frame, `out/TrailerWide-poster.png`.

Each file's line reports size, frame rate, length, bitrate and codecs. A mismatch prints `FAIL` and the command exits with code 1. To render one cut, name it: `npm run render -- TrailerWide`, or `npm run render:wide`.

The command checks every line of copy against the reading bar. Each line reports its shot, the seconds it takes to enter, the seconds it is fully legible, the seconds it takes to leave, and its characters per second. It prints `FAIL` for a line that:

- holds under 1.5 s or reads over 12 characters per second
- enters or leaves in under 0.5 s

Notes:

- 📏 A line is legible from the frame its enter animation ends until its exit starts or a join begins to cover it. Typed and streamed text counts from its last character.
- 🔚 The end card's lines stay to the last frame. Their exit prints `holds to end`.
- ✏️ A longer line needs a longer shot. Raise the shot's frames in `src/timeline.tsx` until its line prints `OK`. The wordmark is a logo and is not measured.

The command also checks each dense card: a card whose subject holds more than one thing the eye must find. It reports the seconds the card holds from the frame it lands until it starts to leave or a join covers it, and prints `FAIL` under 5 s.

- 🔍 Mark a dense card with `dense()` in `src/timeline.tsx`, and with ✅ in the storyboard's Dense column. For a stack, pass the dense pane's rise frame, `paneRise(1)`.
- 🛬 A card lands when its spring settles within 0.5%. The report prints the frame it lands on.

The command also checks each card of the growing stacks. It reports the seconds the card holds from the frame it lands until the next card rises, and prints `FAIL` under 2 s or under the time its copy and clip need. A stack's length comes from these holds, so a longer line lengthens the shot on its own.

- 🥞 A growing stack skips the dense check, since the eye follows the newest card.

The command also checks that text stays on screen. Each headline word, caption pill, typed panel and end-card line must stay whole at least 4% of the frame height from every edge, on every frame it shows. That is 43 px in the wide cut and 77 px in the tall cut. It prints `FAIL` with the shot, the edge, and the scene and cut frames when:

- a text element crosses the margin, while it enters and leaves too
- a typed panel cuts off its text

Notes:

- 📐 The check measures the laid-out text in the browser, then moves each box with the same motion functions the scenes use.
- 🪂 A pill rises 60 px as it enters, so a pill at the bottom of the frame needs that room below it.

The command also checks the camera inside every card. Each camera reports its zoom, `holds` when its crop stays still, and how far its subject sits from the crop's edge. It prints `FAIL` when:

- a card zooms or pans at all; the card's own float is the motion
- the shot's subject region leaves the card's crop on any frame
- a caption pill or the typed panel covers the subject

Notes:

- 🎯 Each shot in `captures.json` has a `subject`: the part of the screen that carries its point, in 0–1 fractions of the shot. A new shot needs one.
- 🃏 The check skips the dimmed depth cards and ignores a card's tilt. In a growing stack it checks each card as the newest, against its own caption alone, since a later card may cover it.
- ⚡ `npm run check` runs the copy, on-screen, card hold and camera checks alone, in about 20 s. It prints each cut's frames and length.
- ⏭️ `npm run check` skips the loop check and renders nothing.

The render leaves its files in `out/`:

- 📁 `out/` is not tracked. Upload the two MP4s and the poster from there.
- 🧪 `out/*-loop-first.png` and `out/*-loop-last.png` are the frames the loop check compares. You can delete them.

## Contact sheets

```bash
npm run sheet
```

This writes each cut's contact sheet to `out/sheets/`, for example `wide-1.png`. Each shot is a row of five frames: entering, settled, mid-hold, late, and leaving into the join. A page holds four wide shots or two tall ones. To render one cut, name it: `npm run sheet -- tall`.

- 👀 Look at every cell before you call a shot done. A sheet takes about 40 s, much less than a render.
- 🥞 `out/sheets/wide-stack-W05.png` and its neighbors show each growing stack frame by frame: one row per card, through its landing.
- 🎞️ A sheet shows a clip on its first frame. To see a clip play, open the studio or the render.
- 🎬 The studio's **Sheets** folder shows the same pages live; set `page` in the props.

## Refresh the trailer

Refresh the trailer when new features warrant one, not after each release. Run these steps from `marketing/trailer`.

1. **Check the frames.** Run `npm run capture:diff`. A `CHANGED` line means the app's UI moved since the last capture.
2. **Update the frames.** For each changed shot, run `npm run capture -- --only <id>`. Open the new PNG in `public/shots/` and check it. Commit the PNGs you keep.
3. **Check the copy.** Edit lines in `src/timeline.tsx`. Keep them short, active and in the app's terms (see [Copy](#copy)).
4. **Check the claims.** The "hundreds of worlds" line must stay true. Run `curl "https://api.formamorph.ai/api/worlds?page=1&limit=1"` and read `total`.
5. **Render.** Run `npm run render`. Every line must print `OK`.
6. **Check the cut.** Open `out/TrailerWide.mp4` and scrub it. The Steam checks in [Wide cut (Steam)](#wide-cut-steam) pass in the render output.

## Copy

All on-screen copy is in `src/timeline.tsx`, plus the end card's tagline in `src/scenes/TitleCard.tsx`. The app's `npm run copy:sweep` does not read it, so check it by hand against the Writing Guide.

- ✍️ Short active sentences, common words, no metaphor, American English.
- 🔤 The product is an "AI text RPG" and the player "types" an action. Use those words everywhere.
- 🚫 Never "character" (write "anyone" or "who"), never "phone" (write "mobile"), never "picture" (write "image").
- 🎯 Each line says what you can do. No line names a rival or a missing feature.

## Wide cut (Steam)

```bash
npm run render:wide
```

The wide cut plays the storyboard's shots (`docs-internal/specs/trailer/storyboard.md`, §2). `npm run render:wide` encodes it for Steam and checks the result. `npm run check` prints its length.

| Check | Limit |
|---|---|
| Size and rate | 1920x1080, 60 fps |
| Codec | H.264 in MP4, no audio track yet |
| Bitrate | 5,000 Kbps or more (the encode targets 12 Mbps) |
| Length | Under 90 s |
| Loop | Frame 0 and frame 359 are identical, so the first 6 s loop |
| Poster | `out/TrailerWide-poster.png`, the last frame, 1920x1080 |

- 🔁 The first 6 s are the title card W03 alone. It starts and ends on the bare stage. Steam cuts its microtrailer from it. The stage's blobs repeat every 359 frames (`STAGE_PERIOD` in `src/parts/Stage.tsx`), so frame 359 matches frame 0, and W04's card springs in over the same stage.
- 🖼️ The poster is the last frame of the encoded video, cut out as a PNG at the video's size.

Edit the shot list, copy and camera moves in `src/timeline.tsx`. The studio's **TrailerWide** composition shows the result live.

## Tall cut (social)

```bash
npm run render:tall
```

The tall cut plays the storyboard's shots (§4) at 1080x1920, 60 fps. `npm run check` prints its length. It comes from the same scene list as the wide cut and has its own shot order. `npm run render` renders both.

| Treatment | Shots | How |
|---|---|---|
| Relayout | T03, T08, T11a, T12, T14 | The scene places its own content for `tall` |
| Crop | T04, T13 | The card fills the width and shows a window of the wide capture. Each scene has one camera path per layout. T13 uses a squarer card, so its subject fits |
| Pair | T11 | Two wide captures on two cards, one above the other, each with its own caption pill |
| Column | T05, T06, T09 | A growing stack, with each card below the one before. T05's turn card plays the native 540x960 mobile-layout clip `narration-clip-tall` |

- ✂️ The tall cut drops Morphie with its title card (W13a, W13).
- 🔁 T03 matches W03, so the tall cut loops for its first 6 s too.
- 📱 `npm run capture -- --only game-tall,narration-clip-tall` rewrites the two recaptures.
- 🎯 The tall cut has no Steam checks. The render command checks its size, rate, length, codecs and the 6 s loop.

## Scene library

The studio's **Scene-library** folder lists every scene type and transition in both layouts, for example `KineticText-wide` and `KineticText-tall`. Each entry uses sample copy from the storyboard.

| Scene | File | Takes |
|---|---|---|
| Kinetic text card | `src/scenes/KineticText.tsx` | One or two lines that rise word by word |
| Frame card | `src/scenes/FrameScene.tsx` | A shot, a camera path per layout, a depth shot for the card behind, an optional callout region, caption and dot color, and optional card placement |
| Stack | `src/scenes/StackScene.tsx` | Two cards, each with a shot, a camera path, a caption and a dot color. Tall stacks top and bottom; wide sits side by side |
| Growing stack | `src/scenes/GrowingStack.tsx` | Cards that land in turn, each with a shot, a camera path per layout, and a caption and dot color or the typed panel. A card past its hold dims and stays. Its timing comes from its copy and clip; its placement is a `StackPoses` in `src/poses.ts` |
| Typed panel | `src/parts/TypedPanel.tsx` | The player line that types in on a panel below a turn card, and a caption line that follows it. The panel enters on the clip's first narration word |
| Wordmark title | `src/scenes/WordmarkTitle.tsx` | The goo wordmark alone on the stage: it coalesces, dissolves into crisp letters, holds and leaves, so it ends on the bare stage |
| Cut, overlap, section | `src/transitions.tsx` | `TransitionName`; a cut has no overlap, an overlap joins 30 frames inside a section, a section join 36 |

The look is the Floating cards language:

- 🌌 One stage sits under the whole cut: slow glowing blobs in the brand palette (`src/parts/Stage.tsx`). Scenes are transparent, so a join never cuts the stage.
- 🃏 Each shot is a tilted glass card (`src/parts/GlassCard.tsx`). It rises on an overshooting spring, floats on a slow bob, and fades as it drifts away. A dimmed card behind it shows the next or a related shot; a stack's two cards are each other's depth. Card placement per layout is in `src/poses.ts`.
- 🔤 Headlines rise word by word, the last word in the wordmark gradient. Captions are glass pills with a colored dot (`src/parts/CopyBlock.tsx`). Copy uses the app's text size roles (`typeRoles` in `src/theme.ts`) scaled to the canvas, in Lexend.
- 🔗 A join is a plain overlap: the outgoing scene leaves by its own exit while the next one springs in.
- 🎥 Every card holds one crop for its whole shot: `hold` in `src/timeline.tsx` sets its zoom and focus point.
- 🖼️ Any shot prop takes one shot, or `{ wide, tall }` when the tall cut uses its own recapture (`LayoutShot` in `src/shots.ts`).
- ✍️ The typed panel is a stylized overlay, never a copy of the real input. The scene throws if its clip does not start as the player line finishes typing.
- 🧩 Add a scene by adding an entry to `ENTRIES` in `src/library.tsx`.

## Capture UI frames

```bash
npm run capture
```

This sets up each shot in `captures.json` through the app's dev-router and writes `public/shots/<id>.png`. The scenes import these files. Run it again and the files come out identical.

| Command | What it does |
|---|---|
| `npm run capture` | Writes every shot into `public/shots/` |
| `npm run capture -- --only game` | Writes the named shots only |
| `npm run capture:diff` | Captures into `.capture-diff/` and compares each shot with the committed PNG |

- 🔤 A reveal clip's capture finds the first frame after the send that shows a narration word and writes it as `firstWord` beside the clip in `captures.json`. The typed panel enters on that frame. A diff run reports a moved frame as `CHANGED`.
- 🔎 A diff run prints `same`, `CHANGED` (with the pixel count), `NEW` or `FAILED` per shot, and a failed shot never stops the rest. It exits with code 1 when any shot changed or failed. Run it before a render to catch UI changes.
- 🖥️ The script starts its own Vite server from the repo root on port 5188 and stops it at the end. Use `--port` or `CAPTURE_PORT` for another port. It stops if the port is busy, so it never captures from your own dev server.
- 🔒 File watching is off, so a peer's edit never reloads a capture.
- 🎲 `demo` in `captures.json` fixes the world, the game scene, the random seed and the clock. Each shot sets its view, viewport, theme, palette and device scale (2).
- 📦 Shots are committed as source assets, about 2.5 MB each. Check the size of a new shot before you commit it.
- 🧩 The script needs the repo root's `node_modules` (Playwright and Vite) and its Chromium (`npm run test:e2e:install` at the root).

A shot's `kind` is `page` (navigate and wait for `ready`), `game` (load the demo scene into the game view first) or `clip` (film a live turn, below). Add a shot by adding an entry to `captures.json` and a line in `src/shots.ts`.

Optional fields on a shot:

| Field | Does |
|---|---|
| `subject` | The part of the shot that carries its point, in 0–1 fractions. The render check keeps it in frame (above) |
| `storyboard` | The storyboard capture ID (C01 to C14), for the record |
| `scene` | A game scene file other than the demo one, such as `scripts/fixtures/trailer-chat.json` |
| `world` | A world built from the app's own code instead of the demo world. `tour` is the world the Authoring Tour leaves when you take every example. A `page` shot finds it in the library, for an `editWorld` step |
| `setup` | Names from `scripts/captureSetups.mjs` that replace the shot's network and storage with fixed data (below) |
| `steps` | Moves after the screen is up: `editWorld`, `click`, `link`, `button`, `ask`, `wait` |
| `hide` | CSS selectors the shot hides, where the app has no switch for them, such as the map's travel-rule labels |
| `expect` | Text that must be on screen after the steps, so a shot never saves the wrong state |
| `gifFrame` | The frame every animated GIF on screen holds (default 0), since a GIF plays on its own clock |
| `verify` | `false` skips the game screen's layout check for a shot that is not the demo turn |
| `deferred` | A later ticket's shot. It stays in the list and `npm run capture` skips it; `--only` runs it |

Setups keep every shot off live servers and live AI:

| Setup | Fixes |
|---|---|
| `ageGate`, `tutorialsSeen` | The age attestation and every onboarding popover |
| `communityListings` | The community catalog: the bundled worlds, no counts, from the router's own route |
| `contestListings` | The three entries of the router's canned decided contest, in the catalog |
| `contestEvents` | The contest list: that decided contest alone, so each entry wears one placement badge |
| `desktopEngine` | The desktop bridge, with the built-in engine ready on a loaded model. Nothing loads or downloads |
| `helpAnswer` | The help window's reply, streamed from a fixed text. An ask clip holds it back until it lets it through |

The storyboard's live-data shots (help answer, community grid) are fixed this way. The avatar clip is deferred (Q60) but keeps **Animate Avatar** on and sets `model` (below), so it films the idle animation on a controlled clock if it returns.

### Frozen time and clips

Three kinds of shot control the page clock, so a moving screen comes out the same on every run.

| Field | Does |
|---|---|
| `model` | Films the avatar's idle animation. `model.from` is the second of the animation the clip starts at, and `frames` is the clip's length at 60 fps. |
| `kind: "clip"` | Films one live turn instead of a still. `turn.stats` is the stat reply, `turn.film: "reveal"` films the narration reveal instead of the stat bars, and `frames` is the clip's length at 60 fps. |
| `film: "ask"` | Films the help window answering `ask.question`. Morphie thinks for `ask.thinking` frames, then the answer streams in and she turns to her idle look. |

A model clip holds the model files, pauses the page clock, lets the models load, then runs the clock to `model.from`. It then takes over the page's animation frames: for each film frame it moves the clock one frame (16 or 17 ms, so the frames stay on the 60 fps grid), draws once, and takes a screenshot. The avatar clip is about 0.8 MB.

A clip loads the demo scene before its turn, submits the action, and answers every AI call from fixed text. Once the narration settles, it pauses the page clock and lets the stat reply through. It then pauses every animation that starts, seeks each one frame at a time and takes a screenshot per frame. The frames encode to `public/shots/<id>.mp4`, about 1 MB, with a bit-exact encode.

A reveal clip films the screen before the turn, then pauses the page clock and submits the action. Once the app has read the canned narration, it steps the clock one frame at a time. Each animation the reveal starts is seeked to the clock time since it first showed, so the clip comes from the page clock alone. Calls after the narration never answer, so nothing else lands mid-clip.

An ask clip opens the help window, types the question and pauses the page clock before it sends. The help reply waits. The clock runs on, unfilmed, until Morphie settles into her thinking look, and the clip starts there. After `ask.thinking` frames the reply goes through: the guide-section pick comes whole, and the answer streams about 12 words a second on the page clock, as a live endpoint would.

Each clip prints its motion: the share of pixels each frame changes, ten frames to a line. A frame that changes more than 6 times the clip's median moving frame, and more than 0.2% of the screen, is a jump (`!`). A reveal clip with a jump fails before it encodes. Other clips only print it, since Morphie's change of look is real motion over many frames.

- 📏 A reveal clip records the narration's bottom edge on each frame. A jump that is only that edge growing by one line, or a paragraph gap and a line, is the app's own layout. It prints `~` and passes. Anything else that moves on that frame still counts.
- ✂️ A reveal clip's first step is the send itself, so it never counts as a jump.
- 🔍 `node scripts/clipMotion.mjs .capture-clip/<id>` prints the same series for frames you already have.

- 📝 The turn card (first in W05, T05) plays `narration-clip.mp4` or `narration-clip-tall.mp4`. Its card holds until the reveal ends.
- 🎞️ The stats card (second in W05, T05) plays `stats-clip.mp4`. It holds the first frame, plays the clip from 60 frames after the card rises, then holds the last frame.
- 💬 The Morphie shot (W13) plays `help-clip.mp4` once its card lands, at scene frame 40.
- 🧍 The avatar clip is deferred: no shot plays it since the avatar left the cut (Q60). `npm run capture -- --only avatar-clip` films it again if it returns.
- 🔁 A second run gives the same frames and the same file, so `npm run capture:diff` prints `same`. The frames stay in `.capture-clip/` to compare two runs.
- 🧩 The script runs Vite with `scripts/captureVite.config.mjs`. It adds the real path of the repo's `node_modules` to the files Vite serves, so the stat code's QuickJS runtime also loads in a worktree.

## How it fits together

| Part | File |
|---|---|
| Scene list and timing for each cut | `src/timeline.tsx` |
| The two compositions, the scene library and the sheets | `src/Root.tsx` |
| Scene library entries for the studio | `src/library.tsx` |
| Contact sheet composition and script | `src/sheet.tsx`, `scripts/sheet.mjs` |
| End card scene, with an optional call-to-action pill | `src/scenes/TitleCard.tsx` |
| Scenes: kinetic text, frame card, stack, growing stack, wordmark title | `src/scenes/` |
| Shared parts: the stage, the glass card, the camera inside it, the headline and pills, the typed panel, and the wordmark | `src/parts/` |
| The opening card's goo wordmark: the app's first-run intro (`src/components/IntroSequence.tsx`), driven by the frame, in the intro's own font | `src/parts/GooWordmark.tsx` |
| Where each card sits per layout | `src/poses.ts` |
| Enter and exit timing, and the springs | `src/motion.ts` |
| The reading bar and each line's reading time | `src/reading.ts` |
| Transitions | `src/transitions.tsx` |
| Fonts, type roles and colors | `src/theme.ts` |
| Capture list and the demo world, scene and seed | `captures.json` |
| Capture and diff script | `scripts/capture.mjs` |
| Captured UI shots | `public/shots/` |

- 📐 A scene gets a `layout` (`wide` or `tall`) and its length in frames. It places its own content for each layout.
- ⏱️ Timing is in frames at 60 fps. A join overlaps the two scenes it connects.
- 🔤 Fonts load through Remotion's Google Fonts loader, which holds each frame until the fonts are ready.
- 🔇 The trailer is silent for now.
