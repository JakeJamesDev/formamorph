import * as THREE from 'three';
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMMetaLoaderPlugin } from '@pixiv/three-vrm';

/**
 * Renders a portrait thumbnail for a VRM that carries no embedded one, by loading it offscreen and taking a
 * single frame. The fallback half of the library's thumbnail story — `vrmMeta.readVrmMeta` supplies the
 * embedded image when there is one, and this runs only when there isn't.
 *
 * Follows `vrmMorphLoader.ts`'s headless discipline (load, read, dispose), but needs a real WebGL context,
 * so unlike that module it can't run without a GPU-backed canvas.
 */

/** Matches VRMViewer's framing so a thumbnail reads like the model the player will actually see. */
const FOV = 30;
/**
 * Close-up height in eye rises, the head bone up to the eye bone. Ears and hats can't inflate it, and at five
 * rises the head nearly fills the frame like a VRoid Studio thumbnail.
 */
const CLOSE_UP_EYE_RISES = 5;
/** Close-up height in head-heights, the head bone up to the top of the bounds, for a rig with no eye bone. */
const CLOSE_UP_HEADS = 1.5;
/** How far the aim sits above the eyes, in eye rises, so the eyes land just below mid-frame. */
const EYE_TARGET_RISE = 0.4;
/** The same aim for a rig with no eye bone, above the head bone in head-heights. */
const HEAD_TARGET_RISE = 0.42;
/** Margin so a bounds-fitted model doesn't touch the frame edge. */
const FIT_MARGIN = 1.2;
/**
 * 2:3 by default, matching the library card's portrait frame — a square would be upscaled to the card's
 * height and have its sides cropped away by `object-cover`. Rendered at twice the card's on-screen width so
 * it still reads on a high-DPI display.
 */
const DEFAULT_WIDTH = 512;
const DEFAULT_HEIGHT = 768;

/** Distance at which `height` exactly fills a 30° vertical FOV. */
const distanceToFit = (height: number) => height / 2 / Math.tan((FOV * Math.PI) / 180 / 2);

/** Where to put the camera and what to aim it at. */
export interface ModelFraming {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Choose a camera placement: a close-up of the head when the model has a head bone, otherwise a fit of the
 * whole model. A plain `.glb` has no humanoid rig, and guessing where its "head" is would frame arbitrary
 * geometry badly — showing all of it is the honest answer.
 *
 * Assumes the model already faces +Z (VRM 1.0 natively; VRM 0.0 once rotated).
 */
export function frameModel(head: THREE.Vector3 | null, bounds: THREE.Box3, eye: THREE.Vector3 | null = null): ModelFraming {
  if (head) {
    if (eye && eye.y > head.y) {
      const eyeRise = eye.y - head.y;
      const target = new THREE.Vector3(head.x, eye.y + eyeRise * EYE_TARGET_RISE, head.z);
      const distance = distanceToFit(eyeRise * CLOSE_UP_EYE_RISES);
      return { position: new THREE.Vector3(target.x, target.y, target.z + distance), target };
    }
    // Floored so bounds that sit below the head bone still yield a usable head height, not a camera inside it.
    const headHeight = Math.max(bounds.max.y - head.y, 0.01);
    const target = new THREE.Vector3(head.x, head.y + headHeight * HEAD_TARGET_RISE, head.z);
    const distance = distanceToFit(headHeight * CLOSE_UP_HEADS);
    return { position: new THREE.Vector3(target.x, target.y, target.z + distance), target };
  }
  const size = bounds.getSize(new THREE.Vector3());
  const target = bounds.getCenter(new THREE.Vector3());
  // Fit the largest dimension, not just height: a wide, flat model would overflow the sides otherwise.
  const distance = distanceToFit(Math.max(size.x, size.y, size.z)) * FIT_MARGIN;
  return { position: new THREE.Vector3(target.x, target.y, target.z + distance), target };
}

/**
 * Stands in for the real `VRMMetaLoaderPlugin`, which throws on any VRM 1.0 `licenseUrl` outside its
 * accept-list — an ordinary user file would fail to load outright. We already have the metadata from
 * `readVrmMeta`, so skipping its parse costs nothing.
 *
 * It must still publish a `vrmMeta`, not nothing: `VRMLoaderPlugin.afterRoot` only constructs its `VRM` when
 * both `vrmMeta` and `vrmHumanoid` are set, so staying silent would leave `gltf.userData.vrm` undefined and
 * take the humanoid rig — and with it the head bone this module frames on — down with it.
 *
 * Cast because only `afterRoot` is ever called, not the full class surface.
 */
const stubMetaPlugin = (parser: GLTFParser, metaVersion: '0' | '1' | null): VRMMetaLoaderPlugin =>
  ({
    parser,
    // eslint-disable-next-line i18next/no-literal-string -- loader plugin name
    name: 'VRMMetaLoaderPlugin',
    afterRoot: async (gltf: GLTF) => {
      if (metaVersion) gltf.userData.vrmMeta = { metaVersion };
    },
  }) as unknown as VRMMetaLoaderPlugin;

/**
 * Render a portrait of `file` and return it as a WebP data URL, or `undefined` if it can't be rendered
 * (unreadable model, or no WebGL context available). Never throws.
 *
 * `metaVersion` comes from `readVrmMeta`: VRM 0.0 models face away from the camera and need a half turn.
 * `VRMUtils.rotateVRM0` normally does this, but it reads `vrm.meta`, which the no-op meta plugin leaves unset.
 */
export async function renderVrmThumbnail(
  file: Blob,
  metaVersion: '0' | '1' | null,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
): Promise<string | undefined> {
  let url: string | undefined;
  let gltf: GLTF | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    // Inside the try: creating the URL is itself a step that can fail, and the contract is to never throw.
    url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser, { metaPlugin: stubMetaPlugin(parser, metaVersion) }));
    gltf = await loader.loadAsync(url);

    const vrm = gltf.userData.vrm as VRM | undefined;
    const root = vrm?.scene ?? gltf.scene;
    if (metaVersion === '0') root.rotation.y = Math.PI;
    root.updateWorldMatrix(true, true);

    const scene = new THREE.Scene();
    scene.add(root);
    const light = new THREE.DirectionalLight(0xffffff, Math.PI);
    light.position.set(1.0, 1.0, 1.0).normalize();
    scene.add(light);

    const head = vrm?.humanoid?.getRawBoneNode('head')?.getWorldPosition(new THREE.Vector3()) ?? null;
    const eye = vrm?.humanoid?.getRawBoneNode('leftEye')?.getWorldPosition(new THREE.Vector3()) ?? null;
    const { position, target } = frameModel(head, new THREE.Box3().setFromObject(root), eye);

    const canvas = document.createElement('canvas');
    // preserveDrawingBuffer keeps the frame readable by toDataURL after the draw call returns.
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0xffffff, 1);
    renderer.setSize(width, height, false);

    // FOV is vertical in three.js, so `frameModel`'s head-height maths holds at any aspect; a taller frame
    // simply shows less to either side, which is what a portrait wants.
    const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.01, 100);
    camera.position.copy(position);
    camera.lookAt(target);
    renderer.render(scene, camera);

    const dataUrl = canvas.toDataURL('image/webp', 0.9);
    // A context that can't encode WebP silently hands back a PNG data URL; treat only a real WebP as success.
    return dataUrl.startsWith('data:image/webp') ? dataUrl : undefined;
  } catch {
    return undefined;
  } finally {
    if (gltf) VRMUtils.deepDispose(gltf.scene);
    renderer?.forceContextLoss();
    renderer?.dispose();
    if (url) URL.revokeObjectURL(url);
  }
}
