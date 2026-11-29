/** A PNG that holds one `tEXt` chunk, for import tests. The reader ignores the CRC, so it is zero. */
export function textPng(keyword: string, text: string): Uint8Array<ArrayBuffer> {
  const chunk = (type: string, data: number[]) => [
    (data.length >>> 24) & 0xff, (data.length >>> 16) & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff,
    ...new TextEncoder().encode(type), ...data, 0, 0, 0, 0,
  ];
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('tEXt', [...new TextEncoder().encode(`${keyword}\0${text}`)]),
    ...chunk('IEND', []),
  ]);
}
