import { afterEach, describe, expect, it } from 'vitest';
import { applyElementStackSwitch, ELEMENT_STACKS_SWITCH } from './elementStacks';

const THIS_FILE = 'setup.elementStacks.test';

/** The stack React recorded where the element was made. */
const stackOf = (element: unknown) => (element as { _debugStack: Error })._debugStack;

describe('element stacks in tests', () => {
  afterEach(() => applyElementStackSwitch());

  it.skipIf(process.env[ELEMENT_STACKS_SWITCH] === '1')('records no stack for an element made in a test', () => {
    const first = <div />;
    const second = <span />;
    expect(String(stackOf(first).stack)).not.toContain(THIS_FILE);
    expect(stackOf(first)).toBe(stackOf(second));
  });

  it('records the stack again with the switch on', () => {
    applyElementStackSwitch({ [ELEMENT_STACKS_SWITCH]: '1' });
    const first = <div />;
    const second = <span />;
    expect(String(stackOf(first).stack)).toContain(THIS_FILE);
    expect(stackOf(first)).not.toBe(stackOf(second));
  });
});
