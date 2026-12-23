import { describe, expect, it } from 'vitest';
import { statRequestSchema, createStatRequest } from '@/lib/statRequest';
import { statSchemaCap } from '@/lib/turnPipeline/turnPasses';
import type { PlayerStat } from '@/types';
import { statReply } from './statReply.mjs';

const stats = [{ name: 'Vigueur', min: 0, max: 100, value: 62 }, { name: 'Santé', min: 0, max: 100, value: 88 }];
const reply = statReply(stats);

describe('statReply', () => {
  it('asks with the schema and cap the game sends', () => {
    const live = createStatRequest(stats.map((s) => ({ ...s, id: s.name, type: 'number', regen: 0, descriptors: [] }) as unknown as PlayerStat));
    expect(reply.responseFormat.json_schema.schema).toEqual(statRequestSchema(live).schema);
    expect(reply.maxTokens).toBe(statSchemaCap(2));
  });

  it('reads a moved stat, and leaves out a 0 and a maximum', () => {
    expect(reply.read('{"Global Stats":{"Vigueur":-8,"Vigueur max":0,"Santé":0,"Santé max":5}}'))
      .toEqual({ changes: { vigueur: -8 }, unknown: [], unreadable: false });
  });

  it('names a stat the game would drop', () => {
    expect(reply.read('{"Global Stats":{"Vigor":-8}}')).toEqual({ changes: {}, unknown: ['Vigor'], unreadable: false });
  });

  it.each(['{"Global Stats":{"Vigueur":-8,', 'The player looks tired, so I should lower Vigueur a little.'])('reads nothing from %s', (raw) => {
    expect(reply.read(raw)).toMatchObject({ changes: {}, unreadable: true });
  });

  it('reads a reply that moves nothing as no change', () => {
    expect(reply.read('{"Global Stats":{"Vigueur":0,"Santé":0}}')).toEqual({ changes: {}, unknown: [], unreadable: false });
  });
});
