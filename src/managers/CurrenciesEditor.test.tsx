import { describe, it, expect, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { requestCurrencyReveal } from '@/lib/currencyReveal';
import { panelWorld, renderPanelBench } from '@/test/panelBench';
import type { World } from '@/types';
import CurrenciesEditor from './CurrenciesEditor';

/** The Items tab's Currencies entry: what a reveal does to a row. */

vi.mock('@/services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));

const WORLD = panelWorld({ currencies: [{ id: 'c1', name: 'Copper', backing: { kind: 'name' } }, { id: 'c2', name: 'Reed Mark', backing: { kind: 'name' } }] } as Partial<World>);

describe('the Currencies list', () => {
  it('moves focus to the row a code card opens', async () => {
    requestCurrencyReveal('c2');
    renderPanelBench(WORLD, 'advanced', <CurrenciesEditor />);
    await waitFor(() => expect(document.querySelector('[data-currency-id="c2"]')).toContainElement(document.activeElement as HTMLElement));
  });
});
