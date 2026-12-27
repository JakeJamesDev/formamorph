import { INTRO_FONT_BASE64, INTRO_FONT_FAMILY } from '@/lib/introFont';
import { createInkColors } from '../color';
import { smooth, span } from '../easing';
import { openStage } from '../flatStage';
import type { IntroLayers, IntroPace, IntroScene } from '../introScene';
import { choreograph, PLANS } from './choreography';
import { FlatLiquidStage } from './flatLiquidStage';
import { GlLiquidStage } from './glLiquidStage';
import type { LiquidStage } from './liquidStage';
import { measureShapes } from './shapes';

/**
 * A living drop tries on a castle, a fox and a hero. The hero bursts, its pieces pull together as "Formamorph", and
 * the jelly name bursts over the menu. A replay goes straight to the hero.
 *
 * Every frame is a function of time alone. `flat` draws it without the graphics card, as does a device that has none.
 * Rejects when the device cannot draw it. `onLost` runs when the device drops the graphics context.
 */
export async function createShapeshifterScene(layers: IntroLayers, pace: IntroPace, onLost: () => void, flat = false): Promise<IntroScene> {
  const { kicker, kickerText, caret, welcome } = layers;
  document.fonts.add(await new FontFace(INTRO_FONT_FAMILY, `url(data:font/woff2;base64,${INTRO_FONT_BASE64})`, { weight: '700' }).load());
  const shapes = measureShapes();
  const { canvas, stage } = openStage<LiquidStage>(layers.under, flat, (on) => new GlLiquidStage(on, shapes), (on) => new FlatLiquidStage(on, shapes));
  const moves = choreograph(stage, shapes);
  let disposed = false;
  canvas.addEventListener('webglcontextlost', () => { if (!disposed) onLost(); });

  const plan = PLANS[pace], inkColors = createInkColors();
  let warm = false;
  const showKicker = (opacity: number) => {
    kickerText.textContent = welcome;
    caret.style.opacity = '0';
    // Above the F's top, and above the hero's head.
    kicker.style.top = `calc(50% - ${Math.max(190 * stage.scale + 54, moves.heroTop() * stage.scale + 50)}px)`;
    kicker.style.opacity = String(opacity * 0.7);
  };

  return {
    length: plan.end * 1000,
    paintsPage: true,

    resize(width, height) {
      stage.resize(width, height);
      if (!warm) stage.warmUp();
      warm = true;
    },

    draw(ms, colors) {
      const t = ms / 1000;
      stage.draw(moves.pose(t, plan), inkColors(colors));
      if (pace === 'cine') showKicker(smooth(span(t, 0.95, 1.4)) * (1 - smooth(span(t, plan.blow - 0.05, plan.blow + 0.25))));
    },

    drawStill(colors) {
      // The name has settled, and has not shivered yet.
      stage.draw(moves.pose(PLANS.cine.shiver - 0.02, PLANS.cine), inkColors(colors));
      if (pace === 'cine') showKicker(1);
    },

    dispose() {
      disposed = true;
      canvas.remove();
      stage.dispose();
    },
  };
}
