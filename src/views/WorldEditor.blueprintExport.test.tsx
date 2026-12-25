import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import { buildEntityCardData, exportEntityCard } from '@/lib/entityFile';
import { albus, BLUEPRINT_GROUP, garb } from '@/test/pinnedBlueprintFixture';

/** The World Editor's Export Entity tells the card which of the world's placeholders are Blueprints. */

vi.mock('@/lib/entityFile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/entityFile')>()),
  exportEntityCard: vi.fn(async () => new Blob()),
}));
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: vi.fn() }));
vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined), getSupporterCopy: vi.fn(async () => null),
  },
}));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/views/ModelViewer', () => ({ default: () => <div data-testid="model-viewer" /> }));

beforeEach(() => localStorage.clear());

describe('Export Entity for a character whose band pins a Blueprint', () => {
  it('carries it as a Blueprint', async () => {
    renderWorldEditorBench(benchEditorWorld({ entities: [albus], placeholders: [garb], placeholderGroups: [BLUEPRINT_GROUP] }), 'advanced');
    // Export stays blocked until the Supporter marker read answers.
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
    openEditorTab(/Entities/);
    fireEvent.click(screen.getByText('Albus'));
    fireEvent.click(screen.getByRole('button', { name: 'More library actions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export Entity…' }));

    await waitFor(() => expect(exportEntityCard).toHaveBeenCalled());
    const [entity, available, links, details, world] = vi.mocked(exportEntityCard).mock.calls[0];
    const card = buildEntityCardData(entity, available, links, details, world);
    expect(card.blueprints!.map((b) => b.id)).toEqual(['garb']);
    expect(card).not.toHaveProperty('sharedPlaceholders');
  });
});
