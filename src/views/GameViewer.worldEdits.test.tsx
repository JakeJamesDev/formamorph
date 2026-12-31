import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn as playOneTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { useSettings } from '@/contexts/SettingsContext';
import { turnWork } from '@/lib/turnActivity';
import { parseTurnContent } from '@/lib/turnDigest';
import { withDiaryDeleted } from '@/lib/turnTextEdits';
import type { Entity, GameLocation, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** Who gets a description, and the diaries the queue writes, after the author edits the world. The rest of a character's
 *  past is in `src/lib/gameActions/worldEdits.test.ts`. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
// jsdom cannot drive the editor's caret, so a text box stands in for the field.
vi.mock('@/components/prompt/PromptField', () => ({
  default: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea aria-label="Edited Story" value={value} onChange={(e) => onChange(e.target.value)} />),
}));

const character = (id: string, name: string, aiDescription = 'A quiet guard.') =>
  ({ id, name, aiDescription, locations: ['square'] }) as unknown as Entity;
const SQUARE = { id: 'square', name: 'Square', isStarting: true } as GameLocation;
const worldOf = (...entities: Entity[]): World => ({ ...harborWorld({ entities }), locations: [SQUARE] }) as unknown as World;

/** The request that describes a character the game does not know. */
const DESCRIBES = 'You are writing the lasting reference note';
const VANCE = 'Doctor Vance nods at Doctor Vance.';

let play: TestGameplay;
let settings: ReturnType<typeof useSettings>;
let edit: (world: World) => void;
const Probe = () => {
  play = useTestGameplay();
  settings = useSettings();
  const { loadWorldData } = useGameDataActions();
  edit = (world) => act(() => { loadWorldData(world); });
  return null;
};
const stored = () => play.fullMessageHistory.flatMap(({ role, content }) => (role === 'assistant' ? [parseTurnContent(content)!] : []));
const met = () => play.discoveredEntities.map(({ entity }) => entity.name);
const bodiesWith = (text: string) => vi.mocked(fetch).mock.calls.map(([, init]) => String(init?.body ?? '')).filter((body) => body.includes(text));
/** Every request that described a character since the endpoint was stubbed, by the name it asked about. */
const described = () => bodiesWith(DESCRIBES).map((body) => /Character name: ([^\\"]*)/.exec(body)?.[1]);
/** The user message of every diary request since the endpoint was stubbed. */
const diariesAsked = () => bodiesWith('writing a private diary')
  .map((body) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.findLast((m) => m.role === 'user')!.content);
const idle = () => waitFor(() => expect(turnWork.get()).toBe(false));
/** Waits out the silent passes: a stranger beside the renamed character shows that they ran. */
const passesEnd = async (...names: string[]) => {
  await waitFor(() => expect(met()).toEqual(names));
  await idle();
};

beforeEach(async () => {
  await resetMoveTurnStorage();
  localStorage.setItem('FORMAMORPH_describeCharacters', 'true');
});

async function mount(world: World) {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
}
/** Plays a turn. A request whose body holds a key of `replies` gets that text instead of the narration. */
async function turn(narration: string, replies: Record<string, string> = {}) {
  answering(narration, replies);
  await playOneTurn(() => play, 'I wait.');
}
function answering(narration: string, replies: Record<string, string>) {
  stubMoveEndpoint(narration, { narrated: 'Square' }, 'Square');
  const others = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const reply = Object.entries(replies).find(([text]) => String(init?.body).includes(text));
    return reply ? sseResponse(sseReply(reply[1])) : others(url, init);
  }));
}

describe('who is described after a world edit', () => {
  it('is a stranger, and nobody for the old name of a renamed character', async () => {
    await mount(worldOf(character('guard', 'Grumald')));
    await turn('Grumald lifts the lantern.');
    edit(worldOf(character('guard', 'Vexora')));
    await turn(`Vexora lifts the lantern. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
  });

  it('is a stranger, and nobody for a deleted character of an old turn', async () => {
    await mount(worldOf(character('guard', 'Grumald'), character('baker', 'Thessaly')));
    await turn('Grumald nods to Thessaly.');
    edit(worldOf(character('baker', 'Thessaly')));
    await turn(`The wind drops. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
  });

  it('is a character again whose description a regenerate dropped, also from a turn that named them before', async () => {
    await mount(worldOf());
    await turn(VANCE, { [DESCRIBES]: '' });
    await idle();
    expect(met()).toEqual([]);
    await turn(VANCE, { [DESCRIBES]: 'A tall doctor.' });
    await passesEnd('Doctor Vance');
    const [first, second] = stored();
    expect(play.discoveredEntities[0].sourceTurnId).toBe(second.turnId);
    expect(first.characterIds).toEqual({});
    // The new text describes nobody itself, so only the turn before can ask for him.
    act(() => { settings.setDescribeCharacters(false); });
    answering('The wind drops.', { [DESCRIBES]: 'A short doctor.' });
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
    await waitFor(() => expect(stored()[1]?.narration).toBe('The wind drops.'));
    expect(met()).toEqual([]);
    await idle();
    act(() => { settings.setDescribeCharacters(true); });
    await passesEnd('Doctor Vance');
    expect(play.discoveredEntities[0]).toMatchObject({ sourceTurnId: first.turnId, entity: { aiDescription: 'A short doctor.' } });
    expect(stored()[0].characterIds).toEqual({ 'Doctor Vance': play.discoveredEntities[0].entity.id });
  });
});

describe('the diary of a renamed character', () => {
  const [GUARD, BAKER] = ['A quiet guard.', 'A loud baker.'];
  const [guard, baker] = [character('guard', 'Grumald', GUARD), character('baker', 'Thessaly', BAKER)];
  const DIARY = 'writing a private diary';
  // Only Step by Step writes diaries.
  beforeEach(() => { localStorage.setItem('FORMAMORPH_thinkingMode', 'staged'); });

  it('gets the entry that was missing, from its own character', async () => {
    await mount(worldOf(guard, baker));
    await turn('Grumald lifts the lantern.');
    edit(worldOf(character('guard', 'Vexora', GUARD), character('baker', 'Grumald', BAKER)));
    answering('', { [DIARY]: 'I kept my watch.' });
    act(() => { settings.setCharacterDiaries(true); });
    await waitFor(() => expect(stored()[0].diaries).toEqual({ Grumald: 'I kept my watch.' }));
    await idle();
    expect(diariesAsked()).toHaveLength(1);
    expect(diariesAsked()[0]).toContain(GUARD);
    expect(diariesAsked()[0]).not.toContain(BAKER);
    expect(stored()[0].characterIds).toEqual({ Grumald: 'guard' });
  });

  it('leaves the entry deleted through edits of the story and the rename', async () => {
    localStorage.setItem('FORMAMORPH_characterDiaries', 'true');
    await mount(worldOf(guard, baker));
    await turn('Grumald nods to Thessaly.', { [DIARY]: 'I kept my watch.' });
    await waitFor(() => expect(Object.keys(stored()[0].diaries ?? {}).sort()).toEqual(['Grumald', 'Thessaly']));
    await idle();
    const turnId = stored()[0].turnId!;
    act(() => { play.setTurnTextEdits((edits) => withDiaryDeleted(edits, turnId, 'Grumald', true)); });
    /** Edits the story, and waits for the diary that Thessaly gets from the new text. */
    const rewrite = async (text: string) => {
      answering('', { [DIARY]: 'I burned the bread.' });
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.change(await screen.findByRole('textbox', { name: 'Edited Story' }), { target: { value: text } });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(stored()[0]).toMatchObject({ narration: text, diaries: { Thessaly: 'I burned the bread.' } }));
      await idle();
      expect(diariesAsked()).toHaveLength(1);
      expect(diariesAsked()[0]).toContain(BAKER);
    };
    await rewrite('Thessaly waves.');
    expect(stored()[0].characterIds).toMatchObject({ Grumald: 'guard' });
    edit(worldOf(character('guard', 'Vexora', GUARD), baker));
    await rewrite('Vexora waves to Thessaly.');
    expect(stored()[0].entities).toEqual(['Grumald', 'Thessaly']);
  });
});
