import type { Page } from '@playwright/test';

/** How text leaves its box. */
export type OverflowKind = 'horizontal' | 'ellipsis' | 'clipped';

/** One element whose text overflows. */
export interface Overflow {
  screen: string;
  selector: string;
  kind: OverflowKind;
  /** How far the text reaches past the box, in CSS pixels. */
  px: number;
  text: string;
}

/** An accepted overflow: the element matches `selector` on `screen` (or on any screen). */
export interface AllowEntry {
  screen: string | 'any';
  selector: string;
  reason: string;
}

type Found = Omit<Overflow, 'screen'>;

/** Runs in the page: every visible element whose text overflows, minus the allow-listed ones. */
function scanPage([screen, allow]: [string, AllowEntry[]]): Found[] {
  // Rounding leaves up to a pixel between a box and its content.
  const SLACK = 1;
  const scrolls = (value: string) => value === 'auto' || value === 'scroll';
  const clips = (value: string) => value === 'hidden' || value === 'clip';

  const hasOwnText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '');
  const visible = (el: Element, style: CSSStyleDeclaration) => {
    if (style.visibility !== 'visible' || style.display === 'none') return false;
    const rect = el.getBoundingClientRect();
    // Screen-reader-only text sits in a 1px box on purpose.
    return rect.width > SLACK && rect.height > SLACK && !el.closest('[aria-hidden="true"]');
  };

  /** The element the text lays out in: itself, or the nearest ancestor that is not inline. */
  const layoutBox = (el: Element): Element => {
    let box: Element | null = el;
    // inline-block and inline-flex lay out their own box.
    while (box && getComputedStyle(box).display === 'inline' && box.parentElement) box = box.parentElement;
    return box ?? el;
  };

  // React, Radix and Base UI ids change between page loads.
  const stableId = (id: string) => id !== '' && !/_r_|:r/.test(id);

  const selectorOf = (el: Element): string => {
    const parts: string[] = [];
    for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
      if (stableId(node.id)) { parts.unshift(`#${CSS.escape(node.id)}`); break; }
      const testId = node.getAttribute('data-testid') ?? node.getAttribute('data-surface-target');
      if (testId) { parts.unshift(`[${node.hasAttribute('data-testid') ? 'data-testid' : 'data-surface-target'}="${testId}"]`); break; }
      const tag = node.tagName.toLowerCase();
      const siblings = node.parentElement ? [...node.parentElement.children].filter((c) => c.tagName === node!.tagName) : [];
      parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(node) + 1})` : tag);
    }
    return parts.join(' > ');
  };

  const allowed = (el: Element) => allow.some((entry) => (entry.screen === 'any' || entry.screen === screen) && el.matches(entry.selector));

  const measure = (box: Element): Omit<Found, 'selector' | 'text'> | null => {
    const style = getComputedStyle(box);
    const wide = box.scrollWidth - box.clientWidth;
    if (wide > SLACK && !scrolls(style.overflowX)) {
      return { kind: style.textOverflow === 'ellipsis' ? 'ellipsis' : 'horizontal', px: wide };
    }
    const tall = box.scrollHeight - box.clientHeight;
    const clamped = style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '';
    if (tall > SLACK && (clips(style.overflowY) || clamped)) return { kind: 'clipped', px: tall };
    // A box can fit its text and still be cut by the nearest clipping ancestor on either axis.
    const rect = box.getBoundingClientRect();
    let sideways = true;
    let downward = true;
    for (let up = box.parentElement; up && up !== document.body && (sideways || downward); up = up.parentElement) {
      const upStyle = getComputedStyle(up);
      const bound = up.getBoundingClientRect();
      if (sideways && scrolls(upStyle.overflowX)) sideways = false;
      else if (sideways && clips(upStyle.overflowX)) {
        sideways = false;
        const past = Math.max(rect.right - bound.right, bound.left - rect.left);
        if (past > SLACK) return { kind: 'horizontal', px: past };
      }
      if (downward && scrolls(upStyle.overflowY)) downward = false;
      else if (downward && clips(upStyle.overflowY)) {
        downward = false;
        const past = Math.max(rect.bottom - bound.bottom, bound.top - rect.top);
        if (past > SLACK) return { kind: 'clipped', px: past };
      }
    }
    return null;
  };

  const seen = new Set<Element>();
  const found: Found[] = [];
  for (const el of document.body.querySelectorAll('*')) {
    // A field's text is what the player typed, not the app's.
    if (el.matches('textarea, input, select, [contenteditable]:not([contenteditable="false"]) *, [contenteditable]:not([contenteditable="false"])')) continue;
    if (!hasOwnText(el) || !visible(el, getComputedStyle(el))) continue;
    const box = layoutBox(el);
    if (seen.has(box)) continue;
    seen.add(box);
    if (allowed(box) || allowed(el)) continue;
    const hit = measure(box);
    if (hit) found.push({ ...hit, px: Math.round(hit.px), selector: selectorOf(box), text: (box.textContent ?? '').trim().slice(0, 60) });
  }
  return found;
}

/** Every overflowing element on the page as it stands, reported against `screen`. */
export async function scanOverflow(page: Page, screen: string, allow: readonly AllowEntry[]): Promise<Overflow[]> {
  const found = await page.evaluate(scanPage, [screen, [...allow]] as [string, AllowEntry[]]);
  return found.map((hit) => ({ screen, ...hit }));
}

/** The report as aligned text lines, one per overflow. */
export function formatReport(language: string, project: string, overflows: readonly Overflow[], unreached: readonly string[], screens: number): string {
  const lines = [`Overflow check: ${language}, ${project}, ${screens} screens, ${overflows.length} overflows.`];
  for (const o of overflows) lines.push(`  ${o.screen}  ${o.kind} ${o.px}px  ${o.selector}  "${o.text}"`);
  if (unreached.length) lines.push(`Not reached:${unreached.join(', ')}`);
  return lines.join('\n');
}
