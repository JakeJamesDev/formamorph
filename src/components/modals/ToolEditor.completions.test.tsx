import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { startCompletion } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { cardWorldNames } from '@/lib/statCodeBoxOptions';
import { TABLE_WORLD } from '@/test/scriptNameTable';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { WorldToolCodeArea } from './ToolEditor';

const worldCode = { names: cardWorldNames(TABLE_WORLD) };

const box = (code: string, names = worldCode) => (
  <WorldToolCodeArea tool={scriptWorldTool('t', 'Tool', code)} worldCode={names} onChange={() => {}} />
);

const labelsFor = async (code: string, later?: typeof worldCode) => {
  const { rerender } = render(box(code));
  const view = await waitFor(() => {
    const found = EditorView.findFromDOM(document.querySelector<HTMLElement>('.cm-editor')!);
    expect(found).toBeTruthy();
    return found!;
  });
  if (later) rerender(box(code, later));
  view.dispatch({ selection: { anchor: code.length } });
  view.focus();
  startCompletion(view);
  return waitFor(() => {
    const labels = [...document.querySelectorAll('.cm-tooltip-autocomplete .cm-completionLabel')].map((label) => label.textContent);
    expect(labels.length).toBeGreaterThan(0);
    return labels;
  });
};

describe('a World Tool’s script box', () => {
  it.each([
    // A name with a space cannot follow a dot.
    ['return items.', ['Torch']],
    ['return items["', ['Iron Sword', 'Torch']],
    ['return currencies.', ['Gold']],
    ['return effects.', ['Poisoned']],
    ['return skills.', ['Tracking']],
    ['return options.', ['Gore']],
  ])('suggests the world’s names after %s', async (code, names) => {
    expect((await labelsFor(code)).sort()).toEqual(names);
  });

  it('suggests an item added after the box opened', async () => {
    const items = [...TABLE_WORLD.items!, { ...TABLE_WORLD.items![0], id: 'lamp', name: 'Lamp' }];
    expect((await labelsFor('return items.', { names: cardWorldNames({ ...TABLE_WORLD, items }) })).sort()).toEqual(['Lamp', 'Torch']);
  });
});
