/**
 * The Triggers instrument — the Activation Tester. Prose in one box, and everything the harness makes of
 * it below: who it detects as present, every dictionary entry's verdict with the evidence or the near-miss
 * reason behind it, the block that would actually be injected, and the matching warnings the rule engine
 * raises about the rows on screen.
 *
 * Presentational: the report and the warnings arrive as props, so the panel renders the same inside the
 * desktop split and the mobile sheet. The only state it owns is which row the author is looking at and
 * which of the two foldaway sections is open.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import { formatList, formatNumber } from '@/i18n/formatLocale';
import { AlertTriangle, ChevronDown, ChevronRight, ClipboardPaste } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { InstrumentHeading } from './InstrumentHeading';
import { cn } from '@/lib/utils';
import { isRuleFixable, type Finding } from '@/lib/testBench/rules';
import { describeSemantic } from '@/lib/testBench/semantic';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import {
  describeHitOrigin, describeNearMiss, messageCount, otherHistoryHits, HISTORY_SEPARATOR, REASON_LABEL,
  type RenderedBlock, type SemanticSummary, type TriggerEntry, type TriggerMark, type TriggerReport,
} from '@/lib/testBench/triggers';
import type { SemanticStatus } from '@/lib/testBench/useTriggerSemantics';
import type { EntityMatch } from '@/lib/entityMatch';

/** Which row the author is on — the same key a highlight in the text carries. */
type RowKey = string;
const rowKey = (kind: 'entity' | 'entry', id: string): RowKey => `${kind}:${id}`;
const markKey = (mark: TriggerMark): RowKey => rowKey(mark.kind, mark.id);

/** How an entity earned its detection, as its badge reads. */
function viaLabel(t: TFunction<'editor'>, via: EntityMatch['via']): string {
  switch (via) {
    case 'name': return t(($) => $.editor.triggersInstrument.via.name);
    case 'partial': return t(($) => $.editor.triggersInstrument.via.partial);
    case 'alias': return t(($) => $.editor.triggersInstrument.via.alias);
    case 'stranger': return t(($) => $.editor.triggersInstrument.via.stranger);
  }
}

/** Which of the prompt's two lorebook blocks a rendered block is, as the prompt itself names them. */
function blockLabel(t: TFunction<'editor'>, position: RenderedBlock['position']): string {
  switch (position) {
    case 'before': return t(($) => $.editor.triggersInstrument.block.before);
    case 'after': return t(($) => $.editor.triggersInstrument.block.after);
  }
}

const Badge = ({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'active' }) => (
  <span
    className={cn(
      'shrink-0 rounded px-1 text-meta',
      tone === 'active' ? 'bg-warning/20 text-warning' : 'bg-muted text-muted-foreground',
    )}
  >
    {children}
  </span>
);

/** The ⓘ behind Entities Present. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its panel; a reload costs nothing here
export const entitiesPresentInfo = (): string => i18n.t(($) => $.editor.triggersInstrument.entitiesPresentInfo);

/** A foldaway section: its heading always states what is inside, so the fold costs no information.
 *  Deliberately not `CollapsibleSection` — that one is sized for editor forms (a `text-label` title and a
 *  `sm` Button around its chevron), and two of them would cost this panel more height than its content. */
const Foldaway = ({ label, note, open, onToggle, children }: {
  label: string;
  note?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) => (
  <div>
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-start gap-1 text-left text-meta text-muted-foreground hover:text-foreground"
    >
      {open
        ? <ChevronDown className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
        : <ChevronRight className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />}
      <span className="shrink-0 font-medium text-foreground">{label}</span>
      {note && <span className="min-w-0">{note}</span>}
    </button>
    {open && <div className="mt-1">{children}</div>}
  </div>
);

/**
 * The matching warnings about one row, raised by the rule engine Issues runs — so the sentence here is the
 * Issues sentence, and Fix is the Issues fix, which repairs every instance of that rule in the world.
 */
const RowWarnings = ({ findings, onFix }: { findings: Finding[]; onFix: (ruleId: string) => void }) => {
  const { t } = useTranslation('editor');
  return (
    <>
      {findings.map((finding, i) => (
        <div key={`${finding.ruleId}:${i}`} className="mt-1 flex items-start gap-1 text-meta leading-snug text-warning">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          <span className="min-w-0 flex-grow">{finding.message}</span>
          {isRuleFixable(finding.ruleId) && (
            <Tip tip={t(($) => $.editor.triggersInstrument.fixTip)} labelsChild={false}>
              <button
                type="button"
                onClick={() => onFix(finding.ruleId)}
                className="shrink-0 rounded border border-warning/40 px-1 hover:bg-accent hover:text-foreground"
              >
                {t(($) => $.editor.triggersInstrument.fix)}
              </button>
            </Tip>
          )}
        </div>
      ))}
    </>
  );
};

/**
 * The pasted text with every claimed run marked. A run belonging to more than one row cycles through them
 * on repeated clicks, so an entity and an entry sharing words are both reachable from the same words.
 */
const HighlightedText = ({ segments, selected, onSelect }: {
  segments: TriggerReport['segments'];
  selected: RowKey | null;
  onSelect: (key: RowKey) => void;
}) => (
  <div className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2 text-meta leading-relaxed">
    {segments.map((segment, i) => {
      if (segment.marks.length === 0) return <span key={i}>{segment.text}</span>;
      const at = segment.marks.findIndex((m) => markKey(m) === selected);
      const next = segment.marks[(at + 1) % segment.marks.length];
      const isSelected = at >= 0;
      const entity = segment.marks.some((m) => m.kind === 'entity');
      return (
        // The tip names what matched here; the button keeps announcing the words it marks.
        <Tip key={i} tip={segment.marks.map((m) => m.label).join(' · ')} labelsChild={false}>
          <button
            type="button"
            onClick={() => onSelect(markKey(next))}
            className={cn(
              'rounded-sm underline decoration-dotted underline-offset-2 hover:bg-accent',
              entity ? 'bg-primary/15 text-foreground' : 'bg-warning/15 text-foreground',
              isSelected && 'ring-1 ring-ring',
            )}
          >
            {segment.text}
          </button>
        </Tip>
      );
    })}
  </div>
);

/** The lore this run would inject, verbatim — the block the model receives, with what it costs. */
const RenderedContext = ({ blocks, tokens }: { blocks: RenderedBlock[]; tokens: number }) => {
  const { t } = useTranslation('editor');
  if (blocks.length === 0) {
    // The prompt's lore section still exists, empty.
    return <Meta as="p">{t(($) => $.editor.triggersInstrument.noLore)}</Meta>;
  }
  return (
    <div className="space-y-1">
      {blocks.map((block) => (
        <div key={block.position}>
          <Meta as="p">
            {t(($) => $.editor.triggersInstrument.blockLine, {
              block: blockLabel(t, block.position), count: block.entryCount, tokens: block.tokens,
            })}
          </Meta>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2 text-meta leading-relaxed">
            {block.text}
          </pre>
        </div>
      ))}
      {blocks.length > 1 && (
        <Meta as="p">{t(($) => $.editor.triggersInstrument.bothBlocks, { tokens })}</Meta>
      )}
    </div>
  );
};

/**
 * The semantic pass's own switch. Explicit and off by default: an author whose world matches by keyword
 * would otherwise read a semantic activation as proof their keywords work.
 *
 * Disabled without an index, and saying why — the Bench never builds one, since embedding a world's
 * dictionary in the background is exactly the quiet cost the toggle exists to make visible.
 */
const SemanticToggle = ({ status, on, onChange, summary }: {
  status: SemanticStatus;
  on: boolean;
  onChange: (on: boolean) => void;
  summary?: SemanticSummary;
}) => {
  const { t } = useTranslation('editor');
  const note = status === 'ready' && summary
    ? t(($) => $.editor.triggersInstrument.semanticCoverage, {
      indexed: summary.indexed,
      eligible: summary.eligible,
      threshold: formatNumber(summary.threshold, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    })
    : semanticNote(t, status);
  return (
    <div className="flex items-start gap-1.5">
      <Checkbox
        id="bench-semantic"
        checked={on}
        disabled={status === 'checking' || status === 'unavailable'}
        onCheckedChange={(checked) => onChange(checked === true)}
        className="mt-0.5 h-3.5 w-3.5"
      />
      <label htmlFor="bench-semantic" className="shrink-0 text-meta font-medium">{t(($) => $.editor.triggersInstrument.semantic)}</label>
      <span
        className={cn(
          'min-w-0 text-meta',
          status === 'error' ? 'text-warning' : 'text-muted-foreground',
        )}
      >
        {note}
      </span>
    </div>
  );
};

/** Why there are no scores, in the state the toggle is in. `ready` states its coverage instead. */
function semanticNote(t: TFunction<'editor'>, status: SemanticStatus): string {
  switch (status) {
    case 'checking': return t(($) => $.editor.triggersInstrument.semanticNote.checking);
    case 'unavailable': return t(($) => $.editor.triggersInstrument.semanticNote.unavailable);
    case 'off': return t(($) => $.editor.triggersInstrument.semanticNote.off);
    case 'waiting': return t(($) => $.editor.triggersInstrument.semanticNote.waiting);
    case 'loading': return t(($) => $.editor.triggersInstrument.semanticNote.loading);
    case 'ready': return '';
    case 'error': return t(($) => $.editor.triggersInstrument.semanticNote.error);
  }
}

/** One detected entity: which written form put it on the page, and the text that did it. */
const EntityRow = ({ match, selected, warnings, onFix, register }: {
  match: EntityMatch;
  selected: boolean;
  warnings: Finding[];
  onFix: (ruleId: string) => void;
  register: (key: RowKey, el: HTMLDivElement | null) => void;
}) => {
  const { t } = useTranslation('editor');
  return (
    <div
      ref={(el) => register(rowKey('entity', match.entityId), el)}
      className={cn('rounded-md border p-1.5', selected && 'ring-1 ring-ring')}
    >
      <div className="flex items-center gap-1.5">
        <p className="min-w-0 flex-grow truncate text-label">{match.name}</p>
        <Badge>{viaLabel(t, match.via)}</Badge>
      </div>
      <Meta as="p" className="mt-0.5 truncate">
        {match.spans.length > 1
          ? t(($) => $.editor.triggersInstrument.matchedTimes, {
            matched: match.matched, text: match.spans[0].text, count: match.spans.length,
          })
          : t(($) => $.editor.triggersInstrument.matched, { matched: match.matched, text: match.spans[0].text })}
      </Meta>
      <RowWarnings findings={warnings} onFix={onFix} />
    </div>
  );
};

/** One dictionary entry's verdict: the evidence when it fired, the reason it didn't when it didn't. */
const EntryRow = ({ entry, selected, historyCount, semantic, warnings, onFix, register }: {
  entry: TriggerEntry;
  selected: boolean;
  /** How many history messages were traced — what a hit's distance is measured back from. */
  historyCount: number;
  /** The semantic run behind the row, absent when there wasn't one. */
  semantic?: SemanticSummary;
  warnings: Finding[];
  onFix: (ruleId: string) => void;
  register: (key: RowKey, el: HTMLDivElement | null) => void;
}) => {
  const { t } = useTranslation('editor');
  const hit = entry.hits[0];
  // A line each for the further messages a hit came out of: a history hit is the one an author cannot place
  // without being told how far back it was and what window the entry reads.
  const fromHistory = otherHistoryHits(entry);
  return (
    <div
      ref={(el) => register(rowKey('entry', entry.entryId), el)}
      className={cn(
        'rounded-md border p-1.5',
        entry.fired ? 'border-solid' : 'border-dashed',
        !entry.fired && 'opacity-80',
        selected && 'ring-1 ring-ring',
      )}
    >
      <div className="flex items-center gap-1.5">
        <p className={cn('min-w-0 flex-grow truncate text-label', !entry.fired && 'text-muted-foreground')}>
          {entry.name}
        </p>
        {entry.fired && <Badge tone="active">{REASON_LABEL[entry.reason]}</Badge>}
      </div>
      {entry.fired ? (
        <Meta as="p" className="mt-0.5 truncate">
          {entry.reason === 'semantic'
            ? t(($) => $.editor.triggersInstrument.semanticOnly)
            : hit
              ? t(($) => $.editor.triggersInstrument.hitLine, {
                keyword: hit.keyword, text: hit.matchedText, origin: describeHitOrigin(entry, hit, historyCount),
              })
              : t(($) => $.editor.triggersInstrument.everyTurn)}
        </Meta>
      ) : (
        <Meta as="p" className="mt-0.5 leading-snug">{describeNearMiss(entry)}</Meta>
      )}
      {/* On a semantic activation the keyword verdict is still the useful half: the author is looking at a
          row their matching rules missed. `no-match` says only "the words aren't there", which the line above
          already said. */}
      {entry.reason === 'semantic' && entry.nearMiss && entry.nearMiss !== 'no-match' && (
        <Meta as="p" className="mt-0.5 leading-snug">{describeNearMiss(entry)}</Meta>
      )}
      {entry.semantic && semantic && (
        <Meta as="p" className="mt-0.5 leading-snug">
          {describeSemantic(entry.semantic, semantic.threshold, semantic.cap)}
        </Meta>
      )}
      {fromHistory.map((h) => (
        <Meta as="p" key={h.region} className="mt-0.5 truncate">
          {t(($) => $.editor.triggersInstrument.alsoHit, {
            text: h.matchedText, origin: describeHitOrigin(entry, h, historyCount),
          })}
        </Meta>
      ))}
      {entry.badPatterns.length > 0 && entry.nearMiss !== 'invalid-regex' && (
        <p className="mt-0.5 flex items-start gap-1 text-meta leading-snug text-warning">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          {t(($) => $.editor.triggersInstrument.invalidRegex, {
            patterns: formatList(
              entry.badPatterns.map((text) => t(($) => $.editor.triggersInstrument.quoted, { text })), 'unit',
            ),
          })}
        </p>
      )}
      <RowWarnings findings={warnings} onFix={onFix} />
    </div>
  );
};

export interface TriggersInstrumentProps {
  text: string;
  onTextChange: (text: string) => void;
  /** The messages behind the scene, blank-line separated, oldest first — what scan depth is measured over. */
  history: string;
  onHistoryChange: (text: string) => void;
  report: TriggerReport;
  /** The matching-related findings of the same rule pass the Issues tab lists. */
  warnings: Finding[];
  /** Apply one rule's repair — the editor's write-through, identical to the Issues row's Fix. */
  onFixRule: (ruleId: string) => void;
  /** Fill both boxes from the world's most recent save. Absent when the world has never been played. */
  onPasteLastTurn?: () => void;
  /** The semantic pass's state — what enables the toggle and what it says when it's disabled. */
  semanticStatus: SemanticStatus;
  semanticOn: boolean;
  onSemanticChange: (on: boolean) => void;
}

export function TriggersInstrument({
  text, onTextChange, history, onHistoryChange, report, warnings, onFixRule, onPasteLastTurn,
  semanticStatus, semanticOn, onSemanticChange,
}: TriggersInstrumentProps) {
  const { t } = useTranslation('editor');
  const [selected, setSelected] = useState<RowKey | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [renderedOpen, setRenderedOpen] = useState(false);
  const rows = useRef(new Map<RowKey, HTMLDivElement>());
  const register = useCallback((key: RowKey, el: HTMLDivElement | null) => {
    if (el) rows.current.set(key, el);
    else rows.current.delete(key);
  }, []);
  // Picking a highlight is a way into the list: the row it belongs to is brought into view, never animated —
  // the panel is short and the author is mid-read.
  useEffect(() => {
    if (selected) rows.current.get(selected)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const empty = text.trim().length === 0;
  // One bucket per item a warning names, so a row carries the findings about it and a rule naming two
  // entities appears on both.
  const warningsFor = new Map<string, Finding[]>();
  for (const finding of warnings) {
    for (const item of finding.items) {
      const bucket = warningsFor.get(item.id);
      if (bucket) bucket.push(finding);
      else warningsFor.set(item.id, [finding]);
    }
  }
  const about = (id: string) => warningsFor.get(id) ?? [];
  // The books in the order their entries arrive, each represented by its first entry — the report carries a
  // book's name and state on every row it owns, so there is nothing else to look them up in.
  const books = [...new Map(report.entries.map((e) => [e.bookId, e])).values()];
  // The warnings no row below can carry — and the ones that matter most: an articled alias is exactly why
  // its entity went undetected, so attaching it only to a row the entity failed to earn would hide it.
  const listed = new Set([
    ...(empty ? [] : report.entities.map((e) => e.entityId)),
    ...report.entries.filter((e) => !empty || e.fired).map((e) => e.entryId),
  ]);
  const unlisted = warnings.filter((finding) => finding.items.every((item) => !listed.has(item.id)));

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {onPasteLastTurn && (
        <Button
          variant="outline"
          size="sm"
          className="h-6 shrink-0 self-start px-2 text-meta"
          onClick={onPasteLastTurn}
        >
          <ClipboardPaste className="mr-1 h-3 w-3" aria-hidden />
          {t(($) => $.editor.triggersInstrument.pasteLastTurn)}
        </Button>
      )}
      {/* The wrapper takes the Landing Pulse: a text area draws no ring of its own. */}
      <div className="shrink-0" {...targetAttribute('worldEditorBench.triggers', 'scene-text')}>
        <Textarea
          size="sm"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={t(($) => $.editor.triggersInstrument.scenePlaceholder)}
          aria-label={t(($) => $.editor.triggersInstrument.sceneLabel)}
          className="min-h-[64px] resize-none"
          rows={3}
        />
      </div>
      <div className="shrink-0 space-y-1.5">
        <Foldaway
          label={t(($) => $.editor.triggersInstrument.history)}
          note={report.historyCount === 0
            ? t(($) => $.editor.triggersInstrument.historyEmpty)
            : t(($) => $.editor.triggersInstrument.historyMessages, { messages: messageCount(report.historyCount) })}
          open={historyOpen}
          onToggle={() => setHistoryOpen((v) => !v)}
        >
          <Textarea
            size="sm"
            value={history}
            onChange={(e) => onHistoryChange(e.target.value)}
            placeholder={t(($) => $.editor.triggersInstrument.historyPlaceholder, { separator: HISTORY_SEPARATOR })}
            aria-label={t(($) => $.editor.triggersInstrument.historyLabel)}
            className="min-h-[64px] resize-none"
            rows={3}
          />
        </Foldaway>
        <SemanticToggle
          status={semanticStatus}
          on={semanticOn}
          onChange={onSemanticChange}
          summary={report.semantic}
        />
      </div>
      <ScrollArea className="min-h-0 flex-grow">
        <div className="space-y-2 pr-2">
          {!empty && report.segments.length > 0 && (
            <HighlightedText segments={report.segments} selected={selected} onSelect={setSelected} />
          )}

          <Foldaway
            label={t(($) => $.editor.triggersInstrument.renderedContext)}
            note={t(($) => $.editor.triggersInstrument.renderedNote, { tokens: report.renderedTokens })}
            open={renderedOpen}
            onToggle={() => setRenderedOpen((v) => !v)}
          >
            <RenderedContext blocks={report.rendered} tokens={report.renderedTokens} />
          </Foldaway>

          {unlisted.length > 0 && (
            <div className="rounded-md border border-dashed p-1.5">
              <p className="text-meta font-medium">{t(($) => $.editor.triggersInstrument.unlisted)}</p>
              <RowWarnings findings={unlisted} onFix={onFixRule} />
            </div>
          )}

          <InstrumentHeading
            label={t(($) => $.editor.triggersInstrument.entitiesPresent)}
            info={t(($) => $.editor.triggersInstrument.entitiesPresentInfo)}
            note={empty ? undefined : t(($) => $.editor.triggersInstrument.detected, { count: report.entities.length })}
          />
          {empty ? (
            <Meta as="p">{t(($) => $.editor.triggersInstrument.pasteForEntities)}</Meta>
          ) : report.entities.length === 0 ? (
            <Meta as="p">{t(($) => $.editor.triggersInstrument.noEntity)}</Meta>
          ) : (
            <div className="space-y-1">
              {report.entities.map((match) => (
                <EntityRow
                  key={match.entityId}
                  match={match}
                  selected={selected === rowKey('entity', match.entityId)}
                  warnings={about(match.entityId)}
                  onFix={onFixRule}
                  register={register}
                />
              ))}
            </div>
          )}

          <InstrumentHeading
            label={t(($) => $.editor.triggersInstrument.dictionary)}
            note={report.checked === 0
              ? undefined
              : t(($) => $.editor.triggersInstrument.activated, { fired: report.fired, checked: report.checked })}
          />
          {report.checked === 0 ? (
            <Meta as="p">{t(($) => $.editor.triggersInstrument.noEntries)}</Meta>
          ) : (
            <>
              {empty && (
                <Meta as="p">
                  {report.constant > 0
                    ? t(($) => $.editor.triggersInstrument.alwaysInject, { count: report.constant })
                    : t(($) => $.editor.triggersInstrument.noAlwaysInject)}
                </Meta>
              )}
              {!empty && report.fired === 0 && (
                <Meta as="p">
                  {report.checked === 1
                    ? t(($) => $.editor.triggersInstrument.noneActivatedOne)
                    : t(($) => $.editor.triggersInstrument.noneActivated, { count: report.checked })}
                </Meta>
              )}
              <div className="space-y-2">
                {books.map((first) => {
                  const inBook = report.entries.filter(
                    (e) => e.bookId === first.bookId && (!empty || e.fired),
                  );
                  if (inBook.length === 0) return null;
                  return (
                    <div key={first.bookId} className="space-y-1">
                      <Meta as="p" className="truncate">
                        {first.bookEnabled
                          ? first.bookName
                          : t(($) => $.editor.triggersInstrument.bookOff, { book: first.bookName })}
                      </Meta>
                      {inBook.map((entry) => (
                        <EntryRow
                          key={entry.entryId}
                          entry={entry}
                          selected={selected === rowKey('entry', entry.entryId)}
                          historyCount={report.historyCount}
                          semantic={report.semantic}
                          warnings={about(entry.entryId)}
                          onFix={onFixRule}
                          register={register}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
// scroll-guard: allow migration-candidate: the preview blocks have a max height only; a definite height is not confirmed
