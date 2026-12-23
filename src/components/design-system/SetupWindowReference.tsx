import { useState } from 'react';
import { SetupWindow, type SetupStep } from '@/components/setup/SetupWindow';
import emberwatchCover from '@/components/setup/emberwatchCover.webp';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/typography';

/** Setup Window: a sample with three steps, so the step bars, Back and the panel show. */
export function SetupWindowReference() {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(1);
  const close = () => setOpen(false);
  const next = () => setNumber(number + 1);
  const steps: SetupStep[] = [
    {
      title: 'First Question',
      line: 'One line says what the player picks here.',
      focus: '85% 30%',
      panel: (
        <label className="flex items-start gap-3">
          <span className="flex h-[1lh] items-center"><Checkbox /></span>
          <span className="min-w-0">
            <span className="block text-label font-medium">Sample Option</span>
            <Hint as="span" className="block">Controls sit on the glass panel.</Hint>
          </span>
        </label>
      ),
      footer: <><Button variant="outline" onClick={close}>Later</Button><Button onClick={next}>Continue</Button></>,
    },
    {
      title: 'Long Question',
      line: 'A panel taller than the screen scrolls, and the buttons stay in view.',
      focus: '60% 20%',
      panel: <ul className="space-y-3">{Array.from({ length: 24 }, (_, i) => <li key={i}><label className="flex items-center gap-3 text-label"><Checkbox />Sample row {i + 1}</label></li>)}</ul>,
      footer: <Button onClick={next}>Continue</Button>,
    },
    {
      title: 'World Name',
      line: 'A step with no controls has no panel.',
      focus: '56% 30%',
      largeTitle: true,
      footer: <Button onClick={close}>Play</Button>,
    },
  ];
  return (
    <Card role="region" aria-labelledby="setup-window-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="setup-window-reference-title" className="text-heading">Setup Window Reference</CardTitle>
        <CardDescription>Opens a sample with three steps: a panel, a panel taller than the screen, and a step with no panel</CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={() => { setNumber(1); setOpen(true); }}>Open Setup Window</Button>
        <SetupWindow
          open={open}
          onDismiss={close}
          image={emberwatchCover}
          number={number}
          count={steps.length}
          onBack={number > 1 ? () => setNumber(number - 1) : undefined}
          step={steps[number - 1]}
        />
      </CardContent>
    </Card>
  );
}
