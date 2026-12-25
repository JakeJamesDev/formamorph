import { describe, expect, it } from 'vitest';
import type { Script } from '@/types';
import { planCodeRename, type CodeRenameInput } from './statCodeRename';

const script = (id: string, code: string): Script => ({ id, timing: 'used', code });
const mend = (code: string) => ({ id: 'mend', name: 'Mend', scripts: [script('u', code)] });
const plan = (input: Omit<CodeRenameInput, 'otherNames' | 'stats'>) => planCodeRename({ stats: [], otherNames: [], ...input });

describe('a rename and Skills', () => {
  it('rewrites a Skill\u2019s name where a script reads the table, and leaves compared text alone', () => {
    const code = 'if (skills.Fire.id || skills["Fire"].name === "Fire") {}';
    const found = plan({ root: 'skills', oldName: 'Fire', newName: 'Fire Ball', skills: [mend(code)] });
    expect(found?.edits[0].scripts).toEqual({ u: `if (skills['Fire Ball'].id || skills["Fire Ball"].name === "Fire") {}` });
  });

  it('rewrites the traits and Effects a Skill\u2019s script names', () => {
    const home = { kind: 'skill', skillId: 'mend' };
    expect(plan({ root: 'traits', oldName: 'Brave', newName: 'Bold', skills: [mend('traits.Brave.enabled = true;')] })?.edits)
      .toEqual([{ home, name: 'Mend', scripts: { u: 'traits.Bold.enabled = true;' } }]);
    expect(plan({ root: 'effects', oldName: 'Venom', newName: 'Toxin', skills: [mend('effects.Venom.apply(args.targets[0]);')] })?.edits[0].scripts)
      .toEqual({ u: 'effects.Toxin.apply(args.targets[0]);' });
  });

  it('rewrites the places a Skill\u2019s script moves the player to', () => {
    expect(plan({ root: 'locations', oldName: 'Quay', newName: 'Pier', skills: [mend('location.move("Quay");')] })?.edits)
      .toEqual([{ home: { kind: 'skill', skillId: 'mend' }, name: 'Mend', scripts: { u: 'location.move("Pier");' } }]);
  });
});
