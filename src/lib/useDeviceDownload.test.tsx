import { renderHook, act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDictionaryFile } from './dictionaryFile';
import { embedEntityCard, readEntityCard } from './entityCard';
import { migrateWorld } from './version';

const mocks = vi.hoisted(() => ({
  fetchCatalogContent: vi.fn(),
  downloadBlob: vi.fn(),
  serializeJsonBlob: vi.fn(async (value: unknown) => new Blob([JSON.stringify(value)])),
  exportEntityCard: vi.fn(async () => new Blob(['card'], { type: 'image/webp' })),
  fetchListingDetails: vi.fn(async () => null as { compatibleWorlds?: { id: string; name: string }[] } | null),
  drawn: [] as string[][],
}));

vi.mock('./fetchCatalogContent', () => ({ fetchCatalogContent: mocks.fetchCatalogContent }));
vi.mock('./downloadBlob', () => ({ downloadBlob: mocks.downloadBlob }));
vi.mock('./jsonFileWorkerUtils', () => ({ serializeJsonBlob: mocks.serializeJsonBlob }));
vi.mock('./entityFile', () => ({ exportEntityCard: mocks.exportEntityCard }));
vi.mock('@/services/WorldStorageService', () => ({
  default: { fetchListingDetails: mocks.fetchListingDetails },
}));
// jsdom has no canvas: the card's own render is swapped for one that records the layers it draws.
vi.mock('./formaquestion/mascotCardFile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./formaquestion/mascotCardFile')>();
  return {
    ...actual,
    mascotCardFileFromData: (card: Parameters<typeof actual.mascotCardFileFromData>[0]) => actual.mascotCardFileFromData(card, {
      render: async (layers) => {
        mocks.drawn.push(await Promise.all(layers.map((layer) => blobText(layer))));
        return { bytes: fakeWebp(), width: 4, height: 4 };
      },
    }),
  };
});
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from 'react-toastify';
import { toastTexts } from '@/test/toastText';
import { PROMPT_TEXT_KEYS } from './promptPresets';
import { SHARE_KIND, parseSharedJson } from './promptPresetShare';
import { defaultMascotRig, type MascotImageRef, type MascotRig } from './formaquestion/mascot';
import { buildMascotCardData } from './formaquestion/mascotCard';
import { readMascotCard, storeMascotCard } from './formaquestion/mascotCardFile';
import { useDeviceDownload } from './useDeviceDownload';
import { coverData } from './mediaImages';
import { READABLE_FORMATS } from './contentFormat';

const worldListing = {
  _id: 'world-listing', id: 'world-listing', kind: 'world', name: 'Sedge Landing', listingChangelog: 'Website-only metadata',
};
const entityListing = { _id: 'entity-listing', id: 'entity-listing', kind: 'entity', name: 'River Warden' };
const dictionaryListing = { _id: 'dictionary-listing', id: 'dictionary-listing', kind: 'dictionary', name: 'Harbor Terms' };
const modelListing = { _id: 'model-listing', id: 'model-listing', kind: 'model', name: 'Robot Girl' };
const presetListing = { _id: 'preset-listing', id: 'preset-listing', kind: 'prompt', name: 'Harbor Voice' };
const mascotListing = { _id: 'mascot-listing', id: 'mascot-listing', kind: 'mascot', name: 'Ferry Cat' };

/** A preset as the listing serves it: the share artifact the app publishes unchanged. */
const sharedPreset = {
  formamorphKind: SHARE_KIND, format: 2, appVersion: '3.0.1', name: 'Harbor Voice: Night',
  style: 'markdown', values: { [PROMPT_TEXT_KEYS[0]]: 'Speak like the tide.' },
};

const stored = (id: string): MascotImageRef => ({ kind: 'stored', id });
/** A rig whose Initial pick draws the base and the wave layer, never the off-pick grin. */
const mascotRig: MascotRig = {
  ...defaultMascotRig(),
  base: stored('base'),
  layers: [
    { id: 'wave', name: 'Wave', kind: 'state', enabled: true, images: [stored('arm')] },
    { id: 'grin', name: 'Grin', kind: 'expression', enabled: true, images: [stored('mouth')] },
  ],
  picks: { ...defaultMascotRig().picks, initial: { expression: null, state: 'wave' } },
};
/** A Mascot listing's content: the card data, each image a PNG data URL whose bytes spell its id. */
const mascotContent = buildMascotCardData('Ferry Cat', mascotRig, (ref) => `data:image/png;base64,${btoa((ref as { id: string }).id)}`, '3.0.1');

const blobText = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsText(blob);
});

function fakeWebp(): Uint8Array {
  const payload = [1, 2, 3, 4];
  const out = new Uint8Array(20 + payload.length);
  const view = new DataView(out.buffer);
  const put4 = (value: string, index: number) => {
    for (let offset = 0; offset < 4; offset++) out[index + offset] = value.charCodeAt(offset);
  };
  put4('RIFF', 0);
  view.setUint32(4, out.length - 8, true);
  put4('WEBP', 8);
  put4('VP8 ', 12);
  view.setUint32(16, payload.length, true);
  out.set(payload, 20);
  return out;
}

describe('useDeviceDownload', () => {
  it.each([undefined, 'River Quill'])('uses publisher fallback only for blank device-download credit (%s)', async (author) => {
    const { result } = renderHook(() => useDeviceDownload());
    const publisher = { id: 'publisher', username: 'Wren' };
    const credit = author ?? 'Wren';
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'e', name: 'Guide', author });
    await act(async () => { await result.current.download({ ...entityListing, author: publisher }); });
    expect(mocks.exportEntityCard).toHaveBeenLastCalledWith(expect.anything(), undefined, expect.anything(), { author: credit });
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'd', name: 'Lore', entries: [], author });
    await act(async () => { await result.current.download({ ...dictionaryListing, author: publisher }); });
    expect(mocks.serializeJsonBlob).toHaveBeenLastCalledWith(expect.objectContaining({ author: credit }), 2);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.drawn.length = 0;
  });

  it('writes a world JSON file with its published image links intact and no local-library action', async () => {
    mocks.fetchCatalogContent.mockResolvedValue({
      id: 'published-world-id',
      version: '2.16.0',
      worldOverview: { name: 'Sedge Landing', thumbnail: 'https://cdn.example/sedge.webp' },
      entities: [], locations: [{ id: 'shore', name: 'Shore', backgroundImage: 'https://cdn.example/shore.webp' }],
    });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(worldListing); });

    expect(mocks.fetchCatalogContent).toHaveBeenCalledWith('world-listing', expect.any(Function));
    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Sedge Landing.json');
    const payload = JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]));
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('listingChangelog');
    expect(payload.worldOverview.thumbnail).toBe('https://cdn.example/sedge.webp');
    expect(payload.locations[0].backgroundImage).toBe('https://cdn.example/shore.webp');
    expect(coverData(migrateWorld(payload).worldOverview)).toBe('https://cdn.example/sedge.webp');
    expect(toast.success).toHaveBeenCalledWith('"Sedge Landing" downloaded');
  });

  it.each([
    [worldListing, { worldOverview: { name: 'W' } }, 'world'],
    [entityListing, { name: 'River Warden' }, 'entity'],
    [dictionaryListing, { name: 'Harbor Terms', entries: [] }, 'dictionary'],
  ] as const)('writes no file for a $2 listing in a newer format', async (listing, content, kind) => {
    mocks.fetchCatalogContent.mockResolvedValue({ ...content, format: READABLE_FORMATS[kind] + 1 });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(listing); });

    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(toastTexts(vi.mocked(toast.error)).join(' ')).toContain(`This ${kind} requires a Formamorph update.`);
  });

  it('writes existing entity cards and dictionary files in their importable formats', async () => {
    const { result } = renderHook(() => useDeviceDownload());
    const entityFile = await vi.importActual<typeof import('./entityFile')>('./entityFile');
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'entity-content', name: 'River Warden', images: ['https://cdn.example/river.webp'] });
    const card = embedEntityCard(
      fakeWebp(),
      JSON.stringify(entityFile.buildEntityCardData({ id: 'entity-content', name: 'River Warden', type: 'guide' })),
      { w: 4, h: 4 },
    );
    mocks.exportEntityCard.mockResolvedValueOnce(new Blob([card], { type: 'image/webp' }));

    await act(async () => { await result.current.download(entityListing); });

    // The card names the listing it came from, so an importer can reconnect it.
    expect(mocks.exportEntityCard).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'River Warden' }),
      undefined,
      { source: { sourceId: 'entity-listing', sourceName: 'River Warden' } },
      undefined,
    );
    expect(mocks.downloadBlob).toHaveBeenLastCalledWith(expect.any(Blob), 'River Warden.webp');
    const entityBytes = new Uint8Array(await vi.mocked(mocks.downloadBlob).mock.calls[0][0].arrayBuffer());
    const entityJson = readEntityCard(entityBytes);
    expect(entityFile.parseEntityCardData(JSON.parse(entityJson as string))).toMatchObject({ name: 'River Warden', type: 'guide' });

    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'dictionary-content', name: 'Harbor Terms', entries: [] });
    await act(async () => { await result.current.download(dictionaryListing); });

    expect(mocks.downloadBlob).toHaveBeenLastCalledWith(expect.any(Blob), 'Harbor Terms.json');
    const payload = JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[1][0]));
    expect(parseDictionaryFile(payload)).toMatchObject({ name: 'Harbor Terms', entries: [] });
    expect(payload.source).toEqual({ sourceId: 'dictionary-listing', sourceName: 'Harbor Terms' });
  });

  it('writes the worlds a component listing is offered for, so an importer can link them', async () => {
    const { result } = renderHook(() => useDeviceDownload());
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'dictionary-content', name: 'Harbor Terms', entries: [] });
    mocks.fetchListingDetails.mockResolvedValueOnce({
      compatibleWorlds: [{ id: 'world-listing', name: 'Sedge Landing' }],
    });

    await act(async () => { await result.current.download(dictionaryListing); });

    const payload = JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]));
    expect(payload.associations).toEqual([{ id: 'world-listing', name: 'Sedge Landing' }]);
    // The file names the world; it never carries it.
    expect(payload.worldOverview).toBeUndefined();
  });

  it('writes a component file with no associations when the server cannot be reached', async () => {
    const { result } = renderHook(() => useDeviceDownload());
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'dictionary-content', name: 'Harbor Terms', entries: [] });
    mocks.fetchListingDetails.mockResolvedValueOnce(null);

    await act(async () => { await result.current.download(dictionaryListing); });

    const payload = JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]));
    expect(payload.associations).toBeUndefined();
    expect(parseDictionaryFile(payload)).toMatchObject({ name: 'Harbor Terms' });
  });

  it('writes the Avatar\'s own .vrm bytes rather than a JSON wrapper', async () => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({
      vrm: `data:model/gltf-binary;base64,${Buffer.from('vrm-bytes').toString('base64')}`,
      license: { metaVersion: '1' },
      hash: 'content-hash',
    });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(modelListing); });

    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Robot Girl.vrm');
    const blob = vi.mocked(mocks.downloadBlob).mock.calls[0][0] as Blob;
    expect(blob.type).toBe('model/gltf-binary');
    expect(Buffer.from(await blob.arrayBuffer()).toString()).toBe('vrm-bytes');
    expect(toast.success).toHaveBeenCalledWith('"Robot Girl" downloaded');
  });

  it('writes a prompt preset as the share file the app\'s preset import reads', async () => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', ...sharedPreset });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Harbor_Voice_Night.preset.json');
    const parsed = parseSharedJson(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]), '3.0.1');
    expect(parsed.error).toBeUndefined();
    expect(parsed.preset).toMatchObject({ name: 'Harbor Voice: Night', values: { [PROMPT_TEXT_KEYS[0]]: 'Speak like the tide.' } });
    expect(parsed.warnings).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith('"Harbor Voice" downloaded');
  });

  it('refuses listing content that is not a preset share file and saves nothing', async () => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', name: 'Harbor Voice', entries: [] });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    expect(toastTexts(vi.mocked(toast.error))).toContain('This listing is not a Formamorph prompt preset.View Details →');
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('saves a released preset listing under the standard fields', async () => {
    const { formamorphKind: _kind, format: _format, ...content } = sharedPreset;
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', kind: 'formamorph-prompt-preset', formatVersion: 1, ...content });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    const saved = JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]));
    expect(saved).toEqual({ ...sharedPreset, format: READABLE_FORMATS.prompt });
  });

  it('saves an old preset listing with the reply formats its app added by itself', async () => {
    const old = { ...sharedPreset, values: { ...sharedPreset.values, weatherUserPrompt: 'Look up. <NARRATION>', inventoryPrompt: '' } };
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', ...old });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    const parsed = parseSharedJson(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]), '3.0.1');
    expect(parsed.preset?.values).toEqual({ ...old.values, weatherUserPrompt: 'Look up. <NARRATION>\n\n<REPLY FORMAT>' });
  });

  it('saves a current preset listing without the chip its author deleted', async () => {
    const edited = { ...sharedPreset, format: READABLE_FORMATS.prompt, values: { weatherUserPrompt: 'Look up. <NARRATION>' } };
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', ...edited });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    expect(JSON.parse(await blobText(vi.mocked(mocks.downloadBlob).mock.calls[0][0]))).toEqual(edited);
  });

  it('refuses a preset listing in a newer format and saves nothing', async () => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'preset-content', ...sharedPreset, format: READABLE_FORMATS.prompt + 1 });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(presetListing); });

    expect(toastTexts(vi.mocked(toast.error)).join()).toContain('This prompt preset requires a Formamorph update.');
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('writes a Mascot as a WebP of its Initial look that the Mascot card import reads', async () => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'mascot-content', ...mascotContent });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(mascotListing); });

    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Ferry Cat.webp');
    // The Initial look is the base under the picked wave, drawn from the card's own images.
    expect(mocks.drawn).toEqual([['base', 'arm']]);
    const file = vi.mocked(mocks.downloadBlob).mock.calls[0][0] as Blob;
    expect(file.type).toBe('image/webp');
    const card = await readMascotCard(file);
    expect(card.name).toBe('Ferry Cat');
    expect(card.images).toEqual(mascotContent.images);
    const images: string[] = [];
    const rig = await storeMascotCard(card, { add: async (blob) => String(images.push(await blobText(blob)) - 1), remove: async () => {} });
    expect(images).toEqual(['base', 'arm', 'mouth']);
    expect(rig.base).toEqual(stored('0'));
    expect(rig.layers.map((layer) => [layer.id, layer.images])).toEqual([['wave', [stored('1')]], ['grin', [stored('2')]]]);
    expect(rig.picks.initial).toEqual({ expression: null, state: 'wave' });
    expect(toast.success).toHaveBeenCalledWith('"Ferry Cat" downloaded');
  });

  it.each([undefined, ''])('saves a listing with no kind (%j) as a world file', async (kind) => {
    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'published-world-id', worldOverview: { name: 'Sedge Landing' } });
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download({ ...worldListing, kind }); });

    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Sedge Landing.json');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('fails a listing of a kind this build cannot save and saves no file', async () => {
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download({ _id: 'odd-listing', id: 'odd-listing', kind: 'storyboard', name: 'Tide Tables' }); });

    expect(toastTexts(vi.mocked(toast.error))).toContain("This kind of listing can't be saved to your device.View Details →");
    expect(mocks.fetchCatalogContent).not.toHaveBeenCalled();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(mocks.serializeJsonBlob).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('reports a failed portrait or serializer without falsely reporting a saved file', async () => {
    mocks.fetchCatalogContent.mockResolvedValue({ id: 'entity-content', name: 'River Warden', images: ['https://cdn.example/river.webp'] });
    mocks.exportEntityCard.mockRejectedValueOnce(new Error('Portrait fetch failed'));
    const { result } = renderHook(() => useDeviceDownload());

    await act(async () => { await result.current.download(entityListing); });

    await waitFor(() => expect(toastTexts(vi.mocked(toast.error))).toContain('Portrait fetch failedView Details →'));
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    await act(async () => { await result.current.download(entityListing); });

    expect(mocks.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'River Warden.webp');
    expect(toast.success).toHaveBeenCalledWith('"River Warden" downloaded');
  });

  it('reports content fetch and JSON serialization failures without saving a file', async () => {
    const { result } = renderHook(() => useDeviceDownload());
    mocks.fetchCatalogContent.mockRejectedValueOnce(new Error('Content fetch failed'));

    await act(async () => { await result.current.download(worldListing); });

    expect(toastTexts(vi.mocked(toast.error))).toContain('Content fetch failedView Details →');
    expect(mocks.downloadBlob).not.toHaveBeenCalled();

    mocks.fetchCatalogContent.mockResolvedValueOnce({ id: 'published-world-id', worldOverview: { name: 'Sedge Landing' } });
    mocks.serializeJsonBlob.mockRejectedValueOnce(new Error('Serialization failed'));
    await act(async () => { await result.current.download(worldListing); });

    expect(toastTexts(vi.mocked(toast.error))).toContain('Serialization failedView Details →');
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('ignores a duplicate click while the listing is already downloading', async () => {
    let resolveDownload: ((content: unknown) => void) | undefined;
    mocks.fetchCatalogContent.mockImplementationOnce(() => new Promise((resolve) => { resolveDownload = resolve; }));
    const { result } = renderHook(() => useDeviceDownload());

    act(() => {
      void result.current.download(worldListing);
      void result.current.download(worldListing);
    });
    expect(mocks.fetchCatalogContent).toHaveBeenCalledTimes(1);

    await act(async () => { resolveDownload?.({ id: 'published-world-id', worldOverview: { name: 'Sedge Landing' } }); });
    await waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledTimes(1));
  });
});
