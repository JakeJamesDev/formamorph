import { i18n } from '@/i18n/instance';
import type { Entity, OnMap } from '@/types';

/** The four values in editor order, with the label the control shows. */
export const ON_MAP_OPTIONS: readonly { value: OnMap; readonly label: string }[] = [
  { value: 'always', get label() { return i18n.t(($) => $.game.onMap.always); } },
  { value: 'onceMet', get label() { return i18n.t(($) => $.game.onMap.onceMet); } },
  { value: 'whenNearby', get label() { return i18n.t(($) => $.game.onMap.whenNearby); } },
  { value: 'never', get label() { return i18n.t(($) => $.game.onMap.never); } },
];

/** The ⓘ body beside the control. */
export const onMapInfo = (): string => i18n.t(($) => $.game.onMap.info);

/** `raw` as an On Map value. */
export const readOnMap = (raw: unknown): OnMap | undefined =>
  ON_MAP_OPTIONS.find((o) => o.value === raw)?.value;

/** The entity's On Map. Absent, or a value this build does not know, reads as Always. */
export const onMapOf = (entity: Pick<Entity, 'onMap'>): OnMap => readOnMap(entity.onMap) ?? 'always';

/** Whether the Map lists the entity at one place. `known`: met, or no Stranger Name. `inReach`: the player's place
 *  or a Nearby one. */
export function shownOnMap(onMap: OnMap, known: boolean, inReach: boolean): boolean {
  switch (onMap) {
    case 'never': return false;
    case 'onceMet': return known;
    case 'whenNearby': return inReach;
    case 'always': return true;
  }
}

/** The field to store for `raw`: nothing for Always, an absent field or a value this build does not know. */
export function storedOnMap(raw: unknown): { onMap?: OnMap } {
  const value = readOnMap(raw);
  return value && value !== 'always' ? { onMap: value } : {};
}

/** A copy of `entity` with `onMap`; Always is stored as no field. */
export function withOnMap<T extends { onMap?: OnMap }>(entity: T, onMap: OnMap): T {
  const { onMap: _was, ...rest } = entity;
  return { ...rest, ...storedOnMap(onMap) } as T;
}
