/** Classes of a prompt's Reset and Compare buttons. `sm` fits a label row; `default` fits a modal footer. */
export const PROMPT_BUTTON_SIZE = {
  default: { button: 'gap-2', icon: 'h-4 w-4' },
  sm: { button: 'h-7 gap-1 px-2', icon: 'h-3.5 w-3.5' },
} as const;

export type PromptButtonSize = keyof typeof PROMPT_BUTTON_SIZE;
