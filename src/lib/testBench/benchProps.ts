/**
 * The Test Bench panel's prop contract — one bundle per Instrument plus the bench chrome. Lives in the lib
 * layer so `useTestBench` can type the bundle it builds without the lib importing from components.
 */
import type { OpeningPickHandle } from './useOpeningPick';
import type { BenchLens, LensOption, StatOverride } from '@/lib/testBench/lens';
import type { Finding, FindingGroup, FindingSection } from '@/lib/testBench/rules';
import type { TriggerReport } from '@/lib/testBench/triggers';
import type { SemanticStatus } from '@/lib/testBench/useTriggerSemantics';
import type { AiContextData } from '@/lib/testBench/aiContext';
import type { OpeningData } from '@/lib/testBench/opening';
import type { SkillBenchData, SkillBenchOutcome } from '@/lib/testBench/skillBench';
import type { BenchTab } from './benchTabs';
import type { BenchPlacement } from './benchPlacement';
import type { MissingSource, RepairAction } from '@/lib/sourceChecks';
import type { ScriptPromptStore } from '@/lib/scriptPrompts';
import type { WorldOption, WorldOptionValueOf } from '@/types';

/** Where the author is sent when they click an item a finding names. */
export type OpenFindingItem = (section: FindingSection, itemId: string) => void;

/** How far one of the Bench's on-demand checks has got. Neither runs on its own: the script check costs
 *  a sandbox VM per script, and the source check costs a request per source. */
export type CheckStatus = 'idle' | 'running' | 'done';

/** The missing-source check and the repairs its rows offer. */
export interface SourceCheckProps {
  /** How many copies in the world follow a published source — what a check would ask about. */
  sourceCount: number;
  status: CheckStatus;
  /** The copies the last check could not confirm, each with its answer. */
  missing: MissingSource[];
  /** Ask the server about every source again. Also what Retry Check runs. */
  onCheckSources: () => void;
  /** Repair one copy. Replace opens the library picker; the other two apply at once. */
  onRepair: (copyId: string, action: RepairAction) => void;
}

/** The World Doctor's bundle: the marked finding rows and every action a row offers, fixes aside. */
export interface IssuesProps {
  groups: FindingGroup[];
  /** The rows the author muted, kept reachable so a dismissal is never one-way. */
  dismissedGroups: FindingGroup[];
  /** How many rules ran — what makes a clean world read as verified rather than broken. */
  ruleCount: number;
  /** How many rows carry something the author has not been shown. */
  newCount: number;
  /** How many rows Simple mode folded away, so the fold can say what is out of sight. Zero in Advanced. */
  advancedOnlyCount: number;
  /** The editor's mode. Simple shows no script-check action: its verdicts are among the rows Simple folds. */
  advanced: boolean;
  /** How many scripts hold code — what the on-demand check would have to run. */
  scriptCount: number;
  codeCheckStatus: CheckStatus;
  /** The running check's prompts, which its choice rows answer. Null while no check runs. */
  codePrompts: ScriptPromptStore | null;
  /** The rule whose repair is running, when one is. Only the async image conversion can be — a pure fix
   *  applies within the click — and the row it belongs to shows the work rather than looking unresponsive. */
  fixingRuleId: string | null;
  /** The world's publish size in bytes, null until the first measure finishes. */
  publishBytes: number | null;
  /** The first rule pass hasn't finished yet, so an empty list means nothing. */
  checking: boolean;
  /** The last rule pass failed: its findings are gone and Check Again retries it. */
  failed: boolean;
  onCheckAgain: () => void;
  onOpenItem: OpenFindingItem;
  onDismissRule: (ruleId: string) => void;
  onRestoreRule: (ruleId: string) => void;
  onMarkAllSeen: () => void;
  /** Run every stat's code in the real sandbox and fold the failures into the list. */
  onCheckScripts: () => void;
  /** The missing-source check and the repairs its rows offer. */
  sources: SourceCheckProps;
}

/** The Bench-level `Testing as [Persona] · at [location]` selection, resolved against the world. */
export interface LensBarProps {
  lens: BenchLens;
  personaOptions: LensOption[];
  /** What the None row reads as. Null when the world does not offer it. */
  noneLabel: string;
  locationOptions: LensOption[];
  /** The stats the lens switches away from the world's defaults. */
  statOverrides: StatOverride[];
  onPersonaChange: (personaId: string | null) => void;
  onLocationChange: (locationId: string | null) => void;
  /** Every World Option, hidden ones included. */
  worldOptions: readonly WorldOption[];
  onOptionChange: (optionId: string, value: WorldOptionValueOf) => void;
  /** The Opening every Bench and Test Code run reads, None by default. */
  openingPick: OpeningPickHandle;
}

/** The Activation Tester's bundle. Its text, history and semantic toggle live above the tab strip so
 *  switching instruments doesn't discard the prose the author is testing with. */
export interface TriggersProps {
  text: string;
  onTextChange: (text: string) => void;
  history: string;
  onHistoryChange: (text: string) => void;
  report: TriggerReport;
  /** The matching-related findings of the same pass Issues lists, shown inline in Triggers. */
  matchingFindings: Finding[];
  /** Fill the Triggers boxes from the world's most recent save; absent when it has none. */
  onPasteLastTurn?: () => void;
  semanticStatus: SemanticStatus;
  semanticOn: boolean;
  onSemanticChange: (on: boolean) => void;
}

/** The Opening instrument's bundle: the fresh-game view-model and its actions. */
export interface OpeningProps {
  data: OpeningData;
  /** Draw fresh values for the unpinned placeholders. */
  onReroll: () => void;
  /** Show the fresh game at another member of the start pool. */
  onStartChange: (startLocationId: string) => void;
  /** Show another row of the opening pool, by its key. */
  onOpeningChange: (openingKey: string) => void;
}

/** The Skills instrument's bundle: who uses which Skill on whom, and each use so far. */
export interface SkillBenchProps {
  data: SkillBenchData;
  /** The running use's script prompts. Null while no use runs. */
  prompts: ScriptPromptStore | null;
  onUserChange: (userId: string) => void;
  onSkillChange: (skillId: string) => void;
  onTargetChange: (targetId: string) => void;
  onOutcomeChange: (outcome: SkillBenchOutcome) => void;
  /** Use the picked Skill once, as a new turn. */
  onUse: () => void;
  /** Go back to the fresh game. */
  onStartOver: () => void;
}

/** The desktop header's placement toggle. Absent on mobile, whose full panel is the sheet either way. */
export interface PlacementControl {
  placement: BenchPlacement;
  onToggle: () => void;
}

/** The Bench Popover's whole contract bar the flask it anchors to, which only the view has. */
export interface BenchPopoverProps {
  open: boolean;
  /** Escape, or a click anywhere but the flask — which owns its own toggle. */
  onClose: () => void;
  issues: IssuesProps;
  onFixRule: (ruleId: string) => void;
  /** The compact way on to the full panel — embedded or docked on desktop, the sheet on mobile. Absent while
   *  the panel is suspended. */
  onOpenPanel?: () => void;
}

/** One bundle per Instrument plus the bench chrome, so adding an Instrument adds a bundle, not a prop row. */
export interface TestBenchProps {
  tab: BenchTab;
  onTabChange: (tab: BenchTab) => void;
  onClose: () => void;
  /** Apply one rule's fix to the world — shared, because a Triggers warning's Fix is the Issues fix. */
  onFixRule: (ruleId: string) => void;
  /** Where this panel sits and how to move it. Absent in the mobile sheet, which has nowhere else to go. */
  placementControl?: PlacementControl;
  issues: IssuesProps;
  lens: LensBarProps;
  triggers: TriggersProps;
  /** What the harness serves from the lens location — the AI Context instrument's whole view-model. */
  aiContext: AiContextData;
  opening: OpeningProps;
  skills: SkillBenchProps;
}
