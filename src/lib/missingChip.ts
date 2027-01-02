// A chip that the built-in prompt has and the author's text lacks: when it is missing, and where it goes back.
import type { PromptTab } from './promptGroups';
import { parsePromptTemplate, templateChipKeys } from './promptTemplate';
import { chipTokenKey } from './promptVariables';

/** The tabs that an empty system prompt turns off, each with the tab that holds that prompt. */
const switchedBy: Partial<Record<string, PromptTab>> = {
  entitylocation: 'entitylocation', inventory: 'inventory', itempick: 'inventory', skilluses: 'skilluses',
  itemdescription: 'itemdescription',
} satisfies Partial<Record<PromptTab, PromptTab>>;

/** True when an empty system prompt turns this tab's request off. `systemPrompt` reads a tab's system prompt. */
export const promptIsOff = (tab: string, systemPrompt: (tab: PromptTab) => string): boolean => {
  const switchTab = switchedBy[tab];
  return switchTab !== undefined && systemPrompt(switchTab) === '';
};

/** True when the built-in `shipped` text has the chip and `text` does not. */
export const lacksShippedChip = (text: string, shipped: string, chip: string): boolean =>
  templateChipKeys(shipped).has(chip) && !templateChipKeys(text).has(chip);

/** The chips of a template in order, each with its bounds. */
function chipSpans(template: string) {
  let end = 0;
  return parsePromptTemplate(template).flatMap((segment) => {
    const start = end;
    end += segment.type === 'text' ? segment.value.length : segment.token.length;
    return segment.type === 'variable' ? [{ key: chipTokenKey(segment.token), token: segment.token, start, end }] : [];
  });
}

/**
 * The edit that puts the chip where `shipped` has it: before the first chip that follows it there, else after
 * the chips it stands beside, else at the end. It carries the shipped affixes and the shipped blank space. Null
 * when `text` does not lack the chip.
 */
export function shippedChipEdit(text: string, shipped: string, chip: string): { start: number; end: number; insert: string } | null {
  if (!lacksShippedChip(text, shipped, chip)) return null;
  const chips = chipSpans(shipped);
  const index = chips.findIndex(({ key }) => key === chip);
  const placed = chips[index];
  const own = new Map(chipSpans(text).map((span) => [span.key, span]));
  const lead = shipped.slice(0, placed.start);
  const before = lead.slice(lead.trimEnd().length);

  const next = chips.slice(index + 1).map(({ key }) => own.get(key)).find((span) => !!span);
  if (!next) {
    // Only blank space may stand between the chip and the one it goes after.
    for (let i = index - 1; i >= 0 && !shipped.slice(chips[i].end, chips[i + 1].start).trim(); i--) {
      const beside = own.get(chips[i].key);
      if (!beside) continue;
      const end = text.slice(beside.end).trim() ? beside.end : text.length;
      return { start: beside.end, end, insert: before + placed.token };
    }
  }
  const end = next?.start ?? text.length;
  const start = text.slice(0, end).trimEnd().length;
  const after = next ? /^\s*/.exec(shipped.slice(placed.end))![0] : '';
  return { start, end, insert: (start === 0 ? '' : before) + placed.token + after };
}
