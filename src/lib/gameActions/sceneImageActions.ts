import { delegate, type FamilyShape } from './delegate';

/** Scene image actions: draw, tag, cancel, delete. */
export interface SceneImageActions {
  onSceneImage: (tags?: string, page?: number) => void;
  onSceneTags: (page?: number) => void;
  onCancelSceneImage: () => void;
  onDeleteSceneImage: (turnId: string, index: number) => void;
}

export const SCENE_IMAGE_SHAPE: FamilyShape<SceneImageActions> = {
  onSceneImage: true, onSceneTags: true, onCancelSceneImage: true, onDeleteSceneImage: true,
};

export const createSceneImageActions = (latest: () => SceneImageActions): SceneImageActions => delegate(SCENE_IMAGE_SHAPE, latest);
