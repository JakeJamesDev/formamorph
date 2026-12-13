/** What Formaquestion knows of each focus kind: the world item it is, its name in a sentence, and where it opens. */
import type { SurfaceIdName, SurfaceLedgerName } from '@/components/ui/surface';
import type { HelpFocus, HelpFocusKind } from './helpFocus';
import type { WorldItemKind, WorldSource } from './helpWorldSource';

interface FocusKind {
  /** The kind its page has in the World Index. */
  worldKind: WorldItemKind;
  noun: string;
  /** The tab ledgers of the panels that show one item of the kind. */
  ledgers: readonly SurfaceLedgerName[];
  /** The tabs that show one item of the kind with no tab strip of its own. */
  tabs: readonly SurfaceIdName[];
}

/* eslint-disable no-restricted-syntax -- kind ids, and nouns only the AI and the trace read */
export const FOCUS_KINDS: Record<HelpFocusKind, FocusKind> = {
  stat: { worldKind: 'stat', noun: 'stat', ledgers: ['worldEditorStat'], tabs: ['worldEditor.scripts'] },
  trait: { worldKind: 'trait', noun: 'trait', ledgers: ['worldEditorTrait'], tabs: ['worldEditor.scripts'] },
  entity: { worldKind: 'entity', noun: 'entity', ledgers: ['worldEditorEntity', 'entityEditorEntity'], tabs: [] },
  location: { worldKind: 'location', noun: 'location', ledgers: ['worldEditorLocation'], tabs: [] },
  entry: { worldKind: 'dictionary', noun: 'dictionary entry', ledgers: ['worldEditorEntry'], tabs: [] },
  item: { worldKind: 'item', noun: 'item', ledgers: ['worldEditorItem'], tabs: ['worldEditor.scripts'] },
  option: { worldKind: 'option', noun: 'World Option', ledgers: [], tabs: ['worldEditor.options'] },
  tool: { worldKind: 'tool', noun: 'World Tool', ledgers: [], tabs: ['worldEditor.tools', 'worldEditor.scripts'] },
  script: { worldKind: 'script', noun: 'world script', ledgers: [], tabs: ['worldEditor.scripts'] },
};
/* eslint-enable no-restricted-syntax */

/** The focus as the world item its page comes from. */
export const focusSource = ({ kind, id, name }: HelpFocus): WorldSource => ({ kind: 'world', worldKind: FOCUS_KINDS[kind].worldKind, id, name });
