import { useEffect, useId, useState, type ReactNode } from "react";
import { AppWindow, DollarSign, LayoutDashboard, MessagesSquare, MonitorSmartphone, Sparkles, Timer, Wallet } from "lucide-react";
import { toastError } from "@/lib/linkToast";
import { SectionHeading } from "@/components/SettingsRows";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CollapsingTabsList } from "@/components/ui/collapsing-tabs-list";
import { CollapsingToggleGroup } from "@/components/ui/collapsing-toggle-group";
import { Tabs } from "@/components/ui/tabs";
import { Hint, Meta } from "@/components/ui/typography";
import { downloadBlob } from "@/lib/downloadBlob";
import { SMALL_SHARE, useSmallRowFold } from "@/lib/useSmallRowFold";
import { compareSemver } from "@/lib/updates/semver";
import { useDevRoute } from "@/lib/devRouter";
import { useMountedRef } from "@/lib/useMountedRef";
import { useTierName } from "@/lib/tierNames";
import {
  FUNNEL_COLUMN_LABELS, NO_VALUE, average, axisTop, clientLabel, dayLabel, daysCsv, endingLabel, failureLabel, funnelCellLabel, funnelRows, setupRows,
  instantLabel, languageLabel, money, percent, platformLabel, promptTypeLabel, promptTypesCsv, refusalLabel, seconds, share, whole,
} from "@/lib/usageReport";
import type { FunnelRow, SetupRow } from "@/lib/usageReport";
import { FUNNEL_STAGES } from "@/lib/funnel";
import HostedAiAdminService, {
  type HostedActiveFigures, type HostedAiAdminApi, type HostedPromptTypeUsage, type HostedRangeBuild,
  type HostedRangeLanguage, type HostedUsageDay, type HostedUsageReport,
} from "@/services/HostedAiAdminService";

// scroll-guard: allow horizontal: wide tables scroll sideways inside the panel's vertical ScrollArea

type UsageApi = Pick<HostedAiAdminApi, 'fetchUsageReport'>;

const RANGES = [
  { value: '7', label: '7 Days' },
  { value: '14', label: '14 Days' },
  { value: '30', label: '30 Days' },
] as const;
type Range = (typeof RANGES)[number]['value'];

/** Ranked lists side by side, as many as fit. */
const LIST_GRID = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,21rem),1fr))] content-start gap-8';
const CHART_HEIGHT = 120;
const CHART_FILL = 'bg-primary';
/** A day still in progress is drawn faint, so a low bar does not read as a drop. */
const PARTIAL_OPACITY = 'opacity-40';
const TODAY = 'Today So Far';

/** A heading and its content, with an optional control on the heading's rule. */
export function UsageSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const titleId = useId();
  return (
    <section role="group" aria-labelledby={titleId} className="grid content-start gap-3 min-w-0">
      <SectionHeading id={titleId} title={title} action={action} />
      {children}
    </section>
  );
}

export function Tile({ label, value, meta }: { label: string; value: string; meta: string }) {
  return (
    <div className="min-w-0 rounded-md border bg-card p-3">
      <Meta as="div">{label}</Meta>
      <div className="text-display font-semibold tabular-nums">{value}</div>
      <Meta as="div">{meta}</Meta>
    </div>
  );
}

/** A section's headline figures, four or six across on a wide panel. */
function Tiles({ label, count, children }: { label: string; count: 4 | 6; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={`grid grid-cols-2 gap-2 ${count === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3 min-[1000px]:grid-cols-6'}`}>
      {children}
    </div>
  );
}

/** Above this many columns, columns touch so each keeps some width. */
const GAPLESS_AFTER = 60;

/**
 * Columns per UTC day on one scale, oldest first, with a readout of the day under the pointer. The chart is
 * hidden from assistive technology because a table nearby holds the same figures.
 */
export function DayChart<Day extends { day: string }>({ days, partialDay, valueOf, tickOf, describe, format }: {
  days: readonly Day[];
  /** The day still in progress. */
  partialDay?: string;
  /** Null draws no column. */
  valueOf: (day: Day) => number | null;
  /** A second figure, drawn as a tick across the column. Null draws none. */
  tickOf?: (day: Day) => number | null;
  describe: (day: Day) => string;
  format: (value: number) => string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const top = axisTop(Math.max(0, ...days.map((day) => Math.max(valueOf(day) ?? 0, tickOf?.(day) ?? 0))));
  const heightOf = (value: number) => Math.round((value / top) * CHART_HEIGHT);
  const shown = days.find((day) => day.day === hovered) ?? days[days.length - 1];

  return (
    <div className="grid gap-2 min-w-0">
      <Meta as="p" className="tabular-nums">{shown ? describe(shown) : NO_VALUE}</Meta>
      <div aria-hidden="true">
        <div className="relative border-b" style={{ height: CHART_HEIGHT }}>
          <div className="absolute inset-x-0 top-0 border-t"><Meta className="absolute left-0 top-0.5 tabular-nums">{format(top)}</Meta></div>
          <div className="absolute inset-x-0 border-t" style={{ bottom: CHART_HEIGHT / 2 }}><Meta className="absolute left-0 top-0.5 tabular-nums">{format(top / 2)}</Meta></div>
          <div className={`absolute inset-y-0 left-12 right-0 flex items-end justify-between ${days.length > GAPLESS_AFTER ? '' : 'gap-0.5'}`} onPointerLeave={() => setHovered(null)}>
            {days.map((day) => {
              const value = valueOf(day);
              const tick = tickOf?.(day) ?? null;
              return (
                <div key={day.day} data-day={day.day} data-partial={day.day === partialDay || undefined} className="relative h-full max-w-6 flex-1" onPointerEnter={() => setHovered(day.day)}>
                  {value !== null && (
                    <div
                      data-column=""
                      className={`absolute inset-x-0 bottom-0 rounded-t ${CHART_FILL} ${day.day === partialDay ? PARTIAL_OPACITY : day.day === shown?.day ? '' : 'opacity-75'}`}
                      style={{ height: heightOf(value) }}
                    />
                  )}
                  {tick !== null && <div data-tick="" className="absolute inset-x-0 h-0.5 bg-muted-foreground" style={{ bottom: heightOf(tick) }} />}
                </div>
              );
            })}
          </div>
        </div>
        <div className="ml-12 mt-1 flex justify-between">
          <Meta>{days[0] && dayLabel(days[0].day)}</Meta>
          <Meta>{days[days.length - 1] && dayLabel(days[days.length - 1].day)}</Meta>
        </div>
      </div>
    </div>
  );
}

interface RankedRow { label: string; amount: number; value: string }

/** One bar per row on a shared baseline, longest first as the caller orders them. */
function RankedBars({ rows, rest, empty }: {
  rows: readonly RankedRow[];
  /** The rows folded out of the list, as one last row. */
  rest?: RankedRow;
  empty: string;
}) {
  const columns = 'grid-cols-[8.5rem_minmax(0,1fr)_auto]';
  if (rows.length === 0) return <Meta>{empty}</Meta>;
  const drawn = rest ? [...rows, rest] : rows;
  const longest = Math.max(...drawn.map((row) => row.amount), 0) || 1;
  return (
    <div className="grid gap-2">
      {drawn.map((row) => (
        <div key={row.label} className={`grid ${columns} items-center gap-2 text-label`}>
          <span className={`min-w-0 truncate ${row === rest ? 'text-muted-foreground' : ''}`}>{row.label}</span>
          <div aria-hidden="true" className="h-3">
            {row.amount > 0 && <div className={`h-3 min-w-0.5 rounded-r ${CHART_FILL}`} style={{ width: `${(row.amount / longest) * 100}%` }} />}
          </div>
          <span className="tabular-nums">{row.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Shows or folds a list's small rows. It sits on the section's heading, so a second click undoes the first. */
function FoldButton({ title, count, folded, compact, onClick }: {
  title: string;
  count: number;
  folded: boolean;
  /** Adds no height to its heading, for lists side by side whose headings must line up. */
  compact?: boolean;
  onClick: () => void;
}) {
  const label = folded ? `Show All ${count}` : 'Show Fewer';
  return <Button type="button" size="sm" variant="ghost" className={compact ? '-my-1.5 h-7 px-2' : ''} aria-label={`${label}, ${title}`} onClick={onClick}>{label}</Button>;
}

interface Column<Row> {
  label: string;
  /** Left for words, right for figures. */
  left?: boolean;
  cell: (row: Row) => ReactNode;
}

/** A plain figures table. `rowKey` names each row; the first column is its row header. */
export function FiguresTable<Row>({ label, columns, rows, rowKey, minWidth, header }: {
  label: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  minWidth: string;
  /** Draws a column's header, for a table whose headers do more than name the column. */
  header?: (column: Column<Row>, index: number) => ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full border-collapse text-label tabular-nums" style={{ minWidth }}>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th key={column.label} scope="col" className={`whitespace-nowrap border-b pb-1.5 pr-2 text-meta font-medium text-muted-foreground ${column.left ? 'text-left' : 'text-right'}`}>
                {header ? header(column, index) : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column, index) => {
                const Cell = index === 0 ? 'th' : 'td';
                return (
                  <Cell key={column.label} {...(index === 0 ? { scope: 'row' } : {})} className={`whitespace-nowrap border-b py-1.5 pr-2 font-normal ${column.left ? 'text-left' : 'text-right'}`}>
                    {column.cell(row)}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface SortableColumn<Row> extends Column<Row> {
  /** Orders two rows smallest or earliest first. */
  compare: (a: Row, b: Row) => number;
  /** The first click sorts descending. Defaults to figures only, so words read A to Z first. */
  descendingFirst?: boolean;
}

const byText = <Row,>(key: (row: Row) => string) => (a: Row, b: Row) => key(a).localeCompare(key(b));
const byFigure = <Row,>(key: (row: Row) => number | null) => (a: Row, b: Row) => (key(a) ?? -1) - (key(b) ?? -1);

/** A section with one sortable table. Rows whose every share is small stay hidden until the reader asks for them. */
function FoldingTableSection<Row>({ title, rows, sharesOf, action, empty, ...table }: Omit<Parameters<typeof SortableTable<Row>>[0], 'label'> & {
  title: string;
  /** The row's shares of its lists' totals. The largest decides. */
  sharesOf: (row: Row) => readonly (number | null)[];
  action?: ReactNode;
  empty: string;
}) {
  const fold = useSmallRowFold(rows, (row) => Math.max(...sharesOf(row).map((value) => value ?? 0)));
  const button = fold.canFold && <FoldButton title={title} count={rows.length} folded={fold.folded} onClick={fold.toggle} />;
  return (
    <UsageSection title={title} action={(button || action) && <div className="flex items-center gap-2">{button}{action}</div>}>
      {rows.length === 0 ? <Meta>{empty}</Meta> : <SortableTable {...table} label={title} rows={fold.shown} />}
      {fold.hidden.length > 0 && <Meta>{`${whole(fold.hidden.length)} Rows Under 1% Hidden`}</Meta>}
    </UsageSection>
  );
}

/** A figures table the reader sorts by clicking a column header. */
function SortableTable<Row>({ columns, initialSort, ...table }: Omit<Parameters<typeof FiguresTable<Row>>[0], 'columns' | 'header'> & {
  columns: readonly SortableColumn<Row>[];
  initialSort: { column: number; descending: boolean };
}) {
  const [sort, setSort] = useState(initialSort);
  const { compare } = columns[sort.column];
  const rows = [...table.rows].sort((a, b) => (sort.descending ? compare(b, a) : compare(a, b)));

  return (
    <FiguresTable
      {...table}
      columns={columns}
      rows={rows}
      header={(column, index) => (
        <button
          type="button"
          className={`hover:text-foreground ${sort.column === index ? 'text-foreground' : ''}`}
          aria-label={`Sort by ${column.label}`}
          aria-pressed={sort.column === index}
          onClick={() => setSort({
            column: index,
            descending: sort.column === index ? !sort.descending : (columns[index].descendingFirst ?? !column.left),
          })}
        >
          {column.label}{sort.column === index && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
        </button>
      )}
    />
  );
}

const PROMPT_COLUMNS: readonly SortableColumn<HostedPromptTypeUsage>[] = [
  { label: 'Type', left: true, cell: (row) => promptTypeLabel(row.promptType), compare: byText((row) => promptTypeLabel(row.promptType)) },
  { label: 'Calls', cell: (row) => whole(row.calls), compare: byFigure((row) => row.calls) },
  { label: 'Cost', cell: (row) => money(row.costMicros), compare: byFigure((row) => row.costMicros) },
  { label: 'Avg Prompt', cell: (row) => whole(row.avgPromptTokens), compare: byFigure((row) => row.avgPromptTokens) },
  { label: 'Avg Output', cell: (row) => whole(row.avgOutputTokens), compare: byFigure((row) => row.avgOutputTokens) },
  { label: 'Cached', cell: (row) => percent(row.cachedShare), compare: byFigure((row) => row.cachedShare) },
  { label: 'First Token', cell: (row) => seconds(row.firstTokenP50Ms), compare: byFigure((row) => row.firstTokenP50Ms) },
  { label: 'Tokens/Sec', cell: (row) => whole(row.tokensPerSecondP50), compare: byFigure((row) => row.tokensPerSecondP50) },
  { label: 'Longest Gap', cell: (row) => seconds(row.maxGapP90Ms), compare: byFigure((row) => row.maxGapP90Ms) },
  { label: 'Failed', cell: (row) => whole(row.failed), compare: byFigure((row) => row.failed) },
];

const exportCsv = (text: string, name: string) => downloadBlob(new Blob([text], { type: 'text/csv' }), name);

function ExportButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <Button type="button" size="sm" variant="outline" aria-label={label} onClick={onClick}>Export CSV</Button>;
}

const SECTIONS = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'accounts', label: 'Accounts', icon: Wallet },
  { value: 'performance', label: 'Performance', icon: Timer },
  { value: 'clients', label: 'Clients And Offer', icon: MonitorSmartphone },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

const DAY_METRICS = [
  { value: 'spend', label: 'Spend', icon: DollarSign },
  { value: 'turns', label: 'Turns', icon: MessagesSquare },
  { value: 'accounts', label: 'AI Users', icon: Sparkles },
  { value: 'installs', label: 'Active Installs', icon: AppWindow },
] as const;
type DayMetric = (typeof DAY_METRICS)[number]['value'];

/** Mean day over month: the share of the month's users back on a typical day. */
const stickiness = (figures: HostedActiveFigures) => (figures.averageDay !== null && figures.month > 0 ? figures.averageDay / figures.month : null);

const activeRow = (name: string, figures: HostedActiveFigures) => ({
  name,
  today: whole(figures.today),
  yesterday: whole(figures.yesterday),
  month: whole(figures.month),
  averageDay: average(figures.averageDay),
  stickiness: percent(stickiness(figures)),
});

function ActiveUsers({ installs, accounts }: { installs: HostedActiveFigures; accounts: HostedActiveFigures }) {
  return (
    <UsageSection title="Active Users">
      <FiguresTable
        label="Active Users"
        minWidth="34rem"
        rows={[
          activeRow('Active Installs', installs),
          activeRow('Formamorph AI Users', accounts),
          {
            name: 'AI Share Of Installs',
            today: percent(share(accounts.today, installs.today)),
            yesterday: percent(share(accounts.yesterday, installs.yesterday)),
            month: percent(share(accounts.month, installs.month)),
            // The two means can start on different days, so their ratio would mislead.
            averageDay: NO_VALUE,
            stickiness: NO_VALUE,
          },
        ]}
        rowKey={(row) => row.name}
        columns={[
          { label: 'Who', left: true, cell: (row) => row.name },
          { label: TODAY, cell: (row) => row.today },
          { label: 'Yesterday', cell: (row) => row.yesterday },
          { label: 'This Month', cell: (row) => row.month },
          { label: 'Average Day', cell: (row) => row.averageDay },
          { label: 'Daily / Monthly', cell: (row) => row.stickiness },
        ]}
      />
      <Hint>Months are UTC calendar months. Average Day counts full days from the month&apos;s first counted day.</Hint>
    </UsageSection>
  );
}

function OverviewSection({ report, days }: { report: HostedUsageReport; days: Range }) {
  const [metric, setMetric] = useState<DayMetric>('spend');
  const { totals } = report;
  const entitled = report.tiers.reduce((sum, tier) => sum + tier.entitled, 0);
  const costPerTurn = totals.turns > 0 ? totals.costMicros / totals.turns : null;
  const today = report.days[report.days.length - 1]?.day;
  const dayName = (day: HostedUsageDay) => (day.day === today ? `${dayLabel(day.day)} So Far` : dayLabel(day.day));
  const count = (key: 'turns' | 'accounts' | 'installs', noun: string) => ({
    valueOf: (day: HostedUsageDay) => day[key] ?? 0,
    format: whole,
    describe: (day: HostedUsageDay) => `${dayName(day)}: ${day[key] === null ? 'Not Counted' : `${whole(day[key])} ${noun}`}`,
  });
  const chart = metric === 'spend' ? {
    valueOf: (day: HostedUsageDay) => day.costMicros,
    tickOf: (day: HostedUsageDay) => day.providerMicros,
    format: (value: number) => money(value),
    describe: (day: HostedUsageDay) => `${dayName(day)}: ${money(day.costMicros)} Recorded, ${day.providerMicros === null ? 'Provider Not Read Yet' : `${money(day.providerMicros)} Provider`}`,
  } : metric === 'turns' ? count('turns', 'Turns') : metric === 'accounts' ? count('accounts', 'AI Users') : count('installs', 'Active Installs');

  return (
    <div className="grid gap-8">
      <Tiles label="Overview Figures" count={6}>
        <Tile label="Spend" value={money(totals.costMicros)} meta={`${money(totals.providerMicros)} Provider`} />
        <Tile label="Cost Per Turn" value={money(costPerTurn)} meta={totals.turns > 0 ? `${(totals.calls / totals.turns).toFixed(1)} Calls Per Turn` : NO_VALUE} />
        <Tile label="Turns" value={whole(totals.turns)} meta={`${whole(totals.calls)} Calls`} />
        <Tile label="AI Users" value={whole(totals.accounts)} meta={`${whole(entitled)} Entitled`} />
        <Tile label="Active Installs" value={average(report.installs.averageDay)} meta="Average Day" />
        <Tile label="Failed Calls" value={percent(share(totals.failed, totals.calls))} meta={`${whole(totals.failed)} Calls`} />
      </Tiles>

      <UsageSection title="Per Day">
        <div className="w-full sm:w-[30rem]">
          <CollapsingToggleGroup aria-label="Chart" value={metric} onValueChange={setMetric} options={DAY_METRICS} />
        </div>
        <div className="flex flex-wrap gap-4">
          {metric === 'spend' && (
            <>
              <Meta className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${CHART_FILL}`} />Recorded</Meta>
              <Meta className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3 bg-muted-foreground" />Provider</Meta>
            </>
          )}
          <Meta className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${CHART_FILL} ${PARTIAL_OPACITY}`} />{TODAY}</Meta>
        </div>
        <DayChart days={report.days} partialDay={today} {...chart} />
      </UsageSection>

      <ActiveUsers installs={report.activeUsers.installs} accounts={report.activeUsers.accounts} />

      <UsageSection title="Day By Day" action={<ExportButton label="Export Day By Day As CSV" onClick={() => exportCsv(daysCsv(report.days), `usage-days-${days}.csv`)} />}>
        <FiguresTable
          label="Day By Day"
          minWidth="44rem"
          rows={[...report.days].reverse()}
          rowKey={(day) => day.day}
          columns={[
            { label: 'Day', left: true, cell: (day) => (day.day === today ? `${day.day} (So Far)` : day.day) },
            { label: 'Calls', cell: (day) => whole(day.calls) },
            { label: 'Turns', cell: (day) => whole(day.turns) },
            { label: 'AI Users', cell: (day) => whole(day.accounts) },
            { label: 'Active Installs', cell: (day) => whole(day.installs) },
            { label: 'AI Share', cell: (day) => percent(share(day.accounts, day.installs)) },
            { label: 'Recorded', cell: (day) => money(day.costMicros) },
            { label: 'Provider', cell: (day) => money(day.providerMicros) },
          ]}
        />
      </UsageSection>
    </div>
  );
}

function AccountsSection({ report }: { report: HostedUsageReport }) {
  const tierName = useTierName();
  const entitled = report.tiers.reduce((sum, tier) => sum + tier.entitled, 0);
  const costMicros = report.tiers.reduce((sum, tier) => sum + tier.costMicros, 0);
  const heaviestTier = report.tiers.filter((tier) => tier.topBudgetShare !== null)
    .sort((x, y) => (y.topBudgetShare ?? 0) - (x.topBudgetShare ?? 0))[0];
  return (
    <div className="grid gap-8">
      <Tiles label="Accounts Figures" count={4}>
        <Tile label="Entitled" value={whole(entitled)} meta="Accounts" />
        <Tile label="Active" value={whole(report.week.accounts)} meta={`${percent(share(report.week.accounts, entitled))} Of Entitled`} />
        <Tile label="Spend" value={money(costMicros)} meta="This Week" />
        <Tile label="Most Budget Used" value={percent(heaviestTier?.topBudgetShare ?? null)} meta={heaviestTier ? tierName(heaviestTier.tier) : NO_VALUE} />
      </Tiles>

      <UsageSection title="Tiers">
        <FiguresTable
          label="Tiers"
          minWidth="38rem"
          rows={report.tiers}
          rowKey={(row) => row.tier}
          columns={[
            { label: 'Tier', left: true, cell: (row) => tierName(row.tier) },
            { label: 'Entitled', cell: (row) => whole(row.entitled) },
            { label: 'Active', cell: (row) => whole(row.active) },
            { label: 'Turns', cell: (row) => whole(row.turns) },
            { label: 'Cost', cell: (row) => money(row.costMicros) },
            { label: 'Cost Per Turn', cell: (row) => money(row.turns > 0 ? row.costMicros / row.turns : null) },
            { label: 'Most Budget Used', cell: (row) => percent(row.topBudgetShare) },
          ]}
        />
      </UsageSection>

      <UsageSection title="Heaviest Accounts">
        {report.heaviest.length === 0 ? <Meta>No calls this week</Meta> : (
          <FiguresTable
            label="Heaviest Accounts"
            minWidth="24rem"
            rows={report.heaviest.map((row, index) => ({ ...row, rank: index + 1 }))}
            rowKey={(row) => String(row.rank)}
            columns={[
              { label: 'Rank', left: true, cell: (row) => row.rank },
              { label: 'Tier', left: true, cell: (row) => tierName(row.tier) },
              { label: 'Turns', cell: (row) => whole(row.turns) },
              { label: 'Cost', cell: (row) => money(row.costMicros) },
              { label: 'Budget Used', cell: (row) => percent(row.budgetShare) },
            ]}
          />
        )}
      </UsageSection>
    </div>
  );
}

/** Each refusal code summed over its tiers, most first. */
const refusalRows = (report: HostedUsageReport) => {
  const byCode = new Map<string, number>();
  for (const row of report.refusals.tiers) byCode.set(row.code, (byCode.get(row.code) ?? 0) + row.count);
  return [...byCode].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ label: refusalLabel(code), amount: count, value: whole(count) }));
};

const RESERVATION_COLUMNS: readonly SortableColumn<HostedUsageReport['reservations']['promptTypes'][number]>[] = [
  { label: 'Type', left: true, cell: (row) => promptTypeLabel(row.promptType), compare: byText((row) => promptTypeLabel(row.promptType)) },
  { label: 'Calls', cell: (row) => whole(row.calls), compare: byFigure((row) => row.calls) },
  { label: 'Reserved', cell: (row) => money(row.reserveMicros), compare: byFigure((row) => row.reserveMicros) },
  { label: 'Settled', cell: (row) => money(row.costMicros), compare: byFigure((row) => row.costMicros) },
  { label: 'Settled / Reserved', cell: (row) => percent(row.ratio), compare: byFigure((row) => row.ratio) },
];

function PerformanceSection({ report, days }: { report: HostedUsageReport; days: Range }) {
  const { reservations, totals } = report;
  const narration = report.promptTypes.find((row) => row.promptType === 'narration');
  const refusals = refusalRows(report);
  return (
    <div className="grid gap-8">
      <Tiles label="Performance Figures" count={6}>
        <Tile label="Failed Calls" value={percent(share(totals.failed, totals.calls))} meta={`${whole(totals.failed)} Of ${whole(totals.calls)}`} />
        <Tile label="Refusals" value={whole(refusals.reduce((sum, row) => sum + row.amount, 0))} meta={`${whole(report.refusals.budgetExhaustedAccounts)} Accounts Out Of Budget`} />
        <Tile label="First Token" value={seconds(narration?.firstTokenP50Ms ?? null)} meta="Narration, Median" />
        <Tile label="Tokens/Sec" value={whole(narration?.tokensPerSecondP50 ?? null)} meta="Narration, Median" />
        <Tile label="Cached Tokens" value={percent(totals.cachedShare)} meta="Of Prompt Tokens" />
        <Tile label="Settled / Reserved" value={percent(reservations.overall.ratio)} meta={`${money(reservations.overall.reserveMicros)} Reserved`} />
      </Tiles>

      <div className={LIST_GRID}>
        <UsageSection title="How Calls Ended">
          <RankedBars
            empty="No calls in this range"
            rows={report.endings.map((row) => ({ label: endingLabel(row.status), amount: row.calls, value: whole(row.calls) }))}
          />
        </UsageSection>
        <UsageSection title="Failure Causes">
          <RankedBars
            empty="No failures in this range"
            rows={report.failures.map((row) => ({ label: failureLabel(row.failure), amount: row.calls, value: whole(row.calls) }))}
          />
        </UsageSection>
        <UsageSection title="Refusals">
          <RankedBars empty="No refusals in this range" rows={refusals} />
        </UsageSection>
      </div>

      <FoldingTableSection
        title="Prompt Types"
        columns={PROMPT_COLUMNS}
        rows={report.promptTypes}
        rowKey={(row) => row.promptType ?? 'none'}
        sharesOf={(row) => [share(row.calls, totals.calls), share(row.costMicros, totals.costMicros)]}
        minWidth="52rem"
        initialSort={{ column: 2, descending: true }}
        empty="No calls in this range"
        action={<ExportButton label="Export Prompt Types As CSV" onClick={() => exportCsv(promptTypesCsv(report.promptTypes), `usage-prompt-types-${days}.csv`)} />}
      />

      <UsageSection title="Slowest Calls">
        {report.slowest.length === 0 ? <Meta>No timed calls in this range</Meta> : (
          <FiguresTable
            label="Slowest Calls"
            minWidth="38rem"
            rows={report.slowest}
            rowKey={(row) => `${row.startedAt}-${row.promptType}-${row.firstTokenMs}-${row.maxGapMs}`}
            columns={[
              { label: 'Started', left: true, cell: (row) => instantLabel(row.startedAt) },
              { label: 'Type', left: true, cell: (row) => promptTypeLabel(row.promptType) },
              { label: 'First Token', cell: (row) => seconds(row.firstTokenMs) },
              { label: 'Longest Gap', cell: (row) => seconds(row.maxGapMs) },
              { label: 'Tokens/Sec', cell: (row) => whole(row.tokensPerSecond) },
              { label: 'Ended', left: true, cell: (row) => (row.failure ? failureLabel(row.failure) : endingLabel(row.status)) },
            ]}
          />
        )}
      </UsageSection>

      <FoldingTableSection
        title="Reservations"
        columns={RESERVATION_COLUMNS}
        rows={reservations.promptTypes}
        rowKey={(row) => row.promptType ?? 'none'}
        sharesOf={(row) => [share(row.reserveMicros, reservations.overall.reserveMicros), share(row.costMicros, reservations.overall.costMicros)]}
        minWidth="30rem"
        initialSort={{ column: 2, descending: true }}
        empty="No settled calls in this range"
      />
    </div>
  );
}

interface MeanRow { label: string; mean: number }

const meanValue = (mean: number, total: number) => `${average(mean)} (${percent(share(mean, total))})`;

/** Ranked means as bars, each with its share of the rows' total. Small rows fold into one last row. */
function MeanBarsSection({ title, rows }: { title: string; rows: readonly MeanRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.mean, 0);
  const fold = useSmallRowFold(rows, (row) => share(row.mean, total) ?? 0);
  const rest = fold.hidden.reduce((sum, row) => sum + row.mean, 0);
  const bar = (label: string, mean: number) => ({ label, amount: mean, value: meanValue(mean, total) });
  return (
    <UsageSection title={title} action={fold.canFold && <FoldButton compact title={title} count={rows.length} folded={fold.folded} onClick={fold.toggle} />}>
      <RankedBars
        empty={NO_INSTALLS}
        rows={fold.shown.map((row) => bar(row.label, row.mean))}
        rest={fold.hidden.length > 0 ? bar(`${whole(fold.hidden.length)} Under 1% Each`, rest) : undefined}
      />
    </UsageSection>
  );
}

/** The range's mean day per platform, most first. */
const platformRows = (builds: readonly HostedRangeBuild[]): MeanRow[] => {
  const byPlatform = new Map<string, number>();
  for (const build of builds) byPlatform.set(build.platform, (byPlatform.get(build.platform) ?? 0) + build.averageDay);
  return [...byPlatform].filter(([, mean]) => mean > 0).sort((a, b) => b[1] - a[1]).map(([platform, mean]) => ({ label: platformLabel(platform), mean }));
};

const languageRows = (languages: readonly HostedRangeLanguage[]): MeanRow[] => languages.map(({ language, averageDay }) => ({ label: languageLabel(language), mean: averageDay }));

const NO_INSTALLS = 'No active installs counted in this range';

const todayTotal = (builds: readonly HostedRangeBuild[]) => builds.reduce((sum, build) => sum + build.today, 0);

/** The newest version with a real share of today's installs, so one stray test build never takes the place of a release. */
const newestVersion = (builds: readonly HostedRangeBuild[]) => {
  const total = todayTotal(builds);
  const byVersion = new Map<string, number>();
  for (const build of builds) byVersion.set(build.version, (byVersion.get(build.version) ?? 0) + build.today);
  const [newest] = [...byVersion].map(([version, count]) => ({ version, share: share(count, total) ?? 0 }))
    .filter((row) => row.share >= SMALL_SHARE).sort((a, b) => compareSemver(b.version, a.version));
  return newest;
};

/** The device languages with each one's regions together, most first. */
const mergeRegions = (languages: readonly HostedRangeLanguage[]): HostedRangeLanguage[] => {
  const byLanguage = new Map<string, number>();
  for (const row of languages) {
    const [base] = row.language.split('-');
    byLanguage.set(base, (byLanguage.get(base) ?? 0) + row.averageDay);
  }
  return [...byLanguage].map(([language, averageDay]) => ({ language, averageDay })).sort((a, b) => b.averageDay - a.averageDay);
};

const CLIENT_COLUMNS: readonly SortableColumn<HostedUsageReport['clients'][number]>[] = [
  // A call with no header sorts under every version.
  { label: 'Version', left: true, descendingFirst: true, cell: (row) => clientLabel(row.clientVersion), compare: (a, b) => compareSemver(a.clientVersion ?? '0.0.0', b.clientVersion ?? '0.0.0') },
  { label: 'Calls', cell: (row) => whole(row.calls), compare: byFigure((row) => row.calls) },
  { label: 'Turns', cell: (row) => whole(row.turns), compare: byFigure((row) => row.turns) },
  { label: 'Cost', cell: (row) => money(row.costMicros), compare: byFigure((row) => row.costMicros) },
  { label: 'Turns Without Narration', cell: (row) => whole(row.turnsWithoutNarration), compare: byFigure((row) => row.turnsWithoutNarration) },
];

const SETUP_COLUMNS: readonly Column<SetupRow>[] = [
  { label: 'Source', left: true, cell: (row) => row.source },
  { label: 'Step', left: true, cell: (row) => row.step },
  { label: 'Count', cell: (row) => whole(row.count) },
  { label: 'Of Shown', cell: (row) => percent(row.ofShown) },
];

function ClientsSection({ report }: { report: HostedUsageReport }) {
  const { installs, totals } = report;
  const offerRows = funnelRows(report.offer);
  const setupStepRows = setupRows(report.setupSteps ?? []);
  const stageTotal = (stage: (typeof FUNNEL_STAGES)[number]) => offerRows.reduce((sum, row) => sum + (row.cells[FUNNEL_STAGES.indexOf(stage)].count ?? 0), 0);
  const newest = newestVersion(installs.builds);
  const deviceLanguages = mergeRegions(installs.languages.device);
  const otherLanguage = deviceLanguages.find(({ language }) => language !== 'en' && language !== 'unknown');
  const installsToday = todayTotal(installs.builds);
  const buildColumns: readonly SortableColumn<HostedRangeBuild>[] = [
    { label: 'Platform', left: true, cell: (row) => platformLabel(row.platform), compare: byText((row) => platformLabel(row.platform)) },
    { label: 'Version', left: true, descendingFirst: true, cell: (row) => row.version, compare: (a, b) => compareSemver(a.version, b.version) },
    { label: TODAY, cell: (row) => whole(row.today), compare: byFigure((row) => row.today) },
    { label: 'Average Day', cell: (row) => average(row.averageDay), compare: byFigure((row) => row.averageDay) },
    { label: 'Share', cell: (row) => percent(share(row.averageDay, installs.averageDay)), compare: byFigure((row) => row.averageDay) },
  ];
  return (
    <div className="grid gap-8">
      <Tiles label="Clients And Offer Figures" count={4}>
        <Tile label="Active Installs" value={average(installs.averageDay)} meta="Average Day" />
        <Tile label="On Newest Version" value={percent(newest?.share ?? null)} meta={newest ? `${newest.version}, ${TODAY}` : NO_VALUE} />
        <Tile label="Top Language After English" value={otherLanguage ? languageLabel(otherLanguage.language) : NO_VALUE} meta={otherLanguage ? `${percent(share(otherLanguage.averageDay, installs.averageDay))} Of Devices` : NO_VALUE} />
        <Tile label="Patreon Clicks" value={whole(stageTotal('patreon_click'))} meta={`${whole(stageTotal('checklist_finished'))} Checklists Finished`} />
      </Tiles>

      <div className="grid gap-3">
        <Hint>Active installs on an average full day, with today left out</Hint>
        <div className={LIST_GRID}>
          <MeanBarsSection title="Platforms" rows={platformRows(installs.builds)} />
          <MeanBarsSection title="Device Language" rows={languageRows(deviceLanguages)} />
          <MeanBarsSection title="AI Language" rows={languageRows(installs.languages.ai)} />
        </div>
      </div>

      <FoldingTableSection
        title="Active Installs By Build"
        columns={buildColumns}
        rows={installs.builds}
        rowKey={(row) => `${row.platform} ${row.version}`}
        // Today counts too, so a build released today shows before it has a full day.
        sharesOf={(row) => [share(row.averageDay, installs.averageDay), share(row.today, installsToday)]}
        minWidth="30rem"
        initialSort={{ column: 1, descending: true }}
        empty={NO_INSTALLS}
      />

      <UsageSection title="Offer Steps">
        {report.offer.every((row) => row.count === 0) ? <Meta>No offer steps in this range</Meta> : (
          <FiguresTable
            label="Offer Steps"
            minWidth="34rem"
            rows={offerRows}
            rowKey={(row) => row.key}
            columns={[
              { label: 'Source', left: true, cell: (row) => row.label },
              ...FUNNEL_STAGES.map((stage, index) => ({ label: FUNNEL_COLUMN_LABELS[stage], cell: (row: FunnelRow) => funnelCellLabel(row.cells[index]) })),
            ]}
          />
        )}
      </UsageSection>

      <UsageSection title="Setup Steps">
        {setupStepRows.every((row) => row.count === 0) ? <Meta>No setup steps in this range</Meta> : (
          <FiguresTable label="Setup Steps" minWidth="28rem" rows={setupStepRows} rowKey={(row) => row.key} columns={SETUP_COLUMNS} />
        )}
      </UsageSection>

      <FoldingTableSection
        title="Client Versions"
        columns={CLIENT_COLUMNS}
        rows={report.clients}
        rowKey={(row) => row.clientVersion ?? 'none'}
        sharesOf={(row) => [share(row.calls, totals.calls)]}
        minWidth="32rem"
        initialSort={{ column: 0, descending: true }}
        empty="No versioned calls in this range"
      />
    </div>
  );
}

function ReportView({ report, days, section }: { report: HostedUsageReport; days: Range; section: Section }) {
  if (section === 'accounts') return <AccountsSection report={report} />;
  if (section === 'performance') return <PerformanceSection report={report} days={days} />;
  if (section === 'clients') return <ClientsSection report={report} />;
  return <OverviewSection report={report} days={days} />;
}

/** Reads the report for a range and draws it. The range's last answer stays on screen until the next one lands. */
export function UsagePanel({ active, api }: { active: boolean; api: UsageApi }) {
  const [range, setRange] = useState<Range>('14');
  const [section, setSection] = useState<Section>('overview');
  const [report, setReport] = useState<{ range: Range; data: HostedUsageReport } | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const mounted = useMountedRef();

  useEffect(() => {
    if (!active) return;
    let current = true;
    setUnreadable(false);
    api.fetchUsageReport(Number(range))
      .then((data) => { if (current && mounted.current) setReport({ range, data }); })
      .catch((error: unknown) => {
        if (!current || !mounted.current) return;
        setUnreadable(true);
        toastError(error, 'Failed to read the usage report');
      });
    return () => { current = false; };
  }, [active, api, range, mounted]);

  const week = report?.data.week;
  /** The figures on screen are for another range than the one picked. */
  const stale = report !== null && report.range !== range;

  return (
    <div className="py-4 min-w-0 grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-title font-semibold">Formamorph AI Usage</h2>
          <Hint aria-live="polite">
            {!stale ? 'All days and times are UTC' : unreadable ? `Still showing ${report.range} days` : `Loading ${range} days…`}
          </Hint>
        </div>
        {section === 'accounts' ? (
          <Meta as="p" className="tabular-nums">
            {week ? `Budget Week ${dayLabel(week.since.slice(0, 10))} To ${dayLabel(week.resetAt.slice(0, 10))}` : NO_VALUE}
          </Meta>
        ) : (
          <div className="w-full sm:w-72">
            <CollapsingToggleGroup aria-label="Range" className="sm:justify-end" value={range} onValueChange={setRange} options={RANGES} />
          </div>
        )}
      </div>
      <Tabs value={section} onValueChange={(value) => setSection(value as Section)}>
        <CollapsingTabsList aria-label="Usage Sections" tabs={SECTIONS} value={section} />
      </Tabs>
      {report ? (
        <div aria-busy={stale && !unreadable} className={stale ? 'opacity-50' : ''}>
          <ReportView report={report.data} days={report.range} section={section} />
        </div>
      ) : unreadable ? <Meta>The usage report could not be read</Meta> : <Skeleton className="h-32 w-full" />}
    </div>
  );
}

/** Admin Panel, Usage tab. */
export function UsageTab({ active }: { active: boolean }) {
  // DEV: `fixture=usage` swaps the report route for canned figures.
  const devRoute = useDevRoute();
  const devFixture = import.meta.env.DEV && devRoute?.modal === 'adminPanel' && devRoute.tab === 'usage' && devRoute.fixture === 'usage';
  const [devApi, setDevApi] = useState<UsageApi | null>(null);

  useEffect(() => {
    if (!import.meta.env.DEV || !devFixture || devApi) return;
    let current = true;
    void import('@/lib/devUsageSample').then((loaded) => { if (current) setDevApi(loaded.createDevUsageApi()); });
    return () => { current = false; };
  }, [devFixture, devApi]);

  const api = import.meta.env.DEV && devFixture ? devApi : HostedAiAdminService;

  return api ? <UsagePanel active={active} api={api} /> : null;
}
