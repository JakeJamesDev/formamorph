/** A stack frame line in an error's details: `\n    at …`. */
export const STACK_FRAME_RE = /\n[^\S\n]+at\s/;

/** `details` without its stack frame lines, which name the thread or caller that ran the code. */
export const withoutStackFrames = (details: string): string => details.replace(/\n[^\S\n]+at\s.*$/gm, '');
