/**
 * The merge category for custom Mascots, each with its images. A Mascot the folder lacks, or one that lacks an
 * image AppData has, counts as new. The folder's version of a Mascot stays, and only missing images are written.
 */
import { i18n } from '@/i18n/instance';
import { currentCustomMascots, storeMascots } from '@/components/formaquestion/useHelpSettings';
import { helpSettingsCodec } from '@/lib/formaquestion/helpSettings';
import { putMascotImage } from '@/lib/formaquestion/mascotImageStore';
import { customMascots, type MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { mascotImageIds } from '@/lib/formaquestion/mascotRigEdits';
import { holdsMascotImage, MASCOT_IMAGES } from '@/lib/backupRestore';
import { PLAYER_STORES } from '../../../electron/playerStores.cjs';
import type { MergeCategory, MergeItem } from './engine';
import type { ProfileMergeBridge } from './bridge';
import { readRecord, textOr } from './sourceRead';
import { MERGE_KEYS } from './keys';

const IMAGES_KEY = PLAYER_STORES.mascotImages.mergeKey;

/** The AppData profile's own Mascots and the sizes of the images they use. */
async function readAppData(bridge: ProfileMergeBridge) {
  const [settings, summaries] = await Promise.all([bridge.settings(), bridge.summaries([IMAGES_KEY])]);
  const raw = settings[PLAYER_STORES.mascots.key];
  let mascots: readonly MascotPreset[] = [];
  try {
    if (raw !== undefined) mascots = customMascots(helpSettingsCodec.parse(raw).mascotPresets);
  } catch {
    // A bad value holds no Mascots, as the app reads it.
  }
  const used = new Set(mascots.flatMap((mascot) => [...mascotImageIds(mascot.rig)]));
  const rows = (summaries[IMAGES_KEY] ?? []).filter(({ id }) => used.has(id));
  return { mascots, imageSizes: new Map(rows.map(({ id, size }) => [id, size] as const)) };
}

/** For each of `mascots`, the images that the AppData profile has and this device lacks or can't read. */
async function missingImages(mascots: readonly MascotPreset[], theirs: ReadonlyMap<string, number>): Promise<string[][]> {
  const db = await MASCOT_IMAGES.open();
  try {
    const missing: string[][] = [];
    for (const mascot of mascots) {
      const ids: string[] = [];
      for (const id of mascotImageIds(mascot.rig)) if (theirs.has(id) && !(await holdsMascotImage(db, id))) ids.push(id);
      missing.push(ids);
    }
    return missing;
  } finally {
    db.close();
  }
}

const itemOf = (mascot: MascotPreset, size: number): MergeItem => ({ id: mascot.id, label: textOr(mascot.name, mascot.id), size });

export function mascotsCategory(bridge: ProfileMergeBridge): MergeCategory {
  let appData: ReturnType<typeof readAppData> | undefined;
  const source = () => (appData ??= readAppData(bridge));
  return {
    key: MERGE_KEYS.mascots,
    label: i18n.t(($) => $.game.profileMergeCopy.mascots),
    stamped: false,
    unit: 'items',
    // A Mascot that lacks an image is left out, so the plan counts it as new.
    target: async () => {
      const { imageSizes } = await source();
      const mine = currentCustomMascots();
      const missing = await missingImages(mine, imageSizes);
      return mine.filter((_, index) => !missing[index].length).map((mascot) => itemOf(mascot, 0));
    },
    source: async () => {
      const { mascots, imageSizes } = await source();
      return mascots.map((mascot) => itemOf(mascot, [...mascotImageIds(mascot.rig)].reduce((sum, id) => sum + (imageSizes.get(id) ?? 0), 0)));
    },
    copy: async (item) => {
      const { mascots, imageSizes } = await source();
      // Read again: the settings category can copy the whole help settings first.
      const mine = currentCustomMascots().find((mascot) => mascot.id === item.id);
      const mascot = mine ?? mascots.find(({ id }) => id === item.id);
      if (!mascot) throw new Error(i18n.t(($) => $.game.profileMergeCopy.noLongerHolds));
      // Images first, so a listed Mascot has them.
      const [missing] = await missingImages([mascot], imageSizes);
      for (const id of missing) {
        // Narrowed below: the reader sends whatever the AppData store holds.
        const { blob } = (await readRecord(bridge, IMAGES_KEY, id)) as unknown as { blob?: unknown };
        if (!(blob instanceof Blob)) throw new Error(i18n.t(($) => $.game.profileMergeCopy.fileMissing));
        await putMascotImage(id, blob);
      }
      if (!mine) storeMascots([mascot]);
    },
  };
}
