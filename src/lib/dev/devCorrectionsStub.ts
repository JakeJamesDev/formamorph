/** DEV only: serves `CorrectionService` from memory while the dev route has `fixture=corrections`. */
import { getDevRoute } from '@/lib/devRouter';
import CorrectionService, { type CorrectionApi } from '@/services/CorrectionService';
import type { CorrectionEntry, OwnCorrection, PublicCorrection, TranslationStringRow } from '@/types';

export const DEV_CORRECTIONS_FIXTURE = 'corrections';

const STUBBED_KEYS = [
  'signedIn', 'languages', 'strings', 'string', 'send', 'withdraw', 'vote', 'mine',
  'agreement', 'acceptAgreement', 'privacyPolicy', 'acceptPrivacyPolicy',
] as const satisfies readonly (keyof CorrectionApi)[];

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

/** The service over in-memory rows. A send, vote or withdraw changes them until the page reloads. */
function devCorrectionMethods(): Pick<CorrectionApi, (typeof STUBBED_KEYS)[number]> {
  const rows = devStrings();
  const pending = devCorrections();
  const mine = devMine();
  const idOf = (row: Pick<TranslationStringRow, 'namespace' | 'key'>) => `${row.namespace}:${row.key}`;
  const countOf = (row: TranslationStringRow) => pending.get(idOf(row))?.length ?? 0;
  let next = 100;

  return {
    signedIn: () => true,
    languages: async () => [{ language: 'en', source: true, draft: false, reviewedShare: 1 }],
    async strings(_language, query) {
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
      return { ...row, pending: corrections.length, terms: [], corrections, accepted: null };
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
  };
}

let stubbed = false;

/** Shadows the class methods with the stub while the route asks for it; deleting the shadows restores them. */
function sync(): void {
  const wanted = getDevRoute()?.fixture === DEV_CORRECTIONS_FIXTURE;
  if (wanted === stubbed) return;
  if (wanted) Object.assign(CorrectionService, devCorrectionMethods());
  else for (const key of STUBBED_KEYS) delete (CorrectionService as Partial<CorrectionApi>)[key];
  stubbed = wanted;
}

/** Watches the dev route for `fixture=corrections`. A no-op outside DEV. */
export function installDevCorrectionsStub(): void {
  if (!import.meta.env.DEV) return;
  sync();
  window.addEventListener('hashchange', sync);
}
