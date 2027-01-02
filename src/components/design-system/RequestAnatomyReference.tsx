import { useState } from 'react';
import { RequestAnatomyView, type AnatomyViewMode } from '@/components/game/RequestAnatomyView';
import { WholeRequestView } from '@/components/game/WholeRequestView';
import PromptField from '@/components/prompt/PromptField';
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

/** The production field with Show Whole Request, which starts on here to show the pattern. */
function WholeRequestField() {
  const [value, setValue] = useState('List each item the story adds or moves.');
  const [on, setOn] = useState(true);
  return (
    <PromptField
      value={value}
      onChange={setValue}
      variables={[]}
      label="Item Pick Prompt"
      ariaLabel="Item Pick Prompt"
      wholeRequest={{
        on,
        onToggle: () => setOn((was) => !was),
        draw: ({ editor }) => (
          <WholeRequestView
            blocks={[{ role: 'system', ...tilePieces([{ text: value, source: 'system-template' }]) }, BLOCKS[1]]}
            responseSchema={ITEM_PICK_SCHEMA}
            type="itemPick"
            mode={editor ? 'chips' : 'resolved'}
            onJump={() => {}}
            presetName="Default"
            presetSystem={false}
            editor={editor}
          />
        ),
      }}
    />
  );
}

/** The production anatomy of a request that sends a JSON shape beside its messages. */
export function RequestAnatomyReference() {
  const [mode, setMode] = useState<AnatomyViewMode>('chips');
  return (
    <div className="flex flex-col gap-6">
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
      <WholeRequestField />
    </div>
  );
}
