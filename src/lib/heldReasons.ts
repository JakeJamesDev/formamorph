import { i18n } from '@/i18n/instance';

// Why an owner can't link a Blueprint again. The trait and stat Link menus show it on each refused row.

/** What an owner already holds that blocks a link to one original. `name` is the item named in the text. */
export type HeldReason =
  /** The owner links this original. */
  | { kind: 'links'; name: string }
  /** The owner owns a stat under the original's id, as Detach leaves it. */
  | { kind: 'owns'; name: string }
  /** The owner links `group`, and the original `name` sits inside it. */
  | { kind: 'group'; name: string; group: string }
  /** The owner links `name`, and the original `group` holds it. */
  | { kind: 'inside'; name: string; group: string };

/** The reason as one line. With `subject` the line names the owner: "Bram already links Trust". */
export function heldReasonText(reason: HeldReason, subject?: string): string {
  const { name } = reason;
  if (subject) {
    switch (reason.kind) {
      case 'links': return i18n.t(($) => $.game.heldReasons.subject.links, { subject, name });
      case 'owns': return i18n.t(($) => $.game.heldReasons.subject.owns, { subject, name });
      case 'group': return i18n.t(($) => $.game.heldReasons.subject.group, { subject, name, group: reason.group });
      case 'inside': return i18n.t(($) => $.game.heldReasons.subject.inside, { subject, name, group: reason.group });
    }
  }
  switch (reason.kind) {
    case 'links': return i18n.t(($) => $.game.heldReasons.plain.links, { name });
    case 'owns': return i18n.t(($) => $.game.heldReasons.plain.owns, { name });
    case 'group': return i18n.t(($) => $.game.heldReasons.plain.group, { name, group: reason.group });
    case 'inside': return i18n.t(($) => $.game.heldReasons.plain.inside, { name, group: reason.group });
  }
}
