import type { ChatMessage, RuntimeItem } from '@/types';
import type { TransportRequest } from '@/lib/aiRequest/requestTransport';
import { applyDiary, applyDigest, parseTurnContent, type StoredName } from '@/lib/turnDigest';
import { sameCharacterName, sameNameSpelling } from '@/lib/entityMatch';
import { isDiaryDeleted, type TurnTextEdits } from '@/lib/turnTextEdits';
import { cleanDiscoveredDescription } from '@/lib/runtimeCharacters';
import { cleanItemDescription, dueItemDescriptions, type DescribeItemTarget } from '@/lib/inventory/describe';
import type { MemoryNarrationFor, ReadingNames, StoredTurn } from '@/lib/coref/mentionMemory';

/**
 * The Background Pass Queue: runs the silent passes a turn leaves behind while nothing else holds the
 * model. React-free; the view hands it snapshots and the queue decides what starts, applies results
 * through a session guard, and sets a failed pass aside for the rest of the idle window.
 */

/** The most passes that run at once in concurrent mode; a long save's backlog would otherwise send all of it. */
export const MAX_CONCURRENT_PASSES = 4;
/** How long the queue starts nothing after a rate-limited pass: the server limit is a sliding minute. */
export const RATE_LIMIT_PAUSE_MS = 60_000;

const isRateLimited = (error: unknown) => (error as { status?: unknown } | null)?.status === 429;

export type BackgroundPassKind = 'discover' | 'describeItem' | 'digest' | 'diary';

/** What the queue reads on each tick. */
export interface QueueSnapshot {
  history: ChatMessage[];
  /** A turn, a scene render, or other work holds the model, so nothing new starts. */
  busy: boolean;
  concurrent: boolean;
  /** The latest turn's passes start before an older turn's. */
  latestTurnFirst?: boolean;
  memoryDigests: boolean;
  describeCharacters: boolean;
  /** Character Diaries is on and Staged thinking reads them. */
  characterDiaries: boolean;
  /** The cast: every entity a diary can be written as. */
  entityNames: readonly string[];
  /** Deleted characters, never described again. */
  suppressedNames: readonly string[];
  /** The names the cast had when a stored turn played; a character renamed since is nobody new. Absent ⇒ none. */
  namesAtTurn?: (turnId: string) => readonly string[];
  /** Finds the current name of each character a stored turn names. Absent ⇒ as stored. */
  storedName?: StoredName;
  /** The save's runtime items; one with no description is due for one. Absent ⇒ none. */
  runtimeItems?: readonly RuntimeItem[];
  /** A stored turn's participants from its Mention Reading, beside its stored ones. Absent ⇒ none. */
  readingNames?: ReadingNames;
  /** The bracketed narration the digest and diary passes read. Absent, or null for a turn ⇒ the plain text. */
  memoryNarration?: MemoryNarrationFor;
  /** The player's text changes; a deleted diary entry is never written again. Absent ⇒ none. */
  textEdits?: TurnTextEdits;
}

/** What every pass target names: a stored turn and the narration the pass reads. */
interface TurnTarget {
  turnId: string;
  narration: string;
}

/** One stored turn a digest summarizes. `action` is the paired user message as stored. */
export interface DigestTarget extends TurnTarget {
  action: string;
}

/** One name a stored turn introduces that no entity backs yet. */
export interface DiscoverTarget extends TurnTarget {
  name: string;
  locationId?: string;
}

/** One participant of a stored turn who has no diary entry yet, by the name that turn stored. */
export interface DiaryTarget extends TurnTarget {
  name: string;
}

/** What the view supplies: the request path, the request builders and the state writers. */
export interface QueueEnv {
  send(request: TransportRequest): Promise<string>;
  digestRequest(target: DigestTarget): TransportRequest;
  discoverRequest(target: DiscoverTarget): TransportRequest;
  describeItemRequest(target: DescribeItemTarget): TransportRequest;
  /** Built when the pass starts, so it reads the entity text a discover just wrote. */
  diaryRequest(target: DiaryTarget): TransportRequest;
  setHistory(update: (prev: ChatMessage[]) => ChatMessage[]): void;
  /** Adds the described character to the save's discovered entities. */
  addDiscovered(target: DiscoverTarget, description: string): void;
  /** Sets the runtime item's description unless it already has one (Q144). */
  describeItem(target: DescribeItemTarget, description: string): void;
  /** The view's session counter, bumped on load and on new game. */
  session(): number;
}

export interface BackgroundPassQueue {
  update(snapshot: QueueSnapshot): void;
  /**
   * Runs a player-started request as a foreground job: it waits until no turn, scene render or pass holds
   * the model, then holds the queue while it runs. `cancel` removes a waiting job and aborts a running one;
   * `abort` and `dispose` do the same. Resolves to the job's value in a wrapper, or null when it was canceled, so a job may return null itself.
   */
  runForeground<T>(job: (signal: AbortSignal) => Promise<T>, cancel?: AbortSignal): Promise<{ value: T } | null>;
  /** Cancels every running pass and foreground job. Leaving the game and loading a save call it. */
  abort(): void;
  dispose(): void;
  /** The kinds running now; a new set on every change. */
  running(): ReadonlySet<BackgroundPassKind>;
  /**
   * The latest turn still runs or owes a pass, or something else holds the model. An older turn's backlog does not
   * count, nor does a pass that failed or waits out a rate limit.
   */
  latestTurnBusy(): boolean;
  /** A foreground job is waiting for the model. */
  waiting(): boolean;
  subscribe(listener: () => void): () => void;
}

/** The writes one pass may make, guarded by the queue. */
interface PassWriter {
  history(update: (prev: ChatMessage[]) => ChatMessage[]): void;
  discovered(target: DiscoverTarget, description: string): void;
  itemDescribed(target: DescribeItemTarget, description: string): void;
  /** Whether `history` still holds the narration the pass read. */
  isCurrent(history: ChatMessage[]): boolean;
}

interface PreparedPass {
  request: TransportRequest;
  /** Writes the reply; false sets the pass aside. */
  apply(reply: string, write: PassWriter): boolean;
}

interface DueItem {
  kind: BackgroundPassKind;
  key: string;
  /** The character a discover describes; one runs per character at a time. */
  group?: string;
  turnId: string;
  narration: string;
  /** The state the pass reads; an applied pass stays out while a snapshot still shows this state. */
  signature: string;
  prepare(): PreparedPass;
}

const isWritten = (summary: unknown) => typeof summary === 'string';

/** Stores a reply on its turn, only while the turn still holds the narration the pass read. Never sets the pass aside. */
const storeOnTurn = (write: PassWriter, store: (history: ChatMessage[]) => ChatMessage[] | null): true => {
  write.history((prev) => (write.isCurrent(prev) ? store(prev) ?? prev : prev));
  return true;
};

/** What a memory pass sends for `target`: its bracketed view when one exists, and the scrub for the reply. */
function memoryInput<T extends TurnTarget>(
  snapshot: Pick<QueueSnapshot, 'memoryNarration'>, target: T,
): { target: T; scrub(reply: string): string } {
  const view = snapshot.memoryNarration?.(target.turnId, target.narration);
  return view
    ? { target: { ...target, narration: view.text }, scrub: view.scrub }
    : { target, scrub: (reply) => reply };
}

/** What the diary pass sends for `name` on `turnId`, and the scrub for its reply. Null when the turn has no narration. */
export function diaryPassInput(
  history: ChatMessage[], turnId: string, name: string, memoryNarration?: MemoryNarrationFor,
): { target: DiaryTarget; scrub(reply: string): string } | null {
  const narration = narrationOf(history, turnId);
  return narration?.trim() ? memoryInput({ memoryNarration }, { turnId, name, narration }) : null;
}

/** The digest target at `index`, paired with the user message before it as stored. */
const targetAt = (history: ChatMessage[], index: number, turnId: string, narration: string): DigestTarget => {
  const paired = history[index - 1];
  return { turnId, narration, action: paired?.role === 'user' ? paired.content : '' };
};

/** Every turn due for a digest, oldest first. An empty summary counts as written. */
export function dueDigests(history: ChatMessage[]): DigestTarget[] {
  const due: DigestTarget[] = [];
  history.forEach((message, i) => {
    if (message.role !== 'assistant') return;
    const turn = parseTurnContent(message.content);
    if (!turn?.turnId || isWritten(turn.summary)) return;
    const narration = turn.narration ?? '';
    if (narration.trim()) due.push(targetAt(history, i, turn.turnId, narration));
  });
  return due;
}

/** The digest target for one turn, written or not, or null when the turn is gone or its narration is blank. */
export function digestTarget(history: ChatMessage[], turnId: string): DigestTarget | null {
  const index = history.findIndex((m) => m.role === 'assistant' && parseTurnContent(m.content)?.turnId === turnId);
  const narration = index < 0 ? '' : parseTurnContent(history[index].content)?.narration ?? '';
  return narration.trim() ? targetAt(history, index, turnId, narration) : null;
}

function narrationOf(history: ChatMessage[], turnId: string): string | undefined {
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const turn = parseTurnContent(message.content);
    if (turn?.turnId === turnId) return turn.narration ?? '';
  }
  return undefined;
}

const isKnown = (name: string, names: readonly string[]) => names.some((known) => sameCharacterName(name, known));

/** The assistant turns a pass can read: an id, narration and participants, `readingNames` among them. Oldest first.
 *  `storedName` keeps a renamed participant from counting again under the current name its reading gives. */
function participantTurns(history: ChatMessage[], readingNames?: ReadingNames, storedName?: StoredName) {
  const turns: Array<{
    turnId: string; narration: string; names: string[]; diaries: Record<string, string> | undefined; locationId?: string;
    spellings?: ReadonlyMap<string, string>;
  }> = [];
  const prior: StoredTurn[] = [];
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const turn = parseTurnContent(message.content);
    const narration = turn?.narration ?? '';
    if (!turn?.turnId || !narration.trim()) {
      prior.push({ turnId: turn?.turnId ?? '', narration });
      continue;
    }
    // A stored name a reading pooled under another spelling of it counts under that one (Q73, Q76).
    const spellings = readingNames?.spellings?.(turn.turnId, narration, prior);
    const pooledAs = (name: string) => {
      const pooled = spellings?.get(name);
      return pooled !== undefined && sameNameSpelling(name, pooled) ? pooled : name;
    };
    const stored = [...new Set((turn.entities ?? []).map(pooledAs))];
    const held = stored.map((name) => storedName?.(name, turn.turnId) ?? name);
    const added = readingNames?.(turn.turnId, narration, prior, turn.hiddenEntityIds).filter((name) => !held.some((s) => sameCharacterName(s, name))) ?? [];
    prior.push({ turnId: turn.turnId, narration });
    const names = added.length ? [...stored, ...added] : stored;
    if (!names.length) continue;
    turns.push({ turnId: turn.turnId, narration, names, diaries: turn.diaries, locationId: turn.locationId, spellings });
  }
  return turns;
}

/** Every (turn, name) pair a name no entity backs makes due for a description, oldest turn first. A pooled name
 *  is backed when any spelling pooled under it is (Q73). `namesAtTurn` backs a name for its own turn only. */
export function dueDiscoveries(
  history: ChatMessage[], knownNames: readonly string[], readingNames?: ReadingNames, namesAtTurn?: QueueSnapshot['namesAtTurn'],
): DiscoverTarget[] {
  const due: DiscoverTarget[] = [];
  for (const turn of participantTurns(history, readingNames)) {
    const spellingsOf = (name: string) => [...(turn.spellings ?? [])]
      .flatMap(([spelling, pooled]) => (pooled === name && sameNameSpelling(spelling, pooled) ? [spelling] : []));
    const isBacked = (name: string, names: readonly string[]) => [name, ...spellingsOf(name)].some((form) => isKnown(form, names));
    for (const name of turn.names) {
      if (name.trim() && !isBacked(name, knownNames) && !isBacked(name, namesAtTurn?.(turn.turnId) ?? [])) {
        due.push({ turnId: turn.turnId, name, narration: turn.narration, locationId: turn.locationId });
      }
    }
  }
  return due;
}

/** Every (turn, name) pair still missing a diary entry the player didn't delete, oldest turn first. */
export function dueDiaries(
  history: ChatMessage[], readingNames?: ReadingNames, textEdits?: TurnTextEdits, storedName?: StoredName,
): DiaryTarget[] {
  const due: DiaryTarget[] = [];
  for (const { turnId, narration, names, diaries } of participantTurns(history, readingNames, storedName)) {
    const nameNow = (name: string) => storedName?.(name, turnId) ?? name;
    const written = new Set(Object.keys(diaries ?? {}).map(nameNow));
    for (const name of names) {
      if (written.has(nameNow(name)) || isDiaryDeleted(textEdits, turnId, nameNow(name), storedName)) continue;
      written.add(nameNow(name));
      due.push({ turnId, name, narration });
    }
  }
  return due;
}

/** The due passes in serial priority order: discover, describeItem, digest, diary. */
function dueItems(snapshot: QueueSnapshot, env: QueueEnv): DueItem[] {
  const items: DueItem[] = [];
  if (snapshot.describeCharacters) {
    const known = [...snapshot.entityNames, ...snapshot.suppressedNames];
    for (const target of dueDiscoveries(snapshot.history, known, snapshot.readingNames, snapshot.namesAtTurn)) {
      items.push({
        kind: 'discover',
        key: `discover:${target.turnId}:${target.name}`,
        group: target.name,
        turnId: target.turnId,
        narration: target.narration,
        signature: target.narration,
        prepare: () => ({
          request: env.discoverRequest(target),
          apply: (reply, write) => {
            const description = cleanDiscoveredDescription(reply, target.name);
            if (!description) return false;
            write.discovered(target, description);
            return true;
          },
        }),
      });
    }
  }
  for (const target of dueItemDescriptions(snapshot.history, snapshot.runtimeItems ?? [])) {
    items.push({
      kind: 'describeItem',
      key: `describeItem:${target.runtimeItemId}`,
      turnId: target.turnId,
      narration: target.narration,
      signature: target.narration,
      prepare: () => ({
        request: env.describeItemRequest(target),
        apply: (reply, write) => {
          const description = cleanItemDescription(reply, target.name);
          if (!description) return false;
          write.itemDescribed(target, description);
          return true;
        },
      }),
    });
  }
  const digests = snapshot.memoryDigests ? dueDigests(snapshot.history) : [];
  for (const target of digests) {
    items.push({
      kind: 'digest',
      key: `digest:${target.turnId}`,
      turnId: target.turnId,
      narration: target.narration,
      signature: target.narration,
      prepare: () => {
        const input = memoryInput(snapshot, target);
        return {
          request: env.digestRequest(input.target),
          apply: (reply, write) => storeOnTurn(write, (prev) => applyDigest(prev, target.turnId, input.scrub(reply))),
        };
      },
    });
  }
  if (snapshot.characterDiaries) {
    for (const target of dueDiaries(snapshot.history, snapshot.readingNames, snapshot.textEdits, snapshot.storedName)) {
      // A new name waits until its entity shows in a snapshot, so the request reads the description. A name
      // no entity backs and no discover is coming for never gets one.
      if (!isKnown(snapshot.storedName?.(target.name, target.turnId) ?? target.name, snapshot.entityNames)) continue;
      items.push({
        kind: 'diary',
        key: `diary:${target.turnId}:${target.name}`,
        turnId: target.turnId,
        narration: target.narration,
        signature: target.narration,
        prepare: () => {
          const input = memoryInput(snapshot, target);
          return {
            request: env.diaryRequest(input.target),
            // An empty entry is stored too, so the participant is not asked again.
            apply: (reply, write) => storeOnTurn(write, (prev) => applyDiary(prev, target.turnId, target.name, input.scrub(reply))),
          };
        },
      });
    }
  }
  return items;
}

function latestStoredTurnId(history: ChatMessage[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const turnId = history[i].role === 'assistant' ? parseTurnContent(history[i].content)?.turnId : undefined;
    if (turnId) return turnId;
  }
  return null;
}

/** The due passes that are the latest turn's own. A character an older turn introduced is that turn's discover. */
function latestTurnItems(due: readonly DueItem[], history: ChatMessage[]): DueItem[] {
  const latest = latestStoredTurnId(history);
  const introduced: string[] = [];
  return due.filter(({ group, turnId }) => {
    if (group !== undefined) {
      if (introduced.some((name) => sameCharacterName(name, group))) return false;
      introduced.push(group);
    }
    return turnId === latest;
  });
}

/** Creates an idle queue; it ticks on every {@link BackgroundPassQueue.update} and after every pass ends. */
export function createBackgroundPassQueue(env: QueueEnv): BackgroundPassQueue {
  let snapshot: QueueSnapshot | null = null;
  let controller = new AbortController();
  let disposed = false;
  const runningItems = new Map<string, Pick<DueItem, 'kind' | 'group' | 'turnId'>>();
  let runningKinds: ReadonlySet<BackgroundPassKind> = new Set();
  const setAside = new Set<string>();
  // An applied pass by key, with the signature it read: a render can lag behind the write it made.
  const applied = new Map<string, { signature: string; group?: string }>();
  // Each history the queue wrote, mapped to the one it wrote over.
  const ownWrites = new WeakMap<ChatMessage[], ChatMessage[]>();
  const listeners = new Set<() => void>();
  let lastSession = env.session();
  // Foreground jobs start oldest first, one at a time, and keep every pass from starting while any waits or runs.
  const foregroundWaiting: Array<{ run(): void; drop(): void }> = [];
  let foregroundRunning = false;
  let pause: ReturnType<typeof setTimeout> | null = null;

  const publish = () => {
    runningKinds = new Set([...runningItems.values()].map((item) => item.kind));
    listeners.forEach((listener) => listener());
  };

  const isForeign = (next: ChatMessage[], last: ChatMessage[]) => {
    let at = next;
    while (at !== last) {
      const before = ownWrites.get(at);
      if (!before) return true;
      at = before;
    }
    return false;
  };

  const writeHistory = (update: (prev: ChatMessage[]) => ChatMessage[]) => env.setHistory((prev) => {
    const next = update(prev);
    if (next !== prev) ownWrites.set(next, prev);
    return next;
  });

  const start = (item: DueItem) => {
    const signal = controller.signal;
    const session = env.session();
    const isCurrent = (history: ChatMessage[]) =>
      env.session() === session && narrationOf(history, item.turnId) === item.narration;
    runningItems.set(item.key, { kind: item.kind, group: item.group, turnId: item.turnId });
    void (async () => {
      let outcome: 'applied' | 'setAside' | 'dropped' | 'canceled' | 'rateLimited';
      try {
        const prepared = item.prepare();
        const reply = await env.send({ ...prepared.request, signal });
        if (signal.aborted || disposed) outcome = 'canceled';
        else if (!snapshot || !isCurrent(snapshot.history)) outcome = 'dropped';
        else {
          const write: PassWriter = {
            history: writeHistory, discovered: env.addDiscovered,
            itemDescribed: env.describeItem, isCurrent,
          };
          outcome = prepared.apply((reply ?? '').trim(), write) ? 'applied' : 'setAside';
        }
      } catch (error) {
        outcome = signal.aborted ? 'canceled' : isRateLimited(error) ? 'rateLimited' : 'setAside';
      }
      if (disposed) return;
      runningItems.delete(item.key);
      if (outcome === 'setAside') setAside.add(item.key);
      if (outcome === 'rateLimited') {
        if (pause) clearTimeout(pause);
        pause = setTimeout(() => {
          pause = null;
          tick();
        }, RATE_LIMIT_PAUSE_MS);
      }
      if (outcome === 'applied') applied.set(item.key, { signature: item.signature, group: item.group });
      publish();
      tick();
    })();
  };

  const tick = () => {
    // A new session waits for its first snapshot; the one held is the old save's.
    if (disposed || !snapshot || snapshot.busy || env.session() !== lastSession) return;
    if (foregroundRunning) return;
    if (foregroundWaiting.length > 0) {
      if (runningItems.size === 0) {
        foregroundWaiting.shift()!.run();
        publish();
      }
      return;
    }
    if (pause) return;
    let due = dueItems(snapshot, env);
    if (snapshot.latestTurnFirst) {
      const first = new Set(latestTurnItems(due, snapshot.history));
      due = [...first, ...due.filter((item) => !first.has(item))];
    }
    if (!snapshot.concurrent && runningItems.size > 0) return;
    const dueKeys = new Set(due.map((item) => item.key));
    for (const key of applied.keys()) if (!dueKeys.has(key)) applied.delete(key);
    // One discover per character: not while another runs or has applied, nor twice in one start.
    const claimed = [...runningItems.values(), ...applied.values()].flatMap((entry) => entry.group ?? []);
    const ready: DueItem[] = [];
    for (const item of due) {
      if (runningItems.has(item.key) || setAside.has(item.key) || applied.get(item.key)?.signature === item.signature) continue;
      const { group } = item;
      if (group !== undefined) {
        if (claimed.some((name) => sameCharacterName(name, group))) continue;
        claimed.push(group);
      }
      ready.push(item);
    }
    const toStart = ready.slice(0, snapshot.concurrent ? Math.max(0, MAX_CONCURRENT_PASSES - runningItems.size) : 1);
    if (toStart.length === 0) return;
    toStart.forEach(start);
    publish();
  };

  return {
    update(next) {
      if (disposed) return;
      const session = env.session();
      if (session !== lastSession) applied.clear();
      if (session !== lastSession || (snapshot && isForeign(next.history, snapshot.history))) setAside.clear();
      lastSession = session;
      snapshot = next;
      tick();
    },
    runForeground<T>(job: (signal: AbortSignal) => Promise<T>, cancel?: AbortSignal) {
      return new Promise<{ value: T } | null>((resolve, reject) => {
        if (disposed || cancel?.aborted) return resolve(null);
        const own = new AbortController();
        const queueSignal = controller.signal;
        const stop = () => own.abort();
        const onCancel = () => {
          own.abort();
          const at = foregroundWaiting.indexOf(entry);
          if (at < 0) return;
          foregroundWaiting.splice(at, 1);
          entry.drop();
          publish();
          tick();
        };
        const entry = {
          drop: () => {
            cancel?.removeEventListener('abort', onCancel);
            resolve(null);
          },
          run: () => {
            foregroundRunning = true;
            queueSignal.addEventListener('abort', stop, { once: true });
            const done = () => {
              cancel?.removeEventListener('abort', onCancel);
              queueSignal.removeEventListener('abort', stop);
              foregroundRunning = false;
              if (disposed) return;
              publish();
              tick();
            };
            let started: Promise<T>;
            try { started = job(own.signal); } catch (error) { started = Promise.reject(error); }
            started.then(
              (value) => { done(); resolve(own.signal.aborted ? null : { value }); },
              (error: unknown) => { done(); if (own.signal.aborted) resolve(null); else reject(error); },
            );
          },
        };
        cancel?.addEventListener('abort', onCancel, { once: true });
        foregroundWaiting.push(entry);
        publish();
        tick();
      });
    },
    abort() {
      controller.abort();
      controller = new AbortController();
      foregroundWaiting.splice(0).forEach((entry) => entry.drop());
      publish();
    },
    dispose() {
      disposed = true;
      if (pause) clearTimeout(pause);
      controller.abort();
      foregroundWaiting.splice(0).forEach((entry) => entry.drop());
      runningItems.clear();
      listeners.clear();
    },
    running: () => runningKinds,
    latestTurnBusy() {
      if (disposed || !snapshot) return false;
      if (snapshot.busy) return true;
      const latest = latestStoredTurnId(snapshot.history);
      if ([...runningItems.values()].some((item) => item.turnId === latest)) return true;
      if (pause) return false;
      // An applied pass still counts while the snapshot lags behind its write: a diary may follow a discover.
      return latestTurnItems(dueItems(snapshot, env), snapshot.history).some((item) => !setAside.has(item.key));
    },
    waiting: () => foregroundWaiting.length > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
