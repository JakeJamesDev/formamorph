/** How a stat reads on its page. */
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import { statAuthoredStart } from '@/lib/statDescriptorGeometry';
import { STAT_PANEL_TABS, type StatPanelTab } from '@/views/statPanelTabs';
import type { Stat } from '@/types';
import { colorBindingsText, morphBindingsText } from './appearanceText';
import { descriptorsText } from './descriptorText';
import { block, fact, flag, rows, text, word, type FieldTable } from './fieldTable';
import { statGroupText } from './groupText';
import { onOff } from './pageText';
import { scriptsText } from './scriptFields';
import { skip } from './skips';

/** A stat's own regen as a Regen row, so both read in their unit alike. */
export const regenRow = ({ regen, regenUnit }: Pick<Stat, 'regen' | 'regenUnit'>) => ({ facet: 'regen' as const, amount: regen, regenUnit });

/** A limit on what the AI changes. The editor shows no Max limit on a Percentage stat. */
const limit = (label: string, on: (stat: Stat) => boolean | undefined, ofMax = false) =>
  word<Stat, StatPanelTab>('details', (stat) => (ofMax && stat.type === 'percentage' ? undefined : onOff(label, on(stat))));

export const STAT_FIELDS: FieldTable<Stat, StatPanelTab> = {
  tabs: STAT_PANEL_TABS,
  noFacts: {},
  fields: {
    id: skip('An id'),
    name: 'title',
    type: fact('details', 'Type', (stat) => stat.type),
    min: fact('details', 'Min', (stat) => stat.min),
    max: fact('details', 'Max', (stat) => stat.max),
    value: fact('details', 'Base Value', statAuthoredStart),
    starting: skip('The editor and a new game read the Base Value from `value`'),
    regen: fact('details', 'Regen', (stat) => (stat.regen ? `${rowAmountShown(regenRow(stat))}${rowPerText(regenRow(stat))}` : undefined)),
    regenUnit: { in: 'regen' },
    hidden: flag('details', 'Hidden', (stat) => stat.hidden),
    description: text('details', 'Description', (stat) => stat.description),
    enabledWhen: block('details', (stat, page) => `**Enabled:** ${page.conditions.requirements(page.conditions.statHost(stat.id, page.entityHolding(stat)), stat.enabledWhen)}`),
    noIncrease: limit("Don't Increase", (stat) => stat.noIncrease),
    noIncreaseMax: limit("Don't Increase Max", (stat) => stat.noIncreaseMax, true),
    noDecrease: limit("Don't Decrease", (stat) => stat.noDecrease),
    noDecreaseMax: limit("Don't Decrease Max", (stat) => stat.noDecreaseMax, true),
    morphBindings: block('appearance', (stat) => morphBindingsText(stat.morphBindings)),
    colorBindings: block('appearance', (stat) => colorBindingsText(stat.colorBindings)),
    descriptors: rows('descriptors', descriptorsText),
    thresholdUnit: { in: 'descriptors' },
    scripts: block('code', (stat, page) => scriptsText(stat.scripts, page)),
    groupId: block('details', statGroupText),
    order: skip('Sibling order in the editor’s list'),
  },
};
