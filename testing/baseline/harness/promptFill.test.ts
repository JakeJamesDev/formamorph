import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as GamePrompts from '@/components/game/GamePrompts';
import { fillPrompt, readPrompt, splicePrompt } from './promptFill.mjs';

const source = readFileSync(new URL('../../../src/components/game/GamePrompts.ts', import.meta.url), 'utf8');
const prompts = Object.entries(GamePrompts).filter((e): e is [string, string] => /^default\w+Prompt$/.test(e[0]) && typeof e[1] === 'string' && source.includes(`${e[0]} = \``));

describe('readPrompt', () => {
  it('covers the shipped prompts', () => expect(prompts.length).toBeGreaterThan(10));
  it.each(prompts)('reads %s as the game does', (name, text) => expect(readPrompt(source, name)).toBe(text));
  it('names a prompt that is gone', () => expect(() => readPrompt(source, 'MARKDOWN_ON')).toThrow('missing MARKDOWN_ON'));
});

describe('fillPrompt', () => {
  it('fills a chip whose variant changed, and keeps its header', () => {
    expect(fillPrompt('<ENTITIES|roster.presence.markdown|header="Entities">', { '<ENTITIES|markdown>': '- **Tomas**' })).toContain('## Entities\n- **Tomas**');
  });

  it('never fills a chip about another place', () => {
    expect(() => fillPrompt('<ENTITIES|reachable.summary.markdown>', { '<ENTITIES|markdown>': 'x' })).toThrow('no value for <ENTITIES');
  });

  it('throws on a chip with no value, and lets a value quote a tag', () => {
    expect(() => fillPrompt('Scene: <NARRATION|header="The scene">')).toThrow('no value for <NARRATION');
    expect(fillPrompt('<NARRATION>', { '<NARRATION>': 'She writes <NOTES>.' })).toBe('She writes <NOTES>.');
  });

  it('drops a headed chip whose value is N/A', () => {
    expect(fillPrompt('Go.\n<NOTES|header="Player Notes">', { '<NOTES>': 'N/A' })).toBe('Go.');
  });
});

describe('splicePrompt', () => {
  const recorded = 'Old intro.\n\n## Game World\nA harbor.\n\nReply as:\nold format';

  it('keeps the recorded data between the wording of the prompt', () => {
    expect(splicePrompt('New intro.\n<WORLD DESCRIPTION|header="Game World">\nReply as:\nnew format', recorded, '## Game World', 'Reply as:'))
      .toBe('New intro.\n\n## Game World\nA harbor.\n\nReply as:\nnew format');
  });

  it('throws when a marker is gone', () => {
    expect(() => splicePrompt('New intro.\n<NOTES>\nAnswer:', recorded, '## Game World', 'Reply as:')).toThrow('cannot splice');
  });
});
