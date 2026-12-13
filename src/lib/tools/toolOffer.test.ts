/**
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest';
import rawWorld from '../../../testing/baseline/sedge-landing.json';
import { migrateWorld } from '@/lib/version';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { Tool } from '@/types';
import { TOOL_CATALOG } from './toolCatalog';
import { buildToolSnapshot } from './toolSnapshot';
import { recallOnOffer, snapshotToolExecutor, toolsOfferedTo } from './toolOffer';

const GET_ENTITY = TOOL_CATALOG.find((t) => t.id === 'get_entity')!;

const userTool = (over: Partial<Tool>): Tool => ({
  id: 'u', name: 'u', description: '', params: [], handler: { kind: 'template', body: 'hi' },
  emptyResult: '', offeredTo: ['narration'], ...over,
});

function sedgeSnapshot() {
  const world: AuthoredWorld = migrateWorld(structuredClone(rawWorld));
  return buildToolSnapshot(authoredChipScene(world), world.dictionaries ?? []);
}

describe('recallOnOffer', () => {
  const RECALL = TOOL_CATALOG.find((t) => t.id === 'recall')!;
  const on = { recall: true, get_entity: true };
  const everywhere = () => true;

  it('follows the Tools switch and the preset', () => {
    expect(recallOnOffer(TOOL_CATALOG, on, true, [], everywhere)).toBe(true);
    expect(recallOnOffer(TOOL_CATALOG, on, false, [], everywhere)).toBe(false);
    expect(recallOnOffer(TOOL_CATALOG, { get_entity: true }, true, [], everywhere)).toBe(false);
  });

  it('asks the endpoint of a prompt that recall is offered to', () => {
    const tools = [{ ...RECALL, offeredTo: ['choices' as const] }];
    expect(recallOnOffer(tools, on, true, [], (kind) => kind === 'choices')).toBe(true);
    expect(recallOnOffer(tools, on, true, [], (kind) => kind === 'narration')).toBe(false);
    expect(recallOnOffer([{ ...RECALL, offeredTo: [] }], on, true, [], everywhere)).toBe(false);
  });

  it('is off while a World Tool of the same name takes its place', () => {
    expect(recallOnOffer(TOOL_CATALOG, on, true, [userTool({ id: 'w', name: 'Recall' })], everywhere)).toBe(false);
  });
});

describe('toolsOfferedTo', () => {
  const allOn = { get_entity: true, u: true, c: true, a: true, b: true };

  it('offers an enabled Tool to the prompts it names and to no other', () => {
    const tools = [GET_ENTITY, userTool({ id: 'c', name: 'choices_only', offeredTo: ['choices'] })];
    expect(toolsOfferedTo('narration', tools, allOn, true).map((t) => t.name)).toEqual(['get_entity']);
    expect(toolsOfferedTo('choices', tools, allOn, true).map((t) => t.name)).toEqual(['choices_only']);
    expect(toolsOfferedTo('summary', tools, allOn, true)).toEqual([]);
  });

  it('leaves out a Tool the preset switches off or never names', () => {
    expect(toolsOfferedTo('narration', [GET_ENTITY, userTool({})], { u: false }, true)).toEqual([]);
    expect(toolsOfferedTo('narration', [GET_ENTITY, userTool({})], { get_entity: true }, true)).toEqual([GET_ENTITY]);
  });

  it('offers nothing with the global Tools switch off', () => {
    expect(toolsOfferedTo('narration', [GET_ENTITY, userTool({})], allOn, false)).toEqual([]);
  });

  it('keeps catalog Tools ahead of user Tools, in list order', () => {
    const tools = [GET_ENTITY, userTool({ id: 'a', name: 'a' }), userTool({ id: 'b', name: 'b' })];
    expect(toolsOfferedTo('narration', tools, allOn, true).map((t) => t.name)).toEqual(['get_entity', 'a', 'b']);
  });

  describe('World Tools', () => {
    const worldTool = (over: Partial<Tool>) => userTool({ id: 'w', name: 'w', ...over });

    it('offers a World Tool after catalog and user Tools, with no preset switch', () => {
      const tools = [GET_ENTITY, userTool({ id: 'a', name: 'a' })];
      const offered = toolsOfferedTo('narration', tools, { get_entity: true, a: true }, true, [worldTool({})]);
      expect(offered.map((t) => t.name)).toEqual(['get_entity', 'a', 'w']);
    });

    it('offers a World Tool the preset map switches off', () => {
      expect(toolsOfferedTo('narration', [], { w: false }, true, [worldTool({})]).map((t) => t.name)).toEqual(['w']);
    });

    it('offers no World Tool with the global Tools switch off', () => {
      expect(toolsOfferedTo('narration', [], {}, false, [worldTool({})])).toEqual([]);
    });

    it('offers a World Tool only to the prompts it names', () => {
      expect(toolsOfferedTo('choices', [], {}, true, [worldTool({})])).toEqual([]);
    });

    it('replaces a same-name catalog or user Tool, ignoring case', () => {
      const mine = worldTool({ id: 'w1', name: 'GET_ENTITY' });
      const userA = userTool({ id: 'a', name: 'a' });
      const offered = toolsOfferedTo('narration', [GET_ENTITY, userA], allOn, true, [mine, worldTool({ id: 'w2', name: 'A' })]);
      expect(offered.map((t) => t.id)).toEqual(['w1', 'w2']);
    });

    it('removes the same-name Tool from a prompt the World Tool does not name', () => {
      const choicesOnly = worldTool({ name: 'get_entity', offeredTo: ['choices'] });
      expect(toolsOfferedTo('narration', [GET_ENTITY], allOn, true, [choicesOnly])).toEqual([]);
    });

    it('leaves another world, with no World Tools, on the catalog Tool', () => {
      const mine = worldTool({ name: 'get_entity' });
      expect(toolsOfferedTo('narration', [GET_ENTITY], allOn, true, [mine])).toEqual([mine]);
      expect(toolsOfferedTo('narration', [GET_ENTITY], allOn, true, [])).toEqual([GET_ENTITY]);
    });
  });
});

describe('snapshotToolExecutor', () => {
  it('builds no snapshot until a Tool is called', () => {
    const build = vi.fn(sedgeSnapshot);
    snapshotToolExecutor(build);
    expect(build).not.toHaveBeenCalled();
  });

  it('builds the snapshot once and shares it across calls and Tools', async () => {
    const build = vi.fn(sedgeSnapshot);
    const execute = snapshotToolExecutor(build);
    const echo = userTool({ name: 'echo', handler: { kind: 'template', body: 'fixed' } });
    await execute(GET_ENTITY, '{"name":"Bram"}');
    await execute(GET_ENTITY, '{"name":"Wick"}');
    await execute(echo, '{}');
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('runs the call through the Tool Runner against the snapshot', async () => {
    const execute = snapshotToolExecutor(sedgeSnapshot);
    const result = await execute(GET_ENTITY, '{"name":"bram"}');
    expect(result.failure).toBeUndefined();
    const { matches } = JSON.parse(result.text) as { matches: { name: string }[] };
    expect(matches.map((m) => m.name)).toEqual(['Bram']);
  });
});
