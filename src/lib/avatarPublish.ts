import ModelStorageService from '@/services/ModelStorageService';
import { blobToDataUrl } from '@/lib/imageSource';
import { gateAvatarLicense, type AvatarLicenseRequirement } from '@/lib/avatarLicenseGate';
import { modelPublishPayload } from '@/lib/publishPayload';
import { blobHash } from '@/lib/blobHash';
import type { PublishPayload } from '@/lib/publishPayload';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';

/**
 * What one failed Permissive License requirement denies, phrased to complete "its file doesn't allow …".
 *
 * The identifiers are the contract with the server, which reports the same names from its own copy of the
 * gate; this is the only place the client turns one into words a player reads.
 */
function denial(id: Exclude<AvatarLicenseRequirement, 'metaVersion'>): string {
  switch (id) {
    case 'avatarPermission': return i18n.t(($) => $.game.avatarPublish.denials.avatarPermission);
    case 'allowRedistribution': return i18n.t(($) => $.game.avatarPublish.denials.allowRedistribution);
    case 'modification': return i18n.t(($) => $.game.avatarPublish.denials.modification);
    case 'commercialUsage': return i18n.t(($) => $.game.avatarPublish.denials.commercialUsage);
    case 'allowExcessivelySexualUsage': return i18n.t(($) => $.game.avatarPublish.denials.allowExcessivelySexualUsage);
    case 'allowExcessivelyViolentUsage': return i18n.t(($) => $.game.avatarPublish.denials.allowExcessivelyViolentUsage);
    case 'allowPoliticalOrReligiousUsage': return i18n.t(($) => $.game.avatarPublish.denials.allowPoliticalOrReligiousUsage);
    case 'allowAntisocialOrHateUsage': return i18n.t(($) => $.game.avatarPublish.denials.allowAntisocialOrHateUsage);
    case 'creditNotation': return i18n.t(($) => $.game.avatarPublish.denials.creditNotation);
    case 'licenseUrl': return i18n.t(($) => $.game.avatarPublish.denials.licenseUrl);
    case 'otherLicenseUrl': return i18n.t(($) => $.game.avatarPublish.denials.otherLicenseUrl);
  }
}

/**
 * Why a model cannot be published, in one sentence naming the requirements its file fails.
 *
 * A file with no VRM 1.0 metadata fails every requirement at once, and reciting them would suggest many separate
 * problems rather than the one the player can act on: the export is the wrong format.
 *
 * @param failed - The requirements the gate reported, in its own order
 * @returns The sentence to show
 */
export function avatarPublishRefusal(failed: AvatarLicenseRequirement[]): string {
  if (failed.includes('metaVersion')) return i18n.t(($) => $.game.avatarPublish.noLicenseInfo);
  const denials = failed.filter((id) => id !== 'metaVersion').map(denial);
  return i18n.t(($) => $.game.avatarPublish.doesNotAllow, { denials: formatList(denials, 'disjunction') });
}

/** Why a bundled Avatar can't be published, whatever its license says. */
const bundledAvatarRefusal = (): string => i18n.t(($) => $.game.avatarPublish.bundledAvatar);

/** A model that may be published, with the payload ready, or one that may not, with the reason to show. */
export type AvatarPublishAttempt =
  | { allowed: true; payload: PublishPayload }
  | { allowed: false; reason: 'bundledAvatar'; message: string }
  | { allowed: false; reason: 'license'; message: string; failedRequirements: AvatarLicenseRequirement[] };

/** Everything the gate needs that only the caller knows. */
export interface AvatarPublishTarget {
  id: string;
  /** The library's name for it, used when the file names itself nothing. */
  name: string;
}

/** Absence is failure, exactly as it is everywhere else the license is read. */
const NOTHING_KNOWN = { metaVersion: null } as const;

const licenseRefusal = (failedRequirements: AvatarLicenseRequirement[]): AvatarPublishAttempt => ({
  allowed: false,
  reason: 'license',
  message: avatarPublishRefusal(failedRequirements),
  failedRequirements,
});

/**
 * Judge one library model's file and, when it passes, build the payload that publishes it.
 *
 * The default Avatar is refused by its bytes before the license is read: its file grants every right, and a
 * copy under a new name is still the default.
 *
 * The stored license is refreshed first: a record written before the Permissive License gate's fields
 * existed carries a license missing them, which would fail every requirement for being old rather than
 * for what the file says. The refresh is best effort — a model that cannot be rendered is still judged on
 * the license the refresh did resolve.
 *
 * @param target - Which library model to publish
 * @returns The verdict, with a ready payload when it passed
 */
export async function buildAvatarPublish(target: AvatarPublishTarget): Promise<AvatarPublishAttempt> {
  await ModelStorageService.ensureThumbnail(target.id).catch(() => undefined);

  let data;
  try {
    data = await ModelStorageService.getModelData(target.id);
  } catch {
    // Unreadable bytes are not a license, so they are not permission either.
    return licenseRefusal(gateAvatarLicense(NOTHING_KNOWN).failedRequirements);
  }

  // The server makes the same check, so a failed lookup here only moves the refusal there.
  const bundledHashes = await ModelStorageService.bundledAvatarHashes().catch((): string[] => []);
  if (bundledHashes.includes(data.hash || await blobHash(data.blob))) {
    return { allowed: false, reason: 'bundledAvatar', message: bundledAvatarRefusal() };
  }

  const verdict = gateAvatarLicense(data.license ?? NOTHING_KNOWN);
  if (!verdict.allowed) return licenseRefusal(verdict.failedRequirements);

  return {
    allowed: true,
    payload: modelPublishPayload({
      name: target.name,
      vrm: await blobToDataUrl(data.blob),
      license: data.license,
      hash: data.hash,
      thumbnail: data.thumbnail,
    }),
  };
}
