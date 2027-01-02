import { INTRO_FONT_BASE64, INTRO_FONT_FAMILY } from '@/lib/introFont';
import { createInkColors, type InkColors } from '../color';
import { createColorReader } from '../introColors';
import { addCanvas, type IntroLayers, type IntroPace, type IntroScene } from '../introScene';
import { BookStage, type Piece, type Surface } from './bookStage';
import type { PaperColors } from './cutouts';
import { PLANS, poseAt, stillTime } from './choreography';
import { BOARD_FACES, boardFaces, foldSheet, lifts } from './fold';
import { paintCover, paintRipples, paintSheet, paperColors, SPREADS } from './spreads';

/** The two covers and the pages between them. */
const COVER = 0.022, PAGE = 0.0015;

const pause = () => new Promise((done) => { setTimeout(done, 0); });

/**
 * A pop-up book opens on a forest. Each page that turns changes what stands on it: the moon turns into the sun and
 * then into rays, and a cottage turns into a ship. "Formamorph" stands up last, and the page after it turns into the
 * menu. A replay opens on the sea.
 *
 * Every frame is a function of time alone. Rejects when the device cannot draw it. `onLost` runs when the device
 * drops the graphics context.
 */
export async function createPopupBookScene(layers: IntroLayers, pace: IntroPace, onLost: () => void): Promise<IntroScene> {
  const { kicker, kickerText, caret, welcome } = layers;
  document.fonts.add(await new FontFace(INTRO_FONT_FAMILY, `url(data:font/woff2;base64,${INTRO_FONT_BASE64})`, { weight: '700' }).load());
  const canvas = addCanvas(layers.under), brush = document.createElement('canvas');
  const plan = PLANS[pace], { spreads } = plan, last = spreads.length, inkColors = createInkColors();
  let disposed = false, stage: BookStage | null = null;
  const dispose = () => {
    disposed = true;
    canvas.remove();
    stage?.dispose();
  };
  canvas.addEventListener('webglcontextlost', () => { if (!disposed) onLost(); });

  try {
    const book = stage = new BookStage(canvas);
    const cover = book.makePrint(), ripples = book.makePrint();
    const sheets = spreads.map((name) => SPREADS[name].map((sheet) => ({ sheet, print: book.makePrint() })));
    let painted: InkColors | null = null, paper: PaperColors;

    /** Paints every print for a theme, one at each step. */
    const paint = function* (ink: InkColors) {
      paper = paperColors(ink);
      const jobs: [WebGLTexture, () => void][] = [
        [cover, () => paintCover(brush, paper)],
        [ripples, () => paintRipples(brush, paper)],
        ...sheets.flat().map(({ sheet, print }): [WebGLTexture, () => void] => [print, () => paintSheet(brush, sheet, paper)]),
      ];
      for (const [print, draw] of jobs) {
        draw();
        book.print(print, brush);
        yield;
      }
      painted = ink;
    };

    const boardSurface = (i: number, face: (typeof BOARD_FACES)[number], alpha: number): Surface => {
      const page = (name: (typeof spreads)[number]): Surface => (name === 'sea' ? { print: ripples } : { color: paper.pages[name] });
      if (face === 'top') return i === 0 ? { print: cover } : page(spreads[i - 1]);
      if (face !== 'bottom') return { color: paper.block };
      // The back of the last page is blank paper. It thins out to a hole, and the menu shows through it.
      return i === last ? { color: paper.pages.name, alpha } : page(spreads[i]);
    };

    const drawAt = (t: number, ink: InkColors) => {
      // The theme changed during the intro.
      if (ink !== painted) for (const step of paint(ink)) void step;
      const pose = poseAt(t, plan, book.aspect), thick = pose.angles.map((_, i) => (i === 0 || i === last ? COVER : PAGE)), lift = lifts(pose.angles, thick);
      const side = (i: number) => ({ angle: pose.angles[i], lift: lift[i], thick: thick[i] });
      const pieces: Piece[] = pose.angles.flatMap((angle, i) => boardFaces(angle, lift[i], thick[i]).map((quad, n) => ({
        quad, across: BOARD_FACES[n] === 'bottom' ? [1, 0] as const : undefined, ...boardSurface(i, BOARD_FACES[n], pose.paper),
      })));
      sheets.forEach((stack, i) => {
        // A closed spread shows nothing.
        if (pose.angles[i] - pose.angles[i + 1] <= 0.02) return;
        stack.forEach(({ sheet, print }, n) => {
          const [left, right] = foldSheet(sheet, side(i), side(i + 1), pose.sway[i] * (0.7 + 0.3 * Math.sin(n * 2.3)));
          const surface = { print, cut: true, plain: sheet.plain };
          pieces.push({ quad: left, across: [0, 0.5], ...surface }, { quad: right, across: [0.5, 1], ...surface });
        });
      });
      book.draw(pieces, pose.eye, pose.target, paper.shadow * pose.shadow, ink);
      return pose;
    };
    const showKicker = (opacity: number) => {
      kickerText.textContent = welcome;
      caret.style.opacity = '0';
      kicker.style.top = '7%';
      kicker.style.opacity = String(opacity * 0.75);
    };

    // One print at a time, so the page stays responsive during the wait.
    for (const step of paint(inkColors(createColorReader()()))) {
      void step;
      await pause();
    }

    let warm = false;
    return {
      length: plan.end * 1000,
      paintsPage: true,

      resize(width, height) {
        book.resize(width, height);
        if (!warm && painted) drawAt(0, painted);
        warm = true;
      },

      draw(ms, colors) {
        const { kicker: opacity } = drawAt(ms / 1000, inkColors(colors));
        if (pace === 'cine') showKicker(opacity);
      },

      drawStill(colors) {
        drawAt(stillTime(plan), inkColors(colors));
        if (pace === 'cine') showKicker(1);
      },

      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
