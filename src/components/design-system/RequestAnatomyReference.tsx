import { useState } from 'react';
import { RequestAnatomyView, type AnatomyViewMode } from '@/components/game/RequestAnatomyView';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { tilePieces, type AnatomyBlock } from '@/lib/requestAnatomy';
import { ITEM_PICK_SCHEMA } from '@/lib/turnPipeline/turnPasses';

const BLOCKS: AnatomyBlock[] = [
  {
    role: 'system',
    ...tilePieces([
      { text: 'List each item the story adds or moves.\n\n', source: 'system-template' },
      { text: 'Reply with one JSON object.', source: 'system-template', chip: '<REPLY FORMAT>' },
    ]),
  },
  {
    role: 'user',
    ...tilePieces([{ text: 'Wren hands you the brass key.', source: 'user-template', chip: '<NARRATION>' }]),
  },
];

/** The production anatomy of a request that sends a JSON shape beside its messages. */
export function RequestAnatomyReference() {
  const [mode, setMode] = useState<AnatomyViewMode>('chips');
  return (
    <Tabs value={mode} onValueChange={(value) => setMode(value as AnatomyViewMode)}>
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="chips">Chips</TabsTrigger>
        <TabsTrigger value="resolved">Preview</TabsTrigger>
      </TabsList>
      {(['chips', 'resolved'] as const).map((value) => (
        <TabsContent key={value} value={value}>
          <RequestAnatomyView blocks={BLOCKS} responseSchema={ITEM_PICK_SCHEMA} mode={value} type="itemPick" />
        </TabsContent>
      ))}
    </Tabs>
  );
}
