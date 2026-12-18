// The Item Pick probe's numbers: changed turns let through, idle turns skipped, changes lost against the full pass,
// and tokens per turn with the pick counted. The pick runs every turn; the full pass runs when the pick lets it.

export interface PickRow {
  arm: string;
  id: string;
  run: number;
  want: 'yes' | 'no' | 'either';
  /** The pick let the Inventory pass go out: a change named, or a reply it could not read. For `full`, any op. */
  through: boolean;
  readable: boolean;
  prompt: number;
  completion: number;
}

export interface ArmScore {
  arm: string;
  changed: { through: number; of: number };
  idle: { skipped: number; of: number };
  unreadable: number;
  /** Turns where the full pass recorded an op and the pick skipped it, idle cases excluded. */
  lost: string[];
  /** Mean tokens per turn: today's full pass alone, then the pick plus the full pass it lets through. */
  perTurn?: { today: number; gated: number };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const key = (r: Pick<PickRow, 'id' | 'run'>) => `${r.id}#${r.run}`;
const tokens = (r: PickRow) => r.prompt + r.completion;

export function scoreArm(arm: string, rows: readonly PickRow[]): ArmScore {
  const mine = rows.filter((r) => r.arm === arm);
  const yes = mine.filter((r) => r.want === 'yes');
  const no = mine.filter((r) => r.want === 'no');
  const score: ArmScore = {
    arm,
    changed: { through: yes.filter((r) => r.through).length, of: yes.length },
    idle: { skipped: no.filter((r) => !r.through).length, of: no.length },
    unreadable: mine.filter((r) => !r.readable).length,
    lost: [],
  };
  if (arm === 'full') return score;
  const full = new Map(rows.filter((r) => r.arm === 'full').map((r) => [key(r), r]));
  const paired = mine.filter((r) => full.has(key(r)));
  if (!paired.length) return score;
  score.lost = paired.filter((r) => !r.through && r.want !== 'no' && full.get(key(r))!.through).map((r) => `${r.id} r${r.run + 1}`);
  score.perTurn = {
    today: mean(paired.map((r) => tokens(full.get(key(r))!))),
    gated: mean(paired.map((r) => tokens(r) + (r.through ? tokens(full.get(key(r))!) : 0))),
  };
  return score;
}
