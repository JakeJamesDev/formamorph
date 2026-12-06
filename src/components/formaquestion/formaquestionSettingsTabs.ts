import { MessageSquareText, Plug, SlidersHorizontal, Wrench } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { MASCOT_BELOW_CAP, isVerticalPlacement, type MascotPlacement, type WindowChrome } from '@/lib/formaquestion/windowBox';
import { DEFAULT_MASCOT_NAME } from '@/lib/formaquestion/mascotPresets';

/** The tabs of Formaquestion Settings, in order. Guarded against the dev-router ledger by `devRouter.test.ts`. */
export const FORMAQUESTION_SETTINGS_TABS = [
  { value: 'general', label: fixedEnglish('General'), icon: SlidersHorizontal },
  { value: 'endpoint', label: fixedEnglish('Endpoint'), icon: Plug },
  { value: 'prompts', label: fixedEnglish('Prompts'), icon: MessageSquareText },
  { value: 'tools', label: fixedEnglish('Tools'), icon: Wrench },
  { value: 'mascot', label: fixedEnglish('Mascot'), icon: ELEMENT_ICONS.mascot },
] as const;

export type FormaquestionSettingsTab = (typeof FORMAQUESTION_SETTINGS_TABS)[number]['value'];

/** The tab's name as the player reads it; the table's `label` stays English for the help prompt. */
export function formaquestionSettingsTabLabel(tab: FormaquestionSettingsTab): string {
  switch (tab) {
    case 'general': return i18n.t(($) => $.help.settings.tabs.general);
    case 'endpoint': return i18n.t(($) => $.help.settings.tabs.endpoint);
    case 'prompts': return i18n.t(($) => $.help.settings.tabs.prompts);
    case 'tools': return i18n.t(($) => $.help.settings.tabs.tools);
    case 'mascot': return i18n.t(($) => $.help.settings.tabs.mascot);
  }
}

/** The Sections bar's groups: one, so the short list draws no splits. Labels read the catalog at call time. */
export const formaquestionSettingsTabGroups = () => [
  { id: 'all', tabs: FORMAQUESTION_SETTINGS_TABS.map((tab) => ({ ...tab, label: formaquestionSettingsTabLabel(tab.value) })) },
];

/** Narrows a dev-router `tab=…` to a tab, or nothing. */
export function asFormaquestionSettingsTab(value: string | undefined): FormaquestionSettingsTab | undefined {
  return FORMAQUESTION_SETTINGS_TABS.find((tab) => tab.value === value)?.value;
}

/** The label and the description of each General row. */
export const GENERAL_COPY = {
  mascot: {
    get label() { return i18n.t(($) => $.help.settings.general.mascot.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.mascot.hint); },
  },
  chatStyle: {
    get label() { return i18n.t(($) => $.help.settings.general.chatStyle.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.chatStyle.hint); },
    get info() { return i18n.t(($) => $.help.settings.general.chatStyle.info); },
    options: [
      { value: 'auto', get label() { return i18n.t(($) => $.help.settings.general.chatStyle.auto); } },
      { value: 'minimal', get label() { return i18n.t(($) => $.help.settings.general.chatStyle.minimal); } },
      { value: 'full', get label() { return i18n.t(($) => $.help.settings.general.chatStyle.full); } },
    ],
  },
  mascotScale: {
    get label() { return i18n.t(($) => $.help.settings.general.mascotScale.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.mascotScale.hint); },
  },
  mascotPosition: {
    get label() { return i18n.t(($) => $.help.settings.general.mascotPosition.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.mascotPosition.hint); },
    get info() {
      return i18n.t(($) => $.help.settings.general.mascotPosition.info, { percent: Math.round(MASCOT_BELOW_CAP * 100) });
    },
    options: [
      { value: 'above', get label() { return i18n.t(($) => $.help.settings.general.mascotPosition.above); } },
      { value: 'below', get label() { return i18n.t(($) => $.help.settings.general.mascotPosition.below); } },
      { value: 'inside', get label() { return i18n.t(($) => $.help.settings.general.mascotPosition.inside); } },
      { value: 'outside', get label() { return i18n.t(($) => $.help.settings.general.mascotPosition.outside); } },
    ],
  },
  scrimOpacity: {
    get label() { return i18n.t(($) => $.help.settings.general.scrimOpacity.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.scrimOpacity.hint); },
  },
  wikiConfirm: {
    get label() { return i18n.t(($) => $.help.settings.general.wikiConfirm.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.wikiConfirm.hint); },
  },
  reasoning: {
    get label() { return i18n.t(($) => $.help.settings.general.reasoning.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.reasoning.hint); },
    get info() { return i18n.t(($) => $.help.settings.general.reasoning.info); },
  },
  answerReveal: {
    get label() { return i18n.t(($) => $.help.settings.general.answerReveal.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.answerReveal.hint); },
  },
  keyword: {
    get label() { return i18n.t(($) => $.help.settings.general.keyword.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.keyword.hint); },
  },
  aiPicks: {
    get label() { return i18n.t(($) => $.help.settings.general.aiPicks.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.aiPicks.hint); },
  },
  semantic: {
    get label() { return i18n.t(($) => $.help.settings.general.semantic.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.semantic.hint); },
  },
  sortQuestions: {
    get label() { return i18n.t(($) => $.help.settings.general.sortQuestions.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.sortQuestions.hint); },
  },
  openScreen: {
    get label() { return i18n.t(($) => $.help.settings.general.openScreen.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.openScreen.hint); },
  },
  readWorld: {
    get label() { return i18n.t(($) => $.help.settings.general.readWorld.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.readWorld.hint); },
  },
  creation: {
    get label() { return i18n.t(($) => $.help.settings.general.creation.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.creation.hint); },
  },
  historyLength: {
    get label() { return i18n.t(($) => $.help.settings.general.historyLength.label); },
    get hint() { return i18n.t(($) => $.help.settings.general.historyLength.hint); },
  },
} as const;

/** The copy of the Open Wiki confirm. `title` stays English for the help prompt; the dialog shows `heading`. */
export const WIKI_CONFIRM_COPY = {
  title: fixedEnglish('Open Wiki'),
  get heading() { return i18n.t(($) => $.help.settings.wikiConfirm.title); },
  /** `page` is the docs page's title, or null for the wiki home. */
  description: (page: string | null) => (page === null
    ? i18n.t(($) => $.help.settings.wikiConfirm.descriptionHome)
    : i18n.t(($) => $.help.settings.wikiConfirm.description, { page })),
  get dontAsk() { return i18n.t(($) => $.help.settings.wikiConfirm.dontAsk); },
  get open() { return i18n.t(($) => $.help.settings.wikiConfirm.open); },
} as const;

/** The copy of the Mascot tab. */
export const MASCOT_COPY = {
  get title() { return i18n.t(($) => $.help.settings.mascot.title); },
  voice: {
    get label() { return i18n.t(($) => $.help.settings.mascot.voice.label); },
    get hint() { return i18n.t(($) => $.help.settings.mascot.voice.hint); },
  },
  preview: {
    get label() { return i18n.t(($) => $.help.settings.mascot.preview.label); },
    get hint() { return i18n.t(($) => $.help.settings.mascot.preview.hint); },
    get info() { return i18n.t(($) => $.help.settings.mascot.preview.info); },
  },
  mask: {
    get label() { return i18n.t(($) => $.help.settings.mascot.mask.label); },
    get move() { return i18n.t(($) => $.help.settings.mascot.mask.move); },
    grips: {
      get nw() { return i18n.t(($) => $.help.settings.mascot.mask.grips.nw); },
      get n() { return i18n.t(($) => $.help.settings.mascot.mask.grips.n); },
      get ne() { return i18n.t(($) => $.help.settings.mascot.mask.grips.ne); },
      get e() { return i18n.t(($) => $.help.settings.mascot.mask.grips.e); },
      get se() { return i18n.t(($) => $.help.settings.mascot.mask.grips.se); },
      get s() { return i18n.t(($) => $.help.settings.mascot.mask.grips.s); },
      get sw() { return i18n.t(($) => $.help.settings.mascot.mask.grips.sw); },
      get w() { return i18n.t(($) => $.help.settings.mascot.mask.grips.w); },
    },
  },
  get idleShown() { return i18n.t(($) => $.help.settings.mascot.idleShown); },
  overlayShown: (layer: string, n: number) => i18n.t(($) => $.help.settings.mascot.overlayShown, { layer, n }),
  showOverlay: (n: number) => i18n.t(($) => $.help.settings.mascot.showOverlay, { n }),
  showLayerOverlay: (layer: string, n: number) => i18n.t(($) => $.help.settings.mascot.showLayerOverlay, { layer, n }),
  get headView() { return i18n.t(($) => $.help.settings.mascot.headView); },
  base: {
    get label() { return i18n.t(($) => $.help.settings.mascot.base.label); },
    get hint() { return i18n.t(($) => $.help.settings.mascot.base.hint); },
  },
  layers: {
    get label() { return i18n.t(($) => $.help.settings.mascot.layers.label); },
    get hint() { return i18n.t(($) => $.help.settings.mascot.layers.hint); },
  },
  get addLayer() { return i18n.t(($) => $.help.settings.mascot.addLayer); },
  get layerName() { return i18n.t(($) => $.help.settings.mascot.layerName); },
  kind: {
    get expression() { return i18n.t(($) => $.help.settings.mascot.kind.expression); },
    get state() { return i18n.t(($) => $.help.settings.mascot.kind.state); },
  },
  get overlays() { return i18n.t(($) => $.help.settings.mascot.overlays); },
  get bundledOverlay() { return i18n.t(($) => $.help.settings.mascot.bundledOverlay); },
  get storedOverlay() { return i18n.t(($) => $.help.settings.mascot.storedOverlay); },
  get supporterOverlay() { return i18n.t(($) => $.help.settings.mascot.supporterOverlay); },
  /** A Supporter-only Mascot this account hasn't installed. */
  locked: {
    get label() { return i18n.t(($) => $.help.settings.mascot.locked.label); },
    get checking() { return i18n.t(($) => $.help.settings.mascot.locked.checking); },
    get installFailed() { return i18n.t(($) => $.help.settings.mascot.locked.installFailed); },
  },
  /** The Patreon Mark's name on a Supporter Mascot's row. */
  get supporterMark() { return i18n.t(($) => $.help.settings.mascot.supporterMark); },
  get removeLayer() { return i18n.t(($) => $.help.settings.mascot.removeLayer); },
  get removeOverlay() { return i18n.t(($) => $.help.settings.mascot.removeOverlay); },
  preset: {
    get label() { return i18n.t(($) => $.help.settings.mascot.preset.label); },
    get hint() { return i18n.t(($) => $.help.settings.mascot.preset.hint, { name: DEFAULT_MASCOT_NAME }); },
    readOnly: (name: string) => i18n.t(($) => $.help.settings.mascot.preset.readOnly, { name }),
    supporterReadOnly: (name: string) => i18n.t(($) => $.help.settings.mascot.preset.supporterReadOnly, { name }),
    /** The header actions' tooltips, by action key. */
    tips: {
      get duplicate() { return i18n.t(($) => $.help.settings.mascot.preset.tips.duplicate); },
      get rename() { return i18n.t(($) => $.help.settings.mascot.preset.tips.rename); },
      get delete() { return i18n.t(($) => $.help.settings.mascot.preset.tips.delete); },
      get import() { return i18n.t(($) => $.help.settings.mascot.preset.tips.import); },
      get export() { return i18n.t(($) => $.help.settings.mascot.preset.tips.export); },
      get publish() { return i18n.t(($) => $.help.settings.mascot.preset.tips.publish); },
      get reset() { return i18n.t(($) => $.help.settings.mascot.preset.tips.reset, { name: DEFAULT_MASCOT_NAME }); },
    },
    get deleteTitle() { return i18n.t(($) => $.help.settings.mascot.preset.deleteTitle); },
    deleteBody: (name: string) => i18n.t(($) => $.help.settings.mascot.preset.deleteBody, { name }),
  },
  card: {
    get importFailed() { return i18n.t(($) => $.help.settings.mascot.card.importFailed); },
    get exportFailed() { return i18n.t(($) => $.help.settings.mascot.card.exportFailed); },
  },
  footer: {
    get save() { return i18n.t(($) => $.help.settings.mascot.footer.save); },
    undo: {
      get label() { return i18n.t(($) => $.help.settings.mascot.footer.undo.label); },
      get tip() { return i18n.t(($) => $.help.settings.mascot.footer.undo.tip); },
    },
    redo: {
      get label() { return i18n.t(($) => $.help.settings.mascot.footer.redo.label); },
      get tip() { return i18n.t(($) => $.help.settings.mascot.footer.redo.tip); },
    },
  },
  get saveFailed() { return i18n.t(($) => $.help.settings.mascot.saveFailed); },
  picks: {
    initial: {
      get label() { return i18n.t(($) => $.help.settings.mascot.picks.initial.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.picks.initial.hint); },
    },
    idle: {
      get label() { return i18n.t(($) => $.help.settings.mascot.picks.idle.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.picks.idle.hint); },
    },
    thinking: {
      get label() { return i18n.t(($) => $.help.settings.mascot.picks.thinking.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.picks.thinking.hint); },
    },
  },
  get noLayer() { return i18n.t(($) => $.help.settings.mascot.noLayer); },
  get missingLayer() { return i18n.t(($) => $.help.settings.mascot.missingLayer); },
  get pickWarning() { return i18n.t(($) => $.help.settings.mascot.pickWarning); },
  transition: {
    mode: {
      get label() { return i18n.t(($) => $.help.settings.mascot.transition.mode.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.transition.mode.hint); },
    },
    modes: {
      get none() { return i18n.t(($) => $.help.settings.mascot.transition.modes.none); },
      get dissolve() { return i18n.t(($) => $.help.settings.mascot.transition.modes.dissolve); },
      get jelly() { return i18n.t(($) => $.help.settings.mascot.transition.modes.jelly); },
    },
    get reducedMotion() { return i18n.t(($) => $.help.settings.mascot.transition.reducedMotion); },
    jelly: {
      durationMs: {
        get label() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.durationMs.label); },
        get hint() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.durationMs.hint); },
      },
      squash: {
        get label() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.squash.label); },
        get hint() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.squash.hint); },
      },
      overshoot: {
        get label() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.overshoot.label); },
        get hint() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.overshoot.hint); },
      },
      settle: {
        get label() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.settle.label); },
        get hint() { return i18n.t(($) => $.help.settings.mascot.transition.jelly.settle.hint); },
      },
    },
    dissolveDuration: {
      get label() { return i18n.t(($) => $.help.settings.mascot.transition.dissolveDuration.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.transition.dissolveDuration.hint); },
    },
    play: {
      get label() { return i18n.t(($) => $.help.settings.mascot.transition.play.label); },
      get hint() { return i18n.t(($) => $.help.settings.mascot.transition.play.hint); },
    },
  },
} as const;

/** The copy of the AI Context dialog. */
export const AI_CONTEXT_COPY = {
  get title() { return i18n.t(($) => $.help.settings.aiContext.title); },
  get export() { return i18n.t(($) => $.help.settings.aiContext.export); },
  get collapseAll() { return i18n.t(($) => $.help.settings.aiContext.collapseAll); },
  get expandAll() { return i18n.t(($) => $.help.settings.aiContext.expandAll); },
  get empty() { return i18n.t(($) => $.help.settings.aiContext.empty); },
  get bare() { return i18n.t(($) => $.help.settings.aiContext.bare); },
  get search() { return i18n.t(($) => $.help.settings.aiContext.search); },
  get query() { return i18n.t(($) => $.help.settings.aiContext.query); },
  get preset() { return i18n.t(($) => $.help.settings.aiContext.preset); },
  get intent() { return i18n.t(($) => $.help.settings.aiContext.intent); },
  get noIntent() { return i18n.t(($) => $.help.settings.aiContext.noIntent); },
  get sourcesOn() { return i18n.t(($) => $.help.settings.aiContext.sourcesOn); },
  get none() { return i18n.t(($) => $.help.settings.aiContext.none); },
  get noScreen() { return i18n.t(($) => $.help.settings.aiContext.noScreen); },
  get focus() { return i18n.t(($) => $.help.settings.aiContext.focus); },
  get lead() { return i18n.t(($) => $.help.settings.aiContext.lead); },
  get merged() { return i18n.t(($) => $.help.settings.aiContext.merged); },
  get sentList() { return i18n.t(($) => $.help.settings.aiContext.sentList); },
  get noRanking() { return i18n.t(($) => $.help.settings.aiContext.noRanking); },
  get sent() { return i18n.t(($) => $.help.settings.aiContext.sent); },
  get route() { return i18n.t(($) => $.help.settings.aiContext.route); },
  customPrompt: {
    get label() { return i18n.t(($) => $.help.settings.aiContext.customPrompt.label); },
    get tip() { return i18n.t(($) => $.help.settings.aiContext.customPrompt.tip); },
  },
  sources: {
    get keyword() { return i18n.t(($) => $.help.settings.aiContext.sources.keyword); },
    get aiPicks() { return i18n.t(($) => $.help.settings.aiContext.sources.aiPicks); },
    get semantic() { return i18n.t(($) => $.help.settings.aiContext.sources.semantic); },
  },
} as const;

/** The copy of the Endpoint tab. */
export const ENDPOINT_COPY = {
  answer: {
    get label() { return i18n.t(($) => $.help.settings.endpoint.answer.label); },
    get description() { return i18n.t(($) => $.help.settings.endpoint.answer.description); },
  },
  pick: {
    get label() { return i18n.t(($) => $.help.settings.endpoint.pick.label); },
    get description() { return i18n.t(($) => $.help.settings.endpoint.pick.description); },
  },
  get followsActive() { return i18n.t(($) => $.help.settings.endpoint.followsActive); },
  get sameAsAnswer() { return i18n.t(($) => $.help.settings.endpoint.sameAsAnswer); },
  sort: {
    get label() { return i18n.t(($) => $.help.settings.endpoint.sort.label); },
    get description() { return i18n.t(($) => $.help.settings.endpoint.sort.description); },
  },
  get sameAsSearch() { return i18n.t(($) => $.help.settings.endpoint.sameAsSearch); },
  create: {
    get label() { return i18n.t(($) => $.help.settings.endpoint.create.label); },
    get description() { return i18n.t(($) => $.help.settings.endpoint.create.description); },
  },
  get presetHint() { return i18n.t(($) => $.help.settings.endpoint.presetHint); },
} as const;

/** The copy of the Prompts tab. */
export const PROMPTS_COPY = {
  preset: {
    get label() { return i18n.t(($) => $.help.settings.prompts.preset.label); },
    get hint() { return i18n.t(($) => $.help.settings.prompts.preset.hint); },
  },
  prompts: {
    answer: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.answer.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.answer.hint); },
      get options() { return i18n.t(($) => $.help.settings.prompts.prompts.answer.options); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.answer.editorTitle); },
    },
    pick: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.pick.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.pick.hint); },
      get options() { return i18n.t(($) => $.help.settings.prompts.prompts.pick.options); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.pick.editorTitle); },
    },
    intent: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.intent.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.intent.hint); },
      get options() { return i18n.t(($) => $.help.settings.prompts.prompts.intent.options); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.intent.editorTitle); },
    },
    create: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.create.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.create.hint); },
      get options() { return i18n.t(($) => $.help.settings.prompts.prompts.create.options); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.create.editorTitle); },
    },
    lookup: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.lookup.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.lookup.hint); },
      get options() { return i18n.t(($) => $.help.settings.prompts.prompts.lookup.options); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.lookup.editorTitle); },
    },
    code: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.code.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.code.hint); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.code.editorTitle); },
    },
    worldEditor: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.worldEditor.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.worldEditor.hint); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.worldEditor.editorTitle); },
    },
    worldGame: {
      get label() { return i18n.t(($) => $.help.settings.prompts.prompts.worldGame.label); },
      get hint() { return i18n.t(($) => $.help.settings.prompts.prompts.worldGame.hint); },
      get editorTitle() { return i18n.t(($) => $.help.settings.prompts.prompts.worldGame.editorTitle); },
    },
  },
  options: {
    get title() { return i18n.t(($) => $.help.settings.prompts.options.title); },
    get temperature() { return i18n.t(($) => $.help.settings.prompts.options.temperature); },
    get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.repetitionPenalty); },
    prompts: {
      answer: {
        get hint() { return i18n.t(($) => $.help.settings.prompts.options.prompts.answer.hint); },
        get temperature() { return i18n.t(($) => $.help.settings.prompts.options.prompts.answer.temperature); },
        get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.prompts.answer.repetitionPenalty); },
      },
      pick: {
        get hint() { return i18n.t(($) => $.help.settings.prompts.options.prompts.pick.hint); },
        get temperature() { return i18n.t(($) => $.help.settings.prompts.options.prompts.pick.temperature); },
        get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.prompts.pick.repetitionPenalty); },
      },
      intent: {
        get hint() { return i18n.t(($) => $.help.settings.prompts.options.prompts.intent.hint); },
        get temperature() { return i18n.t(($) => $.help.settings.prompts.options.prompts.intent.temperature); },
        get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.prompts.intent.repetitionPenalty); },
      },
      create: {
        get hint() { return i18n.t(($) => $.help.settings.prompts.options.prompts.create.hint); },
        get temperature() { return i18n.t(($) => $.help.settings.prompts.options.prompts.create.temperature); },
        get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.prompts.create.repetitionPenalty); },
      },
      lookup: {
        get hint() { return i18n.t(($) => $.help.settings.prompts.options.prompts.lookup.hint); },
        get temperature() { return i18n.t(($) => $.help.settings.prompts.options.prompts.lookup.temperature); },
        get repetitionPenalty() { return i18n.t(($) => $.help.settings.prompts.options.prompts.lookup.repetitionPenalty); },
      },
    },
  },
  readOnly: (name: string) => i18n.t(($) => $.help.settings.prompts.readOnly, { name }),
} as const;

/** The copy of the Tools tab. */
export const TOOLS_COPY = {
  get lookupSummary() { return i18n.t(($) => $.help.settings.tools.lookupSummary); },
  get rollSummary() { return i18n.t(($) => $.help.settings.tools.rollSummary); },
  get codeTestSummary() { return i18n.t(($) => $.help.settings.tools.codeTestSummary); },
  get unsupported() { return i18n.t(($) => $.help.settings.tools.unsupported); },
  get worldText() { return i18n.t(($) => $.help.settings.tools.worldText); },
} as const;

/** The Mascot Position choices a chrome offers: Bubble has no over or under, so it offers Inside and Outside alone. */
export function placementOptions(chrome: WindowChrome): readonly { value: MascotPlacement; label: string }[] {
  return GENERAL_COPY.mascotPosition.options.filter(({ value }) => chrome !== 'bubble' || !isVerticalPlacement(value));
}
