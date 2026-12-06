import { i18n } from '@/i18n/instance';

/** The words of the Reset and Compare pair on an editable prompt, and of the dialogs they open. */
export const resetCompareCopy = () => ({
  reset: {
    get label() { return i18n.t(($) => $.game.promptEditor.resetCompare.resetLabel); },
    get hint() { return i18n.t(($) => $.game.promptEditor.resetCompare.resetHint); },
    /** The button's accessible name, and the confirm's title. */
    title: (name: string) => i18n.t(($) => $.game.promptEditor.resetCompare.resetTitle, { name }),
    confirm: (name: string) => i18n.t(($) => $.game.promptEditor.resetCompare.resetConfirm, { name }),
  },
  compare: {
    get label() { return i18n.t(($) => $.game.promptEditor.resetCompare.compareLabel); },
    get hint() { return i18n.t(($) => $.game.promptEditor.resetCompare.compareHint); },
    name: (name: string) => i18n.t(($) => $.game.promptEditor.resetCompare.compareName, { name }),
    title: (name: string) => i18n.t(($) => $.game.promptEditor.resetCompare.compareTitle, { name }),
  },
});
