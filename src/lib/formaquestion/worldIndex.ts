/**
 * The World Index: every authored part of the open world as sections in the Docs Index shape, one page per
 * item, so the help search ranks them as it ranks guide sections. Placeholders read as their authored chips.
 */
import { BUILTIN_PLACEHOLDERS } from '@/lib/builtinPlaceholders';
import { createDocsIndex, type DocSection, type DocsIndex } from '@/lib/docs/docsIndex';
import { WORLD_CUT_MARKER } from '@/lib/docs/sectionParts';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { randomUUID } from '@/lib/uuid';
import { isLaterPart } from './docsLookup';
import { sourceKey, type WorldSource } from './helpWorldSource';
import { WORLD_KINDS } from './worldKinds';
import { pageContextOf, worldTextOf, type PageOptions, type WorldPage } from './worldKinds/pageContext';
import { WORLD_INDEX_SLICES, type WorldIndexInput } from './worldKinds/worldLists';

export interface WorldIndex {
  /** The world's sections, searched like the guide's. */
  docs: DocsIndex;
  /** The item a section of `docs` comes from. */
  sourceOf(section: Pick<DocSection, 'page'>): WorldSource | undefined;
  /** One pick-list line per item, with that item's sections. */
  pickList(): { lines: string[]; sections: DocSection[][] };
  /** The items of one kind, each with the owner names above it, in page order. */
  rows(kind: WorldSource['worldKind']): { name: string; trail: readonly string[] }[];
  /** Every section of the item's page as the page holds it, in page order; empty when the index has no such item. */
  sectionsOf(source: WorldSource): DocSection[];
  /** The top of the item's page, which each part of the page belongs under: the title, and above any tabs the kind and owner. */
  topOf(source: WorldSource): string;
}

// A `{Name}` the reader wrote, never part of a `{{token}}`.
const WRITTEN_CHIP = /(?<!\{)\{([^{}\n]+)\}(?!\})/g;

/**
 * Drafted text back as world text: each `{Name}` that names one shared placeholder or one Built-in becomes
 * its chip, as the editor's palette inserts it. Any other braces stay as written.
 */
export function chipsFromText(world: WorldIndexInput): (text: string) => string {
  const byName = new Map<string, (() => string) | null>();
  const add = (name: string, token: () => string) => {
    const key = name.trim().toLowerCase();
    byName.set(key, byName.has(key) ? null : token);
  };
  for (const placeholder of world.placeholders ?? []) {
    add(placeholder.name, () => encodePlaceholderToken({ id: placeholder.id, mode: 'world', placementId: randomUUID() }));
  }
  for (const builtin of BUILTIN_PLACEHOLDERS) add(builtin.label, () => builtin.token);
  return (text) => text.replace(WRITTEN_CHIP, (written, name: string) => byName.get(name.trim().toLowerCase())?.() ?? written);
}

/** The world's entity names, placeholders as their chips, as the World Index shows them. */
export function entityNamesOf(world: WorldIndexInput): string[] {
  const text = worldTextOf(world);
  return world.entities.map((entity) => text(entity.name));
}

/** The kinds a library item's page or its parts can be: an entity with its own stats and traits, a book and its entries, and their placeholders. */
// eslint-disable-next-line no-restricted-syntax -- kind ids
const LIBRARY_ITEM_KINDS: ReadonlySet<WorldSource['worldKind']> = new Set(['entity', 'stat', 'trait', 'book', 'dictionary', 'placeholder']);

/** The editor's index of `world`: every page of every kind. A library item's one-item world has no world-wide pages. */
export function buildWorldIndex(world: WorldIndexInput, options?: PageOptions): WorldIndex {
  const context = pageContextOf(world, options);
  const pages = Object.values(WORLD_KINDS).flatMap((kind) => kind.pages(context));
  return worldIndexOfPages(options?.library ? pages.filter(({ source }) => LIBRARY_ITEM_KINDS.has(source.worldKind)) : pages, { titleParts: true });
}

const firstLine = (markdown: string): string => markdown.split('\n', 1)[0];

/** The index with its page's title above each later part of a split page, so a part sent alone names its item. */
function withPartTitles(docs: DocsIndex, titleOf: (page: string) => string): DocsIndex {
  const titled = (section: DocSection): DocSection => {
    const title = titleOf(section.page);
    return firstLine(section.markdown) === title ? section : { ...section, markdown: `${title}\n\n${section.markdown}` };
  };
  return {
    ...docs,
    search: (...query) => docs.search(...query).map(titled),
    get: (ids) => docs.get(ids).map(titled),
  };
}

/** The World Index of `pages`, one page per item. `titleParts` puts a page's title on each later part it splits into. */
export function worldIndexOfPages(pages: readonly WorldPage[], { titleParts = false } = {}): WorldIndex {
  // The page name keys each item, so every part of a split item maps back to it.
  const byPage = new Map<string, WorldPage>();
  for (const page of pages) {
    const base = `world-${page.source.worldKind}-${encodeURIComponent(page.source.id)}`;
    let key = base;
    for (let n = 2; byPage.has(key); n++) key = `${base}-${n}`;
    byPage.set(key, page);
  }
  const pageNames = [...byPage.keys()];
  const parts = createDocsIndex({
    pages: Object.fromEntries([...byPage].map(([key, page]) => [key, page.markdown])),
    sidebar: pageNames.map((key) => `[${key}](${key})`).join('\n'),
    hubDemotion: false,
    cutMarker: WORLD_CUT_MARKER,
  });
  const docs = titleParts ? withPartTitles(parts, (key) => firstLine(byPage.get(key)!.markdown)) : parts;
  let picks: ReturnType<WorldIndex['pickList']> | undefined;
  // A split item's later parts stay out; the docs index joins them back to their first part.
  const wholeSections = (from: DocsIndex, sections: readonly { id: string }[]) =>
    from.get(sections.filter((section) => !isLaterPart(parts, section.id)).map((section) => section.id));
  const keyOf = (source: WorldSource) => pageNames.find((name) => sourceKey(byPage.get(name)!.source) === sourceKey(source));
  return {
    docs,
    sourceOf: (section) => byPage.get(section.page)?.source,
    rows: (kind) => [...byPage.values()].filter(({ source }) => source.worldKind === kind).map(({ source, trail }) => ({ name: source.name, trail })),
    pickList: () => (picks ??= {
      lines: pageNames.map((key) => {
        const { source, trail } = byPage.get(key)!;
        return [WORLD_KINDS[source.worldKind].name, ...trail, source.name].join(' › ');
      }),
      sections: parts.contents().map(({ sections }) => wholeSections(docs, sections)),
    }),
    sectionsOf: (source) => {
      const key = keyOf(source);
      const page = parts.contents().find((contents) => contents.page === key);
      return page ? wholeSections(parts, page.sections) : [];
    },
    topOf: (source) => {
      const page = byPage.get(keyOf(source) ?? '');
      return page ? page.top ?? firstLine(page.markdown) : '';
    },
  };
}

/** The slices one index was built from, so an unchanged world reuses it. */
let last: { input: WorldIndexInput; library: boolean; index: WorldIndex } | undefined;

/** The index of `world`, rebuilt only when one of its slices changed identity. */
export function worldIndexOf(world: WorldIndexInput, { library = false }: PageOptions = {}): WorldIndex {
  if (last && last.library === library && WORLD_INDEX_SLICES.every((slice) => last!.input[slice] === world[slice])) return last.index;
  const index = buildWorldIndex(world, { library });
  last = { input: world, library, index };
  return index;
}
