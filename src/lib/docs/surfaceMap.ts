/**
 * Every player-facing screen, dialog and tab, tied to the docs heading that explains it. Ids come from the
 * dev-router registry: a screen or dialog is its bare name (`settings`), a tab is `<ledger key>.<tab>`.
 */
import { DEV_MODAL_TABS, DEV_MODALS, DEV_PANE_MODALS, DEV_VIEWS, type DevModal, type DevView } from '@/lib/devRoutes';
import type { DocTarget } from './docsLinks';

type TabLedger = typeof DEV_MODAL_TABS;
type TabKey = keyof TabLedger;
type TabId = { [K in TabKey]: `${K}.${TabLedger[K][number]}` }[TabKey];

/** One screen, dialog or tab the player can have open. */
export type SurfaceId = DevView | DevModal | TabId;

/** Every tab id of one ledger entry, in ledger order. */
function tabsOf<K extends TabKey>(key: K): TabId[] {
  return (DEV_MODAL_TABS[key] as readonly string[]).map((tab) => `${key}.${tab}` as TabId);
}

export const SURFACE_IDS: readonly SurfaceId[] = [
  ...DEV_VIEWS,
  ...DEV_MODALS,
  ...(Object.keys(DEV_MODAL_TABS) as TabKey[]).flatMap(tabsOf),
];

/** Why players never see a surface: staff tools, or a dev-only view. */
export type SurfaceExclusionReason = 'staff' | 'dev';

function excludeAll(ids: readonly SurfaceId[], reason: SurfaceExclusionReason) {
  return Object.fromEntries(ids.map((id) => [id, reason])) as Partial<Record<SurfaceId, SurfaceExclusionReason>>;
}

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- surface ids, exclusion reasons, wiki page and anchor ids */
/** Surfaces players never see. They need no docs section. */
export const SURFACE_EXCLUSIONS: Partial<Record<SurfaceId, SurfaceExclusionReason>> = {
  ...excludeAll(['adminPanel', 'likers'], 'staff'),
  ...excludeAll(
    [...tabsOf('adminPanel'), ...tabsOf('adminPanelEvents'), ...tabsOf('adminPanelPolicies'), ...tabsOf('adminPanelFeedback'),
      ...tabsOf('adminPanelModeration')],
    'staff',
  ),
  ...excludeAll(['designSystem', 'modifierDisplay', ...tabsOf('modifierDisplay'), 'mentionReading', 'scriptPrompt', ...tabsOf('scriptPrompt'), ...tabsOf('gameViewerAttach'), ...tabsOf('gameViewerAllowance'), ...tabsOf('worldEditorHistory'), ...tabsOf('whatsNew'), ...tabsOf('correctionPick'), ...tabsOf('worldPromptAnatomy'), 'cantFit', 'cantFitNoLink', 'cantFitOpening', 'cantFitOpeningNoLink', 'cantFitLocation', 'cantFitLocationNoLink', 'cantFitEngine', 'cantFitEndpoint'], 'dev'),
  ...excludeAll(DEV_PANE_MODALS, 'dev'),
};

const ENTITY_OWNED_PLACEHOLDERS: Required<DocTarget> = {
  page: 'World-Editor-Placeholders',
  anchor: 'placeholders-that-belong-to-an-entity-or-a-dictionary',
};
const ENTITY_OPENINGS: Required<DocTarget> = { page: 'World-Editor-Openings', anchor: 'entity-openings' };
// One table row per prompt says what it does in a turn and when it shows.
const THE_PROMPTS: Required<DocTarget> = { page: 'Prompts', anchor: 'the-prompts' };
const community = (anchor: string): Required<DocTarget> => ({ page: 'Community-Creations', anchor });
const PUBLISH_DIALOG = community('the-publish-dialog');
const EVENT_POSTERS = community('event-posters-and-banners');
const account = (anchor: string): Required<DocTarget> => ({ page: 'Account', anchor });
const USER_PROFILE = account('the-user-profile-dialog');
const ACCOUNT_DELETION = account('account-deletion');
const THE_FORMAMORPH_AI_OFFER: Required<DocTarget> = { page: 'How-to-Play', anchor: 'the-formamorph-ai-offer' };
const THE_FEEDBACK_WINDOW: Required<DocTarget> = { page: 'Feedback', anchor: 'the-feedback-window' };
const CORRECT_TEXT: Required<DocTarget> = { page: 'Feedback', anchor: 'correct-formamorphs-text' };
const THE_LIBRARY_TABS: Required<DocTarget> = { page: 'Library', anchor: 'the-library-tabs' };
const THE_GROUP_DIALOGS: Required<DocTarget> = { page: 'Library', anchor: 'the-group-dialogs' };
const formaquestionSettings = (anchor: string): Required<DocTarget> => ({ page: 'Formaquestion-Settings', anchor });

/** The docs heading for each player-facing surface. */
export const SURFACE_MAP: Partial<Record<SurfaceId, Required<DocTarget>>> = {
  aiSetup: { page: 'Connect-Your-Own-AI', anchor: 'the-set-up-your-ai-dialog' },
  componentUpdates: { page: 'LinkedContent', anchor: 'update-available' },
  connectReferences: { page: 'LinkedContent', anchor: 'connect-world-references' },
  dictionaryEditor: { page: 'World-Editor-Dictionary', anchor: 'in-the-library' },
  entityEditor: { page: 'World-Editor-Entities', anchor: 'in-the-library' },
  credits: { page: 'How-to-Play', anchor: 'credits' },
  'credits.credits': { page: 'How-to-Play', anchor: 'credits' },
  'credits.supporters': { page: 'How-to-Play', anchor: 'credits' },
  'credits.corrections': { page: 'How-to-Play', anchor: 'credits' },
  'credits.licenses': { page: 'How-to-Play', anchor: 'credits' },
  exitApp: { page: 'Install-on-Android', anchor: '\u{FE0F}-the-back-button' },
  importComponent: { page: 'LinkedContent', anchor: 'importing-an-entity-or-dictionary-file' },
  manageAddons: { page: 'LinkedContent', anchor: 'manage-add-ons' },
  memoryManager: { page: 'Memory', anchor: 'the-memory-manager' },
  persona: { page: 'Personas', anchor: 'change-it-in-game' },
  replaceSource: { page: 'LinkedContent', anchor: 'the-three-repairs' },
  imageReplace: { page: 'World-Editor-Entities', anchor: 'images-and-models' },
  codeRename: { page: 'Scripts-Reference', anchor: 'accessing-other-stats' },
  replaceAll: { page: 'WorldEditor', anchor: 'find-and-replace' },
  deleteWorldAvatar: { page: 'World-Editor-Overview', anchor: '-world-editor-overview' },
  deleteMediaEntry: { page: 'World-Editor-Entities', anchor: 'image-slots' },
  layeredEditor: { page: 'World-Editor-Media', anchor: 'layered-images' },
  weatherMaskEditor: { page: 'World-Editor-Locations', anchor: 'paint-a-weather-mask' },
  appearancePreview: { page: 'World-Editor-Traits', anchor: 'preview' },
  statAppearancePreview: { page: 'World-Editor-Stats', anchor: 'preview' },
  savedElsewhere: { page: 'WorldEditor', anchor: 'editing-in-two-tabs' },
  deletedElsewhere: { page: 'WorldEditor', anchor: 'editing-in-two-tabs' },
  settings: { page: 'Settings', anchor: '\u{FE0F}-settings' },
  worldEditor: { page: 'WorldEditor', anchor: '\u{FE0F}-world-editor' },
  worldUpdate: { page: 'LinkedContent', anchor: 'update-this-world' },

  aiContext: { page: 'How-to-Play', anchor: 'the-ai-context-inspector' },
  tts: { page: 'How-to-Play', anchor: 'how-to-read-a-turn-aloud' },
  demoAI: { page: 'How-to-Play', anchor: 'the-demo-ai-notice' },
  road: THE_FORMAMORPH_AI_OFFER,
  storyCard: THE_FORMAMORPH_AI_OFFER,
  editText: { page: 'How-to-Play', anchor: 'how-to-edit-narration' },
  entity: { page: 'How-to-Play', anchor: 'the-entity-dialog' },
  stranger: { page: 'How-to-Play', anchor: 'the-stranger-dialog' },
  avatarEdit: { page: 'Avatars', anchor: 'how-to-edit-your-avatar-during-a-game' },
  item: { page: 'How-to-Play', anchor: 'the-item-dialog' },
  enterWorld: { page: 'Starting-a-Game', anchor: 'the-enter-world-dialog' },
  errorDetails: { page: 'How-to-Play', anchor: 'error-details' },
  imageSetup: { page: 'Image-Generation', anchor: 'providers' },
  export: { page: 'How-to-Play', anchor: 'how-to-export-the-story' },
  gameViewer: { page: 'How-to-Play', anchor: 'the-game-screen' },
  intro: { page: 'Starting-a-Game', anchor: 'the-welcome-animation' },
  firstRun: { page: 'Starting-a-Game', anchor: 'the-first-step' },
  likePrompt: { page: 'How-to-Play', anchor: 'the-like-prompt' },
  location: { page: 'How-to-Play', anchor: 'the-change-location-dialog' },

  // `menu` is the main menu's Load Game dialog.
  menu: { page: 'Saves-and-Backup', anchor: 'the-load-game-dialog' },
  backup: { page: 'Saves-and-Backup', anchor: 'the-backup--restore-dialog' },
  restoreOffer: { page: 'Saves-and-Backup', anchor: 'the-restore-your-data-dialog' },
  profileMerge: { page: 'Saves-and-Backup', anchor: 'the-merge-your-other-data-dialog' },
  'profileMerge.offer': { page: 'Saves-and-Backup', anchor: 'the-merge-your-other-data-dialog' },
  'profileMerge.run': { page: 'Saves-and-Backup', anchor: 'the-merge-your-other-data-dialog' },
  'profileMerge.result': { page: 'Saves-and-Backup', anchor: 'the-merge-your-other-data-dialog' },
  unreadableWorlds: { page: 'Saves-and-Backup', anchor: 'when-a-world-cant-be-read' },
  updateRequired: { page: 'Saves-and-Backup', anchor: 'the-update-required-dialog' },
  whatsNew: { page: 'Saves-and-Backup', anchor: 'whats-new' },
  mainMenu: { page: 'Library', anchor: '-library' },
  ...Object.fromEntries(tabsOf('mainMenu').map((id) => [id, THE_LIBRARY_TABS])),
  // The group picker ledger opens the library's production Groups dialogs.
  ...Object.fromEntries(tabsOf('designSystemGroupPicker').map((id) => [id, THE_GROUP_DIALOGS])),

  'gameViewer.entities': { page: 'Entities', anchor: '-entities-in-game' },
  'gameViewer.notes': { page: 'How-to-Play', anchor: 'notes' },
  'gameViewer.memory': { page: 'Memory', anchor: 'the-memory-tab' },
  'gameViewer.logs': { page: 'How-to-Play', anchor: 'logs' },
  'gameViewer.stats': { page: 'How-to-Play', anchor: 'the-right-panel' },
  'gameViewer.traits': { page: 'How-to-Play', anchor: 'the-right-panel' },
  'gameViewer.effects': { page: 'How-to-Play', anchor: 'the-right-panel' },
  'gameViewer.skills': { page: 'How-to-Play', anchor: 'the-right-panel' },
  'gameViewer.inventory': { page: 'How-to-Play', anchor: 'how-to-use-your-inventory' },
  'gameViewer.location': { page: 'How-to-Play', anchor: 'the-right-panel' },
  'gameViewer.options': { page: 'How-to-Play', anchor: 'how-to-change-a-world-option' },
  'gameViewerLayout.pages': { page: 'How-to-Play', anchor: 'narration-layout' },
  'gameViewerLayout.chat': { page: 'How-to-Play', anchor: 'narration-layout' },

  'settings.display': { page: 'Settings', anchor: 'display' },
  'settings.output': { page: 'Settings', anchor: 'output' },
  'settings.endpoints': { page: 'Endpoint-Settings', anchor: '-endpoint-settings' },
  'settings.data': { page: 'Settings', anchor: 'data' },
  'settingsEndpoints.text': { page: 'Endpoint-Settings', anchor: 'text' },
  'settingsEndpoints.image': { page: 'Endpoint-Settings', anchor: 'image' },
  'settingsEndpoints.tagPrompt': { page: 'Endpoint-Settings', anchor: 'tag-prompt' },
  'settingsEndpoints.engine': { page: 'Endpoint-Settings', anchor: 'built-in-engine' },

  'settings.prompts': { page: 'Prompts', anchor: '-prompts' },
  settingsCompare: { page: 'Prompts', anchor: '-prompts' },
  chipOptions: { page: 'Prompt-Chips', anchor: 'chip-options' },
  helperPrompt: { page: 'World-Editor-Entities', anchor: 'how-to-change-what-a-button-writes' },
  helperPromptCompare: { page: 'World-Editor-Entities', anchor: 'how-to-change-what-a-button-writes' },
  worldPrompts: { page: 'Prompts', anchor: 'world-prompts-and-the-diff-viewer' },
  ...Object.fromEntries(tabsOf('settingsPrompts').map((id) => [id, THE_PROMPTS])),
  'settingsPromptPreset.overview': { page: 'Prompts', anchor: 'the-overview' },
  'settingsPromptSurfaces.anatomy': { page: 'Prompts', anchor: 'anatomy' },
  'settingsPromptSurfaces.system': { page: 'Prompts', anchor: 'system-prompt' },
  'settingsPromptSurfaces.user': { page: 'Prompts', anchor: 'user-message' },
  'settingsPromptSurfaces.messages': { page: 'Prompts', anchor: 'messages' },
  'settingsPromptSurfaces.options': { page: 'Prompts', anchor: 'options' },
  'settings.tools': { page: 'Tools', anchor: '-tools' },
  'settingsToolEdit.definition': { page: 'Tools', anchor: 'definition' },
  'settingsToolEdit.parameters': { page: 'Tools', anchor: 'parameters' },
  'settingsToolEdit.handler': { page: 'Tools', anchor: 'handler' },
  'settingsToolEdit.tryIt': { page: 'Tools', anchor: 'try-it' },

  community: community('opening-community-creations'),
  // One table row per tab says what it holds.
  ...Object.fromEntries(tabsOf('community').map((id) => [id, community('the-tabs')])),
  'community.contest': community('contests'),
  publish: PUBLISH_DIALOG,
  'publish.world': PUBLISH_DIALOG,
  'publish.prompt': community('publishing-a-prompt-preset'),
  eventAck: EVENT_POSTERS,
  ...Object.fromEntries(tabsOf('eventAck').map((id) => [id, EVENT_POSTERS])),
  ageGate: community('the-adult-content-warning'),
  auth: account('login-and-register'),
  privacyPolicy: account('the-privacy-policy'),
  usernameRename: account('choose-a-new-username'),
  profile: USER_PROFILE,
  'profile.messages': USER_PROFILE,
  'profile.notifications': community('the-follow-feed'),
  'profile.terms': community('publishing-terms'),
  'profile.settings': USER_PROFILE,
  deleteAccount: ACCOUNT_DELETION,
  deletionCancelled: ACCOUNT_DELETION,
  feedbackHub: THE_FEEDBACK_WINDOW,
  ...Object.fromEntries(tabsOf('feedbackHub').map((id) => [id, THE_FEEDBACK_WINDOW])),
  corrections: CORRECT_TEXT,
  ...Object.fromEntries(tabsOf('corrections').map((id) => [id, CORRECT_TEXT])),
  translationNotice: { page: 'Feedback', anchor: 'new-translations' },
  backupReminder: { page: 'Saves-and-Backup', anchor: 'backup-reminder' },
  semanticModelNotice: { page: 'Settings', anchor: 'the-semantic-model-notice' },
  correctionPick: CORRECT_TEXT,

  'worldEditor.overview': { page: 'World-Editor-Overview', anchor: '-world-editor-overview' },
  'worldEditorOverview.details': { page: 'World-Editor-Overview', anchor: 'the-right-column-details' },
  'worldEditorOverview.prompts': { page: 'World-Editor-Overview', anchor: 'the-right-column-custom-prompts' },
  'worldEditor.openings': { page: 'World-Editor-Openings', anchor: '-world-editor-openings' },
  'worldEditor.media': { page: 'World-Editor-Media', anchor: '-world-editor-media' },
  'worldEditor.stats': { page: 'World-Editor-Stats', anchor: '-world-editor-stats' },
  'worldEditor.entities': { page: 'World-Editor-Entities', anchor: '-world-editor-entities' },
  'worldEditor.items': { page: 'World-Editor-Items', anchor: '-world-editor-items' },
  'worldEditor.locations': { page: 'World-Editor-Locations', anchor: '\u{FE0F}-world-editor-locations' },
  'worldEditor.traits': { page: 'World-Editor-Traits', anchor: '-world-editor-traits' },
  'worldEditor.effects': { page: 'World-Editor-Effects', anchor: '-world-editor-effects' },
  'worldEditor.skills': { page: 'World-Editor-Skills', anchor: '-world-editor-skills' },
  'worldEditor.options': { page: 'World-Editor-Options', anchor: '-world-editor-options' },
  'worldEditor.dictionary': { page: 'World-Editor-Dictionary', anchor: '-world-editor-dictionary' },
  'worldEditor.placeholders': { page: 'World-Editor-Placeholders', anchor: '-world-editor-placeholders' },
  'worldEditor.scripts': { page: 'ScriptsGuide', anchor: 'how-to-review-every-script-in-one-place' },
  'worldEditor.tools': { page: 'Tools', anchor: 'how-to-add-a-tool-to-a-world' },

  'worldEditorLocations.list': { page: 'World-Editor-Locations', anchor: 'list-and-canvas' },
  'worldEditorLocations.canvas': { page: 'World-Editor-Locations', anchor: 'list-and-canvas' },
  'worldEditorEntity.profile': { page: 'World-Editor-Entities', anchor: 'the-panel' },
  'worldEditorEntity.descriptions': { page: 'World-Editor-Entities', anchor: 'descriptions-and-summaries' },
  'worldEditorEntity.traits': { page: 'World-Editor-Traits', anchor: 'entity-traits' },
  'worldEditorEntity.stats': { page: 'World-Editor-Entities', anchor: 'entity-stats' },
  'worldEditorEntity.placeholders': ENTITY_OWNED_PLACEHOLDERS,
  'worldEditorEntity.items': { page: 'World-Editor-Items', anchor: 'starting-items' },
  'worldEditorEntity.skills': { page: 'World-Editor-Skills', anchor: 'give-a-skill-to-an-entity' },
  'worldEditorEntity.presence': { page: 'World-Editor-Entities', anchor: 'presence' },
  'worldEditorEntity.openings': ENTITY_OPENINGS,
  'worldEditorItem.profile': { page: 'World-Editor-Items', anchor: 'the-panel' },
  'worldEditorItem.descriptions': { page: 'World-Editor-Items', anchor: 'the-panel' },
  'worldEditorItem.properties': { page: 'World-Editor-Items', anchor: 'properties' },
  'worldEditorItem.effects': { page: 'World-Editor-Items', anchor: 'modifiers' },
  'worldEditorItem.requirements': { page: 'World-Editor-Items', anchor: 'requirements' },
  'worldEditorItem.scripts': { page: 'World-Editor-Items', anchor: 'scripts' },
  'worldEditorItem.placeholders': { page: 'World-Editor-Items', anchor: 'the-panel' },
  'worldEditorEffect.profile': { page: 'World-Editor-Effects', anchor: 'profile' },
  'worldEditorEffect.changes': { page: 'World-Editor-Effects', anchor: 'modifiers' },
  'worldEditorEffect.scripts': { page: 'World-Editor-Effects', anchor: 'scripts' },
  'worldEditorSkill.profile': { page: 'World-Editor-Skills', anchor: 'profile' },
  'worldEditorSkill.use': { page: 'World-Editor-Skills', anchor: 'use' },
  'worldEditorSkill.results': { page: 'World-Editor-Skills', anchor: 'results' },
  'worldEditorSkill.scripts': { page: 'World-Editor-Skills', anchor: 'scripts' },
  'worldEditorLocation.details': { page: 'World-Editor-Locations', anchor: 'the-panel' },
  'worldEditorLocation.presence': { page: 'World-Editor-Locations', anchor: 'entities' },
  'worldEditorLocation.connections': { page: 'World-Editor-Locations', anchor: 'connections' },
  'worldEditorLocation.items': { page: 'World-Editor-Items', anchor: 'starting-items' },
  'worldEditorLocation.media': { page: 'World-Editor-Locations', anchor: 'media' },
  'worldEditorLocation.pins': { page: 'World-Editor-Locations', anchor: 'placeholder-pins' },
  'worldEditorLocation.openings': { page: 'World-Editor-Openings', anchor: 'location-openings' },
  'worldEditorStat.details': { page: 'World-Editor-Stats', anchor: 'the-fields' },
  'worldEditorStat.appearance': { page: 'World-Editor-Stats', anchor: 'appearance' },
  'worldEditorStat.descriptors': { page: 'World-Editor-Stats', anchor: 'stat-descriptors' },
  'worldEditorStat.code': { page: 'World-Editor-Stats', anchor: 'scripts' },
  'worldEditorTrait.details': { page: 'World-Editor-Traits', anchor: 'the-panel' },
  'worldEditorTrait.availability': { page: 'World-Editor-Traits', anchor: 'availability' },
  'worldEditorTrait.appearance': { page: 'World-Editor-Traits', anchor: 'sliders' },
  'worldEditorTrait.stats': { page: 'World-Editor-Traits', anchor: 'stat-changes' },
  'worldEditorTrait.pins': { page: 'World-Editor-Traits', anchor: 'placeholder-pins' },
  'worldEditorTrait.scripts': { page: 'World-Editor-Traits', anchor: 'scripts' },
  'worldEditorEntry.details': { page: 'World-Editor-Dictionary', anchor: 'details' },
  'worldEditorEntry.matching': { page: 'World-Editor-Dictionary', anchor: 'matching' },
  'worldEditorBook.details': { page: 'World-Editor-Dictionary', anchor: 'books' },
  'worldEditorBook.placeholders': ENTITY_OWNED_PLACEHOLDERS,
  'worldEditorPlaceholder.details': { page: 'World-Editor-Placeholders', anchor: 'the-panel' },
  'worldEditorPlaceholder.pins': { page: 'World-Editor-Placeholders', anchor: 'pins' },

  'entityEditor.entity': { page: 'World-Editor-Entities', anchor: 'in-the-library' },
  'entityEditor.traits': { page: 'World-Editor-Entities', anchor: 'in-the-library' },
  'entityEditor.stats': { page: 'World-Editor-Entities', anchor: 'in-the-library' },
  'entityEditor.placeholders': ENTITY_OWNED_PLACEHOLDERS,
  'entityEditorEntity.profile': { page: 'World-Editor-Entities', anchor: 'the-panel' },
  'entityEditorEntity.descriptions': { page: 'World-Editor-Entities', anchor: 'descriptions-and-summaries' },
  'entityEditorEntity.openings': ENTITY_OPENINGS,
  'dictionaryEditor.overview': { page: 'World-Editor-Dictionary', anchor: 'in-the-library' },
  'dictionaryEditor.dictionary': { page: 'World-Editor-Dictionary', anchor: 'in-the-library' },
  'dictionaryEditor.placeholders': ENTITY_OWNED_PLACEHOLDERS,
  'dictionaryEditorEntry.details': { page: 'World-Editor-Dictionary', anchor: 'details' },
  'dictionaryEditorEntry.matching': { page: 'World-Editor-Dictionary', anchor: 'matching' },

  'worldEditorBench.issues': { page: 'Test-Bench', anchor: 'issues' },
  'worldEditorBench.triggers': { page: 'Test-Bench', anchor: 'triggers' },
  'worldEditorBench.aiContext': { page: 'Test-Bench', anchor: 'ai-context' },
  'worldEditorBench.opening': { page: 'Test-Bench', anchor: 'opening' },
  'worldEditorBench.skills': { page: 'Test-Bench', anchor: 'skills' },
  ...Object.fromEntries(tabsOf('worldEditorTour').map((id) => [id, { page: 'WorldEditor', anchor: 'the-authoring-tour' }])),

  formaquestion: { page: 'Formaquestion', anchor: 'the-window' },
  'formaquestion.ask': { page: 'Formaquestion', anchor: 'ask' },
  'formaquestion.search': { page: 'Formaquestion', anchor: 'search' },
  'formaquestion.guide': { page: 'Formaquestion', anchor: 'guide' },
  formaquestionSettings: formaquestionSettings('\u{FE0F}-formaquestion-settings'),
  formaquestionCompare: formaquestionSettings('prompts'),
  formaquestionAiContext: { page: 'Formaquestion', anchor: 'ai-context' },
  formaquestionWikiConfirm: { page: 'Formaquestion', anchor: 'the-wiki-confirm' },
  'formaquestionSettings.general': formaquestionSettings('general'),
  'formaquestionSettings.endpoint': formaquestionSettings('endpoint'),
  'formaquestionSettings.prompts': formaquestionSettings('prompts'),
  'formaquestionSettings.tools': formaquestionSettings('tools'),
  'formaquestionSettings.mascot': { page: 'Formaquestion-Mascot', anchor: '-formaquestion-mascot' },

  avatar: { page: 'Avatars', anchor: 'avatar-customization' },
  modelDetails: { page: 'Avatars', anchor: 'the-avatar-details-dialog' },
};
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */
