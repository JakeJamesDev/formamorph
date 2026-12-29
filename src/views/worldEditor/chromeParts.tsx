import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorView } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useSettings } from '@/contexts/SettingsContext';
import { HistoryPill } from '@/components/editor/HistoryPill';
import { SaveSplitButton } from '@/components/editor/SaveSplitButton';
import { TestBenchButton } from '@/components/editor/TestBench';
import { BenchPopover } from '@/components/editor/BenchPopover';
import { FindBarPart } from '@/components/editor/FindBarPart';
import { EditorSectionsBar } from '@/components/editor/EditorSectionsBar';
import { NavRail } from '@/components/NavRail';
import { TutorialPopover } from '@/components/TutorialPopover';
import { Button } from '@/components/ui/button';
import { ModeSelect } from '@/components/ui/mode-select';
import { Tip } from '@/components/ui/tooltip';
import { ActionIcon } from '@/lib/actionIcons';
import { EDITOR_HIDDEN_NOTICE, EDITOR_MODE_DESCRIPTIONS, useEditorMode, type EditorMode } from '@/lib/editorMode';
import { worldUsesAdvancedFeatures } from '@/lib/editorAdvancedData';
import { EDITOR_MODE_TUTORIAL_ID } from '@/lib/tutorials';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { openWorldBlock } from '@/lib/supporterCopy';
import { useIsMobile } from '@/lib/useIsMobile';
import { useTutorialNav, useEditorTabTables } from './editorParts';

/** The controls of the app bar, the mobile header and the section rail. */

const RAIL_STORAGE_KEY = 'formamorph.worldEditor.navRail';

/** "This world has hidden data", as a yes or no. Only Simple mode hides anything. */
function useHasHiddenData(): boolean {
  const { getWorldData, stats, entities, locations, traits, dictionaries, placeholders, worldTools } = useGameData();
  const { advanced } = useEditorMode();
  return !advanced && worldUsesAdvancedFeatures({
    worldOverview: getWorldData().worldOverview, stats, entities, locations, traits, dictionaries, placeholders, tools: worldTools,
  });
}

export function ModeSwitchBody() {
  const { t } = useTranslation('editor');
  const { mode, setMode } = useEditorMode();
  const tutorial = useEditorView('tutorial');
  const tutorialNav = useTutorialNav();
  const { dismissModeNote } = useEditorCommands();
  const touring = useEditorView('touring');
  const hasHiddenData = useHasHiddenData();
  // Using the control is itself the lesson, so it retires the tutorial as surely as the button does.
  const pickMode = (next: EditorMode) => { dismissModeNote(); setMode(next); };
  // The span takes the tip and the tour's focus: a disabled control gets no pointer events or focus of its own.
  return (
    <Tip tip={t(($) => $.editor.worldEditor.endTourToSwitchModes)} disabled={!touring} labelsChild={false}>
      <span
        data-tour-anchor="editor-mode"
        className="inline-flex"
        tabIndex={touring ? 0 : undefined}
        {...targetAttribute('worldEditor', 'editor-mode')}
      >
        <TutorialPopover entry={tutorial?.id === EDITOR_MODE_TUTORIAL_ID ? tutorial : null} nav={tutorialNav}>
          <ModeSelect
            mode={mode}
            onModeChange={pickMode}
            descriptions={EDITOR_MODE_DESCRIPTIONS}
            hiddenNotice={hasHiddenData ? EDITOR_HIDDEN_NOTICE : undefined}
            disabled={touring}
            aria-label={t(($) => $.editor.worldEditor.editorMode)}
          />
        </TutorialPopover>
      </span>
    </Tip>
  );
}
export const ModeSwitch = memo(ModeSwitchBody);

/** Save and its menu. Both modes and both layouts reach Export World here. */
export function SaveStatusButtonBody({ iconOnly = false }: { iconOnly?: boolean }) {
  const { t } = useTranslation('editor');
  const { supporterCopy } = useGameData();
  const commands = useEditorCommands();
  const status = useEditorView('saveStatus');
  const { editorAutoSave, setEditorAutoSave } = useSettings();
  const menu = [{
    label: t(($) => $.editor.worldEditor.exportWorld),
    icon: <ActionIcon.export className="mr-2 h-4 w-4 shrink-0" />,
    onClick: commands.exportWorld,
    disabledTip: openWorldBlock(supporterCopy, 'exportWorld'),
  }, {
    label: t(($) => $.editor.worldEditor.autosave),
    checked: editorAutoSave,
    onClick: () => setEditorAutoSave(!editorAutoSave),
  }];
  return <SaveSplitButton status={status} onSave={() => { void commands.save(); }} menu={menu} iconOnly={iconOnly} />;
}
export const SaveStatusButton = memo(SaveStatusButtonBody);

export function HistoryPartBody({ layout }: { layout?: 'icon' }) {
  const touring = useEditorView('touring');
  return <HistoryPill layout={layout} disabled={touring} />;
}
export const HistoryPart = memo(HistoryPartBody);

/** The flask's first stop is quick triage; the full panel is one button inside it. */
export function BenchButtonBody() {
  const popover = useEditorView('benchPopover');
  const issues = useEditorView('benchPopoverIssues');
  const count = useEditorView('benchCount');
  const newCount = useEditorView('benchNewCount');
  const failed = useEditorView('benchFailed');
  const active = useEditorView('benchActive');
  const { toggleBench } = useEditorCommands();
  const button = <TestBenchButton count={count} newCount={newCount} failed={failed} open={active} onClick={toggleBench} />;
  return (
    <span data-tour-anchor="test-bench" className="inline-flex">
      {popover && issues ? <BenchPopover {...popover} issues={issues}>{button}</BenchPopover> : button}
    </span>
  );
}
export const BenchButton = memo(BenchButtonBody);

export function FindButtonBody() {
  const { t } = useTranslation('editor');
  const { openFind } = useEditorActions();
  return (
    <Tip tip={t(($) => $.editor.worldEditor.findAndReplace)} labelsChild={false}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => openFind(false)}
        aria-label={t(($) => $.editor.worldEditor.findAndReplace)}
        {...targetAttribute('worldEditor', 'find-button')}
      >
        <Search className="h-4 w-4" />
      </Button>
    </Tip>
  );
}
export const FindButton = memo(FindButtonBody);

/** Mobile's floating find bar, while it is open. */
export function FloatingFindBody() {
  const findOpen = useEditorView('findOpen');
  const isMobile = useIsMobile();
  const { navigateToMatch, closeFind } = useEditorActions();
  if (!findOpen || !isMobile) return null;
  return <FindBarPart layout="floating" onNavigate={navigateToMatch} onClose={closeFind} />;
}
export const FloatingFind = memo(FloatingFindBody);

/** Desktop's section rail, the list card's first column. */
export function SectionRailBody({ autoCollapsed }: { autoCollapsed: boolean }) {
  const { t } = useTranslation('editor');
  const { tabGroups } = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  const embedded = useEditorView('benchEmbedded');
  return (
    <NavRail
      label={t(($) => $.editor.worldEditor.editorSections)}
      groups={tabGroups}
      value={activeTab}
      storageKey={RAIL_STORAGE_KEY}
      autoCollapsed={autoCollapsed}
      disabled={embedded}
    />
  );
}
export const SectionRail = memo(SectionRailBody);

/** Mobile's section rail. */
export function SectionsBarPartBody() {
  const { t } = useTranslation('editor');
  const { tabGroups } = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  const [open, setOpen] = useState(false);
  return (
    <EditorSectionsBar
      groups={tabGroups}
      label={t(($) => $.editor.worldEditor.editorSections)}
      bodyId="world-editor-sections"
      value={activeTab}
      open={open}
      onOpenChange={setOpen}
    />
  );
}
export const SectionsBarPart = memo(SectionsBarPartBody);
