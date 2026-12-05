import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type RefObject } from 'react';
import { Streamdown, defaultRehypePlugins, defaultRemarkPlugins } from 'streamdown';
import { createCodePlugin } from '@streamdown/code';
import { markdownCodeThemes } from '@/lib/markdownCodeTheme';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import remarkFlexibleMarkers from 'remark-flexible-markers';
import { remarkSubSuper } from '@/lib/remarkSubSuper';
import { remarkNoIndentedCode } from '@/lib/remarkNoIndentedCode';
import { rehypePreviewTint } from '@/lib/previewTint';
import { rehypeQuoteSpans, paintLateQuoteColors, type QuoteSpeakerSource } from '@/lib/rehypeQuoteSpans';
import { getRevealTiming, type RevealTiming } from '@/lib/revealTimingStore';
import { cn } from '@/lib/utils';
import { ExternalLinkDialog } from './ExternalLinkDialog';
import 'streamdown/styles.css';

// `singleTilde: false` hands `~x~` to remarkSubSuper (subscript); GFM keeps `~~strike~~`.
// The marker plugin is Obsidian's `==highlight==`, plus `=r=…==` for a color key; `remove` drops an empty
// marker rather than leaving a hollow mark for the stylesheet to paint. Styling lives in index.css against
// the classes it emits. `codeMeta` is Streamdown's: it hands a fence's info string after the language to the
// block renderer.
type RemarkPlugins = NonNullable<ComponentProps<typeof Streamdown>['remarkPlugins']>;
/** One remark plugin, or a plugin and its options. */
export type RemarkPlugin = RemarkPlugins[number];

const REMARK_PLUGINS: RemarkPlugins = [
  [remarkGfm, { singleTilde: false }],
  remarkNoIndentedCode,
  remarkBreaks,
  remarkSubSuper,
  // eslint-disable-next-line no-restricted-syntax -- a remark plugin option
  [remarkFlexibleMarkers, { actionForEmptyContent: 'remove' }],
  defaultRemarkPlugins.codeMeta,
];

/** Where `links` joins the chain: after the parser extensions, ahead of `remarkBreaks` and the transformers
 *  that rebuild text nodes, since it reads source offsets. */
const LINKS_AT = REMARK_PLUGINS.indexOf(remarkBreaks);
const remarkPluginsWith = (links: RemarkPlugin): RemarkPlugins =>
  [...REMARK_PLUGINS.slice(0, LINKS_AT), links, ...REMARK_PLUGINS.slice(LINKS_AT)];

// Streamdown boxes every table in a bordered card inside a second bordered scroller. Our markdown
// surfaces are already panels, so that reads as a box in a box. Keep the scroller and the solid fill
// that sets rows off against a translucent panel; drop the borders. Cells opt out of the root's
// `overflow-wrap: anywhere`, which drops a column's min-content to one letter and splits short words.
// Streamdown ships no highlighter of its own; the code plugin supplies Shiki, themed off the app's
// palette so a fence matches the stat-code editor.
const PLUGINS: ComponentProps<typeof Streamdown>['plugins'] = {
  code: createCodePlugin({ themes: markdownCodeThemes }),
};

/** Streamdown memoizes on this object's identity, so it stays a module constant. */
const LINK_SAFETY: ComponentProps<typeof Streamdown>['linkSafety'] = {
  enabled: true,
  renderModal: (props) => <ExternalLinkDialog {...props} />,
};

/** The fields of Streamdown's sanitize schema we extend. It ships as an opaque plugin tuple. */
interface SanitizeSchema { tagNames?: string[]; attributes?: Record<string, unknown> }

// Highlights reach the sanitizer as `<mark class="flexible-marker …">`, and the default schema allows
// neither the tag nor a class on it. Streamdown's `allowedTags` prop only reaches the sanitizer while
// Streamdown still owns the rehype array — the tinted panes below pass their own — so the allowance goes
// into the schema both arrays share. Classes only: no inline style is allowlisted.
// The tuple check keeps a Streamdown that stops shipping the schema this way from throwing at import: the
// renderer then loses highlights rather than the app losing its markdown.
const { raw, sanitize, harden } = defaultRehypePlugins;
const [sanitizePlugin, sanitizeSchema] =
  (Array.isArray(sanitize) ? sanitize : [sanitize, {}]) as [unknown, SanitizeSchema];
/** The hast property a `links` plugin marks its links with; the `a` renderer reads it. Author HTML may forge
 *  one, which only reaches a renderer that resolves it the same way. */
export const LINK_MARK_PROPERTY = 'dataLinkMark';

const anchorAttributes = (sanitizeSchema.attributes?.a ?? []) as unknown[];
const MARK_SCHEMA: SanitizeSchema = {
  ...sanitizeSchema,
  // eslint-disable-next-line no-restricted-syntax -- an HTML tag name
  tagNames: [...(sanitizeSchema.tagNames ?? []), 'mark'],
  attributes: { ...sanitizeSchema.attributes, mark: ['className'], a: [...anchorAttributes, LINK_MARK_PROPERTY] },
};

// Module constants because Streamdown memoizes each block on plugin-array identity.
const REHYPE_PLUGINS = [raw, [sanitizePlugin, MARK_SCHEMA], harden] as
  ComponentProps<typeof Streamdown>['rehypePlugins'];

// The tint runs after the sanitizer, so it neither relaxes what author markdown may contain nor has its own
// marks stripped.
const TINT_REHYPE_PLUGINS: ComponentProps<typeof Streamdown>['rehypePlugins'] =
  [...(REHYPE_PLUGINS ?? []), rehypePreviewTint];

// Same placement, same reason: the quote spans are ours, added after the sanitizer rather than allowed
// through it, so author markdown gains nothing from them.
const QUOTE_REHYPE_PLUGINS: ComponentProps<typeof Streamdown>['rehypePlugins'] =
  [...(REHYPE_PLUGINS ?? []), rehypeQuoteSpans];

/** Pick one of the three module constants. Streamdown memoizes each block on plugin-array identity, so a
 *  fresh array per render would repaint every block on every token. The two flags are alternatives — a
 *  tinted pane is the author's preview of a field, not story text — so `tinted` wins. */
function rehypePluginsFor(tinted: boolean, dialogue: boolean): ComponentProps<typeof Streamdown>['rehypePlugins'] {
  if (tinted) return TINT_REHYPE_PLUGINS;
  return dialogue ? QUOTE_REHYPE_PLUGINS : REHYPE_PLUGINS;
}

/** The dialogue chain with speaker colors. Built once per reading, for the same memoization reason. */
const speakerRehypePlugins = (speakers: QuoteSpeakerSource): ComponentProps<typeof Streamdown>['rehypePlugins'] =>
  [...(REHYPE_PLUGINS ?? []), [rehypeQuoteSpans, { speakers }]];

// A number per plugin list or component map, so a renderer can key on which ones it got.
const identities = new WeakMap<object, number>();
let nextIdentity = 0;
const identity = (value: object | undefined): number => {
  if (!value) return -1;
  let id = identities.get(value);
  if (id === undefined) {
    id = nextIdentity++;
    identities.set(value, id);
  }
  return id;
};

/** Renderers for markdown elements, by tag name. */
export type MarkdownComponents = NonNullable<ComponentProps<typeof Streamdown>['components']>;

const COMPONENTS: MarkdownComponents = {
  table: ({ node: _node, className, children, ...props }) => (
    <div
      className="my-4 overflow-x-auto rounded-md bg-background [&_tr]:divide-x [&_tr]:divide-border [&_td]:[overflow-wrap:break-word] [&_th]:[overflow-wrap:break-word]"
      data-streamdown="table-wrapper"
    >
      <table className={cn('w-full divide-y divide-border', className)} data-streamdown="table" {...props}>
        {children}
      </table>
    </div>
  ),
};

/**
 * Renders text as GitHub-flavored Markdown via Streamdown, which formats incomplete markdown as it
 * streams in. Used for AI narration and for world descriptions. `controls={false}` hides Streamdown's own
 * table and code buttons; the help window adds its own code toolbar through `components`.
 *
 * `animate` runs the per-word entrance animation on newly-streamed words (used for the live narration
 * reveal; off for committed/static text so it doesn't re-animate on pagination). `animation` is the
 * Streamdown keyframe name (e.g. `moveIn`) and `easing` its timing function; timing (duration/stagger)
 * comes from the model's smoothed rate. Move/Grow/Stretch also read `--rl-*` vars + transform-origin
 * from the narration container (set by the caller).
 *
 * `tinted` turns on the author-side chip highlighting: the caller marks up resolved placeholder values and
 * they come back as chip-colored marks. Off everywhere the player reads.
 *
 * `dialogue` wraps quoted speech in a span the stylesheet colors. On for story text — narration and the
 * player's own echoed lines — and off for the reasoning aside, the command preview, and every pane outside
 * the game view.
 *
 * `speakers` colors each `dialogue` quote by its speaker, from the turn's Mention Reading. Pass a stable
 * value, like `components`.
 *
 * `components` replaces the renderer of the tags it names, such as the reader's links. Pass a stable
 * object: Streamdown memoizes each block on its identity.
 *
 * `links` is a remark plugin that marks links in the text, such as feedback's `#N`. Pass a stable value, like
 * `components`.
 *
 * `timing` is the word timing of a reveal with its own pace, such as a help answer. Without it the
 * renderer reads the narration timing store.
 *
 * `resume` shows the text present at mount as already revealed, for a reveal that remounts mid-stream.
 * Only its value at mount counts.
 *
 * `fitShown` holds the block to the words that have started their entrance while it animates, so the
 * chrome around it grows with the text rather than to the whole released sentence at once.
 *
 * `lineNumbers` numbers the lines of a fence, on by default. A license text turns it off.
 */
export const MarkdownRenderer = memo(function MarkdownRenderer(
  { text, animate = false, animation = 'fadeIn', easing, timing, tinted = false, dialogue = false, components, links, speakers, resume = false, fitShown = false, lineNumbers = true }: { lineNumbers?: boolean; text: string; animate?: boolean; animation?: string; easing?: string; timing?: RevealTiming; tinted?: boolean; dialogue?: boolean; components?: MarkdownComponents; links?: RemarkPlugin; speakers?: QuoteSpeakerSource; resume?: boolean; fitShown?: boolean },
) {
  const root = useRef<HTMLDivElement>(null);
  useFitShown(root, animate && fitShown, text);
  // Quotes read after their block drew take their color in place.
  useEffect(() => {
    if (!speakers?.subscribe || !dialogue) return;
    const paint = () => { if (root.current) paintLateQuoteColors(root.current, speakers); };
    paint(); // a run may have ended between the render and this effect
    return speakers.subscribe(paint);
  }, [speakers, dialogue]);
  const allComponents = useMemo(() => (components ? { ...COMPONENTS, ...components } : COMPONENTS), [components]);
  const remarkPlugins = useMemo(() => (links ? remarkPluginsWith(links) : REMARK_PLUGINS), [links]);
  const rehypePlugins = useMemo(
    () => (speakers && dialogue && !tinted ? speakerRehypePlugins(speakers) : rehypePluginsFor(tinted, dialogue)),
    [speakers, dialogue, tinted],
  );
  // Fixed at mount: Streamdown keys its reveal state on the animated options, so a change would replay it.
  const [skipInitial] = useState(resume);
  // Streamdown's blocks memoize on their source alone, so new plugins (a reading, a correction) only show
  // through a fresh mount. They are memoized, so this key holds through a reveal.
  const pluginsKey = `${identity(remarkPlugins)}:${identity(rehypePlugins)}:${identity(allComponents)}`;
  // Read the current fade timing at render (a new sentence's release re-renders us via the text prop),
  // so the words just added animate at the model's current smoothed rate.
  return (
    <div ref={root} className="relative [overflow-wrap:anywhere] [&_ul]:list-outside [&_ul]:pl-6 [&_ol]:list-outside [&_ol]:pl-6">
      <Streamdown
        key={pluginsKey}
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={allComponents}
        plugins={PLUGINS}
        linkSafety={LINK_SAFETY}
        controls={false}
        lineNumbers={lineNumbers}
        // Committed text renders straight from the parsed blocks. Streamdown's `streaming` mode routes
        // them through state committed in a transition, which leaves finished text a render behind —
        // visible when paging history, where nothing follows to flush it.
        mode={animate ? 'streaming' : 'static'}
        // The sentence pacer owns catch-up, so narration lifts Streamdown's backlog cap; help sets its own.
        // patches/streamdown+*.patch reads duration and stagger live; a change there would otherwise re-fade shown words.
        animated={animate ? { animation, sep: 'word', easing, maxBacklogMs: Number.POSITIVE_INFINITY, skipInitial, ...(timing ?? getRevealTiming()) } : false}
        isAnimating={animate}
      >
        {text}
      </Streamdown>
    </div>
  );
});
/** Whether a word's entrance has begun: no animation, or its delay has passed. */
function started(word: HTMLElement): boolean {
  return word.getAnimations().every((animation) => {
    const delay = Number(animation.effect?.getTiming().delay ?? 0);
    return Number(animation.currentTime ?? 0) >= delay;
  });
}

/**
 * Holds `root`'s height to the bottom of its last started word until every word has started. One scan per
 * text change finds the words already started; after that each word's `animationstart` moves the edge, so
 * nothing polls per frame. A width change re-fits, since it moves the words.
 */
function useFitShown(root: RefObject<HTMLDivElement | null>, enabled: boolean, text: string) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!enabled || typeof el.getAnimations !== 'function') { el.style.height = ''; return; }
    let edge: HTMLElement | null = null;
    let done = false;
    const fitTo = (word: HTMLElement | null) => {
      const words = el.querySelectorAll<HTMLElement>('[data-sd-animate]');
      edge = word;
      if (words.length === 0 || word === words[words.length - 1]) { done = true; el.style.height = ''; return; }
      // The root is the words' offset parent, and offsets ignore the entrance's own motion.
      el.style.height = word ? `${word.offsetTop + word.offsetHeight}px` : '0px';
    };
    const words = el.querySelectorAll<HTMLElement>('[data-sd-animate]');
    let i = words.length - 1;
    while (i >= 0 && !started(words[i])) i--;
    fitTo(i < 0 ? null : words[i]);
    if (done) return;

    const onStart = (event: AnimationEvent) => {
      const word = event.target;
      if (done || !(word instanceof HTMLElement) || !word.matches('[data-sd-animate]')) return;
      // Words start in document order; a later event never moves the edge back.
      if (edge && edge.compareDocumentPosition(word) & Node.DOCUMENT_POSITION_PRECEDING) return;
      fitTo(word);
    };
    let width = el.offsetWidth;
    const resize = new ResizeObserver(() => {
      if (done || el.offsetWidth === width) return;
      width = el.offsetWidth;
      fitTo(edge);
    });
    el.addEventListener('animationstart', onStart);
    resize.observe(el);
    return () => {
      el.removeEventListener('animationstart', onStart);
      resize.disconnect();
    };
  }, [root, enabled, text]);
}
// scroll-guard: allow horizontal: wide tables scroll sideways
