import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { planMilestone, type StoredMilestoneSelection } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { agedMilestoneCandidates, applyIncrementalVerdict as appApply, parseIncrementalMilestoneReply as appParse, resolveMilestoneDrop } from '@/lib/milestoneMemory';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import type { BandTurn } from '@/lib/turnBanding';
import { PARITY_PROMPTS, PARITY_SETTINGS } from '@/lib/turnPipeline/parityTestInputs';
import { milestoneSelectPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnPlanInput } from '@/lib/turnPipeline/turnPlan';
import {
  applyIncrementalVerdict, frozenDrop, frozenPlan, frozenRequest, parseIncrementalMilestoneReply, type FrozenSelection, type Pins,
} from './memory-frozen-selector';
import { FLOOR, bandTurn } from './memory-story';

const input: TurnPlanInput = {
  action: '', isGameStarted: true, destinationCount: 1, locationCount: 1, hasCurrentLocation: true,
  settings: { ...PARITY_SETTINGS, stripLinksAndImages: true }, prompts: PARITY_PROMPTS,
};
/** The app's own request for the pass. */
function appRequest(kept: string[], fresh: string[], personaName = '') {
  const { systemPrompt, messages, maxTokens } = milestoneSelectPass.buildRequest(input, {
    ...emptyTurnMaterial({ action: '', effectiveAction: '', turnId: 't', baseCtx: { '<PERSONA|name>': personaName }, destinations: [] }),
    milestone: { kept, fresh },
  });
  return { system: systemPrompt, user: String(messages[0].content), maxTokens, temperature: PROMPT_SAMPLER_PINS.milestoneSelect!.temperature };
}

const SUMMARIES = [
  'You arrive at the mill.', 'You borrow **nine** silver.\n\n\n\nJoss nods.', 'Nothing much.', '', 'You lend Pell a [map](http://x.y/z).', '  You hide the key.  ',
  'You repay Joss.', 'Rain falls.', 'You read "a, b = 3" on a sign; 5 of 7.', '![art](http://x.y/a.png) You meet Dorn.', 'You leave.', 'You return.',
];
/** Replies of every shape the parser meets, by turn. */
const REPLIES = [
  'Keep: none', 'Keep: 2\nForget: none\nWeight: 2=3', 'Keep: none\nForget: none\nWeight: none', '', 'I could not decide which of these moments really matter to the story.',
  'Keep: 5, because it matters. Forget: 2 replaced by 5', 'Forget: 1 replaced by 3', '4', 'none', 'Keep: 4\nForget: 2 -> 4\nWeight: 4=1', 'Keep: 99', 'Keep: 3\nForget: 1',
];

describe('the frozen selector against the app\'s', () => {
  it.each([['no pins', {}], ['pins', { t1: 'drop', t2: 'keep' }]] as Array<[string, Pins]>)('sends the same requests and lets go of the same memories over a story, with %s', (_, pins) => {
    const turns: BandTurn[] = [];
    let app: StoredMilestoneSelection | null = null;
    let frozen: FrozenSelection | null = null;
    let sent = 0;
    const seenReplies = { dropped: 0, forgot: 0, malformed: 0 };
    for (let i = 0; i < 36; i++) {
      // A rollback takes turns away, and the story goes on from there.
      if (i === 20) turns.length = 15;
      turns.push(bandTurn(i, `I act ${i}.`, `Narration ${i}.`, SUMMARIES[i % SUMMARIES.length]));
      const [a, f] = [planMilestone(turns, app, pins), frozenPlan(turns, frozen, pins)];
      expect(f).toEqual(a);
      if (a.fresh.length) {
        const texts = [a.kept, a.fresh].map((list) => list.map((t) => t.summary!.trim()));
        expect(JSON.stringify(frozenRequest(texts[0], texts[1]))).toBe(JSON.stringify(appRequest(texts[0], texts[1])));
        sent++;
        const reply = REPLIES[(i * 7) % REPLIES.length].replace(/^Keep: [45]/, `Keep: ${a.kept.length + 1}`).replace(/(replaced by|->) \d+/, `$1 ${a.kept.length + 1}`);
        const verdicts = [appParse(reply, a.kept.length, a.fresh.length), parseIncrementalMilestoneReply(reply, a.kept.length, a.fresh.length)];
        expect(verdicts[1]).toEqual(verdicts[0]);
        const v = verdicts[0];
        if (!v) seenReplies.malformed++;
        else { seenReplies.forgot += v.forgetOld.size; seenReplies.dropped += a.fresh.length - v.keepFresh.size; }
        const ids = [a.kept, a.fresh].map((list) => list.map((t) => t.turnId!));
        app = appApply(a.selection, ids[0], ids[1], v);
        frozen = applyIncrementalVerdict(f.selection, ids[0], ids[1], verdicts[1]);
        expect(frozen).toEqual(app);
      }
      const aged = agedMilestoneCandidates(turns, FLOOR);
      expect(frozenDrop(turns, frozen, FLOOR, pins)).toEqual({
        aged, drop: resolveMilestoneDrop(aged, app && { seen: new Set(app.seen), selected: app.selected && new Set(app.selected) }, pins),
      });
    }
    expect(sent).toBeGreaterThan(25);
    for (const n of Object.values(seenReplies)) expect(n).toBeGreaterThan(0);
  });

  it('names the persona where the app does, and judges several moments at once', () => {
    expect(JSON.stringify(frozenRequest(['old'], ['a', 'b'], 'Tamsin'))).toBe(JSON.stringify(appRequest(['old'], ['a', 'b'], 'Tamsin')));
    expect(frozenRequest(['old'], ['a'], 'Tamsin').system).toContain('The player is Tamsin.');
  });

  // Holds once the app's selector is gone and the comparisons above go with it.
  it('keeps its request', () => {
    const request = JSON.stringify(frozenRequest(['old a', 'old [b](http://x.y)'], ['new c'], 'Tamsin'));
    expect(createHash('sha256').update(request).digest('hex')).toBe('eb254208aebf9dbfa75e6e05cce6481a270f673f11e1004f5b11beeb1eea13e7');
  });
});
