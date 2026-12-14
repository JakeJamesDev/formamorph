/** How a Placeholder pin reads on a page: the placeholder, then the value it is held at. */
import { pinTarget } from '@/lib/placeholderPins';
import { qualifiedPlaceholderName } from '@/lib/placeholderTree';
import type { PlaceholderPin } from '@/types';
import { valueText } from '../ownedPlaceholders';
import type { PageContext } from './pageContext';

/** One pin as `Name = "value"`. A pin that names its value by id reads the value's current spelling. */
export function pinLine(pin: PlaceholderPin, page: PageContext): string {
  const target = pinTarget(pin, page.placeholders);
  const name = target ? page.text(qualifiedPlaceholderName(page.placeholders, target.id) ?? target.name) : 'A missing placeholder';
  return `${name} = ${pinValueText(pin, page)}`;
}

/** The value a pin holds, quoted. */
export function pinValueText(pin: PlaceholderPin, page: PageContext): string {
  const target = pinTarget(pin, page.placeholders);
  return valueText(target?.values?.find((candidate) => candidate.id === pin.valueId)?.text ?? pin.value, page.text);
}

/** The pins of one source after its label: a list, or "none". */
export const pinsText = (pins: readonly PlaceholderPin[] | undefined, page: PageContext): string =>
  (pins?.length ? pins.map((pin) => `\n- ${pinLine(pin, page)}`).join('') : ' none');
