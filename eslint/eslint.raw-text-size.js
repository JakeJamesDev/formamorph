// Raw Tailwind size utilities say how big text is, never what it is — so `text-xs` reads the same on a
// hint and on a deliberately compact control, and the two can't be told apart or retuned separately.
// The role-named scale in tailwind.config.js replaces them; density lives on a control's `size` variant.
const RAW_TEXT_SIZE = String.raw`\btext-(xs|sm|base|lg|[2-9]?xl)\b`
const RAW_TEXT_SIZE_MESSAGE =
  'Raw Tailwind text sizes are not allowed here. Use a role token (text-body/label/helper/meta/title/heading/display), or a control size variant (e.g. <Input size="sm">) when the intent is density.'

/** `no-restricted-syntax` entries for raw text sizes; a block that sets that rule again on the same files repeats these. */
export const RAW_TEXT_SIZE_SELECTORS = [
  {
    selector: `JSXAttribute[name.name="className"] Literal[value=/${RAW_TEXT_SIZE}/]`,
    message: RAW_TEXT_SIZE_MESSAGE,
  },
  {
    selector: `JSXAttribute[name.name="className"] TemplateElement[value.raw=/${RAW_TEXT_SIZE}/]`,
    message: RAW_TEXT_SIZE_MESSAGE,
  },
]

/** The files the root config checks raw text sizes in. */
export const RAW_TEXT_SIZE_FILES = 'src/**/*.tsx'
