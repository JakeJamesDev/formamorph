import { describe, expect, it } from 'vitest';
import { AVATAR_STEP_CEILING, avatarStep } from './avatarStep';

describe('avatarStep', () => {
  it('passes the ceiling, not the stall, after a long frame', () => {
    expect(avatarStep(0.9, false)).toBe(AVATAR_STEP_CEILING);
    expect(avatarStep(0.9, false)).toBeLessThan(0.2);
  });

  it('passes real time unchanged at 20-30 fps', () => {
    expect(avatarStep(1 / 20, false)).toBe(1 / 20);
    expect(avatarStep(1 / 30, false)).toBe(1 / 30);
    expect(avatarStep(1 / 60, false)).toBe(1 / 60);
  });

  it('feeds zero while paused, however long the frame', () => {
    expect(avatarStep(0.9, true)).toBe(0);
    expect(avatarStep(0.01, true)).toBe(0);
  });
});
