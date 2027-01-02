import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DictionaryStoreProvider } from './DictionaryStoreContext';
import { useDictionaryCalls } from './dictionaryStoreHooks';
import { PlaceholderScopeProvider, PlaceholderStoreProvider, placeholderStore } from './PlaceholderStoreContext';
import { usePlaceholderCalls, usePlaceholderCallsOptional } from './placeholderStoreHooks';
import { useStatEditorText } from '@/lib/useStatEditorWorld';
import type { PlaceholderHome } from '@/lib/placeholderHomes';
import type { Placeholder } from '@/types';

const town: Placeholder = { id: 'town', name: 'Town', values: [] };

describe('a store hidden with null', () => {
  const hidden = ({ children }: { children: ReactNode }) => (
    <DictionaryStoreProvider value={null}>
      <PlaceholderStoreProvider value={null}>{children}</PlaceholderStoreProvider>
    </DictionaryStoreProvider>
  );

  it('gives no calls', () => {
    expect(renderHook(() => usePlaceholderCallsOptional(), { wrapper: hidden }).result.current).toBeNull();
    expect(() => renderHook(() => useDictionaryCalls(), { wrapper: hidden })).toThrow('DictionaryStoreProvider');
  });
});

describe('a store narrowed to one owner', () => {
  it('creates a placeholder in that owner’s list', () => {
    const scope = { kind: 'entity', ownerId: 'albus' } as PlaceholderHome;
    const addPlaceholder = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PlaceholderStoreProvider value={{ ...placeholderStore([], () => {}), addPlaceholder }}>
        <PlaceholderScopeProvider scope={scope}>{children}</PlaceholderScopeProvider>
      </PlaceholderStoreProvider>
    );

    renderHook(() => usePlaceholderCalls(), { wrapper }).result.current.addPlaceholder(town);

    expect(addPlaceholder).toHaveBeenCalledWith(town, scope);
  });
});

describe('the stat editor off world', () => {
  it('names its chips with the item’s placeholders', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PlaceholderStoreProvider value={placeholderStore([town], () => {})}>{children}</PlaceholderStoreProvider>
    );

    expect(renderHook(() => useStatEditorText(), { wrapper }).result.current.placeholders).toEqual([town]);
  });
});
