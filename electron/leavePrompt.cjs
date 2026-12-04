// Window close with unsaved world edits. The page cancels the unload with a beforeunload handler. A browser
// shows its own prompt for that; Electron shows nothing, and with no listener the window silently refuses to
// close. This handler asks, and lets the unload through when the author confirms.

/** The prompt's message box options, in the shell's current language. */
function leavePromptOptions(text) {
  return {
    type: 'question',
    title: text.t(($) => $.shell.leavePrompt.title),
    message: text.t(($) => $.shell.leavePrompt.message),
    detail: text.t(($) => $.shell.leavePrompt.detail),
    buttons: [text.t(($) => $.shell.leavePrompt.leave), text.t(($) => $.shell.leavePrompt.stay)],
    defaultId: 1,
    cancelId: 1,
  };
}

/**
 * `will-prevent-unload` listener. The event needs a synchronous answer, so the dialog is the sync form.
 * `preventDefault` ignores the page's cancel and lets the window close; Stay leaves it alone.
 */
function confirmLeave(win, dialog, text) {
  return (event) => {
    const choice = dialog.showMessageBoxSync(win, leavePromptOptions(text));
    if (choice === 0) event.preventDefault();
  };
}

module.exports = { confirmLeave, leavePromptOptions };
