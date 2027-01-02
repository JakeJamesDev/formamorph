// What a move refusal calls the record that holds a Gate (Gate List, The move checks).

import { i18n } from '@/i18n/instance';
import type { GateAt } from '@/lib/gates';
import type { Entity } from '@/types';

const member = (owner: string, name: string) => i18n.t(($) => $.game.traitMoveReaders.entityTrait, { entity: owner, trait: name });
const image = (owner: string, index: number) => i18n.t(($) => $.game.traitMoveReaders.image, { owner, number: index + 1 });
const mapBackground = () => i18n.t(($) => $.editor.mapBackgroundField.label);

const own = (entity: Entity | undefined, name: string) => (entity ? member(entity.name, name) : name);

/** The reader's name: a record inside another is named with it, such as "Mira's Smite". `traitName` and `statName`
 *  resolve the original behind a Link's Override. */
export function gateReaderName(at: GateAt, traitName: (id: string) => string | undefined, statName: (id: string) => string | undefined): string {
  switch (at.kind) {
    case 'trait': return own(at.entity, at.trait.name);
    case 'linkedTrait': return member(at.entity.name, traitName(at.traitId) ?? at.link.originalName);
    case 'stat': return own(at.entity, at.stat.name);
    case 'linkedStat': return member(at.entity.name, statName(at.statId) ?? at.link.originalName);
    case 'entityEnabled': return at.entity.name;
    case 'routine': return member(at.entity.name, at.routine.name);
    case 'locationEnabled':
    case 'locationUnlocked': return at.location.name;
    case 'itemEquip': return at.item.name;
    case 'skill': return at.skill.name;
    case 'entityImage': return image(at.entity.name, at.index);
    case 'locationImage': return image(at.location.name, at.index);
    case 'itemImage': return image(at.item.name, at.index);
    case 'mapImage': return i18n.t(($) => $.game.traitMoveReaders.mapImage, { map: mapBackground(), number: at.index + 1 });
    case 'layer': return at.rig.name;
    case 'embeddedLayer': return member(at.record?.name ?? mapBackground(), at.name);
  }
}
