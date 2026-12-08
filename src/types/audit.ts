import type { AUDIT_ACTIONS } from '@/lib/auditActions';

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Who did it, as they were at the time. */
export interface AuditActor {
  id: string | null;
  username: string | null;
  /** Whether they were an admin when they did it — an account demoted since still acted as one then. */
  wasAdmin: boolean;
  /**
   * What they were, which `wasAdmin` cannot say for a mod or a dev. Null for an ordinary account, and on
   * an entry recorded before the role was kept — there is no way to know what anybody was then.
   */
  role?: string | null;
}

/** One recorded event. Every name is a snapshot, so an entry reads after its subject is gone. */
export interface AuditEntry {
  id: number;
  action: AuditAction;
  actor: AuditActor;
  /** The account it was done to, when that is somebody other than the actor. */
  targetUser: { id: string | null; username: string | null } | null;
  /** What it was done to: a kind (`world`, `entity`, `dictionary`, `comment`, `account`, `bug`,
   *  `suggestion`) and its name. */
  target: { kind: string | null; name: string | null; id?: string | null } | null;
  /** Enough of what was removed to know what it was; never the whole of it. */
  snippet: string | null;
  createdAt: string;
}
