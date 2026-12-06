import { describe, expect, it } from 'vitest';
import { TOUR_STEPS } from './steps';

// A step's fixed English title feeds the surface labels and the help prompt; the author reads `heading()`.
describe('tour step titles', () => {
  it.each(TOUR_STEPS.map((step) => [step.id, step.title, step] as const))('%s reads its fixed title in English', (_id, title, step) => {
    expect(step.heading()).toBe(title);
  });
});
