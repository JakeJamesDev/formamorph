import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { phValues } from '@/test/placeholderValues';
import { putVector } from '@/lib/embeddingCache';
import { vectorKey } from '@/lib/memoryRelevance';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { parseTurnContent, serializeTurnContent } from '@/lib/turnDigest';
import type { Entity, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The diary search index holds the text the diary search reads. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('@/lib/embeddingWorkerClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/embeddingWorkerClient')>(),
  isEmbeddingModelReady: vi.fn(() => true),
  loadEmbeddingModel: vi.fn(async () => {}),
  embedTexts: vi.fn(async (texts: string[]) => texts.map(() => Float32Array.of(1, 0))),
}));
vi.mock('@/lib/embeddingCache', () => ({ getVectors: vi.fn(async () => new Map()), putVector: vi.fn(async () => {}) }));

const world = (): World => ({
  ...harborWorld({
    entities: [{ id: 'guard', name: encodePlaceholderToken({ id: 'who', mode: 'world', placementId: 'p-who' }), aiDescription: 'A quiet guard.' } as Entity],
  }),
  options: [{
    id: 'renamed', name: 'Renamed', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
    onPins: [{ placeholderId: 'who', value: 'Vexora' }], offPins: [{ placeholderId: 'who', value: 'Grumald' }],
  }],
  placeholders: [{ id: 'who', name: 'Who', values: phValues(['Grumald', 'Vexora']) }],
} as unknown as World);

let play: TestGameplay;
const Probe = () => { play = useTestGameplay(); return null; };

beforeEach(async () => {
  await resetMoveTurnStorage();
  localStorage.setItem('FORMAMORPH_thinkingMode', 'staged');
  localStorage.setItem('FORMAMORPH_characterDiaries', 'true');
  localStorage.setItem('FORMAMORPH_diaryPriority', '0.5');
});

it('joins two diary entries of one turn once their names mean one character', async () => {
  renderGameViewer(world(), { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubMoveEndpoint('Grumald lifts the lantern.', {}, 'Square');
  await playTurn(() => play, 'I wait.');

  // The pass wrote under the name of the turn, and a script's line came under the name the Option gives.
  act(() => {
    play.setFullMessageHistory((history) => history.map((message) => (message.role !== 'assistant' ? message : {
      ...message,
      content: serializeTurnContent({
        ...parseTurnContent(message.content)!, diaries: { Grumald: 'I kept my watch.' }, codeDiaries: { Vexora: ['The lamp is lit.'] },
      }),
    })));
  });
  act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: true })); });

  await waitFor(() => expect(putVector).toHaveBeenCalledWith(vectorKey('I kept my watch. The lamp is lit.'), expect.anything()));
});
