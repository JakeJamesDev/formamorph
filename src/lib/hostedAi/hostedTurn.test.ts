import { afterEach, expect, it, vi } from 'vitest';
import { HostedTurn, type HostedTurnClaim } from '@/lib/hostedAi/hostedTurn';

const CALLS = 3;
const STEPS = 5;
const LIMIT_SECONDS = 60;
const PER_CALL = ['claims', 'opens with an id', 'opens without an id', 'fails', 'stops'] as const;

interface Act { call: number; does: (typeof PER_CALL)[number] | 'turn expires' }
interface Call { claim: HostedTurnClaim | null; state: 'waits' | 'opening' | 'joined' | 'stopped' | 'reported'; reports: number; stop: AbortController }

const ACTS: Act[] = [
  ...Array.from({ length: CALLS }, (_, call) => PER_CALL.map((does) => ({ call, does }))).flat(),
  { call: -1, does: 'turn expires' },
];

let now = 0;

/** Lets every waiting claim settle. */
const settle = () => new Promise<void>((resolve) => { setImmediate(resolve); });

/** A call that opened reports up to twice, so the second report can come after another call took over. */
function canHappen(calls: Call[], { call: index, does }: Act): boolean {
  if (does === 'turn expires') return true;
  if (does === 'claims') return index === calls.length;
  const call = calls[index];
  if (does === 'stops') return call?.state === 'waits';
  return call?.state === 'opening' || (call?.state === 'reported' && call.reports < 2);
}

/** Plays one order on a new turn. `broken` names the rule it breaks; `next` holds the acts that can follow. */
async function play(order: Act[], seen: Set<string>): Promise<{ broken: string | null; next: Act[] }> {
  now = 1_000_000;
  const turn = new HostedTurn();
  const calls: Call[] = [];
  let liveId: string | null = null;
  let broken: string | null = null;
  for (const [step, { call: index, does }] of order.entries()) {
    const call = calls[index];
    if (does === 'turn expires') {
      now += LIMIT_SECONDS * 1000;
    } else if (does === 'claims') {
      const added: Call = { claim: null, state: 'waits', reports: 0, stop: new AbortController() };
      calls.push(added);
      void turn.claim(added.stop.signal, LIMIT_SECONDS).then((claim) => {
        added.claim = claim;
        added.state = !claim ? 'stopped' : claim.turnId === null ? 'opening' : 'joined';
        if (claim?.turnId && claim.turnId !== liveId) broken = 'a call joins the turn that the holder opened';
      });
    } else if (does === 'stops') {
      call.stop.abort();
    } else {
      const id = does === 'opens with an id' ? `turn-${step}` : null;
      if (call.reports === 0 && id) liveId = id;
      if (does === 'fails') call.claim?.failed(); else call.claim?.opened(id);
      call.reports += 1;
      call.state = 'reported';
    }
    await settle();
    for (const { state } of calls) seen.add(state);
    const opening = calls.filter((c) => c.state === 'opening').length;
    if (opening > 1) broken = 'one call opens at a time';
    if (opening === 0 && calls.some((c) => c.state === 'waits')) broken = 'a call waits only while another opens';
    if (broken) break;
  }
  return { broken, next: ACTS.filter((act) => canHappen(calls, act)) };
}

afterEach(() => { vi.restoreAllMocks(); });

it('lets one call at a time open the turn, in every order of claims, reports, stops and expiries', async () => {
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const seen = new Set<string>();
  let orders: Act[][] = [[]];
  for (let step = 0; step <= STEPS; step += 1) {
    const longer: Act[][] = [];
    for (const order of orders) {
      const { broken, next } = await play(order, seen);
      const told = order.map(({ call, does }) => (call < 0 ? does : `call ${call} ${does}`)).join(' > ');
      expect(broken, told).toBeNull();
      if (step < STEPS) longer.push(...next.map((act) => [...order, act]));
    }
    orders = longer;
  }
  expect([...seen].sort()).toEqual(['joined', 'opening', 'reported', 'stopped', 'waits']);
});
