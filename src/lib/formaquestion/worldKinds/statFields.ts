/** How a stat reads on its page. */
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import { STAT_PANEL_TABS, type StatPanelTab } from '@/views/statPanelTabs';
import type { Stat, StatDescriptor } from '@/types';
import { block, fact, flag, rows, rowText, text, type FieldTable, type RowTable } from './fieldTable';
import { bullets } from './pageText';
import { scriptsText } from './scriptFields';
import { skip, temporarySkip } from './skips';

const DESCRIPTOR_FIELDS: RowTable<StatDescriptor> = {
  id: skip('An id'),
  threshold: (band) => `From ${band.threshold}:`,
  description: (band) => band.description,
  placeholderPins: temporarySkip('11', 'The Placeholder pins of a descriptor'),
};

/** A stat's own regen as a Regen row, so both read in their unit alike. */
export const regenRow = ({ regen, regenUnit }: Pick<Stat, 'regen' | 'regenUnit'>) => ({ facet: 'regen' as const, amount: regen, regenUnit });

const AI_LIMIT = temporarySkip('11', 'The limits on what the AI can change');

export const STAT_FIELDS: FieldTable<Stat, StatPanelTab> = {
  tabs: STAT_PANEL_TABS,
  noFacts: { appearance: temporarySkip('11', 'The morph and color bindings') },
  fields: {
    id: skip('An id'),
    name: 'title',
    type: fact('details', 'Type', (stat) => stat.type),
    min: fact('details', 'Min', (stat) => stat.min),
    max: fact('details', 'Max', (stat) => stat.max),
    starting: fact('details', 'Base Value', (stat) => stat.starting ?? stat.value ?? stat.min),
    value: { in: 'starting' },
    regen: fact('details', 'Regen', (stat) => (stat.regen ? `${rowAmountShown(regenRow(stat))}${rowPerText(regenRow(stat))}` : undefined)),
    regenUnit: { in: 'regen' },
    hidden: flag('details', 'Hidden', (stat) => stat.hidden),
    description: text('details', 'Description', (stat) => stat.description),
    enabledWhen: block('details', (stat, page) => `**Enabled:** ${page.conditions.rows(page.conditions.statHost(stat.id, page.entityHolding(stat)), stat.enabledWhen)}`),
    noIncrease: AI_LIMIT,
    noIncreaseMax: AI_LIMIT,
    noDecrease: AI_LIMIT,
    noDecreaseMax: AI_LIMIT,
    morphBindings: temporarySkip('11', 'The morph bindings'),
    colorBindings: temporarySkip('11', 'The color bindings'),
    // Live editor state can hold a stat with no descriptors yet.
    descriptors: rows('descriptors', (stat, page) => bullets((stat.descriptors ?? []).map((band) => rowText(DESCRIPTOR_FIELDS, band, page)))),
    thresholdUnit: temporarySkip('11', 'The unit of a descriptor’s threshold'),
    scripts: block('code', (stat, page) => scriptsText(stat.scripts, page)),
    groupId: temporarySkip('11', 'The group of the stat'),
    order: skip('Sibling order in the editor’s list'),
  },
};
