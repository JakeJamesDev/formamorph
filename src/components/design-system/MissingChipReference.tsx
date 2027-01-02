import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import PromptField from '@/components/prompt/PromptField';
import { MissingReplyFormatNotice } from '@/components/prompt/MissingChipNotice';
import { lacksShippedChip } from '@/lib/missingChip';
import { PROMPT_KIND_VARIABLES, REPLY_FORMAT_CHIP } from '@/lib/promptVariables';

const TEXT = 'Pick the items that the story changed.\n\nPick nothing when no item changed.';
const SHIPPED = `${TEXT}\n\n${REPLY_FORMAT_CHIP}`;

/** A prompt without its Reply Format chip, in local state. */
export function MissingChipReference() {
  const [value, setValue] = useState(TEXT);
  return (
    <Card role="region" aria-labelledby="missing-chip-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="missing-chip-reference-title" className="text-heading">Missing Chip Reference</CardTitle>
        <CardDescription>Add the chip with the button, then delete it to see the warning again.</CardDescription>
      </CardHeader>
      <CardContent>
        <PromptField
          value={value}
          onChange={setValue}
          variables={PROMPT_KIND_VARIABLES.itempick}
          label="System Prompt"
          ariaLabel="System Prompt"
          className="h-[20rem] max-h-[65dvh]"
          notice={lacksShippedChip(value, SHIPPED, REPLY_FORMAT_CHIP) && <MissingReplyFormatNotice shipped={SHIPPED} />}
        />
      </CardContent>
    </Card>
  );
}
