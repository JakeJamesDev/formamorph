import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CollapseAllButton, TreeCollapseAllButton } from './CollapseAllButton';
import { ListAddButton } from './ListToolbar';
import { OPEN_TREE } from './treeCollapse';

/** The size and outline classes a control draws with. */
const look = (el: HTMLElement) => el.className.split(/\s+/).filter((c) => /^(h|w)-\d/.test(c) || /^border(-|$)/.test(c)).sort();

describe('TreeCollapseAllButton', () => {
  it('matches the toolbar add button in size and outline, while a card header keeps the small icon', () => {
    render(
      <>
        <ListAddButton label="Add to Traits" />
        <TreeCollapseAllButton collapse={{ noun: 'traits', parents: ['g1'], state: { value: OPEN_TREE, update: () => {}, reveal: () => {} } }} shown />
        <CollapseAllButton anyOpen noun="values" onClick={() => {}} />
      </>,
    );
    const add = screen.getByRole('button', { name: 'Add to Traits' });
    const [tree, card] = screen.getAllByRole('button').filter((b) => b !== add);
    const size = (el: HTMLElement) => look(el).filter((c) => /^(h|w)-/.test(c));
    expect(size(tree)).toEqual(size(add));
    expect(look(tree)).toContain('border-input');
    expect(size(card)).toEqual(['h-6', 'w-6']);
  });
});
