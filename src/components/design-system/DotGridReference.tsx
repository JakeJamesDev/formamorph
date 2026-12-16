import { useState } from 'react';
import { QuoteColorPicker } from '@/components/editor/QuoteColorPicker';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { QuoteSwatch } from '@/lib/coref/speakerPalette';

/** The dot grid on local state: nothing is saved. */
export function DotGridReference() {
  const [value, setValue] = useState<QuoteSwatch | undefined>();
  return (
    <Card role="region" aria-labelledby="dot-grid-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="dot-grid-reference-title" className="text-heading">Dot Grid</CardTitle>
        <CardDescription>Picks one color from a grid of dots, with a sample line in that color</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <QuoteColorPicker value={value} onChange={setValue} />
      </CardContent>
    </Card>
  );
}
