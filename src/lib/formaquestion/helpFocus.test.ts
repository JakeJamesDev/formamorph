// @vitest-environment jsdom
import { render, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import type { Placeholder } from '@/types';
import { createHelpFocusRegistry, focusOn, helpFocus, useHelpFocus, type HelpFocus } from './helpFocus';

const courage: HelpFocus = { kind: 'stat', id: 'courage', name: 'Courage' };
const brave: HelpFocus = { kind: 'trait', id: 'brave', name: 'Brave' };

describe('the help focus registry', () => {
  it('holds no focus until a panel registers, and the greatest place wins whatever registered last', () => {
    const registry = createHelpFocusRegistry();
    expect(registry.get()).toBeUndefined();
    const leaveTrait = registry.register(brave, 2);
    const leaveStat = registry.register(courage, 1);
    expect(registry.get()).toBe(brave);
    leaveTrait();
    expect(registry.get()).toBe(courage);
    leaveStat();
    expect(registry.get()).toBeUndefined();
  });

  it('removes the right focus when an older one leaves first, once', () => {
    const registry = createHelpFocusRegistry();
    const leaveStat = registry.register(courage, 1);
    registry.register(brave, 2);
    leaveStat();
    leaveStat();
    expect(registry.get()).toBe(brave);
  });
});

describe('the focus hook', () => {
  it('registers while mounted, follows a rename, keeps an item with no name, and clears on unmount', () => {
    const panel = renderHook(({ focus }) => useHelpFocus(focus), { initialProps: { focus: courage as HelpFocus | undefined } });
    expect(helpFocus.get()).toEqual(courage);
    panel.rerender({ focus: { ...courage, name: 'Nerve' } });
    expect(helpFocus.get()).toEqual({ ...courage, name: 'Nerve' });
    panel.rerender({ focus: undefined });
    expect(helpFocus.get()).toBeUndefined();
    panel.rerender({ focus: { ...courage, name: '' } });
    expect(helpFocus.get()).toEqual({ ...courage, name: '' });
    panel.rerender({ focus: brave });
    panel.unmount();
    expect(helpFocus.get()).toBeUndefined();
  });

  it('keeps the nested panel in focus when both mount at once and when the host renames', () => {
    const Panel = ({ focus, nested }: { focus: HelpFocus; nested?: ReactNode }) => {
      useHelpFocus(focus);
      return nested;
    };
    const tree = (host: HelpFocus) => createElement(Panel, { focus: host, nested: createElement(Panel, { focus: brave }) });
    const view = render(tree(courage));
    expect(helpFocus.get()).toEqual(brave);
    view.rerender(tree({ ...courage, name: 'Nerve' }));
    expect(helpFocus.get()).toEqual(brave);
    view.unmount();
    expect(helpFocus.get()).toBeUndefined();
  });
});

describe('the focus of an item', () => {
  it('keeps the stored name, and adds the shown name of a name that holds a chip', () => {
    const order: Placeholder = { id: 'ph-order', name: 'Order', values: phValues(['Ash', 'Salt']) };
    const name = `Knight of ${encodePlaceholderToken({ id: 'ph-order', mode: 'world', placementId: 'p1' })}`;
    expect(focusOn('trait', { id: 't', name }, [order])).toEqual({ kind: 'trait', id: 't', name, shownName: 'Knight of {Order}' });
    expect(focusOn('trait', { id: 't', name: 'Brave' }, [order])).toEqual({ kind: 'trait', id: 't', name: 'Brave' });
    expect(focusOn('script', { id: 's' })).toEqual({ kind: 'script', id: 's', name: '' });
  });
});
