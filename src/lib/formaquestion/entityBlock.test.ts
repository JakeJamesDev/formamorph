import { describe, expect, it } from 'vitest';
import { entityAddNote, openEntityFence, readEntityBlock } from './entityBlock';

const problems = (text: string) => {
  const read = readEntityBlock(text);
  return read.ok ? [] : read.problems;
};

const TRIGGER = [
  'Name: Ilse Varn',
  'AI Description: AGE: 36 years old',
  'SEX: Female',
  '',
  'The elder sister of the house. She keeps the ledgers.',
  '',
  'She speaks little at the table. Her brother fears her temper.',
  '',
  'She wants the estate for herself. She has never said so.',
].join('\n');

describe('readEntityBlock', () => {
  it('reads a Name and a one-line AI Description', () => {
    expect(readEntityBlock('Name: Maren Holt\nAI Description: A gate guard who knows every face in town.')).toEqual({
      ok: true,
      draft: { name: 'Maren Holt', aiDescription: 'A gate guard who knows every face in town.' },
    });
  });

  it('reads the trigger block: unknown labels and six sentences over paragraphs stay the AI Description', () => {
    expect(readEntityBlock(TRIGGER)).toEqual({
      ok: true,
      draft: { name: 'Ilse Varn', aiDescription: TRIGGER.slice(TRIGGER.indexOf('AGE:')) },
    });
  });

  it('keeps an unknown label line inside a field as its text', () => {
    const read = readEntityBlock('Name: Ash\nAI Description: A tinker.\nAppearance: soot on both hands.\n\nShe trades in rumors.');
    expect(read).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.\nAppearance: soot on both hands.\n\nShe trades in rumors.' } });
  });

  it('starts the AI Description on the line after its label', () => {
    expect(readEntityBlock('Name: Ash\nAI Description:\nA tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('reads the Name from the next line when its label line is empty', () => {
    expect(readEntityBlock('Name:\n\nAsh\nAI Description: A tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('matches labels in any case', () => {
    expect(readEntityBlock('NAME: Ash\nai description: A tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
    expect(readEntityBlock('name: Ash\nAi  Description: A tinker.')).toMatchObject({ ok: true });
  });

  it.each([
    ['**Name:** Ash\n**AI Description:** A tinker.'],
    ['**Name**: Ash\n**AI Description**: A tinker.'],
    ['- Name: Ash\n- AI Description: A tinker.'],
    ['* __Name:__ Ash\n1. *AI Description:* A tinker.'],
    ['### Name: Ash\n`AI Description:` A tinker.'],
    ['**Name: Ash**\n**AI Description: A tinker.**'],
    ['> - Name: Ash\n> - AI Description: A tinker.'],
    ['Name: Ash\r\nAI Description: A tinker.\r\n'],
  ])('strips markdown from a label line: %j', (text) => {
    expect(readEntityBlock(text)).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('strips one wrapper from the Name value and leaves the AI Description as written', () => {
    expect(readEntityBlock('Name: **Ash**\nAI Description: A *quiet* tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A *quiet* tinker.' } });
    expect(readEntityBlock('Name: _Ash_\nAI Description: A tinker.')).toMatchObject({ ok: true, draft: { name: 'Ash' } });
    expect(readEntityBlock('Name: **Ash** and **Birch**\nAI Description: Twins.')).toMatchObject({ ok: true, draft: { name: '**Ash** and **Birch**' } });
  });

  it('reads Description as the AI Description', () => {
    expect(readEntityBlock('Name: Ash\nDescription: A tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('reads the labels in any order', () => {
    expect(readEntityBlock('AI Description: A tinker.\nShe trades in rumors.\nName: Ash')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'A tinker.\nShe trades in rumors.' },
    });
  });

  it('keeps the AI Description in the order written when the Name sits inside it', () => {
    expect(readEntityBlock('AI Description: A tinker.\nName: Ash\nShe trades in rumors.')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'A tinker.\nShe trades in rumors.' },
    });
  });

  it('opens the AI Description with the lines before any known label', () => {
    expect(readEntityBlock('Type: tinker\nHere is your entity\nName: Ash\nAI Description: A tinker.')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'Type: tinker\nHere is your entity\nA tinker.' },
    });
  });

  it('puts the lines after the Name ahead of the AI Description text', () => {
    expect(readEntityBlock('Name: Ash\nA tinker by trade.\nAI Description: She trades in rumors.')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'A tinker by trade.\nShe trades in rumors.' },
    });
  });

  it('reads lines outside any field as the AI Description when the block has no AI Description label', () => {
    expect(readEntityBlock('AGE: 36\nName: Ash\nA tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'AGE: 36\nA tinker.' } });
  });

  it('keeps a second AI Description label line as text in the one AI Description', () => {
    expect(readEntityBlock('Name: Ash\nAI Description: A tinker.\nDescription: She trades in rumors.')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'A tinker.\nDescription: She trades in rumors.' },
    });
    expect(readEntityBlock('AI Description: A tinker.\nName: Ash\nAI Description: She trades in rumors.')).toEqual({
      ok: true,
      draft: { name: 'Ash', aiDescription: 'A tinker.\nAI Description: She trades in rumors.' },
    });
  });

  it('skips blank lines around the labels', () => {
    expect(readEntityBlock('\nName: Ash\n\nAI Description: A tinker.\n')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('refuses a block with no Name or an empty Name', () => {
    expect(problems('AI Description: A tinker.')).toEqual(['noName']);
    expect(problems('Name:   \nAI Description: A tinker.')).toEqual(['noName']);
  });

  it('refuses a block with two Name lines', () => {
    expect(problems('Name: Ash\nName: Birch\nAI Description: A tinker.')).toEqual(['twoNames']);
    expect(problems('Name: Ash\nAI Description: A tinker.\nName: Ash')).toEqual(['twoNames']);
  });

  it('reads a Name line after an empty one as the Name, not a second Name', () => {
    expect(readEntityBlock('Name:\nName: Ash\nAI Description: A tinker.')).toEqual({ ok: true, draft: { name: 'Ash', aiDescription: 'A tinker.' } });
  });

  it('refuses a block with no AI Description or an empty one', () => {
    expect(problems('Name: Ash')).toEqual(['noAiDescription']);
    expect(problems('Name: Ash\nAI Description:   \n  ')).toEqual(['noAiDescription']);
  });

  it('names every problem of a block, most important first', () => {
    expect(problems('')).toEqual(['noName', 'noAiDescription']);
    expect(problems('Name: Ash\nName: Birch')).toEqual(['twoNames', 'noAiDescription']);
  });

  it('keeps the fields it read when the block is refused', () => {
    expect(readEntityBlock('Name: Ash\nName: Birch\nAI Description: A tinker.')).toEqual({
      ok: false,
      problems: ['twoNames'],
      partial: { name: 'Ash', aiDescription: 'A tinker.' },
    });
  });
});

describe('openEntityFence', () => {
  it('returns the text of an entity fence that has not closed', () => {
    expect(openEntityFence('Here you go:\n\n```entity\nName: Ash\nAI Desc')).toBe('Name: Ash\nAI Desc');
  });

  it('returns null once the fence closes, and for a fence of another language', () => {
    expect(openEntityFence('```entity\nName: Ash\n```\nDone.')).toBeNull();
    expect(openEntityFence('```js\nreturn 1;')).toBeNull();
  });

  it('finds the open fence after a closed one', () => {
    expect(openEntityFence('```entity\nName: A\n```\n\n```Entity\nName: B\n')).toBe('Name: B');
  });

  it('needs a closing fence as long as the opening one', () => {
    expect(openEntityFence('````entity\nName: Ash\n```\n')).toBe('Name: Ash\n```');
  });
});

describe('entityAddNote', () => {
  it('names one entity or several', () => {
    expect(entityAddNote(['Ash'])).toBe('The player added this entity to the world from your entity blocks: Ash.');
    expect(entityAddNote(['Ash', 'Birch'])).toBe('The player added these entities to the world from your entity blocks: Ash, Birch.');
  });
});
