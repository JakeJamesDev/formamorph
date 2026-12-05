import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ColorPicker } from '@/components/ui/color-picker';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import IndeterminateProgress from '@/components/ui/indeterminate-progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Chip } from '@/components/Chip';
import { MultiSelect } from '@/components/ui/multi-select';
import { WorldCardShell } from '@/components/WorldCardShell';
import { CardTags } from '@/components/WorldDetails';
import { Settings, Plus, GripVertical, Copy, X } from 'lucide-react';
import { useSettingsSource, type useSettings } from '@/contexts/SettingsContext';
import { useTheme } from './theme-provider';
import { hslTripleToHex, hexToHslTriple } from '@/lib/hslColor';
import { QUOTE_CLASS } from '@/lib/quoteSegments';
import { DESTRUCTIVE_ROW_ACTION_HOVER } from '@/components/EditorRow';
import { cn } from '@/lib/utils';
import { Hint } from '@/components/ui/typography';

/** The theme the preview seeds from; the live contexts unless a caller supplies its own. */
export type ThemePreviewSource = Pick<ReturnType<typeof useSettings>, 'themeColor'> & Pick<ReturnType<typeof useTheme>, 'resolvedTheme'>;

type GameT = TFunction<'game'>;

interface TokenDef {
  token: string;
  label: (t: GameT) => string;
}

const TOKEN_GROUPS: { id: string; title: (t: GameT) => string; tokens: TokenDef[] }[] = [
  {
    id: 'surfaces',
    title: (t) => t(($) => $.game.themePreview.groups.surfaces),
    tokens: [
      { token: '--background', label: (t) => t(($) => $.game.themePreview.tokens.background) },
      { token: '--foreground', label: (t) => t(($) => $.game.themePreview.tokens.foreground) },
      { token: '--card', label: (t) => t(($) => $.game.themePreview.tokens.card) },
      { token: '--card-foreground', label: (t) => t(($) => $.game.themePreview.tokens.cardForeground) },
      { token: '--popover', label: (t) => t(($) => $.game.themePreview.tokens.popover) },
      { token: '--popover-foreground', label: (t) => t(($) => $.game.themePreview.tokens.popoverForeground) },
    ],
  },
  {
    id: 'brand',
    title: (t) => t(($) => $.game.themePreview.groups.brand),
    tokens: [
      { token: '--primary', label: (t) => t(($) => $.game.themePreview.tokens.primary) },
      { token: '--primary-foreground', label: (t) => t(($) => $.game.themePreview.tokens.primaryForeground) },
      { token: '--secondary', label: (t) => t(($) => $.game.themePreview.tokens.secondary) },
      { token: '--secondary-foreground', label: (t) => t(($) => $.game.themePreview.tokens.secondaryForeground) },
      { token: '--accent', label: (t) => t(($) => $.game.themePreview.tokens.accent) },
      { token: '--accent-foreground', label: (t) => t(($) => $.game.themePreview.tokens.accentForeground) },
      { token: '--muted', label: (t) => t(($) => $.game.themePreview.tokens.muted) },
      { token: '--muted-foreground', label: (t) => t(($) => $.game.themePreview.tokens.mutedForeground) },
    ],
  },
  {
    id: 'status',
    title: (t) => t(($) => $.game.themePreview.groups.status),
    tokens: [
      { token: '--destructive', label: (t) => t(($) => $.game.themePreview.tokens.destructive) },
      { token: '--destructive-foreground', label: (t) => t(($) => $.game.themePreview.tokens.destructiveForeground) },
      { token: '--destructive-fill', label: (t) => t(($) => $.game.themePreview.tokens.destructiveFill) },
      { token: '--success', label: (t) => t(($) => $.game.themePreview.tokens.success) },
      { token: '--success-foreground', label: (t) => t(($) => $.game.themePreview.tokens.successForeground) },
      { token: '--warning', label: (t) => t(($) => $.game.themePreview.tokens.warning) },
      { token: '--warning-foreground', label: (t) => t(($) => $.game.themePreview.tokens.warningForeground) },
      { token: '--info', label: (t) => t(($) => $.game.themePreview.tokens.info) },
      { token: '--info-foreground', label: (t) => t(($) => $.game.themePreview.tokens.infoForeground) },
      { token: '--overlay', label: (t) => t(($) => $.game.themePreview.tokens.overlay) },
    ],
  },
  {
    id: 'storyText',
    title: (t) => t(($) => $.game.themePreview.groups.storyText),
    tokens: [{ token: '--dialogue', label: (t) => t(($) => $.game.themePreview.tokens.dialogue) }],
  },
  {
    id: 'chrome',
    title: (t) => t(($) => $.game.themePreview.groups.chrome),
    tokens: [
      { token: '--border', label: (t) => t(($) => $.game.themePreview.tokens.border) },
      { token: '--input', label: (t) => t(($) => $.game.themePreview.tokens.input) },
      { token: '--ring', label: (t) => t(($) => $.game.themePreview.tokens.ring) },
    ],
  },
  {
    id: 'charts',
    title: (t) => t(($) => $.game.themePreview.groups.charts),
    tokens: [
      { token: '--chart-1', label: (t) => t(($) => $.game.themePreview.tokens.chart1) },
      { token: '--chart-2', label: (t) => t(($) => $.game.themePreview.tokens.chart2) },
      { token: '--chart-3', label: (t) => t(($) => $.game.themePreview.tokens.chart3) },
      { token: '--chart-4', label: (t) => t(($) => $.game.themePreview.tokens.chart4) },
      { token: '--chart-5', label: (t) => t(($) => $.game.themePreview.tokens.chart5) },
    ],
  },
];

const ALL_TOKENS = TOKEN_GROUPS.flatMap((g) => g.tokens.map((def) => def.token));

/** Snapshot the live theme's token values off `<html>` (reflects the active light/dark + data-theme). */
function readTokens(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement);
  const out: Record<string, string> = {};
  for (const token of ALL_TOKENS) out[token] = cs.getPropertyValue(token).trim();
  return out;
}

/** A settings-style label + control row. */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2">
      <div className="text-label">
        <div>{label}</div>
        {hint && <div className="text-helper text-muted-foreground">{hint}</div>}
      </div>
      <div className="sm:col-span-2">{children}</div>
    </div>
  );
}

const noRemove = (_label: string) => { /* viewer: chips are display-only */ };
const noop = () => { /* viewer: display-only */ };
// eslint-disable-next-line no-restricted-syntax -- lorem ipsum sample text, not a language
const LIST_ROWS = ['Lorem ipsum', 'Dolor sit amet', 'Consectetur'];

/**
 * The right-hand panel: a mock of a real settings menu built from our own unique widgets (one of each,
 * no duplicates), so every token can be judged in context. Controls are uncontrolled/display-only.
 */
function PreviewPanel() {
  const { t } = useTranslation('game');
  const tags = [
    t(($) => $.game.themePreview.sampleTags.adventure),
    t(($) => $.game.themePreview.sampleTags.mystery),
    t(($) => $.game.themePreview.sampleTags.romance),
  ];
  const multiOptions = [
    { value: 'genre-a', label: t(($) => $.game.themePreview.sampleGenres.adventure) },
    { value: 'genre-b', label: t(($) => $.game.themePreview.sampleGenres.mystery) },
    { value: 'genre-c', label: t(($) => $.game.themePreview.sampleGenres.romance) },
    { value: 'genre-d', label: t(($) => $.game.themePreview.sampleGenres.horror) },
  ];
  return (
    <div className="space-y-5 rounded-md border border-border bg-background p-5 text-foreground">
      {/* eslint-disable i18next/no-literal-string -- lorem ipsum sample text, not a language */}
      <div>
        <h3 className="text-title font-semibold">Lorem ipsum dolor</h3>
        <p className="text-helper text-muted-foreground">
          Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt.
        </p>
      </div>

      {/* Painted from the token directly, so the sample shows even with the Quote Color setting off. */}
      <p className="narration-text">
        Lorem ipsum dolor sit amet.{' '}
        <span className={QUOTE_CLASS} style={{ color: 'hsl(var(--dialogue))' }}>
          “Consectetur adipiscing elit, sed do eiusmod?”
        </span>{' '}
        Tempor incididunt ut labore et dolore magna aliqua.
      </p>
      {/* eslint-enable i18next/no-literal-string */}

      {/* eslint-disable-next-line i18next/no-literal-string -- a tab id */}
      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">{t(($) => $.game.themePreview.tabGeneral)}</TabsTrigger>
          <TabsTrigger value="appearance">{t(($) => $.game.themePreview.tabAppearance)}</TabsTrigger>
          <TabsTrigger value="advanced">{t(($) => $.game.themePreview.tabAdvanced)}</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4 pt-3">
          {/* eslint-disable i18next/no-literal-string -- lorem ipsum sample text, not a language */}
          <Row label={t(($) => $.game.themePreview.enableFeature)} hint={t(($) => $.game.themePreview.enableFeatureHint)}>
            <label className="flex items-center gap-2 text-label">
              <Checkbox defaultChecked /> Consectetur adipiscing
            </label>
          </Row>

          <Row label={t(($) => $.game.themePreview.mode)} hint={t(($) => $.game.themePreview.modeHint)}>
            <RadioGroup defaultValue="a" className="gap-1">
              <label className="flex items-center gap-2 text-label"><RadioGroupItem value="a" /> Tempor incididunt</label>
              <label className="flex items-center gap-2 text-label"><RadioGroupItem value="b" /> Labore et dolore</label>
            </RadioGroup>
          </Row>

          <Row label={t(($) => $.game.themePreview.preset)}>
            <Select defaultValue="one">
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="one">Ut enim ad minim</SelectItem>
                <SelectItem value="two">Quis nostrud</SelectItem>
              </SelectContent>
            </Select>
          </Row>
          {/* eslint-enable i18next/no-literal-string */}

          <Row label={t(($) => $.game.themePreview.categories)} hint={t(($) => $.game.themePreview.categoriesHint)}>
            <MultiSelect options={multiOptions} defaultValue={['genre-a', 'genre-b']} onValueChange={noop} placeholder={t(($) => $.game.themePreview.select)} className="w-full" />
          </Row>

          {/* eslint-disable i18next/no-literal-string -- lorem ipsum sample text, not a language */}
          <Row label={t(($) => $.game.themePreview.amount)} hint="Sed do eiusmod.">
            <Slider defaultValue={[60]} min={0} max={100} step={1} />
          </Row>

          <Row label={t(($) => $.game.themePreview.name)}>
            <Input placeholder="Duis aute irure" />
          </Row>

          <Row label={t(($) => $.game.themePreview.notes)}>
            <Textarea rows={2} placeholder="Excepteur sint occaecat cupidatat non proident." />
          </Row>
          {/* eslint-enable i18next/no-literal-string */}

          <Row label={t(($) => $.game.themePreview.tags)} hint={t(($) => $.game.themePreview.tagsHint)}>
            <div className="flex flex-wrap gap-1">
              {tags.map((tag) => <Chip key={tag} label={tag} onRemove={noRemove} grabbable />)}
            </div>
          </Row>
        </TabsContent>

        <TabsContent value="appearance" className="pt-3 text-helper text-muted-foreground">
          {t(($) => $.game.themePreview.sampleTabHint)}
        </TabsContent>
        <TabsContent value="advanced" className="pt-3 text-helper text-muted-foreground">
          {/* eslint-disable i18next/no-literal-string -- lorem ipsum sample text, not a language */}
          Consectetur adipiscing elit, sed do eiusmod tempor.
          {/* eslint-enable i18next/no-literal-string */}
        </TabsContent>
      </Tabs>

      <Separator />

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm">{t(($) => $.game.themePreview.buttonPrimary)}</Button>
        <Button size="sm" variant="secondary">{t(($) => $.game.themePreview.buttonSecondary)}</Button>
        <Button size="sm" variant="destructive">{t(($) => $.game.themePreview.buttonDestructive)}</Button>
        <Button size="sm" variant="outline">{t(($) => $.game.themePreview.buttonOutline)}</Button>
        <Button size="sm" variant="ghost">{t(($) => $.game.themePreview.buttonGhost)}</Button>
        {/* Circular icon buttons (the floating settings-cog style). */}
        <span className="p-2 rounded-full bg-secondary text-secondary-foreground shadow-lg"><Settings className="h-5 w-5" /></span>
        <span className="p-2 rounded-full bg-primary text-primary-foreground shadow-lg"><Plus className="h-5 w-5" /></span>
      </div>

      {/* Reorderable list rows (drag handle + row actions), one selected. */}
      <div className="space-y-1">
        {LIST_ROWS.map((row, i) => {
          const selected = i === 0;
          return (
            <div key={row} className={`p-2 rounded-md flex items-center gap-1 ${selected ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'}`}>
              <span className={`px-1 ${selected ? 'text-primary-foreground' : 'text-muted-foreground'}`}><GripVertical className="h-4 w-4" /></span>
              <span className="flex-grow text-label">{row}</span>
              <Button variant="ghost" size="icon" className={selected ? 'text-primary-foreground' : 'text-muted-foreground'}><Copy className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className={cn(selected ? 'text-primary-foreground' : 'text-muted-foreground', DESTRUCTIVE_ROW_ACTION_HOVER)}><X className="h-4 w-4" /></Button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="rounded px-2 py-0.5 text-meta font-medium bg-success text-success-foreground">{t(($) => $.game.themePreview.badgeSuccess)}</span>
        <span className="rounded px-2 py-0.5 text-meta font-medium bg-warning text-warning-foreground">{t(($) => $.game.themePreview.badgeWarning)}</span>
        <span className="rounded px-2 py-0.5 text-meta font-medium bg-info text-info-foreground">{t(($) => $.game.themePreview.badgeInfo)}</span>
      </div>

      <Alert variant="destructive">
        <AlertTitle>{t(($) => $.game.themePreview.alertTitle)}</AlertTitle>
        <AlertDescription>{t(($) => $.game.themePreview.sampleAlert)}</AlertDescription>
      </Alert>

      <div className="space-y-2">
        <Progress value={62} />
        <IndeterminateProgress />
      </div>

      {/* A real world card: placeholder-image background + tags on the card surface. */}
      <div className="max-w-[260px]">
        {/* eslint-disable i18next/no-literal-string -- lorem ipsum sample text, not a language */}
        <WorldCardShell
          frameClassName="bg-card"
          name="Lorem Ipsum"
          description="Dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor."
          author={t(($) => $.game.themePreview.byAnonymous)}
        >
          {/* eslint-enable i18next/no-literal-string */}
          <CardTags tags={tags} onHide={noRemove} />
        </WorldCardShell>
      </div>
    </div>
  );
}

function ThemePreviewDialog({ open, onOpenChange, source }: { open: boolean; onOpenChange: (v: boolean) => void; source?: ThemePreviewSource }) {
  const { t } = useTranslation('game');
  const { themeColor } = useSettingsSource(source);
  const liveTheme = useTheme();
  const resolvedTheme = source?.resolvedTheme ?? liveTheme.resolvedTheme;
  const [values, setValues] = useState<Record<string, string>>({});

  // Seed from the live theme whenever the dialog opens or the underlying theme changes beneath it.
  useEffect(() => {
    if (!open) return;
    setValues(readTokens());
  }, [open, themeColor, resolvedTheme]);

  const previewStyle = useMemo(() => values as CSSProperties, [values]);

  const setToken = (token: string, hex: string) =>
    setValues((v) => ({ ...v, [token]: hexToHslTriple(hex) }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(96vw,1080px)] max-w-none h-[640px] max-h-[90dvh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t(($) => $.game.themePreview.title)}</DialogTitle>
          <DialogDescription className="sr-only">{t(($) => $.game.themePreview.srDescription)}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 min-h-0 gap-4">
          {/* Token editor */}
          <ScrollArea className="w-[320px] shrink-0">
            <div className="space-y-4">
            {TOKEN_GROUPS.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <div className="text-meta font-semibold uppercase tracking-wide text-muted-foreground">{group.title(t)}</div>
                {group.tokens.map(({ token, label: tokenLabel }) => {
                  const label = tokenLabel(t);
                  const value = values[token] ?? '';
                  const hex = value ? hslTripleToHex(value) : '#000000';
                  return (
                    <label key={token} className="flex items-center gap-2 text-label">
                      <ColorPicker value={hex} aria-label={label} onChange={(next) => setToken(token, next)} />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      <code className="text-[10px] text-muted-foreground">{value}</code>
                    </label>
                  );
                })}
              </div>
            ))}
            </div>
          </ScrollArea>

          {/* Live preview — token overrides cascade to everything inside via CSS vars on the wrapper. */}
          <ScrollArea className="flex-1" style={previewStyle}>
            <PreviewPanel />
          </ScrollArea>
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between sm:justify-between">
          <Hint as="span">{t(($) => $.game.themePreview.notSaved, { theme: resolvedTheme })}</Hint>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setValues(readTokens())}>{t(($) => $.game.themePreview.reset)}</Button>
            <Button onClick={() => onOpenChange(false)}>{t(($) => $.game.themePreview.done)}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Button + dialog to inspect and live-edit every theme token; drop into settings beside Theme Color. */
export function ThemePreviewButton({ source }: { source?: ThemePreviewSource }) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t(($) => $.game.themePreview.previewTheme)}
      </Button>
      <ThemePreviewDialog open={open} onOpenChange={setOpen} source={source} />
    </>
  );
}
