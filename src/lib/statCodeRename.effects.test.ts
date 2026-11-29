/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import { planCodeRename } from './statCodeRename';
import { executeStatCode } from './statCodeExecutor';
import type { PlayerStat, Script } from '@/types';

const trap: Script = { id: 'trap', timing: 'after', code: 'effects["Spider Venom"].apply(persona, 2); effects.Blessed.remove(persona);' };
const reader: PlayerStat = {
  id: 'ache', name: 'Ache', type: 'number', description: '', min: 0, max: 10, value: 0, regen: 0, descriptors: [],
  scripts: [{ id: 'read', timing: 'after', code: 'return effects["Spider Venom"].tags.length;' }],
};

describe('an Effect rename', () => {
  it('rewrites every script that names the Effect, and nothing else', () => {
    const plan = planCodeRename({
      root: 'effects', oldName: 'Spider Venom', newName: 'Venom', stats: [reader], worldScripts: [trap], otherNames: ['Blessed'],
    });
    expect(plan?.references).toBe(2);
    expect(plan?.edits).toEqual([
      { home: { kind: 'world' }, name: 'World', scripts: { trap: 'effects["Venom"].apply(persona, 2); effects.Blessed.remove(persona);' } },
      { home: { kind: 'stat', statId: 'ache' }, name: 'Ache', scripts: { read: 'return effects["Venom"].tags.length;' } },
    ]);
  });

  it('leaves the rewritten script applying the renamed Effect', async () => {
    const plan = planCodeRename({ root: 'effects', oldName: 'Spider Venom', newName: 'Venom', stats: [], worldScripts: [trap], otherNames: ['Blessed'] });
    const code = plan!.edits[0].scripts.trap;
    const out = await executeStatCode(code, [], null, {
      effects: [{ id: 'fx-venom', name: 'Venom', description: '', tags: [] }, { id: 'fx-bless', name: 'Blessed', description: '', tags: [] }],
    });
    expect(out.worldWrites?.effects?.map((write) => write.kind === 'removeTag' ? write.tag : write.effectId)).toEqual(['fx-venom', 'fx-bless']);
  });

  it('offers nothing for a name onto another Effect’s', () => {
    expect(planCodeRename({ root: 'effects', oldName: 'Spider Venom', newName: 'Blessed', stats: [], worldScripts: [trap], otherNames: ['Blessed'] })).toBeNull();
  });
});
