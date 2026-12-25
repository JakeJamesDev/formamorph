import { BrainCircuit, Stethoscope, Zap } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { OpeningIcon, SkillIcon } from '@/lib/elementIcons';
import { fixedEnglish } from '@/lib/fixedEnglish';

/** The Test Bench's instrument tabs, in order. Single source of truth: the Bench's tab strip renders from
 *  this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditorBench`) is guarded against the built ones in
 *  `devRouter.test.ts` — so adding an instrument without making it routable fails the test. */
export const BENCH_TABS = [
  // lens: the parts of the Testing-as/at lens the instrument reads — the bar draws only those.
  // Issues runs the rule pass over the authored world as-is, so the lens has nothing to tell it.
  // Opening reads the persona and starts at its own Starting Location pick.
  // Issues' script check runs every script, which reads the picked Opening.
  // label: the fixed English the surface labels give the help prompt; the strip reads benchTabLabel.
  { value: 'issues', label: fixedEnglish('Issues'), icon: Stethoscope, lens: { persona: false, location: false, opening: true } },
  { value: 'triggers', label: fixedEnglish('Triggers'), icon: Zap, lens: { persona: true, location: true, opening: true } },
  { value: 'aiContext', label: fixedEnglish('AI Context'), icon: BrainCircuit, lens: { persona: true, location: true, opening: true } },
  { value: 'opening', label: fixedEnglish('Opening'), icon: OpeningIcon, lens: { persona: true, location: false, opening: false } },
  { value: 'skills', label: fixedEnglish('Skills'), icon: SkillIcon, lens: { persona: true, location: true, opening: true } },
] as const;

export type BenchTab = (typeof BENCH_TABS)[number]['value'];

/** A tab's name as the Bench's strip shows it. */
export function benchTabLabel(tab: BenchTab): string {
  switch (tab) {
    case 'issues': return i18n.t(($) => $.editor.bench.tabs.issues);
    case 'triggers': return i18n.t(($) => $.editor.bench.tabs.triggers);
    case 'aiContext': return i18n.t(($) => $.editor.bench.tabs.aiContext);
    case 'opening': return i18n.t(($) => $.editor.bench.tabs.opening);
    case 'skills': return i18n.t(($) => $.editor.bench.tabs.skills);
  }
}

/** Every instrument is built, so the whole strip is routable. */
export const BUILT_BENCH_TABS = BENCH_TABS.map((t) => t.value);

/** Narrow an arbitrary string (a dev-route param) to a tab that exists. */
export function asBenchTab(value: string | undefined): BenchTab | null {
  return BUILT_BENCH_TABS.some((t) => t === value) ? (value as BenchTab) : null;
}
