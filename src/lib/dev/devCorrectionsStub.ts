/** DEV only: serves `CorrectionService` from memory while the dev route has one of the corrections fixtures. */
import { getDevRoute } from '@/lib/devRouter';
import CorrectionService, { type CorrectionApi } from '@/services/CorrectionService';
import type {
  CorrectionAccount, CorrectionEntry, FlaggedPerson, OwnCorrection, PublicCorrection, ReviewCorrection, ReviewerRole, ReviewerRow,
  StaffCorrection, TranslationStringRow,
} from '@/types';

export const DEV_CORRECTIONS_FIXTURE = 'corrections';

/** The role each fixture reviews with: staff, an English reviewer, or none. */
const FIXTURE_ROLES: Record<string, ReviewerRole> = {
  [DEV_CORRECTIONS_FIXTURE]: { staff: true, languages: [] },
  correctionsReviewer: { staff: false, languages: ['en'] },
  correctionsNoRole: { staff: false, languages: [] },
  correctionsLanguages: { staff: true, languages: [] },
};

/** Fixtures that also serve the test language, so the strings list shows its language picker. */
const TWO_LANGUAGES = new Set(['correctionsLanguages']);

const STUBBED_KEYS = [
  'signedIn', 'languages', 'strings', 'string', 'send', 'withdraw', 'vote', 'mine',
  'agreement', 'acceptAgreement', 'privacyPolicy', 'acceptPrivacyPolicy',
  'reviewerRole', 'queue', 'accept', 'confirm', 'declineAll', 'undo', 'reviewers', 'giveReviewer', 'removeReviewer', 'findAccounts',
  'flag', 'flagged', 'blocks', 'clearFlags', 'block', 'unblock', 'creditChoice', 'setCreditChoice', 'credits',
] as const satisfies readonly (keyof CorrectionApi)[];

const ACCOUNTS: CorrectionAccount[] = [
  { id: 'u1', username: 'rowan' }, { id: 'u2', username: 'mika' }, { id: 'u3', username: 'sol' }, { id: 'u4', username: 'devi' },
  { id: 'u5', username: 'ashwin' },
];

/** A coded refusal, as `codedResponseError` gives one. */
const refusal = (message: string, code: string, params: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), { code, params });

const placeholders = (text: string) => text.match(/\{\{[^}]+\}\}/g) ?? [];

const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString();

const TEXTS: [string, string][] = [
  ['loadGame.title', 'Load Game'],
  ['loadGame.description', "Load a saved game, import a save file, or manage this world's saves."],
  ['loadGame.import', 'Import'],
  ['loadGame.back', 'Back'],
  ['loadGame.savesRoot', 'Saves'],
  ['loadGame.savesFolder', 'Saves / {{world}}'],
  ['loadGame.deleteSave', 'Delete save'],
  ['loadGame.deleteSaveNamed', 'Delete save “{{name}}”'],
  ['loadGame.deleteSaveTitle', 'Delete save'],
  ['loadGame.deleteConfirm', 'Delete “{{name}}”? This can\'t be undone.'],
  ['loadGame.exportSave', 'Export save'],
  ['loadGame.empty', 'No saves yet. Start a game to make one.'],
  ['loadGame.lastPlayed', 'Last played {{date}}'],
  ['loadGame.gameTime', '{{hours}}h {{minutes}}m'],
  ['library.enterGroupName', 'Enter a group name.'],
  ['library.groupNameTaken', 'A group already has this name.'],
  ['menu.newGame', 'New Game'],
  ['menu.continue', 'Continue'],
  ['menu.settings', 'Settings'],
  ['menu.quit', 'Quit'],
  ['settings.textSize', 'Text Size'],
  ['settings.textSizeHint', 'Changes the size of the narration text'],
];

/** The canned strings: plain English rows, one plural string, and a few with corrections. */
function devStrings(): TranslationStringRow[] {
  const rows: TranslationStringRow[] = TEXTS.map(([key, text]) => ({
    namespace: 'game', key, english: { text }, current: { text }, state: null, pending: 0,
  }));
  const forms = { one: '{{count}} save', other: '{{count}} saves' };
  rows.splice(6, 0, { namespace: 'game', key: 'loadGame.folderSaves', english: { forms }, current: { forms }, state: null, pending: 0 });
  return rows;
}

const correction = (id: string, proposed: CorrectionEntry, votes: number, fields: Partial<PublicCorrection> = {}): PublicCorrection => ({
  id, proposed, votes, mine: false, voted: false, olderEnglish: false, writtenAgainst: null, createdAt: hoursAgo(votes + 2), ...fields,
});

/** Pending corrections per string id. */
function devCorrections(): Map<string, PublicCorrection[]> {
  return new Map([
    ['game:loadGame.description', [
      correction('c1', { text: "Load a saved game, import a save file, or manage the saves of this world." }, 4),
      correction('c2', { text: "Load a save, import a save file, or manage this world's saves." }, 2, { voted: true }),
      correction('c3', { text: 'Load or import a saved game, or manage the saves of this world.' }, 1, { mine: true }),
    ]],
    ['game:settings.textSizeHint', [
      correction('c5', { text: 'Changes the size of narration text' }, 6),
      correction('c6', { text: 'Sets the size of the narration text.' }, 3),
    ]],
    ['game:loadGame.deleteSaveNamed', [correction('c7', { text: 'Delete the save “{{name}}”' }, 5)]],
    ['game:menu.quit', [correction('c8', { text: 'Quit Game' }, 3), correction('c9', { text: 'Exit' }, 1)]],
    ['game:loadGame.folderSaves', [correction('c10', { forms: { one: '{{count}} saved game', other: '{{count}} saved games' } }, 3)]],
    ['game:loadGame.lastPlayed', [correction('c11', { text: 'Played {{date}}' }, 2)]],
    ['game:library.enterGroupName', [correction('c12', { text: 'Type a name for the group.' }, 2)]],
    ['game:loadGame.exportSave', [correction('c13', { text: 'Export Save' }, 2)]],
    ['game:menu.newGame', [correction('c14', { text: 'Start a New Game' }, 1)]],
    ['game:settings.textSize', [correction('c15', { text: 'Text size' }, 1)]],
    ['game:loadGame.import', [correction('c16', { text: 'Import a Save' }, 1)]],
    ['game:loadGame.title', [correction('c17', { text: 'Load a Game' }, 0)]],
    ['game:loadGame.empty', [
      correction('c4', { text: 'You have no saves yet. Start a game to make one.' }, 0, {
        olderEnglish: true, writtenAgainst: { text: 'No saves. Start a game to make one.' },
      }),
    ]],
  ]);
}

const own = (id: string, key: string, text: string, status: OwnCorrection['status'], fields: Partial<OwnCorrection> = {}): OwnCorrection => ({
  id, language: 'en', namespace: 'game', key, proposed: { text }, note: null, status, reason: null, closedReason: null,
  votes: 0, olderEnglish: false, writtenAgainst: null, createdAt: hoursAgo(10), decidedAt: null, shippedRelease: null, editedFrom: null, ...fields,
});

/** The viewer's corrections: one of each status a person sees. */
function devMine(): OwnCorrection[] {
  return [
    own('c3', 'loadGame.description', 'Load or import a saved game, or manage the saves of this world.', 'pending', { votes: 1 }),
    own('m2', 'menu.continue', 'Resume', 'declined', { reason: 'The button continues the last game, so the word stays Continue.', decidedAt: hoursAgo(5) }),
    own('m3', 'settings.textSizeHint', 'Changes the size of narration text', 'accepted', { votes: 3, decidedAt: hoursAgo(20) }),
    own('m4', 'library.groupNameTaken', 'Another group already has this name.', 'shipped', { votes: 2, shippedRelease: '3.9.0', decidedAt: hoursAgo(200) }),
    own('m5', 'menu.quitGame', 'Leave the Game', 'closed', { closedReason: 'text-removed', decidedAt: hoursAgo(300) }),
  ];
}

const staffCorrection = (id: string, key: string, text: string, status: StaffCorrection['status'], hours: number): StaffCorrection => ({
  id, language: 'en', namespace: 'game', key, proposed: { text }, editedFrom: null, note: null, status, reason: null,
  closedReason: status === 'closed' ? 'blocked' : null, createdAt: hoursAgo(hours), decidedAt: status === 'pending' ? null : hoursAgo(hours - 1),
});

/** Two flagged people: one open, one blocked. */
function devFlagged(): FlaggedPerson[] {
  return [
    {
      user: ACCOUNTS[2],
      block: null,
      flags: [
        { id: 'f1', language: 'en', note: 'Sends the same joke text to many strings.', flaggedBy: ACCOUNTS[0], createdAt: hoursAgo(6), updatedAt: hoursAgo(6) },
        { id: 'f2', language: 'en', note: null, flaggedBy: ACCOUNTS[1], createdAt: hoursAgo(30), updatedAt: hoursAgo(30) },
      ],
      corrections: [
        staffCorrection('s1', 'menu.quit', 'Rage Quit', 'pending', 7),
        staffCorrection('s2', 'menu.newGame', 'New Gaem', 'declined', 40),
      ],
    },
    {
      user: ACCOUNTS[3],
      block: { blockedBy: ACCOUNTS[4], blockedAt: hoursAgo(50) },
      flags: [{ id: 'f3', language: 'en', note: 'Spam.', flaggedBy: null, createdAt: hoursAgo(80), updatedAt: hoursAgo(80) }],
      corrections: [staffCorrection('s3', 'settings.textSize', 'Click here', 'closed', 60)],
    },
  ];
}

/** The usernames that chose to show in a language's credits. */
const DEV_CREDITS: Record<string, string[]> = { en: ['ashwin', 'mika', 'rowan'] };

/** The service over in-memory rows. A send, vote, withdraw or decision changes them until the page reloads. */
function devCorrectionMethods(role: ReviewerRole, twoLanguages: boolean): Pick<CorrectionApi, (typeof STUBBED_KEYS)[number]> {
  const rows = devStrings();
  const pending = devCorrections();
  const mine = devMine();
  /** Accepted text per string id, until the next release. */
  const accepted = new Map<string, { entry: CorrectionEntry; decisionId: string }>();
  /** Each decision and the pending corrections it took, for undo. */
  const decisions = new Map<string, { id: string; took: PublicCorrection[] }>();
  const reviewers: ReviewerRow[] = [
    { language: 'en', user: ACCOUNTS[0], grantedBy: ACCOUNTS[4], grantedAt: hoursAgo(72) },
    { language: 'en', user: ACCOUNTS[1], grantedBy: null, grantedAt: hoursAgo(400) },
  ];
  const idOf = (row: Pick<TranslationStringRow, 'namespace' | 'key'>) => `${row.namespace}:${row.key}`;
  const countOf = (row: TranslationStringRow) => pending.get(idOf(row))?.length ?? 0;
  const flagged = devFlagged();
  let creditShow = false;
  let next = 100;
  const personOf = (userId: string) => {
    const person = flagged.find((item) => item.user.id === userId);
    if (!person) throw refusal('No account with that id.', 'BLOCK_ACCOUNT_UNKNOWN', { userId });
    return person;
  };

  return {
    signedIn: () => true,
    languages: async () => [
      { language: 'en', source: true, draft: false, reviewedShare: 1 },
      ...(twoLanguages ? [{ language: 'qaa', source: false, draft: true, reviewedShare: 0.2 }] : []),
    ],
    async strings(language, query) {
      if (language !== 'en') {
        // The test language: every string a draft of its English, and no correction.
        const drafts = rows.map((row) => ({ ...row, state: 'draft' as const, pending: 0 }));
        const offset = query.offset ?? 0;
        return { total: drafts.length, rows: drafts.slice(offset, offset + (query.limit ?? 100)) };
      }
      const term = query.q?.toLowerCase() ?? '';
      const text = (entry: CorrectionEntry) => (entry.text ?? Object.values(entry.forms ?? {}).join(' ')).toLowerCase();
      const matched = rows
        .map((row) => ({ ...row, pending: countOf(row) }))
        .filter((row) => (!query.pending || row.pending > 0) && (!term || text(row.english).includes(term) || row.key.toLowerCase().includes(term)));
      const offset = query.offset ?? 0;
      return { total: matched.length, rows: matched.slice(offset, offset + (query.limit ?? 100)) };
    },
    async string(_language, namespace, key) {
      const row = rows.find((item) => item.namespace === namespace && item.key === key);
      if (!row) throw new Error(`No text ${namespace}:${key}`);
      const corrections = [...(pending.get(idOf(row)) ?? [])].sort((a, b) => b.votes - a.votes);
      return { ...row, pending: corrections.length, terms: [], corrections, accepted: accepted.get(idOf(row))?.entry ?? null };
    },
    async send({ namespace, key, proposed }) {
      const id = `c${next++}`;
      const list = pending.get(`${namespace}:${key}`) ?? [];
      pending.set(`${namespace}:${key}`, [...list, correction(id, proposed, 0, { mine: true })]);
      const sent = own(id, key, proposed.text ?? '', 'pending');
      mine.unshift(sent);
      return sent;
    },
    async withdraw(id) {
      for (const [key, list] of pending) pending.set(key, list.filter((item) => item.id !== id));
      const index = mine.findIndex((item) => item.id === id);
      if (index < 0) throw new Error('No correction with that id.');
      const [gone] = mine.splice(index, 1);
      return { ...gone, status: 'withdrawn' };
    },
    async vote(id, voted) {
      for (const list of pending.values()) {
        const found = list.find((item) => item.id === id);
        if (found && found.voted !== voted) {
          found.voted = voted;
          found.votes += voted ? 1 : -1;
        }
        if (found) return { id, votes: found.votes, voted: found.voted };
      }
      throw new Error('No correction with that id.');
    },
    mine: async () => [...mine],
    // `tab=agreement` on the correction dialog's route shows the agreement step at Send.
    agreement: async () => ({
      body: '# Contributor Agreement\n\nA canned agreement. See the [license](LICENSE).', version: 1, bodyHash: 'dev',
      acceptance: getDevRoute()?.tab === 'agreement' ? null : { version: 1, acceptedAt: hoursAgo(48) },
    }),
    acceptAgreement: async () => ({ body: '', version: 1, bodyHash: 'dev', acceptance: { version: 1, acceptedAt: new Date().toISOString() } }),
    privacyPolicy: async () => null,
    acceptPrivacyPolicy: async () => {},

    reviewerRole: async () => role,
    async queue() {
      if (!role.staff && !role.languages.includes('en')) throw refusal('Not a reviewer of this language.', 'REVIEWER_REQUIRED', { language: 'en' });
      const items = rows
        .filter((row) => (pending.get(idOf(row))?.length ?? 0) > 0)
        .map((row) => {
          const corrections: ReviewCorrection[] = [...(pending.get(idOf(row)) ?? [])]
            .sort((a, b) => b.votes - a.votes)
            .map((item, index) => ({
              id: item.id, proposed: item.proposed, votes: item.votes, olderEnglish: item.olderEnglish, writtenAgainst: item.writtenAgainst,
              createdAt: item.createdAt,
              author: item.mine ? { id: 'dev', username: 'you' } : ACCOUNTS[(Number(item.id.replace(/\D/g, '')) + index) % 4],
              note: index === 0 && item.votes >= 4 ? 'Reads more naturally.' : null,
            }));
          return { ...row, pending: corrections.length, votes: corrections.reduce((sum, item) => sum + item.votes, 0), corrections };
        })
        .sort((a, b) => b.votes - a.votes || b.pending - a.pending || a.key.localeCompare(b.key));
      return { total: items.length, items };
    },
    async accept(_language, ref, body) {
      const key = idOf(ref);
      const held = accepted.get(key);
      if (held) {
        throw refusal('This text already has an accepted correction.', 'STRING_ALREADY_ACCEPTED', { decisionId: held.decisionId, correctionId: 'x' });
      }
      const row = rows.find((item) => idOf(item) === key);
      const list = pending.get(key) ?? [];
      const chosen = list.find((item) => item.id === body.correctionId);
      const entry = body.proposed ?? chosen?.proposed;
      if (!row || !entry) throw refusal('No correction with that id.', 'CORRECTION_NOT_FOUND');
      const english = row.english.text ?? Object.values(row.english.forms ?? {}).join(' ');
      const text = entry.text ?? Object.values(entry.forms ?? {}).join(' ');
      const dropped = placeholders(english).find((placeholder) => !text.includes(placeholder));
      if (dropped) throw refusal(`The text must keep ${dropped} from the English text.`, 'CORRECTION_PLACEHOLDER_MISSING', { placeholder: dropped });
      const decisionId = `d${next++}`;
      decisions.set(decisionId, { id: key, took: list });
      pending.delete(key);
      accepted.set(key, { entry, decisionId });
      return { decisionId, corrections: [] };
    },
    async confirm() {
      throw refusal('Only a draft or a text marked for review can be confirmed.', 'STRING_NOT_REVIEWABLE', { state: 'source' });
    },
    async declineAll(_language, ref, reason) {
      if (!reason.trim()) throw refusal('Give a reason for the decline.', 'DECISION_REASON_REQUIRED');
      const key = idOf(ref);
      const decisionId = `d${next++}`;
      decisions.set(decisionId, { id: key, took: pending.get(key) ?? [] });
      pending.delete(key);
      return { decisionId, corrections: [] };
    },
    async undo(_language, decisionId) {
      const decision = decisions.get(decisionId);
      if (!decision) throw refusal('No decision with that id.', 'DECISION_NOT_FOUND');
      decisions.delete(decisionId);
      pending.set(decision.id, decision.took);
      if (accepted.get(decision.id)?.decisionId === decisionId) accepted.delete(decision.id);
      return { decisionId, corrections: [] };
    },
    reviewers: async () => [...reviewers].sort((a, b) => a.language.localeCompare(b.language) || a.user.username.localeCompare(b.user.username)),
    async giveReviewer(language, userId) {
      const user = ACCOUNTS.find((item) => item.id === userId);
      if (!user) throw refusal('No account with that id.', 'REVIEWER_ACCOUNT_UNKNOWN', { userId });
      const held = reviewers.find((item) => item.language === language && item.user.id === userId);
      if (held) return held;
      const row = { language, user, grantedBy: { id: 'dev', username: 'you' }, grantedAt: new Date().toISOString() };
      reviewers.push(row);
      return row;
    },
    async removeReviewer(language, userId) {
      const index = reviewers.findIndex((item) => item.language === language && item.user.id === userId);
      if (index >= 0) reviewers.splice(index, 1);
    },
    findAccounts: async (query) => ACCOUNTS.filter((item) => item.username.includes(query.toLowerCase())),
    async flag(_language, userId) {
      if (!ACCOUNTS.some((item) => item.id === userId)) throw refusal('No account with that id.', 'FLAG_ACCOUNT_UNKNOWN', { userId });
    },
    flagged: async () => flagged.filter((person) => person.flags.length > 0).map((person) => ({ ...person })),
    blocks: async () => flagged.flatMap((person) => (person.block ? [{ user: person.user, ...person.block }] : [])),
    async clearFlags(userId) {
      // A block outlives its flags, as on the server.
      const person = flagged.find((item) => item.user.id === userId);
      if (person) person.flags = [];
    },
    async block(userId) {
      const person = personOf(userId);
      person.block ??= { blockedBy: { id: 'dev', username: 'you' }, blockedAt: new Date().toISOString() };
      person.corrections = person.corrections.map((item) => (item.status === 'pending' ? { ...item, status: 'closed', closedReason: 'blocked' } : item));
    },
    async unblock(userId) {
      personOf(userId).block = null;
    },
    creditChoice: async () => creditShow,
    async setCreditChoice(show) {
      creditShow = show;
      return creditShow;
    },
    credits: async (language) => [...(DEV_CREDITS[language] ?? [])],
  };
}

let stubbed: string | null = null;

/** Shadows the class methods with the stub while the route asks for it; deleting the shadows restores them. */
function sync(): void {
  const fixture = getDevRoute()?.fixture;
  const wanted = fixture && fixture in FIXTURE_ROLES ? fixture : null;
  if (wanted === stubbed) return;
  for (const key of STUBBED_KEYS) delete (CorrectionService as Partial<CorrectionApi>)[key];
  if (wanted) Object.assign(CorrectionService, devCorrectionMethods(FIXTURE_ROLES[wanted], TWO_LANGUAGES.has(wanted)));
  stubbed = wanted;
}

/** Watches the dev route for the corrections fixtures. A no-op outside DEV. */
export function installDevCorrectionsStub(): void {
  if (!import.meta.env.DEV) return;
  sync();
  window.addEventListener('hashchange', sync);
}
