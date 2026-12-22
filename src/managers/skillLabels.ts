import { i18n } from '@/i18n/instance';
import type { SkillTargetKind, SkillWhere } from '@/types';

/** A target kind's name in the editor. */
export function skillTargetLabel(target: SkillTargetKind): string {
  switch (target) {
    case 'self': return i18n.t(($) => $.editor.skillManager.targets.self);
    case 'one': return i18n.t(($) => $.editor.skillManager.targets.one);
    case 'allies': return i18n.t(($) => $.editor.skillManager.targets.allies);
    case 'enemies': return i18n.t(($) => $.editor.skillManager.targets.enemies);
    case 'everyone': return i18n.t(($) => $.editor.skillManager.targets.everyone);
  }
}

/** A Where choice's name in the editor. */
export function skillWhereLabel(where: SkillWhere): string {
  switch (where) {
    case 'both': return i18n.t(($) => $.editor.skillManager.wheres.both);
    case 'combat': return i18n.t(($) => $.editor.skillManager.wheres.combat);
    case 'outOfCombat': return i18n.t(($) => $.editor.skillManager.wheres.outOfCombat);
  }
}
