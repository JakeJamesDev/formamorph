// The AI context dialog's body: a request capture renders only this, and only while the dialog is open.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, ChevronsDownUp, ChevronsUpDown, ScrollText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogTitle, dialogTitleRow } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Pager } from '@/components/ui/pagination';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ClearSearchButton } from '@/components/ui/search-field';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { AiContextRequestCard, type AiContextCardSection, type AiContextTextSlot } from '@/components/aiContext/AiContextRequestCard';
import { AiContextExportButton } from '@/components/aiContext/AiContextExportButton';
import { useGameData } from '@/contexts/GameDataContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useGameView, useGameViewSetter } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import type { AiContextViewState } from '@/lib/gameViewState';
import { applyUpdate, type SliceUpdate } from '@/lib/sliceStore';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { useAllEntities } from '@/lib/useAllEntities';
import { cn } from '@/lib/utils';
import { playBlock } from '@/lib/supporterCopy';
import type { AiRequestRecord } from '@/lib/aiContext/requestRecord';
import { markFindHits, markFraction, parseFindTerms, planFindHits, type FindMarked } from '@/lib/findMarks';
import { anatomyRegions, toAnatomyBlocks } from '@/lib/requestAnatomy';
import { extractKeywords } from '@/lib/turnBanding';
import { findEntityNames } from '@/lib/entityMatch';
import { parsedTurnById, turnMemory } from '@/lib/turnDigest';
import { tokenVariant } from '@/lib/promptVariables';
import { parseKeywords, locateMatches, type EntryActivation, type MatchHit, type MatchRule } from '@/lib/dictionaryUtils';
import { highlightSegments, HIGHLIGHT_PALETTE, type HighlightRule, type HighlightSegment } from '@/lib/highlightUtils';
import type { DictionaryDebug } from '@/lib/turnPipeline/narrationPrompt';
import { formatList, formatNumber } from '@/i18n/formatLocale';

/** Pages through the captured AI requests, a turn per page, with search and highlights. */
export function AiContextDialogBody() {
  const { t } = useTranslation(['play']);
  const { worldOverview, supporterCopy } = useGameData();
  const { showSilentRequests } = useSettings();
  const { dictionary } = useResolvedWorld();
  const allEntities = useAllEntities();
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const carriedSupporterCopy = usePlaythroughSlice('carriedSupporterCopy');
  // One entry per game turn, each holding the AI requests captured that turn (newest last).
  const debugTurns = useGameView('debugTurns');
  const controls = useGameView('aiContextView');
  const writeControls = useGameViewSetter('aiContextView');
  const setControl = useCallback(<K extends keyof AiContextViewState>(key: K, next: SliceUpdate<AiContextViewState[K]>) => {
    writeControls((prev) => ({ ...prev, [key]: applyUpdate(next, prev[key]) }));
  }, [writeControls]);
  const debugPage = controls.page;
  const setDebugPage = (page: number) => setControl('page', page);
  const debugSearch = controls.search;
  const setDebugSearch = (search: string) => setControl('search', search);
  // TODO(rehydration): the Hydrations mode is dormant while rehydration is off in turnBanding.ts; restore or remove together.
  const debugHighlightMode = controls.highlightMode;
  const setDebugHighlightMode = (mode: AiContextViewState['highlightMode']) => setControl('highlightMode', mode);
  const disabledHighlights = controls.disabledHighlights;
  const setDisabledHighlights = (next: SliceUpdate<AiContextViewState['disabledHighlights']>) => setControl('disabledHighlights', next);
  const disabledHydrations = controls.disabledHydrations;
  const setDisabledHydrations = (next: SliceUpdate<AiContextViewState['disabledHydrations']>) => setControl('disabledHydrations', next);
  const collapsedDebug = controls.collapsed;
  const setCollapsedDebug = (next: SliceUpdate<AiContextViewState['collapsed']>) => setControl('collapsed', next);
  const debugCurrentContextOnly = controls.currentContextOnly;
  const setDebugCurrentContextOnly = (only: boolean) => setControl('currentContextOnly', only);
  const debugFindTerms = useMemo(() => parseFindTerms(debugSearch), [debugSearch]);
  // Which hit the find bar is on, counted in the current turn's document order. The ref shadows it so a
  // second step taken before React re-renders still moves on from the first, rather than repeating it.
  const [debugHitIndex, setDebugHitIndex] = useState(0);
  const debugHitRef = useRef(0);
  // Requests a search folded shut for having no hits, that the reader opened anyway. Separate from
  // `collapsedDebug` so the fold never touches the arrangement they made for themselves.
  const [debugUnfolded, setDebugUnfolded] = useState<Record<string, boolean>>({});
  // The overview ruler: one tick per hit currently on screen, as a fraction of the scrollable height.
  const [debugTicks, setDebugTicks] = useState<{ index: number; fraction: number }[]>([]);
  const debugViewportRef = useRef<HTMLDivElement>(null);
  const debugSearchInputRef = useRef<HTMLInputElement>(null);
  // When on (default), the viewer hides turns that aren't part of the live context — regenerated,
  // rolled-back (pruned), and aborted ones — leaving only the pages the AI currently sees.
  const visibleDebugTurns = useMemo(
    () => debugCurrentContextOnly
      ? debugTurns.filter((turn) => !turn.regenerated && !turn.pruned && !turn.aborted)
      : debugTurns,
    [debugTurns, debugCurrentContextOnly],
  );
  // Jump to the newest visible turn whenever the set changes (a turn is captured, or the filter toggles).
  // The reader's page outlives the dialog, so a reopen with the same set keeps its page.
  const newestVisible = visibleDebugTurns.at(-1)?.turnId;
  const visibleCount = visibleDebugTurns.length;
  useEffect(() => {
    const pagedTo = `${visibleCount}:${newestVisible ?? ''}`;
    if (visibleCount > 0) writeControls((prev) => (prev.pagedTo === pagedTo ? prev : { ...prev, page: visibleCount, pagedTo }));
  }, [visibleCount, newestVisible, writeControls]);
  // A new query, or a new turn, starts at the first hit again and drops the folds opened by hand.
  useEffect(() => {
    debugHitRef.current = 0;
    setDebugHitIndex(0);
    setDebugUnfolded({});
  }, [debugSearch, debugPage]);
  /**
   * Redraw the overview ruler from what is on screen: one tick per mounted hit, at its share of the
   * scrollable height. Hits inside a collapsed section aren't mounted, so they simply get no tick — the
   * counter still counts them, since it reads the turn's text rather than the viewport.
   */
  const syncDebugTicks = useCallback(() => {
    const viewport = debugViewportRef.current;
    const marks = viewport ? [...viewport.querySelectorAll<HTMLElement>("[data-find-hit]")] : [];
    const top = viewport?.getBoundingClientRect().top ?? 0;
    const next = viewport
      ? marks.map((el) => ({
          index: Number(el.dataset.findHit),
          fraction: markFraction(
            el.getBoundingClientRect().top - top + viewport.scrollTop,
            viewport.scrollHeight,
          ),
        }))
      : [];
    setDebugTicks((prev) =>
      prev.length === next.length && prev.every((tick, i) => tick.index === next[i].index && tick.fraction === next[i].fraction)
        ? prev
        : next,
    );
  }, []);
  // Scroll the hit being read to the middle of the view. Instant, never smooth: a jump between mentions
  // is navigation, and animating it is motion the reader never asked for.
  useLayoutEffect(() => {
    const target = debugViewportRef.current?.querySelector<HTMLElement>(`[data-find-hit="${debugHitIndex}"]`);
    target?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [debugHitIndex, debugSearch, debugPage]);
  // The ruler follows the document: a new hit set, a section opened or closed, or content that resized.
  useLayoutEffect(() => {
    syncDebugTicks();
  }, [syncDebugTicks, debugHitIndex, debugSearch, debugPage, collapsedDebug, debugUnfolded, debugHighlightMode]);
  useEffect(() => {
    const viewport = debugFindTerms.length > 0 ? debugViewportRef.current : null;
    if (!viewport) return;
    const resize = new ResizeObserver(() => syncDebugTicks());
    if (viewport.firstElementChild) resize.observe(viewport.firstElementChild);
    // A section opens and closes by mounting and unmounting its content, and Radix does that in a pass of
    // its own — after this render's effects have already measured. Watching the tree catches it; the
    // resize observer above catches everything that changes height without changing the tree.
    const mutations = new MutationObserver(() => syncDebugTicks());
    mutations.observe(viewport, { childList: true, subtree: true });
    return () => { resize.disconnect(); mutations.disconnect(); };
  }, [debugFindTerms, syncDebugTicks]);
  const palette = HIGHLIGHT_PALETTE;
  // Stable per-entry color + name lookups (by the live dictionary's order), shared by the legend,
  // the inline match-chips, and the reason popovers so one accent always means one entry.
  const colorMap: Record<string, string> = {};
  const nameById = new Map<string, string>();
  dictionary.forEach((entry, i) => {
    colorMap[entry.id] = palette[i % palette.length];
    nameById.set(entry.id, entry.name || parseKeywords(entry)[0] || t(($) => $.play.gameView.aiContext.unnamed));
  });
  // Search marks the text where it stands and steps between the marks. It never rewrites what
  // is on screen, so the regions, the chat stagger, and the dictionary highlights all survive it.
  const findTerms = debugFindTerms;
  const searchActive = findTerms.length > 0;
  // Page = turn; show the requests captured for the currently selected (visible) turn.
  const totalDebugPages = visibleDebugTurns.length;
  const pageIndex = Math.min(Math.max(debugPage, 1), Math.max(totalDebugPages, 1)) - 1;
  const currentTurn = visibleDebugTurns[pageIndex];
  const currentRequests = currentTurn?.requests ?? [];
  /* Every block of this turn, in the order the viewer draws them: each request's input blocks
     (System Prompt region before Messages, as the anatomy lays them out), then its raw output.
     Numbering the hits over that sequence is what makes "3 of 11" mean the third mention of the
     turn, whatever the reader has collapsed. */
  const findChunks = currentRequests.flatMap((req, i) => {
    const regions = anatomyRegions(toAnatomyBlocks(req.messages, req.anatomy));
    const inputs = [...regions.system, ...regions.messages].map(([block, bi]) => ({ blockIndex: bi, text: block.content }));
    const chunks = inputs.map(({ blockIndex, text }) => ({
      key: `${i}:in:${blockIndex}`, group: `group-${i}`, section: i as string | number, request: i, text,
    }));
    if (req.reasoning) {
      chunks.push({ key: `${i}:reasoning`, group: `group-${i}`, section: `reasoning-${i}`, request: i, text: req.reasoning });
    }
    if (typeof req.response === "string") {
      chunks.push({ key: `${i}:out`, group: `group-${i}`, section: `out-${i}`, request: i, text: req.response });
    }
    return chunks;
  });
  const findPlan = planFindHits(findChunks.map((c) => c.text), findTerms);
  const findByKey = new Map(findChunks.map((c, k) => [c.key, findPlan.blocks[k]]));
  // Which request and section owns each hit, so navigating to one opens whatever hides it, and
  // how many hits each request holds, which is what decides the fold.
  const hitOwners: { group: string; section: string | number }[] = [];
  const hitsPerRequest = currentRequests.map(() => 0);
  findChunks.forEach((chunk, k) => {
    hitsPerRequest[chunk.request] += findPlan.blocks[k].hits.length;
    findPlan.blocks[k].hits.forEach(() => hitOwners.push({ group: chunk.group, section: chunk.section }));
  });
  const hitTotal = findPlan.total;
  const currentHit = hitTotal > 0 ? Math.min(debugHitIndex, hitTotal - 1) : 0;
  const goToHit = (next: number) => {
    if (hitTotal === 0) return;
    const wrapped = ((next % hitTotal) + hitTotal) % hitTotal;
    const owner = hitOwners[wrapped];
    // A hit inside something collapsed is still a hit; opening it is part of going there.
    if (owner) setCollapsedDebug((prev) => ({ ...prev, [owner.group]: false, [owner.section]: false }));
    debugHitRef.current = wrapped;
    setDebugHitIndex(wrapped);
  };
  const stepHit = (delta: number) => goToHit(debugHitRef.current + delta);
  // One inline match-chip: the entry it belongs to plus the exact hit behind it (drives the popover).
  interface DictChip { entryId: string; color: string; activation: EntryActivation; hit: MatchHit; }
  // A rendered run of text — plain, a legacy flat color mark (hydrations), or a dictionary match-chip.
  interface Seg { text: string; color?: string; chip?: DictChip; }
  // Dictionary highlighter — the truthful path. Marks ONLY the real activation hits, located inside
  // the exact scanned strings (`dict.sources`) captured for this turn, so a highlight means the text
  // genuinely drove an entry to activate. `dict` is undefined for non-narration requests and raw
  // output (never scanned) — those render plain. Honors the legend toggles.
  const buildDictSegments = (text: string, dict?: DictionaryDebug): Seg[] => {
    if (!dict) return text ? [{ text }] : [];
    // Locate real activation hits (lib does the offset math + overlap resolution); paint on the color.
    return locateMatches(
      text,
      dict.report,
      dict.sources,
      (entryId) => disabledHighlights[entryId] || !colorMap[entryId],
    ).map((seg) =>
      seg.chip
        ? { text: seg.text, color: colorMap[seg.chip.entryId], chip: { entryId: seg.chip.entryId, color: colorMap[seg.chip.entryId], activation: seg.chip.activation, hit: seg.chip.hit } }
        : { text: seg.text },
    );
  };
  // Hydration highlighter: no section/declaration logic — just mark the (active) hydration terms.
  const buildHydrationSegments = (text: string, rules: HighlightRule[]): HighlightSegment[] =>
    highlightSegments(text, rules);
  // Human labels for a scanned region + an entry's match rule, shown in the reason popover.
  // Scene regions are the prompt token that produced the block, so the label names the scope the
  // player actually sees in the prompt (here / sub-locations / nearby).
  // Each label fills the region of the "Matched … in" sentence only.
  const regionLabel = (region: string): string => {
    if (region === "action") return t(($) => $.play.gameView.aiContext.matchedIn.action);
    if (region === "notes") return t(($) => $.play.gameView.aiContext.matchedIn.notes);
    if (region.startsWith("history:")) return t(($) => $.play.gameView.aiContext.matchedIn.history);
    if (region.startsWith("recursion:")) {
      const src = nameById.get(region.slice("recursion:".length));
      return src ? t(($) => $.play.gameView.aiContext.matchedIn.valueOf, { name: src }) : t(($) => $.play.gameView.aiContext.matchedIn.anotherValue);
    }
    if (region.startsWith("<LOCATION") || region.startsWith("<ENTITIES")) {
      return sceneRegionLabel(region.startsWith("<LOCATION"), tokenVariant(region) ?? "");
    }
    return region;
  };
  const sceneRegionLabel = (location: boolean, variant: string): string => {
    const summary = variant.includes("summary");
    if (variant.includes("sublocations")) {
      if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationSublocationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationSublocations);
      return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesSublocationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesSublocations);
    }
    if (variant.includes("reachable")) {
      if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationNearbySummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationNearby);
      return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesNearbySummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesNearby);
    }
    if (variant.includes("destinations")) {
      if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationDestinationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationDestinations);
      return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesDestinationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesDestinations);
    }
    if (variant.includes("known")) {
      if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationKnownSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationKnown);
      return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesKnownSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesKnown);
    }
    if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationHereSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationHere);
    return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesHereSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesHere);
  };
  const ruleLabel = (rule: MatchRule): string => {
    const parts = [rule.regex ? t(($) => $.play.gameView.aiContext.rule.regex)
      : rule.wholeWord ? t(($) => $.play.gameView.aiContext.rule.wholeWord)
      : t(($) => $.play.gameView.aiContext.rule.substring)];
    if (rule.regex && rule.wholeWord) parts.push(t(($) => $.play.gameView.aiContext.rule.wholeWord));
    if (rule.caseSensitive) parts.push(t(($) => $.play.gameView.aiContext.rule.caseSensitive));
    return formatList(parts, 'unit');
  };
  const reasonBadge = (reason: EntryActivation["reason"]): string =>
    reason === "constant" ? t(($) => $.play.gameView.aiContext.reason.constant)
    : reason === "recursive" ? t(($) => $.play.gameView.aiContext.reason.recursive)
    : reason === "semantic" ? t(($) => $.play.gameView.aiContext.reason.semantic)
    : t(($) => $.play.gameView.aiContext.reason.keyword);
  const secondaryLine = (sec: NonNullable<EntryActivation["secondary"]>): string => {
    const keywords = formatList(sec.keywords.map((keyword) => t(($) => $.play.gameView.aiContext.quotedKeyword, { keyword })), 'unit');
    const s = { keywords };
    if (sec.requireAll) {
      if (sec.present) return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.allPresentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.allPresent, s);
      return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.allAbsentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.allAbsent, s);
    }
    if (sec.present) return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.anyPresentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.anyPresent, s);
    return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.anyAbsentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.anyAbsent, s);
  };
  // The "why it fired" popover for one match-chip.
  const renderReason = (chip: DictChip) => {
    const { activation: act, hit } = chip;
    const sec = act.secondary;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">{nameById.get(chip.entryId) ?? t(($) => $.play.gameView.aiContext.unnamed)}</span>
          <span className="rounded px-1 py-0.5 text-[10px]" style={{ backgroundColor: chip.color, color: "#000" }}>
            {reasonBadge(act.reason)}
          </span>
        </div>
        <div>
          {hit.keyword !== hit.matchedText ? (
            <Trans
              t={t}
              i18nKey={($) => $.play.gameView.aiContext.matchedKeyword}
              components={{ match: <span className="font-medium" />, text: <>{hit.matchedText}</>, region: <>{regionLabel(hit.region)}</>, code: <code />, keyword: <>{hit.keyword}</> }}
            />
          ) : (
            <Trans
              t={t}
              i18nKey={($) => $.play.gameView.aiContext.matched}
              components={{ match: <span className="font-medium" />, text: <>{hit.matchedText}</>, region: <>{regionLabel(hit.region)}</> }}
            />
          )}
        </div>
        <div className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.matchRule, { rule: ruleLabel(act.rule) })}</div>
        {sec ? <div className="text-muted-foreground">{secondaryLine(sec)}</div> : null}
      </div>
    );
  };
  /* A search hit's face: one amber accent over whatever the highlighters already drew, with a
     stronger fill for the hit being read. On a dictionary chip the accent is a ring, so the
     entry keeps its own color and its popover keeps answering — a find mark opens nothing. */
  const findFill = (find: FindMarked<Seg>["find"], onChip: boolean) => {
    if (!find) return "";
    const current = find.index === currentHit;
    if (onChip) return current ? "ring-2 ring-amber-600" : "ring-1 ring-amber-500";
    return current
      ? "bg-amber-400 text-black ring-2 ring-amber-600"
      : "bg-amber-200 text-black ring-1 ring-amber-500";
  };
  // Only the run holding a hit's first character is addressable, so a hit split across runs is
  // still one place to scroll to and one tick on the ruler.
  const findAttrs = (find: FindMarked<Seg>["find"]) =>
    find?.head ? { "data-find-hit": String(find.index) } : {};
  const renderSegs = (segs: FindMarked<Seg>[]) =>
    segs.map((seg, k) => {
      if (seg.chip) {
        return (
          <Popover key={k}>
            <PopoverTrigger asChild>
              <mark
                {...findAttrs(seg.find)}
                style={{ backgroundColor: seg.color, color: "#000" }}
                className={`rounded px-0.5 cursor-pointer hover:ring-2 hover:ring-ring ${findFill(seg.find, true)}`}
              >
                {seg.text}
              </mark>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 text-meta">
              {renderReason(seg.chip)}
            </PopoverContent>
          </Popover>
        );
      }
      if (seg.color) {
        return (
          <mark
            key={k}
            {...findAttrs(seg.find)}
            style={{ backgroundColor: seg.color, color: "#000" }}
            className={`rounded px-0.5 ${findFill(seg.find, true)}`}
          >
            {seg.text}
          </mark>
        );
      }
      return seg.find ? (
        <mark key={k} {...findAttrs(seg.find)} className={`rounded px-0.5 ${findFill(seg.find, false)}`}>
          {seg.text}
        </mark>
      ) : (
        <span key={k}>{seg.text}</span>
      );
    });
  // This turn's narration activation report drives the legend's activated/dimmed state.
  const activationById = new Map(
    (currentRequests.find((r) => r.type === "narration")?.dictionary?.report ?? []).map((a) => [a.entryId, a]),
  );
  // The hydration signal for this turn: the action's keywords (matched vs summaries) + the action's
  // entities (matched vs participation) — exactly what selectRehydrations sees. Deduped, colored.
  const hydrationTerms: string[] = [];
  const hydrationColorMap: Record<string, string> = {};
  {
    const seen = new Set<string>();
    const action = currentTurn?.action || "";
    const raw = [
      ...extractKeywords(action, dictionary),
      ...findEntityNames(action, allEntities, { requireCapital: false }),
    ];
    for (const term of raw) {
      const key = term.toLowerCase();
      if (term && !seen.has(key)) {
        seen.add(key);
        hydrationColorMap[key] = palette[hydrationTerms.length % palette.length];
        hydrationTerms.push(term);
      }
    }
  }
  const activeHydrationRules: HighlightRule[] = hydrationTerms
    .filter((term) => !disabledHydrations[term])
    .map((term) => ({ term, color: hydrationColorMap[term.toLowerCase()] }));
  // Per-block segmenter honoring the mode. Hydrations mark only inside the narration request;
  // dictionary marks come from that request's captured activation and never touch the raw output.
  const segmentsFor = (text: string, req: AiRequestRecord, isOutput: boolean): Seg[] =>
    debugHighlightMode === "hydrations"
      ? buildHydrationSegments(text, req.type === "narration" ? activeHydrationRules : [])
      : buildDictSegments(text, isOutput ? undefined : req.dictionary);
  /* One slice of one block, marked by the highlighters and then by the search. `key` names the
     block in this turn's hit plan and `start` is where the slice begins inside it, so a block
     drawn in pieces still marks the same hits under the same numbers. */
  const renderBlock = (text: string, req: AiRequestRecord, isOutput: boolean, key: string, start = 0) => {
    const segs = segmentsFor(text, req, isOutput);
    const plan = searchActive ? findByKey.get(key) : undefined;
    return renderSegs(plan ? markFindHits(segs, plan.hits, start, plan.base) : segs);
  };
  // The memory digest for this turn (stored on its assistant message), if one has been generated.
  const currentParsed = currentTurn?.turnId ? parsedTurnById(fullMessageHistory, currentTurn.turnId) : undefined;
  const currentSummary = currentParsed ? turnMemory(currentParsed) : undefined;
  // Collapse keys: one per request group ("group-<i>"), one per request body, plus one per
  // captured reasoning ("reasoning-<i>") and raw output ("out-<i>"). Collapse/expand all toggles every level.
  const collapseKeys: (string | number)[] = [];
  currentRequests.forEach((req, i) => {
    collapseKeys.push(`group-${i}`);
    collapseKeys.push(i);
    if (req.reasoning) collapseKeys.push(`reasoning-${i}`);
    if (typeof req.response === "string") collapseKeys.push(`out-${i}`);
  });
  const allCollapsed =
    collapseKeys.length > 0 && collapseKeys.every((k) => collapsedDebug[k]);
  const toggleAll = () => {
    if (allCollapsed) {
      setCollapsedDebug({});
    } else {
      const next: Record<string | number, boolean> = {};
      collapseKeys.forEach((k) => { next[k] = true; });
      setCollapsedDebug(next);
    }
  };
  // The search effect above resets the hit position when the text empties.
  const clearSearch = () => {
    setDebugSearch("");
    debugSearchInputRef.current?.focus();
  };
  return (
    <>
      {/* The header row: the title beside the search field. Below md the title goes back to
          being screen-reader-only. */}
      <div className={cn(dialogTitleRow, 'gap-2 flex-shrink-0')}>
        <DialogTitle className="sr-only md:not-sr-only md:flex md:flex-shrink-0 md:items-center md:gap-1.5">
          <ScrollText className="h-4 w-4" />
          {t(($) => $.play.gameView.aiContext.title)}
        </DialogTitle>
        {/* The find controls share the search field's frame, so the toolbar keeps its one row. */}
        <div className="relative min-w-0 flex-grow">
          <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            ref={debugSearchInputRef}
            value={debugSearch}
            onChange={(e) => setDebugSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              stepHit(e.shiftKey ? -1 : 1);
            }}
            placeholder={t(($) => $.play.gameView.aiContext.searchPlaceholder)}
            className={`pl-8 ${debugSearch !== "" ? "pr-36" : ""}`}
          />
          {/* Any text shows the group. The X follows the counter, whose width changes with the count. */}
          {debugSearch !== "" && (
            <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
              <Meta className="px-1 tabular-nums">
                {t(($) => $.play.gameView.aiContext.hitCount, { current: hitTotal > 0 ? currentHit + 1 : 0, total: hitTotal })}
              </Meta>
              <ClearSearchButton size="sm" onClick={clearSearch} />
              <Tip tip={t(($) => $.play.gameView.aiContext.previousMatchTip)}>
                <button
                  type="button"
                  onClick={() => stepHit(-1)}
                  disabled={hitTotal === 0}
                  aria-label={t(($) => $.play.gameView.aiContext.previousMatch)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
              </Tip>
              <Tip tip={t(($) => $.play.gameView.aiContext.nextMatchTip)}>
                <button
                  type="button"
                  onClick={() => stepHit(1)}
                  disabled={hitTotal === 0}
                  aria-label={t(($) => $.play.gameView.aiContext.nextMatch)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </Tip>
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 flex-shrink-0 text-meta">
        {/* Highlight-mode toggle: dictionary entries vs the per-turn rehydration signal. */}
        <div className="inline-flex flex-shrink-0 overflow-hidden rounded border border-border">
          {/* eslint-disable-next-line i18next/no-literal-string -- highlight mode ids, not text */}
          {(["dictionary", "hydrations"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setDebugHighlightMode(m)}
              className={`px-2 py-0.5 ${
                debugHighlightMode === m ? "bg-muted font-medium" : "text-muted-foreground"
              }`}
            >
              {m === "dictionary" ? t(($) => $.play.gameView.aiContext.dictionaryMode) : t(($) => $.play.gameView.aiContext.hydrationsMode)}
            </button>
          ))}
        </div>
        {debugHighlightMode === "dictionary" ? (
          dictionary.length > 0 ? (
            dictionary.map((entry) => {
              // Only entries that actually activated this turn are togglable; the rest read as
              // dimmed, non-interactive tags so the full set stays visible.
              const activation = activationById.get(entry.id);
              const activated = !!activation?.activated;
              // Semantic activations have no text span to highlight, so the legend chip is
              // their visible evidence: ≈ plus the similarity in the tooltip.
              const semantic = activation?.reason === "semantic";
              const label = (semantic ? "≈ " : "") + (entry.name || parseKeywords(entry)[0] || t(($) => $.play.gameView.aiContext.unnamed));
              if (!activated) {
                return (
                  <Tip key={entry.id} tip={t(($) => $.play.gameView.aiContext.notActivated)} labelsChild={false}>
                    <span className="rounded border border-border px-1.5 py-0.5 opacity-40 text-muted-foreground">
                      {label}
                    </span>
                  </Tip>
                );
              }
              const disabled = disabledHighlights[entry.id];
              return (
                <Tip
                  key={entry.id}
                  labelsChild={false}
                  tip={
                    semantic
                      ? t(($) => $.play.gameView.aiContext.activatedByMeaning, { similarity: activation?.semanticSimilarity != null ? formatNumber(activation.semanticSimilarity, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "?" })
                      : disabled ? t(($) => $.play.gameView.aiContext.showHighlights) : t(($) => $.play.gameView.aiContext.hideHighlights)
                  }
                >
                  <button
                    onClick={() =>
                      setDisabledHighlights((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                    }
                    className="rounded border px-1.5 py-0.5"
                    style={
                      disabled
                        ? { borderColor: colorMap[entry.id], opacity: 0.5 }
                        : { backgroundColor: colorMap[entry.id], borderColor: colorMap[entry.id], color: "#000" }
                    }
                  >
                    {label}
                  </button>
                </Tip>
              );
            })
          ) : (
            <span className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.noDictionaryEntries)}</span>
          )
        ) : hydrationTerms.length > 0 ? (
          hydrationTerms.map((term) => {
            const disabled = disabledHydrations[term];
            const color = hydrationColorMap[term.toLowerCase()];
            return (
              <Tip
                key={term}
                labelsChild={false}
                tip={disabled ? t(($) => $.play.gameView.aiContext.enableHighlight) : t(($) => $.play.gameView.aiContext.disableHighlight)}
              >
                <button
                  onClick={() =>
                    setDisabledHydrations((prev) => ({ ...prev, [term]: !prev[term] }))
                  }
                  className="rounded border px-1.5 py-0.5"
                  style={
                    disabled
                      ? { borderColor: color, opacity: 0.5 }
                      : { backgroundColor: color, borderColor: color, color: "#000" }
                  }
                >
                  {term}
                </button>
              </Tip>
            );
          })
        ) : (
          <span className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.noHydrationTerms)}</span>
        )}
      </div>
      {/* The turn line and the view controls share one row: the text truncates on the left,
          the buttons keep their size on the right and wrap among themselves when the row is short. */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <div data-content-clamp={currentTurn?.action ? "" : undefined} className="min-w-0 flex-grow truncate text-meta text-muted-foreground">
          {currentTurn && (
            <>
              <span className={currentTurn.regenerated || currentTurn.pruned ? "line-through" : ""}>
                {currentTurn.action
                  ? t(($) => $.play.gameView.aiContext.turnOfAction, { turn: pageIndex + 1, total: totalDebugPages, action: currentTurn.action })
                  : t(($) => $.play.gameView.aiContext.turnOf, { turn: pageIndex + 1, total: totalDebugPages })}
              </span>
              {currentTurn.regenerated ? (
                <span className="ml-2 font-medium text-warning">{t(($) => $.play.gameView.aiContext.regenerated)}</span>
              ) : currentTurn.pruned ? (
                <span className="ml-2 font-medium text-warning">{t(($) => $.play.gameView.aiContext.pruned)}</span>
              ) : null}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={toggleAll}
            disabled={currentRequests.length === 0}
            className="h-8 flex-shrink-0 gap-1"
          >
            {allCollapsed ? (
              <ChevronsUpDown className="h-4 w-4" />
            ) : (
              <ChevronsDownUp className="h-4 w-4" />
            )}
            {allCollapsed ? t(($) => $.play.gameView.aiContext.expandAll) : t(($) => $.play.gameView.aiContext.collapseAll)}
          </Button>
          <label className="flex flex-shrink-0 items-center gap-1.5 text-meta text-muted-foreground cursor-pointer select-none">
            <Checkbox
              checked={debugCurrentContextOnly}
              onCheckedChange={(checked) => setDebugCurrentContextOnly(checked === true)}
            />
            {t(($) => $.play.gameView.aiContext.currentContextOnly)}
          </label>
          {/* The full turn history, exactly the structure this viewer draws, for a bug report. */}
          <AiContextExportButton data={debugTurns} name={worldOverview?.name || t(($) => $.play.gameView.aiContext.exportFallbackName)} tip={t(($) => $.play.gameView.aiContext.exportTip)} disabled={debugTurns.length === 0} blockedReason={playBlock(supporterCopy, carriedSupporterCopy, 'exportAiContext')} />
        </div>
      </div>
      {showSilentRequests && currentSummary && (
        <div className="flex-shrink-0 rounded-md border border-border bg-muted/40 p-2 text-meta">
          <div className="mb-1 font-semibold text-muted-foreground">{t(($) => $.play.gameView.aiContext.memorySummary)}</div>
          <pre className="whitespace-pre-wrap break-words">{currentSummary}</pre>
        </div>
      )}
      <div className="flex-grow min-h-0">
        {/* While searching, the bar stays out so its ticks do — an overview that hides when the
            pointer leaves is no overview. */}
        <ScrollArea
          className="h-full"
          viewportRef={debugViewportRef}
          type={searchActive ? "always" : undefined}
          marks={searchActive
            ? debugTicks.map((tick) => ({
                fraction: tick.fraction,
                current: tick.index === currentHit,
                label: t(($) => $.play.gameView.aiContext.matchMark, { index: tick.index + 1, total: hitTotal }),
              }))
            : undefined}
          onMarkSelect={(k) => goToHit(debugTicks[k].index)}
        >
          <div className="space-y-4 text-meta">
            {totalDebugPages === 0 ? (
              <p className="text-muted-foreground">
                {debugCurrentContextOnly && debugTurns.length > 0
                  ? t(($) => $.play.gameView.aiContext.onlyHiddenTurns)
                  : t(($) => $.play.gameView.aiContext.noContextYet)}
              </p>
            ) : (
              currentRequests.map((req, i) => {
                /* A search folds a request with no hits shut and says so, so the turn keeps its
                   shape without the noise. The fold is derived, never stored: it neither reads
                   nor writes the reader's own collapse map, so clearing the search restores
                   exactly the arrangement they made. Opening a folded request by hand still works. */
                const folded = searchActive && hitsPerRequest[i] === 0;
                // The collapse map keys this card's sections by request index, in the names the
                // find plan opens them by (`group-<i>`, <i>, `reasoning-<i>`, `out-<i>`).
                const sectionKey = (section: AiContextCardSection): string | number =>
                  section === "group" ? `group-${i}`
                  : section === "input" ? i
                  : section === "output" ? `out-${i}`
                  : `${section}-${i}`;
                /* eslint-disable i18next/no-literal-string -- search chunk keys, not text */
                const chunkKey = (slot: AiContextTextSlot) =>
                  slot.part === "input" ? `${i}:in:${slot.blockIndex}`
                  : slot.part === "reasoning" ? `${i}:reasoning`
                  : `${i}:out`;
                /* eslint-enable i18next/no-literal-string */
                return (
                  <AiContextRequestCard
                    key={i}
                    record={req}
                    index={i}
                    folded={folded}
                    isOpen={(section) => (section === "group" && folded
                      ? !!debugUnfolded[`group-${i}`]
                      : !collapsedDebug[sectionKey(section)])}
                    onOpenChange={(section, o) => (section === "group" && folded
                      ? setDebugUnfolded((prev) => ({ ...prev, [`group-${i}`]: o }))
                      : setCollapsedDebug((prev) => ({ ...prev, [sectionKey(section)]: !o })))}
                    renderText={(text, slot) => renderBlock(text, req, slot.part !== "input", chunkKey(slot), slot.start)}
                  />
                );
              })
            )}
          </div>
        </ScrollArea>
      </div>
      {totalDebugPages > 1 && (
        <div className="flex-shrink-0 flex justify-center pt-2">
          <Pager page={debugPage} pageCount={totalDebugPages} onPageChange={setDebugPage} />
        </div>
      )}
    </>
  );
}
