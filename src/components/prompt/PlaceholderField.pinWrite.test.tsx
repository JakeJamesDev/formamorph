import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  $getRoot, $getSlot, $isElementNode, $isTextNode, getNearestEditorFromDOMNode,
} from 'lexical';
import PlaceholderField from './PlaceholderField';
import { $isVariableNode } from './VariableNode';
import { VALUE_SLOT } from './openValueContext';
import { EditorPreviewRollsProvider } from '@/contexts/EditorPreviewRollsContext';
import { AuthoredWorldContext, createAuthoredWorldStore, GameDataActionsContext } from '@/contexts/authoredWorldStore';
import type { GameDataActions } from '@/contexts/GameDataContext';
import { PlaceholderStoreProvider, placeholderStore } from '@/contexts/PlaceholderStoreContext';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Placeholder, Trait } from '@/types';

vi.mock('@/components/game/MarkdownRenderer', () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <div data-testid="md">{text}</div>,
}));

const ghost: Placeholder = { id: 'ghost', name: 'Ghost', values: [] };
const sworn = {
  id: 'sworn', name: 'Sworn', playerDescription: 'Old', placeholderPins: [{ placeholderId: 'ghost', value: 'Oathshade' }],
} as unknown as Trait;
const TEXT = `A ${encodePlaceholderToken({ id: 'ghost', mode: 'world', placementId: 'p1' })} stirs.`;

const random = vi.spyOn(Math, 'random');
beforeEach(() => { localStorage.clear(); random.mockReturnValue(0); });
afterEach(() => random.mockReset());

/** Replace the open value's text the way typing does. */
const typeInValue = (text: string) => act(async () => {
  const editor = getNearestEditorFromDOMNode(screen.getByRole('textbox'))!;
  editor.update(() => {
    const para = $getRoot().getFirstChild();
    const chip = $isElementNode(para) ? para.getChildren().find($isVariableNode) : undefined;
    const box = chip && $getSlot(chip, VALUE_SLOT);
    const node = $isElementNode(box) ? box.getAllTextNodes()[0] : undefined;
    if (!$isTextNode(node)) throw new Error('no value text');
    node.setTextContent(text).select(text.length, text.length);
  }, { discrete: true });
});

describe('a pin write from a field', () => {
  it('keeps an edit to its source that drew nothing', async () => {
    const store = createAuthoredWorldStore();
    store.set('traits', [sworn]);
    const actions = {
      updateTrait: (next: Trait) => store.set('traits', (prev) => prev.map((t) => (t.id === next.id ? next : t))),
    } as unknown as GameDataActions;
    render(
      <AuthoredWorldContext.Provider value={store}>
        <GameDataActionsContext.Provider value={actions}>
          <PlaceholderStoreProvider value={placeholderStore([ghost], () => {})}>
            <EditorPreviewRollsProvider>
              <PlaceholderField value={TEXT} onChange={() => {}} placeholders={[ghost]} />
            </EditorPreviewRollsProvider>
          </PlaceholderStoreProvider>
        </GameDataActionsContext.Provider>
      </AuthoredWorldContext.Provider>,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Values' }));

    // The pins and the name are the same, so the field renders nothing for this write.
    act(() => { store.set('traits', (prev) => prev.map((t) => ({ ...t, playerDescription: 'New' }))); });
    await typeInValue('Oathshadow');

    expect(store.get('traits')[0]).toMatchObject({
      playerDescription: 'New', placeholderPins: [{ placeholderId: 'ghost', value: 'Oathshadow' }],
    });
  });
});
