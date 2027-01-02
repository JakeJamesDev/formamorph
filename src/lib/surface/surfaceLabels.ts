/**
 * The label the player sees for each surface id. A label comes from the constant that renders it where
 * one exists; the rest are the fixed word of a title that has none, or a generic noun for a dynamic one.
 */
import { CLOSE_APP_TITLE } from '@/lib/leavePrompts';
import { TOUR_STEPS } from '@/lib/authoringTour/steps';
import { FIXED_BROWSE_TAB_LABELS } from '@/lib/browseTabs';
import { FIXED_KIND_LABELS } from '@/lib/catalogKinds';
import { FEEDBACK_BOARD_PROMPT_NAMES } from '@/lib/feedbackPresentation';
import { FIXED_HUB_LABEL, FIXED_OVERVIEW_LABEL, FIXED_PROMPT_LABELS, FIXED_SURFACE_LABELS as PROMPT_SURFACE_LABELS } from '@/lib/promptGroups';
import { BENCH_TABS } from '@/lib/testBench/benchTabs';
import type { SurfaceId } from '@/lib/docs/surfaceMap';
import { FORMAQUESTION_TABS } from '@/components/formaquestion/formaquestionTabs';
import { FORMAQUESTION_SETTINGS_TABS, WIKI_CONFIRM_COPY } from '@/components/formaquestion/formaquestionSettingsTabs';
import { SETTINGS_ENDPOINT_TABS, SETTINGS_TABS } from '@/components/modals/settingsTabs';
import { TOOL_EDIT_TABS } from '@/components/modals/toolsView';
import { DICTIONARY_BOOK_PANEL_TABS } from '@/views/dictionaryBookPanelTabs';
import { PLACEHOLDER_PANEL_TABS } from '@/views/placeholderPanelTabs';
import { DICTIONARY_EDITOR_TABS } from '@/views/dictionaryEditorTabs';
import { DICTIONARY_PANEL_TABS } from '@/views/dictionaryPanelTabs';
import { ENTITY_EDITOR_SUBTABS, ENTITY_EDITOR_TABS, ENTITY_PANEL_TABS } from '@/views/entityPanelTabs';
import { ITEM_PANEL_TABS } from '@/views/itemPanelTabs';
import { EFFECT_PANEL_TABS } from '@/views/effectPanelTabs';
import { SKILL_PANEL_TABS } from '@/views/skillPanelTabs';
import { LOCATION_PANEL_TABS } from '@/views/locationPanelTabs';
import { STAT_PANEL_TABS } from '@/views/statPanelTabs';
import { OVERVIEW_PANEL_TABS } from '@/views/overviewPanelTabs';
import { TRAIT_PANEL_TABS } from '@/views/traitPanelTabs';
import { WORLD_EDITOR_TABS } from '@/views/worldEditorTabs';

/** The ids of one ledger, each with its tab's label. */
function tabsOf(ledger: string, tabs: readonly { value: string; label: string }[]): [string, string][] {
  return tabs.map((tab) => [`${ledger}.${tab.value}`, tab.label]);
}

const ENTRIES: [string, string][] = [
  // Screens and dialogs. A title that changes with the open item shows its kind of item.
  ['mainMenu', 'Main Menu'],
  ['gameViewer', 'Game'],
  ['aiSetup', 'Set up your AI'],
  ['componentUpdates', 'Update Available'],
  ['connectReferences', 'Connect World References'],
  ['dictionaryEditor', 'Dictionary'],
  ['entityEditor', 'Entity'],
  ['exitApp', CLOSE_APP_TITLE],
  ['importComponent', 'Import'],
  ['manageAddons', 'Manage Add-ons'],
  ['memoryManager', 'Memories'],
  ['persona', 'Change Persona'],
  ['replaceSource', 'Replace Source'],
  ['imageReplace', 'Replace Which Image'],
  ['codeRename', 'Update Code References'],
  ['replaceAll', 'Replace All'],
  ['deleteWorldAvatar', 'Delete Avatar'],
  ['deleteMediaEntry', 'Delete From World'],
  ['layeredEditor', 'Edit Layers'],
  ['weatherMaskEditor', 'Weather Mask'],
  ['appearancePreview', 'Preview'],
  ['statAppearancePreview', 'Preview'],
  ['savedElsewhere', 'World Saved in Another Tab'],
  ['deletedElsewhere', 'World Deleted in Another Tab'],
  ['settings', 'Settings'],
  ['worldEditor', 'World Editor'],
  ['worldUpdate', 'Update This World'],
  ['aiContext', 'AI Context'],
  ['mentionReading', 'Mention Reading'],
  ['tts', 'Text to Speech'],
  ['demoAI', "You're Playing on the Demo AI"],
  ['road', 'Formamorph AI Levels'],
  ['storyCard', 'Formamorph AI Card'],
  ['editText', 'Edit Text'],
  ['entity', 'Entity'],
  ['stranger', 'Stranger'],
  ['avatarEdit', 'Edit Avatar'],
  ['item', 'Item'],
  ['enterWorld', 'Enter World'],
  ['errorDetails', 'Error Details'],
  ['imageSetup', 'Image Setup'],
  ['cantFit', 'Formamorph AI'],
  ['cantFitNoLink', 'Formamorph AI'],
  ['cantFitOpening', 'Formamorph AI'],
  ['cantFitOpeningNoLink', 'Formamorph AI'],
  ['cantFitLocation', 'Formamorph AI'],
  ['cantFitLocationNoLink', 'Formamorph AI'],
  ['cantFitEngine', 'Built-In Engine'],
  ['cantFitEndpoint', 'Endpoint'],
  ['export', 'Export story'],
  ['intro', 'Introduction'],
  ['firstRun', 'Emberwatch'],
  ['location', 'Change Location'],
  ['menu', 'Load Game'],
  ['backup', 'Backup & Restore'],
  ['restoreOffer', 'Restore Your Data?'],
  ['unreadableWorlds', "Worlds That Can't Be Read"],
  ['updateRequired', 'Update Formamorph'],
  ['whatsNew', "What's New"],
  ['avatar', 'Avatar Customization'],
  ['modelDetails', 'Avatar'],
  ['community', 'Community Creations'],
  ['publish', 'Publish'],
  ['eventAck', 'Event'],
  ['ageGate', 'Adult Content Ahead'],
  ['auth', 'Login'],
  ['privacyPolicy', 'Privacy Policy'],
  ['credits', 'Credits'],
  ['profileMerge', 'Merge Your Other Data'],
  ['translationNotice', 'New Translation'],
  ['backupReminder', 'Backup Reminder'],
  ['semanticModelNotice', 'Semantic Model Is On'],
  ['usernameRename', 'Choose a New Username'],
  ['profile', 'User Profile'],
  ['deleteAccount', 'Delete Account'],
  ['deletionCancelled', 'Deletion Canceled'],
  ['feedbackHub', 'Feedback'],
  ['corrections', "Correct Formamorph's Text"],
  ['correctionPick', 'Correct Text'],
  ['worldPrompts', 'Custom Prompts'],
  ['likePrompt', 'Like Prompt'],
  ['formaquestion', 'Formaquestion'],
  ['formaquestionSettings', 'Formaquestion Settings'],
  ['formaquestionCompare', 'Compare'],
  ['settingsCompare', 'Compare'],
  ['chipOptions', 'Chip Options'],
  ['helperPrompt', 'Edit Prompt'],
  ['helperPromptCompare', 'Compare'],
  ['formaquestionAiContext', 'AI Context'],
  ['formaquestionWikiConfirm', WIKI_CONFIRM_COPY.title],
  ['designSystemGroupPicker.picker', 'Add To Group'],
  ['designSystemGroupPicker.create', 'Create New Group'],

  // Tabs
  ...tabsOf('settings', SETTINGS_TABS),
  ...tabsOf('settingsEndpoints', SETTINGS_ENDPOINT_TABS.map((tab) => ({ value: tab.route, label: tab.label }))),
  ['settingsEndpoints.engine', 'Built-In Engine'],
  ...tabsOf('settingsToolEdit', TOOL_EDIT_TABS),
  ...Object.entries(FIXED_PROMPT_LABELS).map(([tab, label]): [string, string] => [`settingsPrompts.${tab}`, label]),
  ...Object.entries(PROMPT_SURFACE_LABELS).map(([tab, label]): [string, string] => [`settingsPromptSurfaces.${tab}`, label]),
  ['settingsPromptSurfaces.anatomy', FIXED_HUB_LABEL],
  ['settingsPromptPreset.overview', FIXED_OVERVIEW_LABEL],
  ...tabsOf('worldEditor', WORLD_EDITOR_TABS),
  ...tabsOf('worldEditorLocations', [{ value: 'list', label: 'List' }, { value: 'canvas', label: 'Canvas' }]),
  ...tabsOf('worldEditorOverview', OVERVIEW_PANEL_TABS),
  ...tabsOf('worldEditorEntity', ENTITY_PANEL_TABS),
  ...tabsOf('worldEditorItem', ITEM_PANEL_TABS),
  ...tabsOf('worldEditorEffect', EFFECT_PANEL_TABS),
  ...tabsOf('worldEditorSkill', SKILL_PANEL_TABS),
  ...tabsOf('worldEditorLocation', LOCATION_PANEL_TABS),
  ...tabsOf('worldEditorStat', STAT_PANEL_TABS),
  ...tabsOf('worldEditorTrait', TRAIT_PANEL_TABS),
  ...tabsOf('worldEditorEntry', DICTIONARY_PANEL_TABS),
  ...tabsOf('worldEditorBook', DICTIONARY_BOOK_PANEL_TABS),
  ...tabsOf('worldEditorPlaceholder', PLACEHOLDER_PANEL_TABS),
  ...tabsOf('worldEditorBench', BENCH_TABS),
  ...tabsOf('worldEditorTour', TOUR_STEPS.map((step) => ({ value: step.id, label: step.title }))),
  ...tabsOf('entityEditor', ENTITY_EDITOR_TABS),
  ...tabsOf('entityEditorEntity', ENTITY_EDITOR_SUBTABS),
  ...tabsOf('dictionaryEditor', DICTIONARY_EDITOR_TABS),
  ...tabsOf('dictionaryEditorEntry', DICTIONARY_PANEL_TABS),
  ...tabsOf('formaquestion', FORMAQUESTION_TABS),
  ...tabsOf('formaquestionSettings', FORMAQUESTION_SETTINGS_TABS),
  ...tabsOf('mainMenu', [
    { value: 'worlds', label: FIXED_BROWSE_TAB_LABELS.world.many },
    { value: 'entities', label: FIXED_BROWSE_TAB_LABELS.entity.many },
    { value: 'dictionaries', label: FIXED_BROWSE_TAB_LABELS.dictionary.many },
    { value: 'models', label: FIXED_BROWSE_TAB_LABELS.model.many },
  ]),
  ...(['world', 'entity', 'dictionary', 'model', 'prompt', 'mascot', 'contest'] as const).map((tab): [string, string] => [`community.${tab}`, FIXED_BROWSE_TAB_LABELS[tab].many]),
  ['publish.world', FIXED_KIND_LABELS.world.one],
  ['publish.prompt', FIXED_KIND_LABELS.prompt.one],
  ['feedbackHub.bugs', FEEDBACK_BOARD_PROMPT_NAMES.bug],
  ['feedbackHub.suggestions', FEEDBACK_BOARD_PROMPT_NAMES.suggestion],
  ['feedbackHub.questions', FEEDBACK_BOARD_PROMPT_NAMES.question],
  ['corrections.strings', 'All Text'],
  ['corrections.mine', 'My Corrections'],
  ['corrections.review', 'Review'],
  ['profile.messages', 'Messages'],
  ['profile.notifications', 'Notifications'],
  ['profile.terms', 'Terms'],
  ['profile.settings', 'Settings'],
  ['credits.credits', 'Credits'],
  ['credits.supporters', 'Supporters'],
  ['credits.corrections', 'Text Corrections'],
  ['credits.licenses', 'Licenses'],
  ['profileMerge.offer', 'Merge Offer'],
  ['profileMerge.run', 'Merge Progress'],
  ['profileMerge.result', 'Merge Result'],
  ['eventAck.start', 'Event Start'],
  ['eventAck.end', 'Event End'],
  ['gameViewer.entities', 'Entities'],
  ['gameViewer.notes', 'Notes'],
  ['gameViewer.memory', 'Memory'],
  ['gameViewer.logs', 'Logs'],
  ['gameViewer.stats', 'Stats'],
  ['gameViewer.traits', 'Traits'],
  ['gameViewer.effects', 'Effects'],
  ['gameViewer.skills', 'Skills'],
  ['gameViewer.inventory', 'Inventory'],
  ['gameViewer.location', 'Location'],
  ['gameViewer.options', 'World Options'],
];

/** The label for each surface id the player can have open. */
export const SURFACE_LABELS: Partial<Record<SurfaceId, string>> = Object.fromEntries(ENTRIES);

/** The label for an id. The coverage test fails for an id without one. */
export function surfaceLabel(id: SurfaceId): string {
  return SURFACE_LABELS[id] as string;
}
