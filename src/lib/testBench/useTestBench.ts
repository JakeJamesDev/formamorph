/**
 * The whole Test Bench orchestration behind the World Editor: open/close, the per-world Instrument tab, the
 * debounced rule pass and the on-demand script check, the lens, the trigger report, the two view-models,
 * seen-state, and quick-fix write-through. The editor keeps only wiring — where its own selection stands and
 * how to open an item — so the view stops changing for Bench reasons.
 *
 * Reads and writes the authored world through GameDataContext directly; the panel itself stays presentational
 * and receives everything as `panelProps`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { useGameData } from '@/contexts/GameDataContext';
import { i18n } from '@/i18n/instance';
import { asBenchTab } from './benchTabs';
import { readBenchPlacement, writeBenchPlacement, type BenchPlacement } from './benchPlacement';
import type { BenchPopoverProps, CheckStatus, TestBenchProps } from '@/lib/testBench/benchProps';
import type { WorldOption } from '@/types';
import {
  applyRuleFix, IMAGE_WEBP_RULE_ID, RULES, selectMatchingFindings,
  type Finding, type FindingSection, type RuleWorld,
} from './rules';
import { convertWorldImagesToWebp, describeWebpFixRun } from './imageWebpFix';
import { buildAiContext, EMPTY_AI_CONTEXT } from './aiContext';
import { buildOpening, EMPTY_OPENING, lensStartPicks, type OpeningChoice } from './opening';
import { useOpeningRolls } from './useOpeningRolls';
import { useSkillBench } from './useSkillBench';
import { loadLastTurn, type LastTurn } from './lastTurn';
import { openingPersonaOf } from '@/lib/openingState';
import { inPlayWorldOf } from '@/lib/inPlayWorld';
import { checkedScriptCount, checkScripts } from './scriptCheck';
import { useEditorPromptRun } from '@/lib/useEditorPromptRun';
import { buildLens, lensPersonaRef, lensStatOverrides } from './lens';
import { useBenchFindings } from './useBenchFindings';
import { useBenchLens } from './useBenchLens';
import { useOpeningPick, type OpeningPickHandle } from './useOpeningPick';
import { useBenchTab } from './useBenchTab';
import { useDebouncedTriggerReport } from './useTriggerReport';
import { useTriggerSemantics } from './useTriggerSemantics';
import { joinHistory } from './triggers';
import { hasSeenDownloadNote, markDownloadNoteSeen } from './downloadNote';
import { useBenchPass } from './useBenchPass';
import { useLatestRun } from './useLatestRun';
import { checkWorldSize } from './worldTooLarge';
import { checkLayeredSizes, layeredVariantSources } from './layeredSizes';
import { checkMaskAspects, maskAspectSources } from './maskAspects';
import { useImageFacts } from '@/lib/imageFacts';
import { useSourceChecks } from './useSourceChecks';
import { applyRepair, type MissingSource, type RepairAction, type ReplacementPick } from '@/lib/sourceChecks';
import { loadMediaHashes } from '@/lib/libraryMedia';
import { useMountedRef } from '@/lib/useMountedRef';
import { toastError } from '@/lib/linkToast';

/** What the Bench needs from the view — the editor's own knowledge, nothing Bench-owned. */
export interface TestBenchWiring {
  /** The editor's Locations selection, for the lens seed; null when another tab is active. */
  selectedLocationId: string | null;
  /** Mobile renders the Bench as a covering sheet, so navigating to an item also closes it. */
  isMobile: boolean;
  /** The editor's Simple/Advanced mode: Simple folds away the findings about fields it hides. */
  advanced: boolean;
  /** The dev-router's `bench=` slot: an Instrument to open on (DEV builds only). */
  routedTab?: string;
  /** An Instrument an outside request opens the Bench on. */
  requestedTab?: string;
  /** A location an outside request aims the lens at. */
  requestedLocationId?: string;
  /** Changes with each outside request, so a repeat request opens the Bench again. */
  requestKey?: string;
  /** Land the editor on a finding's item: its tab active, its row selected and revealed. */
  navigateToItem: (section: FindingSection, itemId: string) => void;
  /** Another pane holds the Bench's slot. The full panel stays hidden and the popover offers no way to it. */
  panelSuspended?: boolean;
}

/** The Bench as the view wires it: where each surface goes, the header button's numbers, and one prop
 *  bundle per surface. */
export interface TestBenchHandle {
  /** Whether the full panel is showing — embedded, docked, or as the mobile sheet. */
  open: boolean;
  closeBench: () => void;
  /** Where an open panel goes on desktop. Both false on mobile, whose full panel is the sheet. */
  embedded: boolean;
  docked: boolean;
  /** The flask's one-button semantics: nothing showing opens the popover, anything showing closes. */
  toggleFlask: () => void;
  /** The world's publish size from the worker measure, or null until the first one finishes. */
  publishBytes: number | null;
  /** Whether any Bench surface is showing — what the flask reads as pressed from. */
  active: boolean;
  /** How many rows the Issues list shows — the header badge's muted total. */
  count: number;
  /** The last rule pass failed, so the list is incomplete. */
  failed: boolean;
  /** How many of them carry something the author has not been shown — the badge's loud number. */
  newCount: number;
  /** The copy waiting on a Replace From Library pick, or null. The view owns the picker itself — the Bench
   *  only says which copy is being repaired. */
  replaceSource: MissingSource | null;
  /** The picker closed without a pick. */
  onReplaceCancel: () => void;
  /** The picker's choice, which rewrites the copy to that item's content and points it at it. */
  onReplacePicked: (pick: ReplacementPick) => void;
  popoverProps: BenchPopoverProps;
  panelProps: TestBenchProps;
  /** The Opening pick Test Code shares with the Bench. */
  openingPick: OpeningPickHandle;
}

const NO_FINDINGS: Finding[] = [];
const NO_OPTIONS: readonly WorldOption[] = [];

/** `next`, or the last list while it says the same thing. */
function useSameFindings(next: Finding[]): Finding[] {
  const last = useRef(next);
  if (last.current !== next && JSON.stringify(last.current) !== JSON.stringify(next)) last.current = next;
  return last.current;
}

export function useTestBench({
  selectedLocationId, isMobile, advanced, routedTab, requestedTab, requestedLocationId, requestKey, navigateToItem,
  panelSuspended = false,
}: TestBenchWiring): TestBenchHandle {
  const {
    worldId, worldOverview, getWorldData, worldMetadata, updateWorldOverview,
    setStats, setStatGroups, setLocations, setConnections, setEntities, setEntityGroups,
    setTraits, setTraitGroups, setStatUpdates, setDictionaries, setWorldPlaceholders, setPlaceholderGroups, setItems,
  } = useGameData();

  // The findings are worded in the UI Language, so a switch rewords the ones raised here too.
  const { i18n: { language } } = useTranslation();
  const [benchOpen, setBenchOpen] = useState(false);
  // A suspension hides the panel without closing it, so the panel is back where it was once it lifts.
  const panelShown = benchOpen && !panelSuspended;
  // The open Instrument, remembered per world for the session — the sheet closing doesn't reset the setup.
  const { tab: benchTab, setTab: setBenchTab, routeTab: routeBenchTab } = useBenchTab(worldId, { open: benchOpen });
  // Above the tab strip, so switching instruments (which unmounts the panel below it) doesn't discard the
  // prose the author is testing with.
  const [triggerText, setTriggerText] = useState('');
  const [triggerHistory, setTriggerHistory] = useState('');
  // `getWorldData` is memoized on the world arrays, so this payload's identity is the "world changed"
  // signal the rule pass debounces on.
  const benchWorld = useMemo(getWorldData, [getWorldData]);
  // The lens every instrument reads. It seeds from whatever location the author has open in the editor, so
  // opening the Bench mid-edit opens on the place they were already looking at.
  const openingPick = useOpeningPick(worldId, benchWorld);
  const benchOpening = openingPick.pick;
  // The world the instruments read under the lens: the authored world with the shared Opening pick beside it.
  const lensWorld = useMemo(() => (benchOpening ? { ...benchWorld, benchOpening } : benchWorld), [benchWorld, benchOpening]);
  const benchLens = useBenchLens(worldId, lensWorld, {
    open: panelShown,
    selectedLocationId,
    requestedLocationId,
    requestKey,
  });
  // Null until the first pass finishes: the list holds every row till then, so it never reads as clean.
  const pass = useBenchPass(benchWorld, worldId ?? '');
  const publishBytes = pass.bytes;
  // Script execution is the one check the live pass can't carry — each script costs a sandbox VM. Its
  // findings are held from the last explicit run and dropped the moment the world moves, so a repaired script
  // can never keep showing its old failure.
  const [codeFindings, setCodeFindings] = useState<Finding[]>([]);
  const [codeCheckStatus, setCodeCheckStatus] = useState<CheckStatus>('idle');
  // The running check's prompts. Closing them fails an open prompt's script as canceled.
  const { store: codePrompts, open: openCodePrompts, close: closeCodePrompts, isCurrent: isCurrentCodeRun } = useEditorPromptRun();
  const beginCodeRun = useLatestRun(benchWorld);
  useEffect(() => {
    // Guarded so an ordinary keystroke doesn't re-render the panel to replace nothing with nothing.
    setCodeFindings((prev) => (prev.length === 0 ? prev : []));
    setCodeCheckStatus((prev) => (prev === 'idle' ? prev : 'idle'));
    closeCodePrompts();
  }, [benchWorld, closeCodePrompts, language]);
  // Which start and opening the author is looking at: view state, never stored.
  const [openingChoice, setOpeningChoice] = useState<OpeningChoice>({});
  const lensPersona = benchLens.lens.persona?.id;
  const runScriptCheck = useCallback(async () => {
    const stillCurrent = beginCodeRun();
    const prompts = openCodePrompts();
    setCodeCheckStatus('running');
    try {
      const world = getWorldData();
      // The lens persona, so `met` reads the start rule under it.
      const found = await checkScripts(world, {
        prompts: prompts.host, persona: openingPersonaOf(lensPersona ? lensPersonaRef(lensPersona) : undefined), opening: benchOpening,
      });
      if (!stillCurrent()) return;
      setCodeFindings(found);
      setCodeCheckStatus('done');
    } catch (error) {
      // The executor reports its own failures as results, so reaching here means the check itself broke —
      // leaving the button spinning would strand the author with no way to try again.
      console.error('Script check failed:', error);
      if (stillCurrent()) setCodeCheckStatus('idle');
    } finally {
      if (isCurrentCodeRun(prompts)) closeCodePrompts();
    }
  }, [getWorldData, lensPersona, benchOpening, beginCodeRun, openCodePrompts, closeCodePrompts, isCurrentCodeRun]);
  const scriptCount = useMemo(() => checkedScriptCount(benchWorld), [benchWorld]);
  // Out of the rule catalog, since its input is the measured byte count rather than the world.
  // Kept while it says the same thing: a keystroke in an over-limit world must not re-mark every finding.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- language rewords the findings
  const sizeFindings = useSameFindings(useMemo(() => checkWorldSize(benchWorld, publishBytes), [benchWorld, publishBytes, language]));
  // Out of band too: pixel sizes come from decoding each Variant's image. Nothing is raised until they load.
  const variantFacts = useImageFacts(useMemo(() => layeredVariantSources(benchWorld.worldOverview?.mediaList), [benchWorld]));
  const layeredSizeFindings = useSameFindings(useMemo(
    // eslint-disable-next-line react-hooks/exhaustive-deps -- language rewords the findings
    () => checkLayeredSizes(benchWorld, (data) => variantFacts.get(data)?.size), [benchWorld, variantFacts, language],
  ));
  const maskFacts = useImageFacts(useMemo(() => maskAspectSources(benchWorld), [benchWorld]));
  const maskAspectFindings = useSameFindings(useMemo(
    // eslint-disable-next-line react-hooks/exhaustive-deps -- language rewords the findings
    () => checkMaskAspects(benchWorld, (data) => maskFacts.get(data)?.size), [benchWorld, maskFacts, language],
  ));
  const benchWorldMeta = worldMetadata.find((m) => m.id === worldId);
  // Out of band for a third reason: the answers come from the server, and only when the author asks. The
  // record outlives the session, so these rows come back with the world rather than with the request.
  const sources = useSourceChecks(benchWorld, worldId, benchWorldMeta?.sourceId);
  const sourceFindings = useSameFindings(sources.findings);
  const findings = useMemo(() => {
    // A failed pass drops its stale findings; the rows raised outside it still show.
    const staticFindings = pass.findings ?? (pass.failed ? NO_FINDINGS : null);
    if (staticFindings === null) return NO_FINDINGS;
    return codeFindings.length === 0 && sizeFindings.length === 0 && sourceFindings.length === 0 && layeredSizeFindings.length === 0
      && maskAspectFindings.length === 0
      ? staticFindings
      : [...staticFindings, ...codeFindings, ...sizeFindings, ...layeredSizeFindings, ...maskAspectFindings, ...sourceFindings];
  }, [pass.findings, pass.failed, codeFindings, sizeFindings, layeredSizeFindings, maskAspectFindings, sourceFindings]);
  // Semantic scoring is opt-in per session and never remembered: a toggle that came back on by itself would
  // let an author read a semantic firing as proof their keywords work.
  const [semanticOn, setSemanticOn] = useState(false);
  const semantics = useTriggerSemantics(
    panelShown && benchTab === 'triggers', semanticOn, benchWorld, triggerText,
  );
  // The instruments that show play read the world as play sees it under the lens persona; the rule pass, the
  // lens picker and the editor-side checks keep the whole authored world.
  const lensPersonaId = benchLens.lens.persona?.id ?? null;
  const lensOptionValues = benchLens.lens.state.optionValues;
  const benchPlay = useMemo(
    () => inPlayWorldOf(lensWorld, lensPersonaId, lensOptionValues, lensStartPicks(lensWorld, benchLens.lens)),
    [lensWorld, lensPersonaId, lensOptionValues, benchLens.lens],
  );
  const statOverrides = useMemo(
    () => lensStatOverrides(benchPlay, benchLens.lens),
    [benchPlay, benchLens.lens],
  );
  const triggerReport = useDebouncedTriggerReport(benchWorld, triggerText, triggerHistory, {
    semantic: semantics.input,
    pins: benchLens.lens.pins,
  });
  // Assembled only while the author is looking at it: every enabled lore entry is concatenated and
  // placeholder-scanned in there, which is not work to redo on each keystroke of an edit nobody is watching.
  const aiContextLive = panelShown && benchTab === 'aiContext';
  const aiContext = useMemo(
    () => (aiContextLive ? buildAiContext(benchPlay, benchLens.lens) : EMPTY_AI_CONTEXT),
    [aiContextLive, benchPlay, benchLens.lens],
  );
  // The Opening instrument's frozen rolls live above the assembly so a tab switch never rerolls them; the
  // assembly itself — stat settling, the roll table, the whole first prompt — runs only while watched.
  const openingLive = panelShown && benchTab === 'opening';
  const openingRolls = useOpeningRolls(benchWorld, openingLive);
  // The Opening instrument draws its own pool pick, so its lens and play read the world without the shared pick (Q22).
  const openingLens = useMemo(
    () => (openingLive ? buildLens(benchWorld, benchLens.lens.state) : benchLens.lens),
    [openingLive, benchWorld, benchLens.lens],
  );
  const openingPlay = useMemo(
    () => (openingLive ? inPlayWorldOf(benchWorld, lensPersonaId, lensOptionValues, lensStartPicks(benchWorld, openingLens)) : benchPlay),
    [openingLive, benchWorld, lensPersonaId, lensOptionValues, openingLens, benchPlay],
  );
  const opening = useMemo(
    () => (openingLive ? buildOpening(openingPlay, openingLens, openingRolls.rolls, openingChoice, benchWorld) : EMPTY_OPENING),
    [openingLive, openingPlay, openingLens, openingRolls.rolls, openingChoice, benchWorld],
  );
  const rerollOpening = useCallback(
    () => openingRolls.reroll(openingLens, openingChoice.startLocationId),
    [openingRolls, openingLens, openingChoice.startLocationId],
  );
  const chooseOpeningStart = useCallback(
    (startLocationId: string) => setOpeningChoice((prev) => ({ ...prev, startLocationId })),
    [],
  );
  const chooseOpening = useCallback(
    (openingKey: string) => setOpeningChoice((prev) => ({ ...prev, openingKey })),
    [],
  );
  const skills = useSkillBench(benchPlay, benchLens.lens, panelShown && benchTab === 'skills');
  // The world's most recent save, read while the Bench is open so a turn played since it was last opened is
  // the one offered. Absent when the world has never been played — then there is no button at all.
  const [lastTurn, setLastTurn] = useState<LastTurn | null>(null);
  useEffect(() => {
    if (!panelShown) return;
    let live = true;
    loadLastTurn(worldId, worldOverview.name).then((turn) => { if (live) setLastTurn(turn); });
    return () => { live = false; };
  }, [panelShown, worldId, worldOverview.name]);
  const pasteLastTurn = useCallback(() => {
    if (!lastTurn) return;
    setTriggerText(lastTurn.scene);
    setTriggerHistory(joinHistory(lastTurn.history));
  }, [lastTurn]);
  // Newness and dismissals are per world and outlive the session, so the rule pass's raw output goes through
  // the stored marks before it reaches the panel or the badge.
  // Every finding is in the UI Language once the pass answered in it; the others follow it at once.
  const wordedIn = pass.findings !== null && pass.language === language ? language : null;
  const bench = useBenchFindings(worldId, benchWorldMeta?.sourceUpdatedAt, findings, advanced, wordedIn);
  // Triggers shows the matching-related half of what Issues lists — the same rows, filtered rather than
  // re-run, and taken after the dismissals so a rule muted on one tab stops nagging on both. Taken after the
  // mode fold too: alias hygiene is an Advanced field, and a Fix there would rewrite it unseen.
  const matchingFindings = useMemo(
    () => selectMatchingFindings(bench.groups.flatMap((group) => group.findings)),
    [bench.groups],
  );
  // The Bench closing is what marks its list as shown — the author has had it in front of them.
  const closeBench = useCallback(() => {
    bench.markAllSeen();
    setBenchOpen(false);
  }, [bench]);
  // The quick-triage popover, which shows the same list under the same rule: closing it is what marks the
  // list shown. Opening the full panel *from* it skips the mark — the list is about to be in front of the
  // author again, and quieting the badge there would hide what they came to read.
  const [popoverOpen, setPopoverOpen] = useState(false);
  const closePopover = useCallback(() => {
    bench.markAllSeen();
    setPopoverOpen(false);
  }, [bench]);
  const openPanelFromPopover = useCallback(() => {
    setPopoverOpen(false);
    setBenchOpen(true);
  }, []);
  // One button for the whole feature: the flask opens the cheapest surface first, and closes whichever one
  // is showing.
  const toggleFlask = useCallback(() => {
    if (panelShown) closeBench();
    else if (popoverOpen) closePopover();
    else setPopoverOpen(true);
  }, [panelShown, popoverOpen, closeBench, closePopover]);
  // Chrome, not authoring: remembered globally, so "Open Test Bench" opens the Bench the way this author
  // works rather than the way the last world left it.
  const [placement, setPlacement] = useState<BenchPlacement>(readBenchPlacement);
  // The write is out here rather than inside the updater: a state updater that stores as a side effect
  // toggles twice, back to where it started, the moment anything replays it.
  const togglePlacement = useCallback(() => {
    const next: BenchPlacement = placement === 'embedded' ? 'docked' : 'embedded';
    writeBenchPlacement(next);
    setPlacement(next);
  }, [placement]);
  // A finding's item is a place in the editor: the view opens it, and the mobile sheet — which covers the
  // editor — closes on the way. Only the sheet: a desktop panel renders beside the editor and stays open for
  // the next finding, and the popover covers nothing on either. Guarded on the sheet actually being what is
  // open, since closing marks the list seen — from the popover that would quiet a list still on screen.
  const openFindingItem = useCallback((section: FindingSection, itemId: string) => {
    navigateToItem(section, itemId);
    if (isMobile && panelShown) closeBench();
  }, [navigateToItem, isMobile, panelShown, closeBench]);
  // A downloaded copy nobody has edited yet: the first quick fix is what diverges it from its source, and
  // that is worth saying once. After the note (or after any save) the copy is already edited and it'd be noise.
  const noteFirstDownloadEdit = useCallback(() => {
    if (!worldId || !benchWorldMeta?.sourceId || benchWorldMeta.dirty) return;
    if (hasSeenDownloadNote(worldId)) return;
    markDownloadNoteSeen(worldId);
    toast.info(i18n.t(($) => $.editor.bench.downloadFixNote));
  }, [worldId, benchWorldMeta?.sourceId, benchWorldMeta?.dirty]);
  // A quick fix is a hand edit made all at once: the repaired world's every rebuilt slice is written back
  // through the same setter the panels use, so the world goes dirty and Exit Without Saving is still the
  // whole undo. Shared by the pure fixes and the async image conversion, which differ only in what produced
  // the world being written.
  const writeFixedWorld = useCallback((before: RuleWorld, after: RuleWorld) => {
    if (after === before) return;
    // `updateWorldOverview` merges, so a fix that ever needs to *remove* an overview field will need more
    // than this line; none does today, and the rest of the payload is replaced wholesale.
    if (after.worldOverview !== before.worldOverview) updateWorldOverview(after.worldOverview);
    if (after.stats !== before.stats) setStats(after.stats);
    if (after.statGroups !== before.statGroups) setStatGroups(after.statGroups ?? []);
    if (after.locations !== before.locations) setLocations(after.locations);
    if (after.connections !== before.connections) setConnections(after.connections ?? []);
    if (after.entities !== before.entities) setEntities(after.entities);
    if (after.entityGroups !== before.entityGroups) setEntityGroups(after.entityGroups ?? []);
    if (after.traits !== before.traits) setTraits(after.traits);
    if (after.traitGroups !== before.traitGroups) setTraitGroups(after.traitGroups ?? []);
    if (after.statUpdates !== before.statUpdates) setStatUpdates(after.statUpdates);
    if (after.dictionaries !== before.dictionaries) setDictionaries(after.dictionaries);
    if (after.placeholders !== before.placeholders) setWorldPlaceholders(after.placeholders ?? []);
    if (after.placeholderGroups !== before.placeholderGroups) setPlaceholderGroups(after.placeholderGroups ?? []);
    if (after.items !== before.items) setItems(after.items ?? []);
    noteFirstDownloadEdit();
  }, [updateWorldOverview, setStats, setStatGroups, setLocations, setConnections, setEntities,
      setEntityGroups, setTraits, setTraitGroups, setStatUpdates, setDictionaries, setWorldPlaceholders,
      setPlaceholderGroups, setItems, noteFirstDownloadEdit]);
  // The image conversion is the one repair the pure pass can't carry — it decodes and re-encodes every
  // convertible picture. So it runs like the script check: one at a time, and a result about a world the
  // author has since edited is dropped rather than written over the world they now have.
  const [fixingRuleId, setFixingRuleId] = useState<string | null>(null);
  const beginImageRun = useLatestRun(benchWorld);
  const runImageWebpFix = useCallback(async () => {
    const stillCurrent = beginImageRun();
    setFixingRuleId(IMAGE_WEBP_RULE_ID);
    try {
      const before = getWorldData();
      const result = await convertWorldImagesToWebp(before);
      if (!stillCurrent()) return;
      writeFixedWorld(before, result.world);
      const report = describeWebpFixRun(result);
      if (report) toast.info(report);
    } catch (error) {
      // The encoder returns the original on its own failures, so reaching here means the run itself broke —
      // leaving the button spinning would strand the author with no way to try again.
      console.error('Image WebP conversion failed:', error);
    } finally {
      setFixingRuleId(null);
    }
  }, [getWorldData, writeFixedWorld, beginImageRun]);
  // A repair is a hand edit like a quick fix, and goes back through the same write-through. Replace is the
  // one that needs an answer first: the author picks the library item, and the repair applies to their pick.
  const [replaceSource, setReplaceSource] = useState<MissingSource | null>(null);
  const mounted = useMountedRef();
  const latestWorld = useRef(getWorldData);
  useEffect(() => { latestWorld.current = getWorldData; });
  const repairSource = useCallback((copyId: string, action: RepairAction) => {
    if (action === 'replace') {
      setReplaceSource(sources.missing.find((row) => row.id === copyId) ?? null);
      return;
    }
    const before = getWorldData();
    writeFixedWorld(before, applyRepair(before, copyId, action));
  }, [sources.missing, getWorldData, writeFixedWorld]);
  const replacePicked = useCallback(async (pick: ReplacementPick) => {
    const copyId = replaceSource?.id;
    setReplaceSource(null);
    if (!copyId) return;
    try {
      const list = getWorldData().worldOverview?.mediaList;
      const hashes = list && !('entries' in pick.data) ? await loadMediaHashes([pick.data], list) : undefined;
      if (!mounted.current) return;
      // The world as it stands after the hashing, so an edit made meanwhile is kept.
      const before = latestWorld.current();
      writeFixedWorld(before, applyRepair(before, copyId, 'replace', pick, hashes));
    } catch (error) {
      toastError(error, i18n.t(($) => $.editor.bench.replacementImagesUnreadable));
    }
  }, [replaceSource, getWorldData, writeFixedWorld, mounted]);
  const applyBenchFix = useCallback((ruleId: string) => {
    if (ruleId === IMAGE_WEBP_RULE_ID) {
      if (!fixingRuleId) void runImageWebpFix();
      return;
    }
    const before = getWorldData();
    writeFixedWorld(before, applyRuleFix(before, ruleId));
  }, [getWorldData, writeFixedWorld, fixingRuleId, runImageWebpFix]);
  // DEV dev-router: `#dev?modal=worldEditor&bench=issues` opens the Bench on an instrument. The route wins
  // the open's seed without being recorded, so it overrides the view but not the remembered tab.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const tab = asBenchTab(routedTab);
    if (!tab) return;
    routeBenchTab(tab);
    setBenchOpen(true);
  }, [routedTab, routeBenchTab]);
  useEffect(() => {
    const tab = asBenchTab(requestedTab);
    if (!tab) return;
    routeBenchTab(tab);
    setBenchOpen(true);
  }, [requestedTab, requestKey, routeBenchTab]);

  const issues = {
    groups: bench.groups,
    dismissedGroups: bench.dismissedGroups,
    ruleCount: RULES.length,
    newCount: bench.newCount,
    advancedOnlyCount: bench.advancedOnlyCount,
    advanced,
    scriptCount,
    codePrompts,
    codeCheckStatus,
    fixingRuleId,
    publishBytes,
    checking: pass.findings === null && !pass.failed,
    failed: pass.failed,
    onCheckAgain: pass.checkAgain,
    onOpenItem: openFindingItem,
    onDismissRule: bench.dismissRule,
    onRestoreRule: bench.restoreRule,
    onMarkAllSeen: bench.markAllSeen,
    onCheckScripts: runScriptCheck,
    sources: {
      sourceCount: sources.copies.length,
      status: sources.status,
      missing: sources.missing,
      onCheckSources: sources.run,
      onRepair: repairSource,
    },
  };

  return {
    open: panelShown,
    closeBench,
    embedded: !isMobile && panelShown && placement === 'embedded',
    docked: !isMobile && panelShown && placement === 'docked',
    toggleFlask,
    publishBytes,
    active: panelShown || popoverOpen,
    count: bench.groups.length,
    failed: pass.failed,
    newCount: bench.newCount,
    replaceSource,
    openingPick,
    onReplaceCancel: () => setReplaceSource(null),
    onReplacePicked: replacePicked,
    popoverProps: {
      open: popoverOpen,
      onClose: closePopover,
      issues,
      onFixRule: applyBenchFix,
      onOpenPanel: panelSuspended ? undefined : openPanelFromPopover,
    },
    panelProps: {
      tab: benchTab,
      onTabChange: setBenchTab,
      onClose: closeBench,
      onFixRule: applyBenchFix,
      // Mobile's full panel is the sheet, which has nowhere else to be — so no toggle there.
      placementControl: isMobile ? undefined : { placement, onToggle: togglePlacement },
      issues,
      lens: {
        lens: benchLens.lens,
        personaOptions: benchLens.personaOptions,
        noneLabel: benchLens.noneLabel,
        locationOptions: benchLens.locationOptions,
        statOverrides,
        onPersonaChange: benchLens.setPersona,
        onLocationChange: benchLens.setLocation,
        worldOptions: benchWorld.options ?? NO_OPTIONS,
        onOptionChange: benchLens.setOptionValue,
        openingPick,
      },
      triggers: {
        text: triggerText,
        onTextChange: setTriggerText,
        history: triggerHistory,
        onHistoryChange: setTriggerHistory,
        report: triggerReport,
        matchingFindings,
        onPasteLastTurn: lastTurn ? pasteLastTurn : undefined,
        semanticStatus: semantics.status,
        semanticOn,
        onSemanticChange: setSemanticOn,
      },
      aiContext,
      opening: {
        data: opening,
        onReroll: rerollOpening,
        onStartChange: chooseOpeningStart,
        onOpeningChange: chooseOpening,
      },
      skills,
    },
  };
}
