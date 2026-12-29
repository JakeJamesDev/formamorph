/** `value` as the test page's CSS engine writes it back, to compare with an inline style: it rounds and respaces. */
export function cssValue(property: string, value: string): string {
  const style = document.createElement('div').style;
  style.setProperty(property, value);
  const written = style.getPropertyValue(property);
  if (!written) throw new Error(`Not a valid ${property}: ${value}`);
  return written;
}
