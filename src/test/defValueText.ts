type Fields = Record<string, unknown>;

/** A Library record's def lists with each value as its text and each weight keyed by that text, so minted ids compare. */
export function withTextValues(record: Fields): Fields {
  const asText = (defs: unknown) => (defs as Fields[]).map((def) => {
    const values = def.values as Array<string | { id: string; text: string }>;
    const textOf = new Map(values.map((v) => (typeof v === 'string' ? [v, v] : [v.id, v.text])));
    const weights = def.weights as Record<string, number> | undefined;
    return {
      ...def,
      values: values.map((v) => (typeof v === 'string' ? v : v.text)),
      ...(weights && { weights: Object.fromEntries(Object.entries(weights).map(([k, w]) => [textOf.get(k) ?? k, w])) }),
    };
  });
  return { ...record, placeholders: asText(record.placeholders), sharedPlaceholders: asText(record.sharedPlaceholders) };
}
