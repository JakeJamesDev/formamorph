// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord } from '@/components/modals/dbUtils';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { shapeOf } from '@/test/shapeOf';
import type { SaveRecord } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const Expose = ({ expose }: { expose: (g: TestGameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

/** Saves twice under `language`, so the second save holds the log line the first one wrote. */
async function saveUnder(language: string, id: string): Promise<SaveRecord> {
  await act(async () => { await i18n.changeLanguage(language); });
  let live: TestGameplay | null = null;
  const view = render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(g) => { live = g; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  const game = () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live;
  };
  await act(async () => { game().setOpeningAction('I walk the pier.'); });
  await act(async () => { await game().saveGame('slot', { overwriteId: `${id}-first` }); });
  await act(async () => { await game().saveGame('slot', { overwriteId: id }); });
  view.unmount();
  return await getSaveRecord(id) as SaveRecord;
}

/** Every log line text in a stored save. */
const logTexts = (save: SaveRecord): string[] => {
  const texts: string[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (typeof record.text === 'string' && typeof record.gameTime === 'number' && 'repeat' in record) texts.push(record.text);
      else Object.values(record).forEach(walk);
    }
  };
  walk(save);
  return texts;
};

describe('a save made under another UI Language', () => {
  it('stores the same shape, with its log lines in the language of the moment', async () => {
    const english = await saveUnder('en', 'english');
    const test = await saveUnder(TEST_LANGUAGE, 'test');

    expect(logTexts(english).some((line) => line.includes('Game saved as'))).toBe(true);
    expect(logTexts(test).some((line) => line.includes('Game saved as'))).toBe(false);
    expect(logTexts(test)).toHaveLength(logTexts(english).length);
    const { id: _englishId, ...englishRest } = english;
    const { id: _testId, ...testRest } = test;
    expect(shapeOf(testRest)).toEqual(shapeOf(englishRest));
  });
});
