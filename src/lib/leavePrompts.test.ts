import { describe, expect, it } from 'vitest';
import { CLOSE_APP_PROMPT, CLOSE_APP_TITLE } from './leavePrompts';

describe('the close-app title the Formaquestion prompt reads', () => {
  it('equals the English title the player sees', () => {
    expect(CLOSE_APP_PROMPT.title).toBe(CLOSE_APP_TITLE);
  });
});
