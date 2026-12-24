/**
 * The Opening instrument — the start inspector. What a fresh game as the lens PC actually looks like: every
 * stat settled at its real turn-one value with a slider to scrub the band coverage, the traits and pins that
 * apply, the wildcard rolls with their true odds, and the assembled first prompt.
 *
 * Presentational: the view-model arrives as a prop and the reroll is a callback the editor fulfills. The
 * sliders own their scrub position locally — scrubbing is a test, never an edit, so no value here ever
 * reaches the world.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { AlertTriangle, ChevronDown, ChevronRight, Dices, Pin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { Meta } from '@/components/ui/typography';
import { InstrumentHeading } from './InstrumentHeading';
import { placeholderAccent } from '@/lib/highlightUtils';
import { estimateTokens } from '@/lib/memoryUtils';
import { activeDescriptor, statValueLabel } from '@/lib/statContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { OpeningProps } from '@/lib/testBench/benchProps';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import type {
  OpeningData, OpeningPoolRow, OpeningRollGroup, OpeningStat, OpeningTrait,
} from '@/lib/testBench/opening';

/** The ⓘ behind First Prompt. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its panel; a reload costs nothing here
export const firstPromptInfo = (): string => i18n.t(($) => $.editor.openingInstrument.firstPromptInfo);

/** The two halves of the first prompt, by the id that tracks which is open. */
type PromptBlockId = 'system' | 'user';
const systemBlock: PromptBlockId = 'system';
const userBlock: PromptBlockId = 'user';

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/**
 * One stat: the fresh game's number and band on the face of the row, and a slider that scrubs the whole
 * range, live-updating which descriptor the AI would be told. The scrub position is row-local state; the
 * row itself is keyed on the settled numbers, so a world edit or PC change resets it to the real start.
 */
const StatRow = ({ stat }: { stat: OpeningStat }) => {
  const { t } = useTranslation('editor');
  const [value, setValue] = useState(stat.value);
  const scrubbed = value !== stat.value;
  const band = activeDescriptor(stat, value);
  const gap = stat.descriptors.length > 0 && !band;
  return (
    <div className="rounded-md border p-1.5">
      <div className="flex items-baseline gap-1.5">
        <span className="min-w-0 flex-grow truncate text-label">{stat.name}</span>
        {stat.traitShift !== 0 && (
          <Meta className="shrink-0">
            {t(($) => $.editor.openingInstrument.fromTraits, { shift: signed(stat.traitShift) })}
          </Meta>
        )}
        <Meta className="shrink-0">
          {t(($) => $.editor.openingInstrument.minRegen, {
            min: stat.min, regen: stat.regen === 0 ? '0' : signed(stat.regen),
          })}
        </Meta>
        <span className={cn('shrink-0 text-meta', scrubbed ? 'text-muted-foreground' : 'font-medium')}>
          {statValueLabel(stat, value)}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Slider
          value={[value]}
          min={stat.min}
          max={stat.max}
          step={1}
          onValueChange={([next]) => setValue(next)}
          aria-label={t(($) => $.editor.openingInstrument.scrub, { name: stat.name })}
          className="min-w-0 flex-grow"
        />
        <span
          className={cn(
            'w-24 shrink-0 truncate text-right text-meta',
            gap ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {band
            ? band.description
            : stat.descriptors.length > 0 ? t(($) => $.editor.openingInstrument.noStatus) : '—'}
        </span>
      </div>
      {stat.uncovered && (
        <p className="mt-0.5 flex items-start gap-1 text-meta text-warning">
          <AlertTriangle className="mt-px h-3 w-3 shrink-0" aria-hidden />
          {t(($) => $.editor.openingInstrument.startsAbove)}
        </p>
      )}
    </div>
  );
};

/** One owner's stat rows, each keyed on its settled numbers so a world edit resets its slider, and the
 *  stats its traits leave off. */
const StatList = ({ stats, disabled }: { stats: OpeningStat[]; disabled: string[] }) => {
  const { t } = useTranslation('editor');
  return (
  <>
    {stats.length === 0 ? (
      <Meta as="p">{t(($) => $.editor.openingInstrument.noStats)}</Meta>
    ) : (
      <div className="space-y-1">
        {stats.map((stat) => (
          <StatRow key={`${stat.id}:${stat.value}:${stat.min}:${stat.max}`} stat={stat} />
        ))}
      </div>
    )}
    {disabled.length > 0 && (
      <Meta as="p">{t(($) => $.editor.openingInstrument.offAtStart, { stats: formatList(disabled, 'unit') })}</Meta>
    )}
  </>
  );
};

/** One trait that applies at game start, with its pins under it. */
const TraitRow = ({ trait }: { trait: OpeningTrait }) => {
  const { t } = useTranslation('editor');
  return (
  <div className="rounded-md border p-1.5">
    <span className="block min-w-0 truncate text-label">{trait.name}</span>
    {trait.pins.length > 0 && (
      <Meta as="p" className="mt-0.5">
        {trait.pins
          .map((pin) => t(($) => $.editor.openingInstrument.pin, { placeholder: pin.placeholder, value: pin.value }))
          .join(' · ')}
      </Meta>
    )}
  </div>
  );
};

/** One wildcard's fresh-game draw: what came up, every value's true odds, and the repeat risk. */
const RollRow = ({ group }: { group: OpeningRollGroup }) => {
  const { t } = useTranslation('editor');
  return (
  <div className="rounded-md border p-1.5">
    <div className="flex items-baseline gap-1.5">
      <span className="min-w-0 flex-grow truncate text-label">{group.name}</span>
      {group.pinnedValue != null ? (
        <Meta className="flex shrink-0 items-center gap-1 rounded bg-muted px-1">
          <Pin className="h-3 w-3" aria-hidden />
          {group.pinnedValue}
        </Meta>
      ) : (
        <span className="shrink-0 truncate text-meta font-medium">
          {[...(group.worldValue != null ? [group.worldValue] : []), ...group.uniqueValues].join(' · ')}
        </span>
      )}
    </div>
    <Meta as="p" className="mt-0.5 truncate">
      {group.chances.map((c, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {/* An option that is another placeholder wears that placeholder's accent, as its chip does. */}
          {c.reference ? (
            <span
              className="rounded px-1 font-medium"
              style={{ backgroundColor: placeholderAccent(c.reference), color: '#000' }}
            >
              {c.value}
            </span>
          ) : c.value}
          {` ${Math.round(c.chance)}%`}
        </span>
      ))}
      {group.uniqueValues.length > 1 && (
        <>{' · '}{t(($) => $.editor.openingInstrument.uniqueDraws, { count: group.uniqueValues.length })}</>
      )}
    </Meta>
    {group.collisionChance != null && (
      <p className="text-meta text-warning">
        {t(($) => $.editor.openingInstrument.collision, { chance: Math.round(group.collisionChance) })}
      </p>
    )}
  </div>
  );
};

/** One half of the first prompt, its text a click away — the AI Context block idiom. */
const PromptBlock = ({ label, text, open, onToggle }: {
  label: string;
  text: string;
  open: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation('editor');
  return (
  <div className="rounded-md border p-1.5">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center gap-1.5 text-left"
    >
      {open
        ? <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
        : <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />}
      <span className="min-w-0 flex-grow truncate text-label">{label}</span>
      <Meta className="shrink-0">
        {t(($) => $.editor.openingInstrument.tokens, { tokens: estimateTokens(text.length) })}
      </Meta>
    </button>
    {open && (
      <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2 text-meta leading-relaxed">
        {text}
      </pre>
    )}
  </div>
  );
};

function kindLabel(t: TFunction<'editor'>, kind: OpeningPoolRow['kind']): string {
  switch (kind) {
    case 'action': return t(($) => $.editor.openingInstrument.kind.action);
    case 'narration': return t(($) => $.editor.openingInstrument.kind.narration);
  }
}

/** One drawable opening: its owner, kind, text and chance. Selecting it shows what it sends on turn one. */
const PoolRow = ({ row, selected, onSelect }: { row: OpeningPoolRow; selected: boolean; onSelect: () => void }) => {
  const { t } = useTranslation('editor');
  return (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    className={cn(
      'flex w-full items-baseline gap-1.5 rounded-md border p-1.5 text-left',
      selected ? 'border-primary bg-muted/50' : 'hover:bg-muted/30',
    )}
  >
    <Meta className="shrink-0 rounded bg-muted px-1">
      {row.ownerName ?? row.locationName ?? t(($) => $.editor.openingInstrument.thisWorld)}
    </Meta>
    <Meta className="shrink-0">
      {row.self
        ? t(($) => $.editor.openingInstrument.self, { kind: kindLabel(t, row.kind) })
        : kindLabel(t, row.kind)}
    </Meta>
    <span className="min-w-0 flex-grow truncate text-label">{row.text}</span>
    <span className="shrink-0 text-meta font-medium">{Math.round(row.chance)}%</span>
  </button>
  );
};

export interface OpeningInstrumentProps extends OpeningProps {
  data: OpeningData;
}

export function OpeningInstrument({ data, onReroll, onStartChange, onOpeningChange }: OpeningInstrumentProps) {
  const { t } = useTranslation('editor');
  const [openBlocks, setOpenBlocks] = useState<Set<PromptBlockId>>(new Set());
  const toggle = (id: PromptBlockId) => setOpenBlocks((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const narrated = data.opening.kind === 'narration';

  if (!data.location) {
    return (
      <Meta as="p">{t(($) => $.editor.openingInstrument.noLocations)}</Meta>
    );
  }

  const persona = data.personaName;
  const tokens = data.totalTokens;
  const turnOne = persona
    ? narrated
      ? t(($) => $.editor.openingInstrument.turnOneAsNarrated, { persona })
      : t(($) => $.editor.openingInstrument.turnOneAsTokens, { persona, tokens })
    : narrated
      ? t(($) => $.editor.openingInstrument.turnOneNoPersonaNarrated)
      : t(($) => $.editor.openingInstrument.turnOneNoPersonaTokens, { tokens });

  return (
    <ScrollArea landingRoom className="h-full">
      <div className="space-y-2 pr-2">
        <div className="rounded-md border bg-muted/30 p-2">
          <p className="text-label font-medium">{turnOne}</p>
          {data.starts.length > 1 ? (
            <div className="mt-1 flex items-center gap-2">
              <Select value={data.location.id} onValueChange={onStartChange}>
                <SelectTrigger className="h-6 w-auto min-w-0 max-w-[50%] px-2 text-meta" aria-label={t(($) => $.editor.openingInstrument.startingLocation)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-w-[min(20rem,var(--radix-select-content-available-width))]">
                  {data.starts.map((start) => (
                    <SelectItem
                      key={start.id}
                      value={start.id}
                      disabled={start.closed !== null}
                      // The reason sits under the name, and stays out of the trigger.
                      className="flex-col items-start"
                      aside={start.closed && <Meta>{start.closed}</Meta>}
                    >
                      {start.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Meta as="p" className="min-w-0 truncate">
                {t(($) => $.editor.openingInstrument.startCount, { count: data.startCount })}
              </Meta>
            </div>
          ) : (
            <Meta as="p">{t(($) => $.editor.openingInstrument.startsAt, { location: data.locationName })}</Meta>
          )}
        </div>

        <InstrumentHeading
          label={t(($) => $.editor.openingInstrument.openingPool)}
          note={t(($) => $.editor.openingInstrument.poolNote, { location: data.locationName })}
        />
        {data.chancesCanDiffer && <Meta as="p">{t(($) => $.editor.openingInstrument.firstStartNote)}</Meta>}
        {data.pool.length === 0 ? (
          <Meta as="p">{t(($) => $.editor.openingInstrument.noPool)}</Meta>
        ) : (
          <div className="space-y-1">
            {data.pool.map((row) => (
              <PoolRow
                key={row.key}
                row={row}
                selected={row.key === data.selectedKey}
                onSelect={() => onOpeningChange(row.key)}
              />
            ))}
          </div>
        )}

        <InstrumentHeading
          label={t(($) => $.editor.openingInstrument.statsAtStart)}
          note={t(($) => $.editor.openingInstrument.statsNote)}
        />
        <StatList stats={data.stats} disabled={data.disabledStats} />
        {data.entityStats.map((entity) => (
          <div key={entity.id} className="space-y-1">
            <InstrumentHeading label={entity.name} note={t(($) => $.editor.openingInstrument.entityStatsNote)} />
            <StatList stats={entity.stats} disabled={entity.disabledStats} />
          </div>
        ))}

        <InstrumentHeading
          label={t(($) => $.editor.openingInstrument.activeTraits)}
          note={t(($) => $.editor.openingInstrument.defaults)}
        />
        {data.traits.length === 0 ? (
          <Meta as="p">{t(($) => $.editor.openingInstrument.noTraits)}</Meta>
        ) : (
          <div className="space-y-1">
            {data.traits.map((trait) => <TraitRow key={trait.id} trait={trait} />)}
          </div>
        )}

        {/* The row stays when no roll is open to a reroll, so it is the landing for the Reroll button. */}
        <div className="flex items-baseline gap-2 pt-1" {...targetAttribute('worldEditorBench.opening', 'placeholder-rolls')}>
          <p className="text-meta font-medium">{t(($) => $.editor.openingInstrument.placeholderRolls)}</p>
          <Meta as="p" className="min-w-0 flex-grow truncate">
            {t(($) => $.editor.openingInstrument.drew)}
          </Meta>
          {data.rolls.some((group) => group.pinnedValue == null) && (
            <Button variant="outline" size="sm" className="h-6 shrink-0 px-2 text-meta" onClick={onReroll}>
              <Dices className="mr-1 h-3 w-3" aria-hidden />
              {t(($) => $.editor.openingInstrument.reroll)}
            </Button>
          )}
        </div>
        {data.rolls.length === 0 ? (
          <Meta as="p">{t(($) => $.editor.openingInstrument.noRolls)}</Meta>
        ) : (
          <div className="space-y-1">
            {data.rolls.map((group) => <RollRow key={group.placeholderId} group={group} />)}
          </div>
        )}

        {narrated ? (
          <>
            <InstrumentHeading
              label={t(($) => $.editor.openingInstrument.pageOne)}
              note={t(($) => $.editor.openingInstrument.asWritten)}
            />
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2 text-meta leading-relaxed">
              {data.opening.text}
            </pre>
            <Meta as="p">{t(($) => $.editor.openingInstrument.pageOneNote)}</Meta>
          </>
        ) : (
          <>
            <InstrumentHeading
              label={t(($) => $.editor.openingInstrument.firstPrompt)}
              info={t(($) => $.editor.openingInstrument.firstPromptInfo)}
            />
            <div className="space-y-1">
              <PromptBlock
                label={t(($) => $.editor.openingInstrument.systemPrompt)}
                text={data.system}
                open={openBlocks.has(systemBlock)}
                onToggle={() => toggle(systemBlock)}
              />
              <PromptBlock
                label={t(($) => $.editor.openingInstrument.openingUserTurn)}
                text={data.user}
                open={openBlocks.has(userBlock)}
                onToggle={() => toggle(userBlock)}
              />
            </div>
          </>
        )}
      </div>
    </ScrollArea>
  );
}
// scroll-guard: allow migration-candidate: the preview blocks have a max height only; a definite height is not confirmed
