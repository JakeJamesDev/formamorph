/** A stat's descriptor bands: each threshold in the stat's unit, its text and its Placeholder pins. */
import { ENGLISH } from '@/i18n/instance';
import { describeThreshold, type BandedStat } from '@/lib/statDescriptorGeometry';
import type { StatDescriptor } from '@/types';
import { rowText, type RowTable } from './fieldTable';
import type { PageContext } from './pageContext';
import { bullets } from './pageText';
import { pinLine } from './pinLines';
import { skip } from './skips';

const descriptorFields = (stat: BandedStat): RowTable<StatDescriptor> => ({
  id: skip('An id'),
  threshold: (band) => `From ${describeThreshold(stat, band.threshold, ENGLISH)}:`,
  description: (band, page) => {
    const pins = band.placeholderPins?.map((pin) => `\n  - ${pinLine(pin, page)}`).join('');
    return pins ? `${band.description}\n  Placeholder Pins:${pins}` : band.description;
  },
  placeholderPins: { in: 'description' },
});

/** The bands as a list; nothing for a stat with none. */
export function bandsText(stat: BandedStat, page: PageContext): string | undefined {
  const table = descriptorFields(stat);
  // Live editor state can hold a stat with no descriptors yet.
  return bullets((stat.descriptors ?? []).map((band) => rowText(table, band, page)));
}

/** The Descriptors tab: the bands, ending by saying so when none holds a pin. */
export function descriptorsText(stat: BandedStat, page: PageContext): string | undefined {
  const list = bandsText(stat, page);
  if (!list || stat.descriptors?.some((band) => band.placeholderPins?.length)) return list;
  return `${list}\n\n**Placeholder Pins:** none`;
}
