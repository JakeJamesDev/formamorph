import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { scriptHomeOf } from '@/lib/scriptBoxHome';
import { statCodeWorldNames } from '@/lib/statCodeBoxOptions';
import { startFakeClock, skipUntil } from '@/test/fakeClock';
import type { Placeholder, Script } from '@/types';
import { ScriptBox, type ScriptBoxContext } from './ScriptBox';

/** What the live editor under an item script marks: the box hands the checks more than the lists. */

const placeholders: Placeholder[] = [{ id: 'edge', name: 'Edge', values: [{ id: 'v', text: 'sharp' }], groupId: null }];
const CODE = [
  'self.placeholders.Edg.value;',
  'self.placeholders.Edge.value;',
  'location.move("cellar");',
  'location.move("Celar");',
  'effects.Poisned.apply(persona);',
].join('\n');

const contextFor = (offWorld: boolean): ScriptBoxContext => {
  const world = {
    stats: [], statGroups: [], entities: [], entityGroups: [], traits: [], traitGroups: [], dictionaries: [], placeholders,
    locations: [{ id: 'cellar', name: 'Cellar', description: '' }], effects: [{ id: 'poisoned', name: 'Poisoned' }],
    items: [{ id: 'torch', name: 'Torch' }], placeholderOwners: undefined,
  };
  const names = statCodeWorldNames({
    ...world, playStats: [], playEntities: [], ...(offWorld && { offWorld: true as const }),
  } as unknown as Parameters<typeof statCodeWorldNames>[0]);
  const home = scriptHomeOf({ kind: 'item', itemId: 'torch' }, world as never, placeholders);
  return { owner: null, names, world: world as never, ownerStats: [], selfName: '', placeholderPlaces: [], home };
};

const script: Script = { id: 's', timing: 'gained', code: CODE };

/** The marked texts of the item box, once the editor has linted it. */
async function marked(offWorld: boolean) {
  render(<ScriptBox script={script} label="Torch" context={contextFor(offWorld)} onChange={() => {}} />);
  const field = await skipUntil(() => {
    const found = screen.getAllByLabelText(/Torch/).find((element) => element.closest('.cm-editor'));
    expect(found).toBeDefined();
    return found!;
  });
  const texts = () => [...field.querySelectorAll('.cm-lintRange-error, .cm-lintRange-warning')].map((mark) => mark.textContent);
  await waitFor(() => expect(texts().length).toBeGreaterThan(0));
  return texts();
}

beforeEach(() => { startFakeClock(); });
afterEach(() => { vi.useRealTimers(); });

describe('the marks under an item script', () => {
  // In the world the item holds no placeholder. In the library the list is its own, so `Edge` is one of them.
  it('marks placeholders the item lacks, a location and an Effect, and takes a location id', async () => {
    expect(await marked(false)).toEqual(['Edg', 'Edge', '"Celar"', 'Poisned']);
  });

  it('marks only the item’s placeholder where no world is open', async () => {
    expect(await marked(true)).toEqual(['Edg']);
  });
});
