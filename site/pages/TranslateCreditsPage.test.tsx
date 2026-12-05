import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthService from '@/services/AuthService';
import { serveCorrections } from '@/test/correctionsServer';
import { App } from '../App';
import { resetAccountPage } from '../test/support';

let server: ReturnType<typeof serveCorrections>;

const listedLanguages = () => [...document.querySelectorAll('[data-credits-language]')].map((list) => list.getAttribute('data-credits-language'));
const listedNames = () => [...document.querySelectorAll('[data-credit-name]')].map((name) => name.textContent);

beforeEach(() => {
  resetAccountPage('/translate/credits');
  server = serveCorrections();
  server.state.languages = [
    { language: 'en', source: true, draft: false, reviewedShare: 1 },
    { language: 'qaa', source: false, draft: true, reviewedShare: 0 },
  ];
});

afterEach(() => {
  cleanup();
  AuthService.logout();
  vi.unstubAllGlobals();
});

describe('the text corrections credits on the site', () => {
  it('lists the server’s names per language at /translate/credits, and no list for a language with no name', async () => {
    server.state.credits.set('en', ['ashwin', 'mika']);
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Text Corrections' })).toBeInTheDocument();
    await waitFor(() => expect(listedLanguages()).toEqual(['en']));
    expect(listedNames()).toEqual(['ashwin', 'mika']);
    expect(server.callsTo('GET', '/translations/qaa/credits')).toHaveLength(1);
    await waitFor(() => expect(document.title).toBe('Text Corrections · Formamorph'));
  });

  it('shows a name from no other source: a row without a username is left out', async () => {
    server.override(({ path }) => (path === '/translations/en/credits'
      ? { body: { count: 3, data: [{ username: 'rowan' }, { id: 'u9' }, { username: '' }] } } : undefined));
    render(<App />);
    await waitFor(() => expect(listedNames()).toEqual(['rowan']));
  });

  it('says so when no language has a name', async () => {
    render(<App />);
    expect(await screen.findByText('No names yet.')).toBeInTheDocument();
    expect(listedLanguages()).toEqual([]);
  });

  it('says so when the names do not load', async () => {
    server.override(({ path }) => (path === '/translations/languages' ? { status: 500, body: { error: 'down' } } : undefined));
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the names. Reload the page to try again.");
  });
});
