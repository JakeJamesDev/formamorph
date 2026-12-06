/**
 * The AI Context instrument — the location inspector. Every block the harness serves from the lens location,
 * what each costs, the closed set of places a player can go from here, and which of its descriptions each
 * entity arrives with.
 *
 * Presentational: the assembled view-model arrives as a prop, so the panel renders the same inside the
 * desktop split and the mobile sheet. The only state it owns is which blocks the author has opened.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import { ChevronDown, ChevronRight, Route } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { HintInfo } from '@/components/SettingsRows';
import { Meta } from '@/components/ui/typography';
import { InstrumentHeading } from './InstrumentHeading';
import type {
  AiContextData, ContextBlock, DestinationRow, RosterGroup, RosterEntity,
} from '@/lib/testBench/aiContext';

/** The ⓘ behind the token estimate. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its panel; a reload costs nothing here
export const turnTokensInfo = (): string => i18n.t(($) => $.editor.aiContextInstrument.turnTokensInfo);
/** The ⓘ behind Destinations. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its panel; a reload costs nothing here
export const destinationsInfo = (): string => i18n.t(($) => $.editor.aiContextInstrument.destinationsInfo);

/** What one entity's description arrives as, in the scope it is listed under. */
function deliveryLabel(t: TFunction<'editor'>, delivery: RosterEntity['delivery']): string {
  switch (delivery) {
    case 'full': return t(($) => $.editor.aiContextInstrument.delivery.full);
    case 'summary': return t(($) => $.editor.aiContextInstrument.delivery.summary);
    case 'none': return t(($) => $.editor.aiContextInstrument.delivery.none);
  }
}

/**
 * One block: what it costs on the face of the row, its text a click away. The chip that serves it is named
 * beside the label, since a block an author wants to move or drop is found by its token, not its heading.
 */
const BlockRow = ({ block, open, onToggle }: {
  block: ContextBlock;
  open: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation('editor');
  return (
  <div className={cn('rounded-md border p-1.5', block.empty && 'border-dashed')}>
    <button
      type="button"
      onClick={onToggle}
      disabled={block.empty}
      aria-expanded={open}
      className="flex w-full items-center gap-1.5 text-left disabled:cursor-default"
    >
      {block.empty
        ? <span className="h-3 w-3 shrink-0" aria-hidden />
        : open
          ? <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
          : <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />}
      <span className={cn('min-w-0 flex-grow truncate text-label', block.empty && 'text-muted-foreground')}>
        {block.label}
      </span>
      <Meta className="shrink-0">
        {block.empty
          ? t(($) => $.editor.aiContextInstrument.empty)
          : t(($) => $.editor.aiContextInstrument.tokens, { tokens: block.tokens })}
      </Meta>
    </button>
    <Meta as="p" className="mt-0.5 truncate pl-[18px]">{block.token}</Meta>
    {block.note && <Meta as="p" className="pl-[18px]">{block.note}</Meta>}
    {open && !block.empty && (
      <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2 text-meta leading-relaxed">
        {block.text}
      </pre>
    )}
  </div>
  );
};

/** One place a player can move to, and what the model is told the trip involves. */
const DestinationLine = ({ destination }: { destination: DestinationRow }) => {
  const { t } = useTranslation('editor');
  const tail = destination.route
    ? destination.route.reduce(
      (route, next) => (route ? t(($) => $.editor.aiContextInstrument.routeThen, { route, next }) : next), '',
    )
    : destination.hint;
  return (
    <div className="flex items-baseline gap-1.5 rounded-md border p-1.5">
      <Route className="h-3 w-3 shrink-0 translate-y-0.5 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-grow truncate text-label">{destination.name}</span>
      <Meta className="shrink-0">
        {tail
          ? t(($) => $.editor.aiContextInstrument.via, { route: tail })
          : destination.via === 'connection'
            ? t(($) => $.editor.aiContextInstrument.connection)
            : t(($) => $.editor.aiContextInstrument.nested)}
      </Meta>
    </div>
  );
};

/** One scope's cast, each row saying which of its descriptions this scope's block carries. */
const RosterSection = ({ group }: { group: RosterGroup }) => {
  const { t } = useTranslation('editor');
  return (
  <div className="space-y-1">
    <Meta as="p" className="truncate">
      {group.prefersSummary
        ? t(($) => $.editor.aiContextInstrument.sentAsSummaries, { scope: group.label })
        : group.label}
    </Meta>
    {group.entities.length === 0 ? (
      <Meta as="p" className="pl-2">{t(($) => $.editor.aiContextInstrument.noEntities)}</Meta>
    ) : (
      group.entities.map((entity) => (
        <div key={entity.id} className="flex items-center gap-1.5 rounded-md border p-1.5">
          <span className="min-w-0 flex-grow truncate text-label">{entity.name}</span>
          <span
            className={cn(
              'shrink-0 rounded px-1 text-meta',
              entity.delivery === 'none' ? 'bg-warning/20 text-warning' : 'bg-muted text-muted-foreground',
            )}
          >
            {deliveryLabel(t, entity.delivery)}
          </span>
        </div>
      ))
    )}
  </div>
  );
};

export interface AiContextInstrumentProps {
  data: AiContextData;
}

export function AiContextInstrument({ data }: AiContextInstrumentProps) {
  const { t } = useTranslation('editor');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  if (!data.location) {
    return (
      <Meta as="p">{t(($) => $.editor.aiContextInstrument.pickLocation)}</Meta>
    );
  }

  const served = data.blocks.filter((b) => !b.empty).length;
  return (
    <ScrollArea className="h-full">
      <div className="space-y-2 pr-2">
        <div className="rounded-md border bg-muted/30 p-2">
          <div className="flex items-center gap-2">
            <p className="text-label font-medium">
              {t(($) => $.editor.aiContextInstrument.turnFromHere, { tokens: data.totalTokens })}
            </p>
            <HintInfo field={t(($) => $.editor.aiContextInstrument.turnTokens)}>
              {t(($) => $.editor.aiContextInstrument.turnTokensInfo)}
            </HintInfo>
          </div>
        </div>

        <InstrumentHeading
          label={t(($) => $.editor.aiContextInstrument.contextBlocks)}
          note={t(($) => $.editor.aiContextInstrument.haveText, { served, total: data.blocks.length })}
        />
        <div className="space-y-1">
          {data.blocks.map((block) => (
            <BlockRow key={block.id} block={block} open={open.has(block.id)} onToggle={() => toggle(block.id)} />
          ))}
        </div>

        <InstrumentHeading
          label={t(($) => $.editor.aiContextInstrument.destinations)}
          info={t(($) => $.editor.aiContextInstrument.destinationsInfo)}
          note={t(($) => $.editor.aiContextInstrument.offered, { count: data.destinations.length })}
        />
        {data.destinations.length === 0 ? (
          <Meta as="p">{t(($) => $.editor.aiContextInstrument.noDestinations)}</Meta>
        ) : (
          <div className="space-y-1">
            {data.destinations.map((destination) => (
              <DestinationLine key={destination.id} destination={destination} />
            ))}
          </div>
        )}

        <InstrumentHeading label={t(($) => $.editor.aiContextInstrument.entitiesTold)} />
        <div className="space-y-2">
          {data.rosters.map((group) => <RosterSection key={group.scope} group={group} />)}
        </div>
      </div>
    </ScrollArea>
  );
}
// scroll-guard: allow migration-candidate: the preview block has a max height only; a definite height is not confirmed
