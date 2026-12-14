/** The open item's page as the one world section a help request pins: whole while it fits, the open tab's part first when it does not. */
import { SECTION_CHAR_LIMIT, type DocSection, type DocsIndex } from '@/lib/docs/docsIndex';
import { sectionParts, WORLD_CUT_MARKER } from '@/lib/docs/sectionParts';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import type { HelpFocus } from './helpFocus';
import { focusSource, type WorldSource } from './helpWorldSource';
import { openPageTab } from './surfaceHint';
import type { WorldIndex } from './worldIndex';
import { WORLD_KINDS } from './worldKinds';
import { startsAtTab } from './worldKinds/pageText';

/** The page of the open item in the editor's world. */
export interface OpenItemPage {
  source: WorldSource;
  /** The page as one section, at most as long as a section can be. */
  section: DocSection;
  /** The ids of the page's other sections that `section` holds too. */
  joined: ReadonlySet<string>;
}

/** One section of a split page, without the page's top. */
interface PagePart {
  section: DocSection;
  /** The editor tab whose facts it holds. None on a page that does not group its facts under tabs yet. */
  tab?: string;
  body: string;
}

function partsOf(sections: readonly DocSection[], top: string, tabs: readonly string[]): PagePart[] {
  const title = top.split('\n', 1)[0];
  let tab: string | undefined;
  return sections.map((section) => {
    const above = [top, title].find((text) => section.markdown === text || section.markdown.startsWith(`${text}\n`)) ?? '';
    // A long tab also splits at the headings in its text, and those parts still belong to it.
    tab = tabs.find((label) => startsAtTab(section.markdown, label)) ?? tab;
    return { section, tab, body: section.markdown.slice(above.length).trimStart() };
  });
}

/** The line that names the tabs the pinned page leaves out, so a missing fact does not read as "none". */
function leftOutLine(shown: readonly PagePart[], leftOut: readonly PagePart[]): string {
  const started = new Set(shown.map(({ tab }) => tab));
  const names = new Set(leftOut.map(({ tab }) => (tab === undefined ? 'the rest of the page' : started.has(tab) ? `the rest of ${tab}` : tab)));
  return names.size > 0 ? `Not shown here: ${[...names].join(', ')}.` : '';
}

const joinParts = (...texts: readonly string[]): string => texts.filter(Boolean).join('\n\n');

/**
 * The sections of one page as one section. A page that does not fit starts with the open tab's parts, then takes
 * each other part that fits, in page order, and ends with the names of the tabs left out.
 */
function pinnedSection(top: string, sections: readonly DocSection[], tabs: readonly string[], openTab: string | undefined): Pick<OpenItemPage, 'section' | 'joined'> {
  const [first] = sections;
  if (sections.length === 1) return { section: first, joined: new Set() };
  const parts = partsOf(sections, top, tabs);
  const pinned = (start: PagePart, shown: readonly PagePart[], markdown: string) => ({
    section: { ...start.section, markdown },
    // A section that holds the top alone is in the page whatever it starts with.
    joined: new Set([...shown, ...parts.filter(({ body }) => !body)].map(({ section }) => section.id).filter((id) => id !== start.section.id)),
  });
  const whole = joinParts(top, ...parts.map(({ body }) => body));
  if (whole.length <= SECTION_CHAR_LIMIT) return pinned(parts[0], parts, whole);

  const filled = parts.filter(({ body }) => body);
  // Text outside the tabs leads its page, so it is never left out for a tab.
  const allInTabs = filled.every(({ tab }) => tab !== undefined);
  const isOpen = ({ tab }: PagePart) => allInTabs && tab === openTab;
  const ordered = [...filled.filter(isOpen), ...filled.filter((part) => !isOpen(part))];
  const [start, ...others] = ordered;
  /** Whether the first part split, so the closing line names its rest too. */
  let split = false;
  const withParts = (shown: readonly PagePart[]) => {
    const leftOut = filled.filter((part) => (part === start ? split : !shown.includes(part)));
    return joinParts(top, ...shown.map(({ body }) => body), leftOutLine(shown, leftOut));
  };
  const fits = (shown: readonly PagePart[]) => withParts(shown).length <= SECTION_CHAR_LIMIT;
  const cutOff = new Set<string | undefined>();
  let head = start;
  if (!fits([start])) {
    // The first part fills a section alone, so it gives up room for the top and the closing line.
    const closing = leftOutLine([start], filled);
    const room = SECTION_CHAR_LIMIT - joinParts(top, 'x', closing).length;
    const [first, ...more] = sectionParts(start.body, start.tab !== undefined, room, WORLD_CUT_MARKER);
    head = { ...start, body: first };
    split = more.length > 0;
    cutOff.add(start.tab);
  }
  const shown = [head];
  for (const part of others) {
    // A tab's later part makes no sense without the one before it.
    if (!cutOff.has(part.tab) && fits([...shown, part])) shown.push(part);
    else cutOff.add(part.tab);
  }
  return pinned(start, shown, withParts(shown));
}

/** The open item's page in `index`, or none for an item the world does not hold. */
export function openItemPage(index: WorldIndex, surface: Surface, focus: HelpFocus): OpenItemPage | undefined {
  const wanted = focusSource(focus);
  const sections = index.sectionsOf(wanted);
  const source = sections.length > 0 ? index.sourceOf(sections[0]) : undefined;
  const tabs = WORLD_KINDS[focus.kind].tabs.map(({ label }) => label);
  return source && { source, ...pinnedSection(index.topOf(wanted), sections, tabs, openPageTab(surface, focus)) };
}

/** The search without the sections the open item's page already holds. */
export function withoutJoined(index: DocsIndex, { joined }: OpenItemPage): DocsIndex {
  return joined.size === 0 ? index : {
    ...index,
    search: (query, limit, favor, options) =>
      index.search(query, limit === undefined ? undefined : limit + joined.size, favor, options).filter(({ id }) => !joined.has(id)).slice(0, limit),
  };
}
