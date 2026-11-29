import { describe, expect, it } from 'vitest';
import entityFixtures from './__fixtures__/entity-formats.json';
import dictionaryFixtures from './__fixtures__/dictionary-formats.json';
import { DICTIONARY_FORMATS, ENTITY_FORMATS, detectDictionaryFormat, detectEntityFormat, type ComponentFormats } from './componentFormat';
import { WORLD_FORMATS } from './worldFormat';
import { gateContent, stampContent } from './contentFormat';
import { buildEntityCardData } from './entityFile';
import { buildDictionaryFile } from './dictionaryFile';
import type { Dictionary, Entity } from '@/types';

type Case = { format: number; signal: string; content: Record<string, unknown> };
const entityCases: Case[] = (entityFixtures.cases as Array<{ format: number; signal: string; entity: Record<string, unknown> }>)
  .map((c) => ({ format: c.format, signal: c.signal, content: c.entity }));
const dictionaryCases: Case[] = (dictionaryFixtures.cases as Array<{ format: number; signal: string; dictionary: Record<string, unknown> }>)
  .map((c) => ({ format: c.format, signal: c.signal, content: c.dictionary }));

const KINDS: Array<[string, ComponentFormats, (raw: unknown) => number, Case[]]> = [
  ['entity', ENTITY_FORMATS, detectEntityFormat, entityCases],
  ['dictionary', DICTIONARY_FORMATS, detectDictionaryFormat, dictionaryCases],
];

describe.each(KINDS)('the %s detector', (_kind, table, detect, cases) => {
  it.each(cases.map((c) => [c.format, c.signal, c.content] as const))('detects format %i from %s', (format, _signal, content) => {
    expect(detect(content)).toBe(format);
  });

  it('has a fixture for every signal of every format', () => {
    const covered = new Set(cases.map((c) => `${c.format}|${c.signal}`));
    const missing = table.formats.flatMap((entry) => entry.signals.map(([world, name]) => `${entry.format}|${world}:${name}`))
      .filter((key) => !covered.has(key));
    expect(missing).toEqual([]);
  });

  it('numbers its formats 1 up with no gap, and every format past 1 has a signal', () => {
    expect(table.formats.map((entry) => entry.format)).toEqual(table.formats.map((_, i) => i + 1));
    expect(table.formats.slice(1).filter((entry) => !entry.signals.length)).toEqual([]);
  });

  it('places every world signal in a format or names it world-only, never both', () => {
    const placed = new Set(table.formats.flatMap((entry) => entry.signals.map(([world, name]) => `${world}:${name}`)));
    const all = WORLD_FORMATS.flatMap((entry) => entry.signals.map((s) => `${entry.format}:${s.name}`));
    expect(all.filter((key) => !placed.has(key) && !table.worldOnly.has(key))).toEqual([]);
    expect(all.filter((key) => placed.has(key) && table.worldOnly.has(key))).toEqual([]);
    expect([...table.worldOnly].filter((key) => !all.includes(key))).toEqual([]);
  });

  it('dates each format no earlier than the world formats of its signals', () => {
    const release = (format: number) => WORLD_FORMATS.find((entry) => entry.format === format)!.release;
    for (const entry of table.formats) {
      for (const [world] of entry.signals) expect(release(world)).toBe(entry.release);
    }
  });

  it('reads content with no signal as format 1', () => {
    expect(detect({})).toBe(1);
    expect(detect(null)).toBe(1);
  });
});

describe('the stamp entity and dictionary content carries', () => {
  it('names the format the content needs, not this app\'s highest', () => {
    const wren: Entity = { id: 'e', name: 'Wren', aiDescription: '{{char}} keeps the lighthouse.' };
    expect(buildEntityCardData(wren).format).toBe(3);
    expect(stampContent('entity', wren)).toMatchObject({ formamorphKind: 'entity', format: 3 });
    const lore: Dictionary = { id: 'd', name: 'Lore', entries: [] };
    expect(buildDictionaryFile(lore).format).toBe(1);
    expect(stampContent('dictionary', lore)).toMatchObject({ formamorphKind: 'dictionary', format: 1 });
  });

  it('trusts a stamped format over the shape', () => {
    expect(gateContent('entity', { formamorphKind: 'entity', format: 99, name: 'Wren' })).toEqual({ readable: false, format: 99 });
    expect(gateContent('dictionary', { format: 99, name: 'Lore', entries: [] }).readable).toBe(false);
  });
});
