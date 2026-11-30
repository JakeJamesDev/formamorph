// The one per-stat Modifier delta: what a set of stat rows adds to each stat's min, max and regen.

import type { CodeBounds, StatModifierRow } from '@/types';

type BoundRow = Pick<StatModifierRow, 'statId' | 'facet' | 'amount'>;

/** `rows`' min, max and regen amounts at `scale`, added into `out` by stat id. Value rows add nothing. */
export function addBoundDeltas(out: Map<string, CodeBounds>, rows: readonly BoundRow[], scale = 1): Map<string, CodeBounds> {
  for (const row of rows) {
    if (row.facet === 'value') continue;
    const delta = out.get(row.statId) ?? {};
    delta[row.facet] = (delta[row.facet] ?? 0) + row.amount * scale;
    out.set(row.statId, delta);
  }
  return out;
}
