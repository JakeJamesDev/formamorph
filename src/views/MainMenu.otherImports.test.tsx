import type { ReactNode } from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { acceptAgeGate } from '@/lib/ageGate';
import { toastTexts } from '@/test/toastText';
import { closeErrorDetails, getErrorDetailsState } from '@/lib/errorDetails';
import { embedEntityCard } from '@/lib/entityCard';
import { textPng } from '@/test/textPng';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';

vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), warning: vi.fn(), update: vi.fn(), dismiss: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});
vi.mock('@/lib/imageOptimWorkerClient', () => ({
  measureInWorker: vi.fn(async () => ({ w: 4, h: 4, bytes: 24 })),
  encodeInWorker: vi.fn(async (url: string) => url),
}));

/** A minimal simple-lossy WebP container to embed into (framing only; the bitstream bytes are arbitrary). */
function fakeWebp(): Uint8Array {
  const payload = [1, 2, 3, 4];
  const out = new Uint8Array(12 + 8 + payload.length);
  const view = new DataView(out.buffer);
  const put4 = (s: string, at: number) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
  put4('RIFF', 0);
  view.setUint32(4, out.length - 8, true);
  put4('WEBP', 8);
  put4('VP8 ', 12);
  view.setUint32(16, payload.length, true);
  out.set(payload, 20);
  return out;
}

const json = (name: string, body: unknown) => new File([JSON.stringify(body)], name, { type: 'application/json' });

const dictionaryFile = (name: string) => json(`${name}.json`, {
  formamorphKind: 'dictionary', name, entries: [{ id: 'e1', keywords: ['gate'], value: 'The gate sticks.' }],
});

const tavernCard = (name: string, withBook = false) => json(`${name}.json`, {
  spec: 'chara_card_v2',
  data: {
    name, description: 'A watcher at the gate.',
    ...(withBook ? { character_book: { entries: [{ keys: ['gate'], content: 'The gate sticks.', enabled: true, insertion_order: 1 }] } } : {}),
  },
});

/** A SillyTavern-exported book with one setting Formamorph cannot apply and one outlet entry. */
const lossyBook = {
  name: 'Dock Lore',
  entries: [
    { keys: ['ship'], content: 'Ships wait.', enabled: true, insertion_order: 1, extensions: { position: 1, group: 'harbor' } },
    { keys: ['tide'], comment: 'Tide', content: 'The tide is low.', enabled: true, insertion_order: 2, extensions: { position: 7 } },
  ],
};
const lossyCard = (name: string) => json(`${name}.json`, { spec: 'chara_card_v2', data: { name, character_book: lossyBook } });

const pngFile = (name: string, keyword: string, text: string) => new File([textPng(keyword, text)], name, { type: 'image/png' });

/** A card image whose payload is a file of another kind. */
const cardImageOf = (kind: string) => new File(
  [embedEntityCard(fakeWebp(), JSON.stringify({ formamorphKind: kind }), { w: 4, h: 4 })],
  `${kind}.webp`,
  { type: 'image/webp' },
);

const quotaError = () => Object.assign(new Error('Encountered full disk'), { name: 'QuotaExceededError' });

const pick = (selector: string, ...files: File[]) => {
  fireEvent.change(document.querySelector<HTMLInputElement>(selector)!, { target: { files } });
};
const pickDictionaries = (...files: File[]) => pick('input[type="file"][accept^=".json,application"]', ...files);
const pickEntities = (...files: File[]) => pick('input[type="file"][accept^="image/webp"]', ...files);
const pickAvatars = (...files: File[]) => pick('input[type="file"][accept=".vrm,.glb"]', ...files);

/** The lines of the one toast `level` raised, and the Error Details text its link opens. */
const toastReport = async (level: typeof toast.error) => {
  await waitFor(() => expect(level).toHaveBeenCalledTimes(1));
  const toasted = render(<>{vi.mocked(level).mock.calls[0][0] as ReactNode}</>);
  const lines = [...toasted.container.querySelectorAll('span')].map((line) => line.textContent ?? '');
  fireEvent.click(within(toasted.container).getByRole('button', { name: 'View Details →' }));
  toasted.unmount();
  const details = getErrorDetailsState().entry?.details ?? '';
  closeErrorDetails();
  return { lines, details };
};

beforeEach(() => {
  localStorage.clear();
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  acceptAgeGate();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
const levels = [toast.error, toast.success, toast.info, toast.warn, toast.warning];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); levels.forEach((level) => vi.mocked(level).mockClear()); });

const open = async () => {
  renderMainMenu();
  await screen.findByRole('radio', { name: 'Worlds' });
  levels.forEach((level) => vi.mocked(level).mockClear()); // the menu's own start-up toasts
};

describe('importing dictionaries from the Main Menu', () => {
  it('names a world file and points it to the Worlds tab', async () => {
    await open();

    pickDictionaries(json('realm.json', { formamorphKind: 'world', worldOverview: {} }));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import realm.json.", "That's a world file. Import it from the Worlds tab."]);
  });

  it('names a file that is not JSON, and keeps the parser text in View Details', async () => {
    await open();

    pickDictionaries(new File(['{"entries":'], 'cut.json', { type: 'application/json' }));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import cut.json.", "This isn't a valid dictionary file."]);
    expect(report.lines.join(' ')).not.toMatch(/JSON/);
    expect(report.details).toMatch(/JSON/);
  });

  it('stores the lorebook inside a NovelAI PNG, and names why another PNG was refused', async () => {
    await open();
    const store = vi.spyOn(DictionaryStorageService, 'storeDictionaryIf');
    const lorebook = btoa(JSON.stringify({ lorebookVersion: 5, entries: [{ keys: ['gate'], text: 'The gate sticks.', enabled: true }] }));

    pickDictionaries(pngFile('Picture Lore.png', 'naidata', lorebook), pngFile('Portrait.png', 'Comment', 'hello'));

    const report = await toastReport(toast.warning);
    expect(report.lines.join(' ')).toContain('This PNG has no readable NovelAI lorebook.');
    expect(report.lines.join(' ')).toContain('Portrait.png');
    expect(store).toHaveBeenCalledTimes(1);
    expect(store.mock.calls[0][0]).toMatchObject({ name: 'Picture Lore', data: { entries: [{ value: 'The gate sticks.' }] } });
  });

  it('names the file when storage is full', async () => {
    await open();
    vi.spyOn(DictionaryStorageService, 'storeDictionaryIf').mockRejectedValue(quotaError());

    pickDictionaries(dictionaryFile('Gatehouse Lore'));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import Gatehouse Lore.json.", 'The storage is full.']);
    expect(report.details).toContain('Encountered full disk');
  });

  it('stores native, World Info and card-shaped files, and keeps one row for a listing picked twice', async () => {
    await open();
    const listed = { ...JSON.parse(await dictionaryFile('Listed Lore').text()), source: { sourceId: 'listing-lore' } };

    pickDictionaries(
      dictionaryFile('Native Lore'),
      json('Info Lore.json', { entries: { 0: { uid: 0, key: ['well'], content: 'The well is dry.' } } }),
      json('Card Lore.json', { spec: 'chara_card_v2', data: { name: 'Wren', character_book: { entries: [{ keys: ['gate'], content: '{{char}} waits.' }] } } }),
      json('Listed Lore.json', listed),
      json('Listed Lore again.json', listed),
    );

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Imported 4 dictionaries. 1 already in your library.'));
    const names = (await DictionaryStorageService.getDictionaryMetadata()).map((meta) => meta.name);
    expect(names.filter((name) => ['Native Lore', 'Info Lore', 'Wren', 'Listed Lore'].includes(name)).sort())
      .toEqual(['Info Lore', 'Listed Lore', 'Native Lore', 'Wren']);
  });

  it('warns about a lossy file by name, and lists what it lost in View Details', async () => {
    await open();

    pickDictionaries(dictionaryFile('Native Lore'), json('Dock Lore.json', lossyBook));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 2 dictionaries.', "Parts of Dock Lore.json didn't import: group, outlet entries."]);
    expect(report.details).toBe("Dock Lore.json\nSettings that don't apply: group\nOutlet entries, turned off: Tide");
    expect(toast.success).not.toHaveBeenCalledWith('Imported 2 dictionaries.');
  });

  it('counts several lossy files, and lists each in View Details', async () => {
    await open();

    pickDictionaries(json('Dock Lore.json', lossyBook), json('Pier Lore.json', { ...lossyBook, name: 'Pier Lore' }));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 2 dictionaries.', "Parts of 2 files didn't import."]);
    expect(report.details.split('\n\n').map((file) => file.split('\n')[0])).toEqual(['Dock Lore.json', 'Pier Lore.json']);
  });
});

describe('importing entities from the Main Menu', () => {
  it('names a JSON file that is not a card', async () => {
    await open();

    pickEntities(json('notes.json', { kind: 'something else' }));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import notes.json.", "This JSON isn't a SillyTavern character card."]);
  });

  it('names a world file and says it is not a card', async () => {
    await open();

    pickEntities(json('realm.json', { formamorphKind: 'world', worldOverview: {} }));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import realm.json.", "This JSON isn't a SillyTavern character card."]);
  });

  it('shows the written line that points a card holding world data to the Worlds tab', async () => {
    await open();

    pickEntities(cardImageOf('world'));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import world.webp.", "That's a world file. Import it from the Worlds tab."]);
  });

  it('names the good and the bad file of a batch', async () => {
    await open();

    pickEntities(tavernCard('Wren Watcher'), json('notes.json', { kind: 'something else' }));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 1 entity.', "Couldn't import notes.json.", "This JSON isn't a SillyTavern character card."]);
  });

  it('names the file when storage fails, and keeps the raw message in View Details', async () => {
    await open();
    vi.spyOn(EntityStorageService, 'storeEntityIf').mockRejectedValue(new Error('Transaction aborted'));

    pickEntities(tavernCard('Wren Watcher'));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import Wren Watcher.json.", 'Formamorph cannot save the entity.']);
    expect(report.details).toContain('Transaction aborted');
  });

  it('keeps a card that stored when its lorebook fails, and names the lorebook as skipped', async () => {
    await open();
    vi.spyOn(DictionaryStorageService, 'storeDictionaryIf').mockRejectedValue(quotaError());

    pickEntities(tavernCard('Wren Watcher', true));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 1 entity.', "Couldn't import the lorebook in Wren Watcher.json.", 'The storage is full.']);
    expect(report.details).toContain('Encountered full disk');
    expect((await EntityStorageService.getEntityMetadata()).map((meta) => meta.name)).toContain('Wren Watcher');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("credits a card's lorebook to the card's creator in the library", async () => {
    await open();

    pickEntities(json('Wren Watcher.json', {
      spec: 'chara_card_v2',
      data: { name: 'Wren Watcher', creator: 'Rowan', character_book: { name: 'Gate Lore', entries: [{ keys: ['gate'], content: 'The gate sticks.' }] } },
    }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Imported 1 entity, 1 lorebook.'));
    const book = (await DictionaryStorageService.getDictionaryMetadata()).find((meta) => meta.name === 'Gate Lore');
    expect(book?.author).toBe('Rowan');
  });

  it("warns about the card whose lorebook lost settings, and lists them in View Details", async () => {
    await open();

    pickEntities(tavernCard('Wren Watcher'), lossyCard('Dock Hand'));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 2 entities, 1 lorebook.', "Parts of Dock Hand.json didn't import: group, outlet entries."]);
    expect(report.details).toBe("Dock Hand.json\nSettings that don't apply: group\nOutlet entries, turned off: Tide");
  });

  it("names a card's dropped fields, and shows their text in View Details", async () => {
    await open();

    pickEntities(json('Dock Hand.json', { spec: 'chara_card_v2', data: { name: 'Dock Hand', system_prompt: 'Stay terse.' } }));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 1 entity.', "Parts of Dock Hand.json didn't import: system_prompt."]);
    expect(report.details).toBe('Dock Hand.json\nNot imported, system_prompt:\nStay terse.');
  });

  it('reports nothing lost for a card that failed to store', async () => {
    await open();
    vi.spyOn(EntityStorageService, 'storeEntityIf').mockRejectedValueOnce(new Error('Transaction aborted'));

    pickEntities(lossyCard('Dock Hand'), tavernCard('Wren Watcher'));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 1 entity.', "Couldn't import Dock Hand.json.", 'Formamorph cannot save the entity.']);
    expect(report.details).not.toContain("Settings that don't apply");
  });

  it("reports nothing lost for a card's lorebook that failed to store", async () => {
    await open();
    vi.spyOn(DictionaryStorageService, 'storeDictionaryIf').mockRejectedValue(quotaError());

    pickEntities(lossyCard('Dock Hand'));

    const report = await toastReport(toast.warning);
    expect(report.lines).toEqual(['Imported 1 entity.', "Couldn't import the lorebook in Dock Hand.json.", 'The storage is full.']);
    expect(report.details).not.toContain("Settings that don't apply");
  });
});

describe('importing player avatars from the Main Menu', () => {
  const avatar = (name: string) => new File([new Uint8Array([1, 2, 3])], name);

  it('names the file when the library cannot store it', async () => {
    await open();
    vi.spyOn(ModelStorageService, 'findDuplicate').mockResolvedValue(null);
    vi.spyOn(ModelStorageService, 'addModel').mockRejectedValue(quotaError());

    pickAvatars(avatar('knight.vrm'));

    const report = await toastReport(toast.error);
    expect(report.lines).toEqual(["Couldn't import knight.vrm.", 'The storage is full.']);
    expect(report.details).toContain('Encountered full disk');
  });

  it('counts a declined duplicate as neither imported nor skipped', async () => {
    await open();
    vi.spyOn(ModelStorageService, 'findDuplicate').mockResolvedValue({ name: 'Knight' } as Awaited<ReturnType<typeof ModelStorageService.findDuplicate>>);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const addModel = vi.spyOn(ModelStorageService, 'addModel');

    pickAvatars(avatar('knight.vrm'));

    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(addModel).not.toHaveBeenCalled();
    const shown = levels.flatMap((level) => toastTexts(vi.mocked(level)));
    expect(shown.filter((text) => /Imported|Couldn't import/.test(text))).toEqual([]);
  });

  it('reports the files that stored when another is declined', async () => {
    await open();
    vi.spyOn(ModelStorageService, 'findDuplicate').mockImplementation(async (file) =>
      (file as File).name === 'knight.vrm' ? ({ name: 'Knight' } as Awaited<ReturnType<typeof ModelStorageService.findDuplicate>>) : null);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.spyOn(ModelStorageService, 'addModel').mockResolvedValue({} as Awaited<ReturnType<typeof ModelStorageService.addModel>>);

    pickAvatars(avatar('knight.vrm'), avatar('mage.vrm'));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Imported 1 player avatar.'));
  });
});
