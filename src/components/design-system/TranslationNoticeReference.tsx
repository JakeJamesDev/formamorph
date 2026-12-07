import { useState } from 'react';
import { TRANSLATION_NOTICE_PLACEMENT, TranslationNotice } from '@/components/menu/TranslationNotice';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Meta, SectionTitle } from '@/components/ui/typography';

const SAMPLE_TILES = ['World 1', 'World 2', 'World 3', 'World 4', 'World 5', 'World 6'];
const noop = () => {};

/** A menu corner at one width: world tiles, and the card pinned to the bottom-right over them. */
function Sample({ title, narrow, aiLanguage }: { title: string; narrow: boolean; aiLanguage: string }) {
  return (
    <section aria-label={title} className="grid min-w-0 content-start gap-2">
      <Meta>{title}</Meta>
      <div className={`relative h-[26rem] overflow-hidden rounded-md border border-border ${narrow ? 'w-[24.375rem] max-w-full' : ''}`}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2 p-3">
          {SAMPLE_TILES.map((name) => (
            <div key={name} className="flex aspect-[3/4] items-end rounded-md border border-border bg-accent p-2 text-meta text-muted-foreground">{name}</div>
          ))}
        </div>
        <div className={TRANSLATION_NOTICE_PLACEMENT}>
          <TranslationNotice
            notice={{ language: 'ru', reviewedShare: 0.12, dismiss: noop }}
            aiLanguage={aiLanguage}
            onUseForStory={noop}
            onOpenCorrections={noop}
            onOpenAppLanguage={noop}
          />
        </div>
      </div>
    </section>
  );
}

/** The card in one theme, at desktop and mobile widths. */
function ThemePanel({ mode, aiLanguage }: { mode: 'light' | 'dark'; aiLanguage: string }) {
  const name = mode === 'light' ? 'Light' : 'Dark';
  return (
    <section
      aria-label={`${name} Theme`}
      className={`${mode} min-w-0 space-y-4 rounded-md border border-border bg-background p-4 text-foreground`}
      data-theme="blue"
    >
      <SectionTitle>{name}</SectionTitle>
      <Sample title={`${name} Desktop`} narrow={false} aiLanguage={aiLanguage} />
      <Sample title={`${name} Mobile`} narrow aiLanguage={aiLanguage} />
    </section>
  );
}

/** The new-translation notice on sample tiles. Its buttons do nothing here. */
export function TranslationNoticeReference() {
  const [storySet, setStorySet] = useState(false);
  const aiLanguage = storySet ? 'Russian' : 'English';
  return (
    <Card role="region" aria-labelledby="translation-notice-reference-title" className="min-w-0">
      <CardHeader>
        <CardTitle id="translation-notice-reference-title" className="text-heading">New-Translation Notice Reference</CardTitle>
        <CardDescription>
          A one-time card in the main menu&apos;s bottom-right corner, over the menu and outside its layout. Sample: Russian, 12% reviewed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-center gap-2 text-label">
          <input type="checkbox" checked={storySet} onChange={(e) => setStorySet(e.target.checked)} />
          AI Language already Russian
        </label>
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <ThemePanel mode="light" aiLanguage={aiLanguage} />
          <ThemePanel mode="dark" aiLanguage={aiLanguage} />
        </div>
      </CardContent>
    </Card>
  );
}
