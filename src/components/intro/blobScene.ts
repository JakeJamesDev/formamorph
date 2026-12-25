import { INTRO_FONT_BASE64, INTRO_FONT_FAMILY } from '@/lib/introFont';
import { clamp01, easeOut } from './easing';
import { addCanvas, NEVER_OPAQUE, type IntroColors, type IntroLayers, type IntroPace, type IntroScene } from './introScene';

const WORD = 'Formamorph';
/** The logo splits after "Forma": plain letters, then "morph" in the gradient. */
const FORMA_LENGTH = 5;
const CINE = { kickerDone: 1400, genesis: 1750, popcorn: 3400, magnet: 4400, disperse: 7900, end: 8700 };
const SNAP = { kickerDone: 80, genesis: 80, popcorn: 800, magnet: 1600, disperse: 3500, end: 4300 };

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
/** Springy pop: grow with an overshoot bulge, then a damped jelly wobble that settles to 1. */
const springScale = (age: number, dur: number) => {
  if (age <= 0) return 0;
  const s = age / dur;
  if (s < 1) return easeOut(s) * (1 + Math.sin(s * Math.PI) * 0.5);
  return 1 + Math.exp(-(s - 1) * 3.2) * Math.sin((s - 1) * 13) * 0.17;
};
const fontOf = (px: number) => `700 ${px}px '${INTRO_FONT_FAMILY}','Cascadia Code',ui-monospace,Consolas,monospace`;

interface Blob { x: number; y: number; px: number; py: number; r: number; seed: number; jig: number; rank: number; morph: boolean }

/** The metaball filter: blur, then an alpha threshold. */
function addGooFilter(layer: HTMLElement) {
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const svg = make('svg', { width: '0', height: '0', class: 'absolute', 'aria-hidden': 'true' });
  const filter = make('filter', { id: 'fm-intro-goo' });
  const blur = make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: '6', result: 'b' });
  filter.append(blur, make('feColorMatrix', { in: 'b', mode: 'matrix', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11' }));
  svg.append(filter);
  layer.append(svg);
  return { svg, blur };
}

/**
 * A field of gooey blobs popcorns in, magnetizes into place, and merges into chunky liquid letters that spell
 * "Formamorph", then scatters as it hands off to the menu underneath.
 *
 * One canvas behind the metaball filter, plus the real letterforms drawn onto the goo so they read crisply while
 * still liquefying at the edges. Each blob takes the color of the letter it lands in.
 */
export async function createBlobScene(layers: IntroLayers, pace: IntroPace): Promise<IntroScene> {
  // Sampling the letters needs the puffy face ready, or it silently falls back to mono.
  await new FontFace(INTRO_FONT_FAMILY, `url(data:font/woff2;base64,${INTRO_FONT_BASE64})`, { weight: '700' })
    .load()
    .then((font) => { document.fonts.add(font); })
    .catch(() => {});

  const canvas = addCanvas(layers.under);
  const context = canvas.getContext('2d');
  if (!context) { canvas.remove(); throw new Error('No 2D canvas'); }
  const goo = context;
  const { svg, blur } = addGooFilter(layers.under);
  canvas.style.filter = 'url(#fm-intro-goo)';

  const { root, kicker, kickerText, caret, welcome } = layers;
  const cine = pace === 'cine', times = cine ? CINE : SNAP;
  let W = 0, H = 0;
  let blobs: Blob[] = [];
  let title = { y: 0, font: '', morphFrom: 0, morphTo: 0, glyphs: [] as { ch: string; x: number }[] };

  const buildTargets = () => {
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const o = off.getContext('2d');
    if (!o) return;
    o.textBaseline = 'middle'; o.textAlign = 'left';
    // Fit the title to width (proportional face is wide); tight tracking buys size without welding letters.
    const chars = WORD.split('');
    let tracking = 0, widths: number[] = [], textW = 0, fs = Math.min(H * 0.46, 220);
    for (let fit = 0; fit < 16; fit++) {
      o.font = fontOf(fs);
      tracking = fs * 0.05;
      widths = chars.map((ch) => o.measureText(ch).width);
      textW = widths.reduce((a, w) => a + w, 0) + tracking * (chars.length - 1);
      if (textW <= W * 0.94 || fs <= 28) break;
      fs *= (W * 0.94) / textW;
    }
    const startX = (W - textW) / 2, midY = H * 0.55;
    title = { y: midY, font: fontOf(fs), morphFrom: startX, morphTo: startX + textW, glyphs: [] };
    o.fillStyle = '#fff';
    let adv = startX;
    chars.forEach((ch, i) => {
      if (i === FORMA_LENGTH) title.morphFrom = adv;
      o.fillText(ch, adv, midY);
      title.glyphs.push({ ch, x: adv });
      adv += widths[i] + tracking;
    });

    const img = o.getImageData(0, 0, W, H).data;
    const step = Math.max(6, Math.round(fs * 0.085));
    blur.setAttribute('stdDeviation', (step * 0.3).toFixed(2));
    const cx = W / 2, cy = midY;
    const pts: { x: number; y: number; d: number }[] = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (img[(y * W + x) * 4 + 3] > 128) {
          const px = x + (Math.random() - 0.5) * step * 0.22;
          const py = y + (Math.random() - 0.5) * step * 0.22;
          pts.push({ x: px, y: py, d: ((px - cx) * (px - cx) + (py - cy) * (py - cy)) * (0.6 + Math.random() * 0.8) });
        }
      }
    }
    pts.sort((a, b) => a.d - b.d);
    const n = Math.max(1, pts.length);
    blobs = pts.map((p, i) => {
      const a = Math.random() * Math.PI * 2;
      let dd = fs * (0.12 + Math.random() * 0.45);
      if (Math.random() < 0.22) dd *= 1.9;
      // Tight, lean size range so the field reads as goo (no dust, no boulders) and doesn't flood counters.
      let rr = step * (0.5 + Math.random() * Math.random() * 0.55);
      if (Math.random() < 0.08) rr *= 1.4;
      return {
        x: p.x, y: p.y,
        px: p.x + Math.cos(a) * dd, py: p.y + Math.sin(a) * dd,
        r: rr, seed: Math.random() * 100, jig: step * (0.14 + Math.random() * 0.18), rank: i / n,
        morph: p.x >= title.morphFrom,
      };
    });
    // First kernel grows from dead center; medium radius so it survives the goo threshold solo (won't vanish).
    if (blobs.length) { blobs[0].px = cx; blobs[0].py = midY; blobs[0].r = step * 0.9; }
  };

  const morphFill = ({ stops }: IntroColors) => {
    const g = goo.createLinearGradient(title.morphFrom, 0, title.morphTo, 0);
    g.addColorStop(0, stops[0]);
    g.addColorStop(0.55, stops[1]);
    g.addColorStop(1, stops[2]);
    return g;
  };
  const drawGoo = (x: number, y: number, r: number) => {
    if (r < 0.5) return;
    goo.beginPath(); goo.arc(x, y, r, 0, Math.PI * 2); goo.fill();
  };
  // Real letterforms on the goo layer — the filter liquefies their edges; alpha ramps through the
  // threshold so the word swells in from the blob core, reading as the goo setting rather than text fading.
  const drawWord = (alpha: number, t: number, forma: string, morph: CanvasGradient) => {
    if (alpha <= 0 || !title.glyphs.length) return;
    goo.save();
    goo.globalAlpha = alpha;
    goo.font = title.font;
    goo.textBaseline = 'middle'; goo.textAlign = 'left';
    const wx = Math.sin(t / 430) * 1.2, wy = Math.cos(t / 310) * 1.4;
    title.glyphs.forEach((g, i) => {
      goo.fillStyle = i < FORMA_LENGTH ? forma : morph;
      goo.fillText(g.ch, g.x + wx + Math.sin(t / 350 + i) * 0.8, title.y + wy + Math.cos(t / 280 + i * 1.7) * 1.0);
    });
    goo.restore();
  };

  const drawKicker = (t: number, gone: number) => {
    if (!cine) return;
    kickerText.textContent = welcome.slice(0, Math.round(clamp01(t / 1000) * welcome.length));
    caret.style.opacity = t < 1000 ? '1' : '0';
    const up = clamp01((t - 1000) / 400);
    kicker.style.transform = `translateY(${up * -H * 0.16}px)`;
    kicker.style.opacity = String(gone > 0 ? (1 - easeOut(gone)) * 0.7 : 0.4 + 0.6 * clamp01(t / 350) - up * 0.15);
  };

  return {
    length: times.end,
    paintsPage: false,

    resize(width, height) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = width; H = height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      goo.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildTargets();
    },

    draw(t, colors) {
      goo.clearRect(0, 0, W, H);
      const morph = morphFill(colors);
      const firstBornAt = cine ? times.kickerDone : 0;
      const restStart = cine ? times.genesis : 0;
      const restWin = times.popcorn - restStart;
      const magRaw = clamp01((t - times.popcorn) / (times.magnet - times.popcorn));
      const gone = clamp01((t - times.disperse) / (times.end - times.disperse));

      // Fade the whole overlay (opaque backdrop + scattering goo) out on hand-off, so it dissolves smoothly
      // into the real menu underneath instead of popping away when the component unmounts at the end.
      root.style.opacity = String(Math.min(NEVER_OPAQUE, 1 - easeOut(gone)));
      drawKicker(t, gone);

      const popMs = cine ? 300 : 140;
      const dp = easeOut(gone);
      blobs.forEach((b, i) => {
        const bornAt = i === 0 ? firstBornAt : restStart + restWin * (0.03 + 0.9 * b.rank);
        const age = t - bornAt;
        if (age <= 0) return;

        const m = easeInOut(clamp01((magRaw - b.rank * 0.35) / 0.65));
        const jig = b.jig * (1 - 0.82 * m);
        let x = b.px + (b.x - b.px) * m + Math.sin(t / 280 + b.seed) * jig;
        let y = b.py + (b.y - b.py) * m + Math.cos(t / 320 + b.seed * 1.3) * jig;
        let r = b.r * springScale(age, i === 0 ? popMs * 1.6 : popMs) * (1 - 0.18 * m);

        if (dp > 0) {
          const ox = b.x - W / 2, oy = b.y - title.y, ol = Math.hypot(ox, oy) || 1;
          x += (ox / ol) * dp * H * 0.45 + (Math.random() - 0.5) * dp * 5;
          y += (oy / ol) * dp * H * 0.3;
          r *= 1 - dp;
        }
        goo.fillStyle = b.morph ? morph : colors.foreground;
        drawGoo(x, y, r);
      });

      // Word materializes across the whole magnetize+hold (imperceptibly slow), then cuts instantly on hand-off.
      const solid = easeInOut(clamp01((t - times.popcorn) / (times.disperse - times.popcorn)));
      if (t < times.disperse) drawWord(solid, t, colors.foreground, morph);
    },

    drawStill(colors) {
      goo.clearRect(0, 0, W, H);
      kicker.style.transform = `translateY(${-H * 0.16}px)`;
      kicker.style.opacity = '0.7';
      kickerText.textContent = welcome;
      caret.style.opacity = '0';
      const morph = morphFill(colors);
      for (const b of blobs) {
        goo.fillStyle = b.morph ? morph : colors.foreground;
        drawGoo(b.x, b.y, b.r * 0.8);
      }
      drawWord(1, 0, colors.foreground, morph);
    },

    dispose() {
      canvas.remove();
      svg.remove();
    },
  };
}
