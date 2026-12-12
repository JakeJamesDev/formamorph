import { describe, expect, it } from 'vitest';
import { fullRecords } from './fullRecords';
import { lore, testScene } from './testScene';

describe('fullRecords', () => {
  it('prints a place, an entity and lore in full, each with where it stands', () => {
    expect(fullRecords(testScene(), lore, [{ kind: 'lore', id: 'flood' }, { kind: 'location', id: 'mill' }, { kind: 'entity', id: 'osric' }])).toBe([
      '- **name:** The Mill', '- **description:** A wheel that no longer turns.', '  - Not here', '',
      '- **Osric Pell**', '  - **also known as:** Osric, the old miller', '  - **description:** He ran The Mill until it stopped.', '  - **presence:** Elsewhere (The Mill)', '',
      'The Flood: The river took the lower town. Nine people drowned.',
    ].join('\n'));
  });

  it('leaves the "Not here" line off the place the player is in', () => {
    expect(fullRecords(testScene(), lore, [{ kind: 'location', id: 'tavern' }])).not.toContain('Not here');
  });

  it('heads an unheard character with its label and leaves its aliases out', () => {
    const block = fullRecords(testScene(), lore, [{ kind: 'entity', id: 'osric' }], { osric: 'a floured old man' });
    expect(block).toContain('- **a floured old man**');
    expect(block).not.toContain('Osric');
    expect(block).not.toContain('miller');
  });

  it('is empty for no records', () => {
    expect(fullRecords(testScene(), lore, [])).toBe('');
  });
});
