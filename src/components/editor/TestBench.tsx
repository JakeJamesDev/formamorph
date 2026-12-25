/**
 * The Test Bench panel — the full surface, where an author tests how the harness reads their world. Chrome
 * is fixed: bench header, lens row, instrument tab strip, content.
 *
 * Presentational: findings arrive as props, and navigation is a callback the editor fulfills, so the panel
 * renders identically embedded in the editor's list panel, docked beside it, and inside the mobile sheet.
 */
import { useId } from 'react';
import { CircleX, FlaskConical, PanelLeft, PanelRight, SlidersHorizontal, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { OptionControl } from '@/components/game/SetupWorldOptions';
import { isPreset, optionValue, valuedOptions } from '@/lib/worldOptions';
import type { ValuedWorldOption, WorldOptionValueOf, WorldOptionValues } from '@/types';
import { LocationIcon, PersonaIcon } from '@/lib/elementIcons';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { describeBrokenPin, type LensOption } from '@/lib/testBench/lens';
import { BENCH_TABS, benchTabLabel, type BenchTab } from '@/lib/testBench/benchTabs';
import { withTabLabels } from '@/views/tabLabels';
import type { BenchPlacement } from '@/lib/testBench/benchPlacement';
import type { LensBarProps, TestBenchProps } from '@/lib/testBench/benchProps';
import { AiContextInstrument } from './AiContextInstrument';
import { IssuesInstrument } from './IssuesInstrument';
import { OpeningInstrument } from './OpeningInstrument';
import { OpeningPickSelect } from './OpeningPickSelect';
import { SkillsInstrument } from './SkillsInstrument';
import { TriggersInstrument } from './TriggersInstrument';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';

/** The toggle names the placement it would move to, not the one it is in — it is an action, not a label. */
const PLACEMENT_TOGGLE: Record<BenchPlacement, { readonly label: string; icon: typeof PanelLeft }> = {
  embedded: { get label() { return i18n.t(($) => $.editor.testBench.popOut); }, icon: PanelRight },
  docked: { get label() { return i18n.t(($) => $.editor.testBench.embedInEditor); }, icon: PanelLeft },
};

export function TestBench({
  tab, onTabChange, onClose, onFixRule, issues, lens, triggers, aiContext, opening, skills, placementControl,
}: TestBenchProps) {
  const { t } = useTranslation('editor');
  const toggle = placementControl && PLACEMENT_TOGGLE[placementControl.placement];
  const parts = BENCH_TABS.find((benchTab) => benchTab.value === tab)?.lens;
  return (
    // Embedded renders inside the editor's CardContent, which already pads — its own padding would stack, and
    // the Bench's chrome would no longer start where the tab strip it replaced did.
    <div className={cn('flex h-full flex-col gap-2', placementControl?.placement !== 'embedded' && 'p-3')}>
      <div className="flex items-center gap-2">
        <FlaskConical className="h-4 w-4 text-muted-foreground" aria-hidden />
        <span className="text-label font-medium">{t(($) => $.editor.testBench.title)}</span>
        {toggle && placementControl && (
          <Tip tip={toggle.label}>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto h-7 w-7"
              onClick={placementControl.onToggle}
            >
              <toggle.icon className="h-4 w-4" />
            </Button>
          </Tip>
        )}
        <Button
          variant="ghost"
          size="icon"
          className={cn('h-7 w-7', !toggle && 'ml-auto')}
          onClick={onClose}
          aria-label={t(($) => $.editor.testBench.close)}
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      <Tabs
        surfaceTabs="worldEditorBench"
        value={tab}
        onValueChange={(v) => onTabChange(v as BenchTab)}
        className="flex min-h-0 flex-grow flex-col gap-2"
      >
        <CollapsingTabsList
          aria-label={t(($) => $.editor.testBench.title)}
          value={tab}
          tabs={withTabLabels(BENCH_TABS, benchTabLabel).map((benchTab) => ({
            value: benchTab.value,
            icon: benchTab.icon,
            label: benchTab.value === 'issues' && issues.groups.length > 0
              ? t(($) => $.editor.testBench.tabWithCount, { label: benchTab.label, count: issues.groups.length })
              : benchTab.label,
          }))}
        />
        {/* Below the strip, and only on the instruments that read it — the selection itself is Bench-level
            state, so it survives visits to a tab that hides the bar. */}
        {parts && (parts.persona || parts.location || parts.opening) && <LensBar {...lens} parts={parts} />}
        {/* One panel per trigger so every `aria-controls` resolves. */}
        {BENCH_TABS.map((benchTab) => (
          <TabsContent key={benchTab.value} value={benchTab.value} className="mt-0 min-h-0 flex-grow">
            {benchTab.value === 'issues' && (
              <ScrollArea className="h-full">
                <IssuesInstrument issues={issues} onFix={onFixRule} />
              </ScrollArea>
            )}
            {benchTab.value === 'triggers' && (
              <TriggersInstrument
                text={triggers.text}
                onTextChange={triggers.onTextChange}
                history={triggers.history}
                onHistoryChange={triggers.onHistoryChange}
                report={triggers.report}
                warnings={triggers.matchingFindings}
                onFixRule={onFixRule}
                onPasteLastTurn={triggers.onPasteLastTurn}
                semanticStatus={triggers.semanticStatus}
                semanticOn={triggers.semanticOn}
                onSemanticChange={triggers.onSemanticChange}
              />
            )}
            {benchTab.value === 'aiContext' && <AiContextInstrument data={aiContext} />}
            {benchTab.value === 'opening' && <OpeningInstrument {...opening} />}
            {benchTab.value === 'skills' && <SkillsInstrument {...skills} />}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

/** Radix has no value for "nothing selected", and an empty string is not a legal item value — so the
 *  no-selection row carries a token of its own. */
// eslint-disable-next-line no-restricted-syntax -- a Select item value, never shown
const NO_SELECTION = '__none__';

/** One lens label and its picker. It grows from its content width, so the row wraps before a picker squeezes. */
const LENS_PAIR = 'flex min-w-0 grow items-center gap-1.5';

/** One half of the lens. Empty of options means the world has nothing of that kind to pick, so the selector
 *  says so on its face rather than opening onto an empty list. */
const LensSelect = ({ icon: Icon, label, none, value, options, onChange }: {
  icon: LucideIcon;
  label: string;
  /** What the no-selection row reads as — also what the trigger shows while nothing is picked. */
  none: string;
  value: string | null;
  options: LensOption[];
  onChange: (id: string | null) => void;
}) => (
  <Select
    value={value ?? NO_SELECTION}
    onValueChange={(next) => onChange(next === NO_SELECTION ? null : next)}
    disabled={options.length === 0}
  >
    <SelectTrigger size="sm" aria-label={label} className="min-w-0 flex-grow gap-1">
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <SelectValue placeholder={none} />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value={NO_SELECTION}>{none}</SelectItem>
      {options.map((option) => (
        <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

/** The lens's World Option values, every Option listed, hidden ones marked (Q25). */
const LensWorldOptions = ({ options, values, onChange }: {
  options: readonly ValuedWorldOption[];
  values: WorldOptionValues | undefined;
  onChange: (optionId: string, value: WorldOptionValueOf) => void;
}) => {
  const { t } = useTranslation('editor');
  return (
  <Popover>
    <Tip tip={t(($) => $.editor.testBench.worldOptions)}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0" aria-label={t(($) => $.editor.testBench.worldOptions)}>
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </PopoverTrigger>
    </Tip>
    <PopoverContent align="end" className="w-80 space-y-2">
      {options.map((option) => (
        <div key={option.id}>
          <OptionControl
            option={option} value={optionValue(option, values)} onChange={(value) => onChange(option.id, value)}
            resolveText={(text) => text} commitOnRelease
          />
          {!option.shownToPlayer && <Meta as="p" className="mt-1">{t(($) => $.editor.testBench.hiddenFromPlayer)}</Meta>}
        </div>
      ))}
    </PopoverContent>
  </Popover>
  );
};

/** The Bench-level lens: who is being played, and at which location, as far as the open instrument reads. Its notes go
 *  under it because both follow from the picks directly above them. */
const LensBar = ({
  lens, personaOptions, noneLabel, locationOptions, statOverrides, onPersonaChange, onLocationChange, worldOptions, onOptionChange, openingPick, parts,
}: LensBarProps & {
  /** The lens parts the open instrument reads. */
  parts: { persona: boolean; location: boolean; opening: boolean };
}) => {
  const { t } = useTranslation('editor');
  return (
  <div className="flex flex-col gap-1">
    {/* Each label stays with its picker; a pair wraps to the next line when the row cannot fit it whole. */}
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {parts.persona && (
        <div className={LENS_PAIR}>
          <Meta className="shrink-0">{t(($) => $.editor.testBench.testingAs)}</Meta>
          <LensSelect
            icon={PersonaIcon}
            label={t(($) => $.editor.testBench.testingAs)}
            none={noneLabel}
            value={lens.persona?.id ?? null}
            options={personaOptions}
            onChange={onPersonaChange}
          />
        </div>
      )}
      {parts.location && (
        <div className={LENS_PAIR}>
          <Meta className="shrink-0">{t(($) => $.editor.testBench.at)}</Meta>
          <LensSelect
            icon={LocationIcon}
            label={t(($) => $.editor.testBench.testingAt)}
            none={t(($) => $.editor.testBench.nowhere)}
            value={lens.state.locationId}
            options={locationOptions}
            onChange={onLocationChange}
          />
        </div>
      )}
      {parts.opening && (
        <div className={LENS_PAIR}>
          <Meta className="shrink-0">{t(($) => $.editor.testBench.opening)}</Meta>
          <OpeningPickSelect {...openingPick} className="flex-grow" />
        </div>
      )}
      {worldOptions.some((o) => !isPreset(o)) && <LensWorldOptions options={valuedOptions(worldOptions)} values={lens.state.optionValues} onChange={onOptionChange} />}
    </div>
    {lens.brokenPins.map((pin) => (
      <p key={`${pin.placeholderId}:${pin.value}`} className="flex items-start gap-1 text-meta text-destructive">
        <CircleX className="mt-px h-3 w-3 shrink-0" aria-hidden />
        {describeBrokenPin(pin)}
      </p>
    ))}
    {statOverrides.length > 0 && (
      <Meta as="p">
        {statOverrides.map((o) => (o.enabled
          ? t(($) => $.editor.testBench.addsStat, { stat: o.stat })
          : t(($) => $.editor.testBench.removesStat, { stat: o.stat }))).join(' · ')}
      </Meta>
    )}
  </div>
  );
};

/**
 * The editor header's persistent way in, carrying the finding count. Icon-sized in every state, so the count
 * appearing or clearing never reflows the header row.
 *
 * The badge reports what is new, prominently; once the author has seen the list it drops to a muted total,
 * so a still badge means "nothing has changed since you looked" rather than "nothing is wrong".
 */
export function TestBenchButton({ count, newCount, failed = false, open, onClick }: {
  count: number;
  newCount: number;
  /** The last rule pass failed: a corner dot takes the count's place. */
  failed?: boolean;
  open: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation('editor');
  const dotId = useId();
  const fresh = newCount > 0;
  const shown = fresh ? newCount : count;
  return (
    // The count belongs in the spoken name and not in the tip, so the aria-label stays as it is.
    <Tip tip={failed ? t(($) => $.editor.testBench.failedTip) : t(($) => $.editor.testBench.title)} labelsChild={false}>
      <Button
        variant={open ? 'secondary' : 'ghost'}
        size="icon"
        className="relative"
        onClick={onClick}
        aria-pressed={open}
        // The aria-label overrides the content, so the dot's text reaches a screen reader as a description.
        aria-describedby={failed ? dotId : undefined}
        aria-label={
          fresh ? t(($) => $.editor.testBench.buttonNew, { count: shown })
            : count > 0 ? t(($) => $.editor.testBench.buttonCount, { count: shown })
              : t(($) => $.editor.testBench.title)
        }
      >
        <FlaskConical className="h-4 w-4" />
        {failed ? (
          <>
            <span id={dotId} className="sr-only">{t(($) => $.editor.testBench.failedLabel)}</span>
            <span aria-hidden className="absolute right-0 top-0 p-1">
              <span className="block h-1.5 w-1.5 rounded-full bg-destructive" />
            </span>
          </>
        ) : count > 0 && (
          <span
            aria-hidden
            className={cn(
              'absolute right-0 top-0 rounded-full px-1 text-meta font-medium leading-tight',
              fresh ? 'bg-warning text-warning-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {shown > 99 ? '99+' : shown}
          </span>
        )}
      </Button>
    </Tip>
  );
}
