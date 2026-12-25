import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { NavRail } from '@/components/NavRail';
import { WORLD_EDITOR_TABS, editorTabGroupsFor } from '@/views/worldEditorTabs';

/** The reference's own key, so it never changes a real surface's choice. */
export const NAV_RAIL_REFERENCE_STORAGE_KEY = 'formamorph.designSystem.navRail';

/** What each tab's body says, so switching tabs shows a real change rather than an empty box. */
const BODY: Record<(typeof WORLD_EDITOR_TABS)[number]['value'], string> = {
  overview: 'The world\'s name, card, and AI-facing text.',
  openings: 'Every owner with openings beside the selected owner\'s openings.',
  media: 'Every image, sound, 3D Model and Avatar in the world.',
  stats: 'The stat list beside the selected stat\'s details.',
  entities: 'The entity tree beside the selected entity\'s details.',
  items: 'The item list beside the selected item\'s details.',
  locations: 'The location tree or the canvas.',
  traits: 'The trait tree beside the selected trait\'s details.',
  effects: 'The Effect list beside the selected Effect\'s details.',
  skills: 'The Skill list beside the selected Skill\'s details.',
  options: 'The World Options list beside the selected Option\'s details.',
  dictionary: 'The dictionaries and their entries.',
  placeholders: 'Every placeholder in the world, by owner.',
  scripts: 'Every script in the world, by timing.',
  tools: 'The world\'s Tools, in run order.',
};

function Option({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-label">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      {label}
    </label>
  );
}

export function NavRailReference() {
  const [tab, setTab] = useState('overview');
  const [noRoom, setNoRoom] = useState(false);
  const [disabled, setDisabled] = useState(false);
  return (
    <Card role="region" aria-labelledby="nav-rail-title">
      <CardHeader>
        <CardTitle id="nav-rail-title" className="text-heading">Nav Rail</CardTitle>
        <CardDescription>
          Shows the World Editor&apos;s tabs as the Nav Rail inside its card. Collapse the rail with the toggle at
          the bottom, then hover over or focus an icon to see its name.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Option id="nav-rail-no-room" label="No Room" checked={noRoom} onChange={setNoRoom} />
          <Option id="nav-rail-disabled" label="Disabled" checked={disabled} onChange={setDisabled} />
        </div>
        <Tabs
          value={tab}
          onValueChange={setTab}
          orientation="vertical"
          className="flex h-96 rounded-md border border-border"
        >
          <NavRail
            groups={editorTabGroupsFor(true)}
            value={tab}
            label="Sample Editor Sections"
            storageKey={NAV_RAIL_REFERENCE_STORAGE_KEY}
            autoCollapsed={noRoom}
            disabled={disabled}
          />
          <div className="min-w-0 flex-1">
            {WORLD_EDITOR_TABS.map(({ value }) => (
              <TabsContent key={value} value={value} className="mt-0 p-4">
                <p className="text-body text-muted-foreground">{BODY[value]}</p>
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </CardContent>
    </Card>
  );
}
