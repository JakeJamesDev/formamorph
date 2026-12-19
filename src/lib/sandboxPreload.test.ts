import { describe, expect, it } from 'vitest';
import { enginesFor } from './sandboxPreload';
import { bold, items, stat } from '@/test/scriptLandingFixture';
import type { Entity, Script, Tool } from '@/types';

const script = (code: string): Script => ({ id: code, timing: 'after', code });
const scriptTool = (code: string): Tool => ({
  id: 'look', name: 'look', description: '', params: [], handler: { kind: 'script', code }, emptyResult: '', offeredTo: [],
});

describe('the engines a world preloads', () => {
  it('is none when no Script has code', () => {
    expect(enginesFor({ scripts: [script('  ')], stats: [stat({ id: 's' })], traits: [bold], items })).toEqual({ sync: false, async: false });
  });

  it('is the sync engine alone when no Script names the player', () => {
    expect(enginesFor({ traits: [{ ...bold, scripts: [script('stats.Health.value += 1;')] }] })).toEqual({ sync: true, async: false });
  });

  it('adds the Asyncify engine when any Script names the player, wherever it lives', () => {
    const asks = script("player.ask('Door?', ['Left', 'Right']);");
    expect(enginesFor({ scripts: [script('return 1;')], items: [{ ...items[0], scripts: [asks] }] })).toEqual({ sync: true, async: true });
    expect(enginesFor({ tools: [scriptTool("return player.ask('Which?', ['A']);")] })).toEqual({ sync: true, async: true });
  });

  it('reads the Scripts a stat link overrides on an entity', () => {
    const asks = script("player.ask('Door?', ['Left', 'Right']);");
    const mara: Entity = {
      id: 'mara', name: 'Mara', stats: [], traits: [],
      statLinks: [{
        id: 'l-howl', originalId: 'howl', kind: 'stat', originalName: 'Howl', groupId: null, order: 1,
        overrides: { howl: { scripts: { value: [asks], blueprint: [] } } },
      }],
    };
    expect(enginesFor({ entities: [mara] })).toEqual({ sync: true, async: true });
  });

  it('reads the Scripts on a stat the entity owns', () => {
    const mara: Entity = { id: 'mara', name: 'Mara', traits: [], stats: [{ ...stat({ id: 'howl' }), scripts: [script("player.ask('Door?', ['Left']);")] }] };
    expect(enginesFor({ entities: [mara] })).toEqual({ sync: true, async: true });
  });

  it('counts a Script Tool’s code, and no blank one', () => {
    expect(enginesFor({ tools: [scriptTool('return "x";')] })).toEqual({ sync: true, async: false });
    expect(enginesFor({ tools: [scriptTool('   ')] })).toEqual({ sync: false, async: false });
  });
});
