import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ENGLISH, i18n } from './instance';
import { LazyNamespaceGate } from './LazyNamespaces';

const PLAY = structuredClone(i18n.getResourceBundle(ENGLISH, 'play') as object);

// The loader reads a removed bundle again; this puts the real one back, whatever it read.
afterEach(() => {
  i18n.removeResourceBundle(ENGLISH, 'play');
  i18n.addResourceBundle(ENGLISH, 'play', PLAY);
});

describe('a screen group gate', () => {
  it('renders nothing until its English text is in, then its children', async () => {
    i18n.removeResourceBundle(ENGLISH, 'play');
    render(<LazyNamespaceGate namespaces={['play']}><p>Game view</p></LazyNamespaceGate>);
    expect(screen.queryByText('Game view')).toBeNull();
    expect(await screen.findByText('Game view')).toBeInTheDocument();
    expect(i18n.hasResourceBundle(ENGLISH, 'play')).toBe(true);
  });

  it('keeps its children mounted across a language switch', async () => {
    render(<LazyNamespaceGate namespaces={['play']}><p>Game view</p></LazyNamespaceGate>);
    const shown = screen.getByText('Game view');
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    expect(screen.getByText('Game view')).toBe(shown);
  });
});
