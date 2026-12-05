import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetCorrectionAccessForTests } from '@/components/corrections/correctionAccess';
import AuthService from '@/services/AuthService';
import { englishRow, serveCorrections } from '@/test/correctionsServer';
import { App } from '../App';
import { at, resetAccountPage } from '../test/support';

const { leaveTo } = vi.hoisted(() => ({ leaveTo: vi.fn() }));
vi.mock('../leaveSite', () => ({ leaveTo }));

beforeEach(() => {
  resetAccountPage('/translate');
  resetCorrectionAccessForTests();
  leaveTo.mockReset();
  const server = serveCorrections();
  server.state.rows = [englishRow('loadGame.title', 'Load Game')];
});

afterEach(() => {
  cleanup();
  AuthService.logout();
  vi.unstubAllGlobals();
});

describe('the corrections page on the site', () => {
  it('lists the text at /translate under the page’s title', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: "Correct Formamorph's Text" })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Load Game/ })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Correct Text · Formamorph'));
  });

  it('opens My Corrections at /translate/mine, and its sign-in returns to that address', async () => {
    const user = userEvent.setup();
    at('/translate/mine');
    render(<App />);

    expect(await screen.findByRole('tab', { name: 'My Corrections', selected: true })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Sign In' }));
    expect(leaveTo).toHaveBeenCalledWith('/login?next=%2Ftranslate%2Fmine');
  });

  it('moves the address with the tab', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('tab', { name: 'My Corrections' }));
    expect(window.location.pathname).toBe('/translate/mine');
  });
});
