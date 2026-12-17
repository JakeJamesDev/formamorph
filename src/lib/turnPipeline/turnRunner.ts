import type {
  TurnMaterial,
  TurnPassRecord,
  TurnPassRequest,
  TurnPassSubject,
  TurnPlan,
  TurnStage,
} from './turnPlan';
import { classifyTurnError, type TurnErrorKind } from './turnErrors';
import { withImageParts } from '@/lib/aiRequest/imageParts';
import type { OverWindow } from '@/lib/hostedAi/hostedPromptCount';

/**
 * The Turn Pipeline's runner: it executes one {@link TurnPlan} — the up-front router, the planning stages,
 * the narration, and every post-narration pass — through a single injected request adapter, and answers
 * with a typed result rather than a thrown error.
 *
 * Both concurrency modes take the same path: a stage is either dispatched as one batch or one pass at a
 * time, and that is the only thing the knob decides. What a request streams is the Request Transport's
 * business, so reveal pacing and TTS stay outside the runner (ADR-0012).
 */

/** What one dispatched request produced. Fan-out passes contribute one of these per subject. */
export interface TurnPassOutcome {
  id: TurnPassRecord['id'];
  /** The being this request was about, for a fan-out pass. */
  subject?: TurnPassSubject;
  request: TurnPassRequest;
  /** The adapter's answer, verbatim. Empty when the request failed. */
  raw: string;
  /** The pass's own read of the answer, as its own parser returned it. Null when the request failed. */
  parsed: unknown;
  /** Why this request produced nothing. Only a batched pass can carry one — elsewhere a failure ends the turn. */
  error?: unknown;
}

/** Everything one run of a turn produced, however it ended. */
export interface TurnRun {
  /** The material as the turn left it, with each stage's answers folded in. */
  material: TurnMaterial;
  /** Every dispatched request's outcome, in dispatch order. */
  passes: TurnPassOutcome[];
}

/**
 * How a turn ended. `aborted` is the player stopping — an expected, silent exit. `failed` names why in a
 * kind the view maps to guidance, and carries the request that ended it, so the view can tell a foreground
 * failure (which has already spoken for itself) from a silent one. The partial run comes back either way.
 */
export type TurnResult =
  | { status: 'ok'; run: TurnRun }
  | { status: 'aborted'; run: TurnRun }
  | { status: 'failed'; kind: TurnErrorKind; error: unknown; request?: TurnPassRequest; run: TurnRun };

/** What the adapter is told beyond the request itself. */
export interface TurnRequestContext {
  signal: AbortSignal;
}

/** The pipeline's one seam: production sends the real AI call, tests a fake, the harness a recorder. */
export type TurnRequestAdapter = (request: TurnPassRequest, context: TurnRequestContext) => Promise<string>;

/** Where the runner asks the caller to fold its own knowledge into the turn. */
export type TurnAdvanceEvent =
  /** Before a stage's passes are built, so the caller can scope what they render against. */
  | { at: 'stage'; stage: TurnStage }
  /** A written page one is in the material, where a narration pass would have answered. */
  | { at: 'written'; narration: string }
  /** After a pass has answered — all of its subjects, for a fan-out pass. */
  | { at: 'pass'; outcomes: TurnPassOutcome[] };

/**
 * The caller's derivation step: given what the turn has produced so far, what it adds to the material. It
 * is where world knowledge (entities, history, context values) enters, never where requests do — the
 * adapter is the only seam for those. Awaited, so a stage boundary can also be where the caller holds the
 * turn: the narration's read-aloud pass has to finish before the post-narration batch competes with it for
 * the graphics card.
 */
export type TurnAdvance = (
  event: TurnAdvanceEvent,
  material: TurnMaterial,
) => Partial<TurnMaterial> | void | Promise<Partial<TurnMaterial> | void>;

export interface TurnRunnerInput {
  plan: TurnPlan;
  /** The material the turn starts from; the runner folds each stage's answers into a copy of it. */
  material: TurnMaterial;
  request: TurnRequestAdapter;
  signal: AbortSignal;
  advance?: TurnAdvance;
  /**
   * One request has answered — called the moment it settles, not when its stage does, so a caller waiting on
   * a single pass inside a batch is released by that pass rather than by the slowest of its siblings.
   */
  onPassSettled?: (id: TurnPassRecord['id'], outcome: { ok: boolean }) => void;
}

/** Stage order. Every turn walks all five; a stage with no due passes simply dispatches nothing. */
const stages: TurnStage[] = ['preNarration', 'planning', 'narration', 'narratedMove', 'postNarration'];

/** One request to send: the pass that owns it, the subject it is about, and the built payload. */
interface PlannedRequest {
  pass: TurnPassRecord;
  subject?: TurnPassSubject;
  request: TurnPassRequest;
}

/**
 * The post-narration passes are the only ones the concurrency knob batches: they depend on the narration
 * and on nothing from each other. Batched, one failure is absorbed and the Background Pass Queue backfills it later;
 * dispatched one at a time, a failure ends the turn.
 */
const isBatched = (stage: TurnStage, plan: TurnPlan): boolean =>
  stage === 'postNarration' && plan.concurrency === 'parallel';

/** Whether a check's reply says no. Any other reply lets the main request go out. */
const saysNo = (reply: string): boolean => /^[^a-z]*no(?![a-z])/i.test(reply);

/** Send a request, its {@link TurnPassRequest.check} first. A no, or a stop, answers it with an empty reply. */
export async function sendChecked(
  request: TurnPassRequest, send: (request: TurnPassRequest) => Promise<string>, signal?: AbortSignal,
): Promise<string> {
  if (request.check && (saysNo(await send(request.check)) || signal?.aborted)) return '';
  return send(request);
}

export async function runTurn(input: TurnRunnerInput): Promise<TurnResult> {
  const { plan, request, signal, advance, onPassSettled } = input;
  let material: TurnMaterial = { ...input.material };
  const passes: TurnPassOutcome[] = [];
  // The request that ended the turn, recorded where it fails — so nothing downstream has to read anything
  // off the error object to know what it was.
  let failedRequest: TurnPassRequest | undefined;
  const run = (): TurnRun => ({ material, passes });

  /** `over` with each answered outcome's own fold applied. */
  const folded = (over: TurnMaterial, outcomes: readonly TurnPassOutcome[]): TurnMaterial =>
    outcomes.reduce((acc, outcome) => {
      const fold = outcome.error ? undefined : plan.passes.find((pass) => pass.id === outcome.id)?.fold;
      return fold ? { ...acc, ...fold(outcome.parsed) } : acc;
    }, over);

  const applyAdvance = async (event: TurnAdvanceEvent): Promise<void> => {
    if (event.at === 'pass') material = folded(material, event.outcomes);
    const patch = await advance?.(event, material);
    if (patch) material = { ...material, ...patch };
  };

  /** The requests a pass sends this turn: one per subject when it fans out, one otherwise, none when it
   *  is due but has nothing to ask about. */
  const requestsFor = (pass: TurnPassRecord, over: TurnMaterial = material): PlannedRequest[] => {
    if (pass.isReady && !pass.isReady(over)) return [];
    if (!pass.fanOut) {
      return [{ pass, request: withAttachments(pass, pass.buildRequest(plan.input, over)) }];
    }
    const subjects = over.subjects?.[pass.id] ?? [];
    return subjects.map((subject) => {
      const scoped = { ...over, subject };
      return { pass, subject, request: withAttachments(pass, pass.buildRequest(plan.input, scoped)) };
    });
  };

  /** A built request with the turn's images on its last user message, for a pass the plan gives them to. */
  const withAttachments = (pass: TurnPassRecord, request: TurnPassRequest): TurnPassRequest => {
    if (!plan.attachmentPasses.includes(pass.id)) return request;
    const { fit } = request;
    return {
      ...request,
      messages: withImageParts(request.messages, plan.attachments),
      // A rebuilt request carries the images too.
      ...(fit && { fit: (over: OverWindow) => { const next = fit(over); return next && { ...next, messages: withImageParts(next.messages, plan.attachments) }; } }),
    };
  };

  const send = (planned: PlannedRequest): Promise<string> => {
    const answer = sendChecked(planned.request, (each) => request(each, { signal }), signal);
    return answer.then(
      (raw) => {
        onPassSettled?.(planned.pass.id, { ok: true });
        return raw;
      },
      (error) => {
        onPassSettled?.(planned.pass.id, { ok: false });
        throw error;
      },
    );
  };

  /** A send whose failure ends the turn, so the request that did it is worth remembering. The batch's are
   *  not: it absorbs them and the turn carries on. First rejection wins — it is the one the caller sees. */
  const sendOrEndTurn = async (planned: PlannedRequest): Promise<string> => {
    try {
      return await send(planned);
    } catch (error) {
      failedRequest ??= planned.request;
      throw error;
    }
  };

  const envelope = (planned: PlannedRequest) => ({
    id: planned.pass.id,
    ...(planned.subject ? { subject: planned.subject } : {}),
    request: planned.request,
  });

  /** Read an answer through the pass that asked for it, with the subject its parser may need. */
  const outcomeOf = (planned: PlannedRequest, raw: string, over: TurnMaterial = material): TurnPassOutcome => ({
    ...envelope(planned),
    raw,
    parsed: planned.pass.parseResponse(raw, { ...over, subject: planned.subject }),
  });

  const failedOutcome = (planned: PlannedRequest, error: unknown): TurnPassOutcome => ({
    ...envelope(planned),
    raw: '',
    parsed: null,
    error,
  });

  try {
    for (const stage of stages) {
      if (signal.aborted) return { status: 'aborted', run: run() };
      await applyAdvance({ at: 'stage', stage });
      if (stage === 'narration' && plan.writtenNarration !== null) {
        material = { ...material, narration: plan.writtenNarration };
        await applyAdvance({ at: 'written', narration: plan.writtenNarration });
        if (signal.aborted) return { status: 'aborted', run: run() };
        continue;
      }
      const stagePasses = plan.passes.filter((pass) => pass.stage === stage);
      if (stagePasses.length === 0) continue;

      if (isBatched(stage, plan)) {
        // One batch: every request the stage sends, dispatched together and settled together. A pass that reads
        // another's answer goes out once that one settles; the rest do not wait for it.
        const dispatch = (pass: TurnPassRecord, over: TurnMaterial) => {
          const planned = requestsFor(pass, over);
          // A failed request contributes an empty outcome rather than ending the turn — its feature is either
          // backfilled by the Background Pass Queue or simply absent this turn.
          const outcomes = Promise.allSettled(planned.map(send)).then((settled) => planned.map((entry, i) => {
            const answer = settled[i];
            return answer.status === 'fulfilled' ? outcomeOf(entry, answer.value, over) : failedOutcome(entry, answer.reason);
          }));
          return { sent: planned.length > 0, outcomes };
        };
        const answered = new Map<TurnPassRecord['id'], { sent: boolean; outcomes: Promise<TurnPassOutcome[]> }>();
        for (const pass of stagePasses) {
          const prior = pass.after ? answered.get(pass.after) : undefined;
          answered.set(pass.id, prior?.sent
            ? {
                sent: true,
                outcomes: prior.outcomes.then((outcomes) => (signal.aborted ? [] : dispatch(pass, folded(material, outcomes)).outcomes)),
              }
            : dispatch(pass, material));
        }
        const batch = (await Promise.all(stagePasses.map((pass) => answered.get(pass.id)?.outcomes ?? []))).flat();
        if (signal.aborted) return { status: 'aborted', run: run() };
        passes.push(...batch);
        // A pass that sent nothing has nothing to advance from, exactly as when it is dispatched alone.
        for (const pass of stagePasses) {
          const outcomes = batch.filter((outcome) => outcome.id === pass.id);
          if (outcomes.length > 0) await applyAdvance({ at: 'pass', outcomes });
        }
        continue;
      }

      // A companion goes out with the stage's first request when parallel, and right after the pass before it
      // when serial. Its failures are dropped, so it never ends the turn.
      const parallel = plan.concurrency === 'parallel';
      const companionPlans = stagePasses.filter((pass) => pass.companion)
        .map((pass) => ({ pass, planned: parallel ? requestsFor(pass) : [] }));
      let companionAnswers: Promise<PromiseSettledResult<string>[]>[] | null = null;
      const startCompanions = () => {
        companionAnswers ??= companionPlans.map(({ planned }) => Promise.allSettled(planned.map(send)));
        return companionAnswers;
      };
      /** One companion's settled answers as outcomes, a failure as an empty one. */
      const companionOutcomes = (planned: PlannedRequest[], settled: PromiseSettledResult<string>[]) =>
        planned.map((entry, j) => {
          const answer = settled[j];
          return answer.status === 'fulfilled' ? outcomeOf(entry, answer.value) : failedOutcome(entry, answer.reason);
        });

      // One pass at a time. A fan-out pass still sends its subjects together when the knob says parallel —
      // they are independent of each other, and only the pass boundary is sequential.
      for (const pass of stagePasses) {
        if (pass.companion && parallel) continue;
        const planned = requestsFor(pass);
        if (planned.length === 0) continue;
        const outcomes: TurnPassOutcome[] = [];
        if (pass.companion) {
          for (const entry of planned) {
            const [settled] = await Promise.allSettled([send(entry)]);
            if (signal.aborted) return { status: 'aborted', run: run() };
            outcomes.push(...companionOutcomes([entry], [settled]));
          }
        } else if (parallel) {
          const answered = Promise.all(planned.map(sendOrEndTurn));
          startCompanions();
          const answers = await answered;
          if (signal.aborted) return { status: 'aborted', run: run() };
          outcomes.push(...planned.map((entry, i) => outcomeOf(entry, answers[i])));
        } else {
          for (const entry of planned) {
            const raw = await sendOrEndTurn(entry);
            if (signal.aborted) return { status: 'aborted', run: run() };
            outcomes.push(outcomeOf(entry, raw));
          }
        }
        passes.push(...outcomes);
        if (pass.stage === 'narration') {
          const narration = outcomes[0].raw;
          // An empty narration is not a stop: the model returned nothing, or spent the whole response on
          // reasoning. There is no story text to play, so the turn cannot advance and nothing downstream runs.
          if (!narration) {
            return { status: 'failed', kind: 'emptyNarration', error: null, run: run() };
          }
          material = { ...material, narration };
        }
        await applyAdvance({ at: 'pass', outcomes });
      }

      if (!parallel) continue;
      for (const [i, { planned }] of companionPlans.entries()) {
        const settled = await startCompanions()[i];
        if (signal.aborted) return { status: 'aborted', run: run() };
        const outcomes = companionOutcomes(planned, settled);
        passes.push(...outcomes);
        if (outcomes.length > 0) await applyAdvance({ at: 'pass', outcomes });
      }
    }
  } catch (error) {
    // A stopped turn is stopped however the adapter left — an abort that surfaces as a rejection is still
    // the player's silent exit, not a failure to explain.
    if (signal.aborted) return { status: 'aborted', run: run() };
    return { status: 'failed', kind: classifyTurnError(error), error, request: failedRequest, run: run() };
  }

  // No tail abort check: every await above is followed by one, and nothing between the last of them and
  // here can await, so a stop can only land where it is already read.
  return { status: 'ok', run: run() };
}
