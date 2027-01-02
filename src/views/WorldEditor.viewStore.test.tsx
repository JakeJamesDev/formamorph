import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { benchEditorWorld, renderWorldEditorBench } from '@/test/worldEditorBench';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

const mountIn = (testId: string) =>
  renderWorldEditorBench(benchEditorWorld({}), 'simple', {}, (tree) => <div data-testid={testId}>{tree}</div>);

const sections = (testId: string) => within(screen.getByTestId(testId)).getByRole('tablist', { name: 'Editor Sections' });
const openTabIn = (testId: string) => within(sections(testId)).getByRole('tab', { selected: true }).textContent;

describe('two mounted editors', () => {
  it('share no view state', () => {
    mountIn('first');
    mountIn('second');
    const before = openTabIn('second');

    fireEvent.mouseDown(within(sections('first')).getByRole('tab', { name: /Entities/ }));

    expect(openTabIn('first')).toMatch(/Entities/);
    expect(openTabIn('second')).toBe(before);
  });
});
