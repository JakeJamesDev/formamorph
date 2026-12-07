import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BackendModule } from 'i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ENGLISH, i18n } from './instance';
import { LazyNamespaceGate } from './LazyNamespaces';

const PLAY = structuredClone(i18n.getResourceBundle(ENGLISH, 'play') as object);

/** Fails the next `times` reads of an English bundle, as a chunk that does not download; later reads load. */
const failEnglishReads = (times: number) => {
  const backend = i18n.services.backendConnector.backend as BackendModule;
  const real = backend.read.bind(backend);
  let failed = 0;
  return vi.spyOn(backend, 'read').mockImplementation((language, namespace, done) => {
    if (language === ENGLISH && failed < times) {
      failed += 1;
      done(new Error('Chunk failed to load'), false);
    } else real(language, namespace, done);
  });
};

// The loader reads a removed bundle again; this puts the real one back, whatever it read.
afterEach(() => {
  vi.restoreAllMocks();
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

  it('retries a failed load once by itself and renders its children when the retry loads', async () => {
    i18n.removeResourceBundle(ENGLISH, 'play');
    const read = failEnglishReads(1);
    render(<LazyNamespaceGate namespaces={['play']}><p>Game view</p></LazyNamespaceGate>);
    expect(await screen.findByText('Game view')).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error card after a second failure, with no raw key, and Try Again loads the group', async () => {
    i18n.removeResourceBundle(ENGLISH, 'play');
    const read = failEnglishReads(2);
    render(<LazyNamespaceGate namespaces={['play']}><p>Game view</p></LazyNamespaceGate>);
    const card = await screen.findByRole('alert');
    expect(read).toHaveBeenCalledTimes(2);
    expect(card).toHaveTextContent("This Didn't Load");
    expect(card).toHaveTextContent("Formamorph couldn't load this part of the app. Try again.");
    expect(document.body.textContent).not.toMatch(/textLoadFailed|play\./);
    expect(screen.queryByText('Game view')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Game view')).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows nothing after a second failure when it hides on failure, with no raw key', async () => {
    i18n.removeResourceBundle(ENGLISH, 'play');
    const read = failEnglishReads(2);
    const { container } = render(<LazyNamespaceGate namespaces={['play']} hideOnFailure><p>Help window</p></LazyNamespaceGate>);
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await act(() => Promise.resolve());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Help window')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps its children mounted across a language switch', async () => {
    render(<LazyNamespaceGate namespaces={['play']}><p>Game view</p></LazyNamespaceGate>);
    const shown = screen.getByText('Game view');
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    expect(screen.getByText('Game view')).toBe(shown);
  });
});
