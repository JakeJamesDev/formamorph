// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { startedTurn, withLatestTurnPatched } from '@/lib/turnPipeline/storedTurn';
import { withCodeLines } from '@/lib/turnPipeline/computeTurnCommit';
import { pageTurnId } from '@/lib/actionAttachments';
import { dueDiaries, dueDiscoveries } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { personaKey } from '@/lib/personaPick';
import { IN_SCENE_TURNS } from '@/lib/presence';
import { sceneRowsNow } from '@/lib/sceneEntities';
import { latestTurnId } from '@/lib/scriptTells';
import { buildDiaries } from '@/lib/diaryView';
import { optionValueRef } from '@/lib/worldOptions';
import { parseTurnContent, recentParticipants } from '@/lib/turnDigest';
import type { NewGamePicks } from '@/lib/newGamePicks';
import EntityStorageService from '@/services/EntityStorageService';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import type { AITurnResult, BooleanWorldOption, Entity, PersonaRef, SaveRecord, Script, World } from '@/types';
import { playReadsFrom } from './playReadsFrom';
import { rescanNarrationOver } from './narrationToolActions';

/** A character's past after the author edits the world of a saved game: its turns, its diary and its place In Scene.
 *  Who gets a description, and the diaries a pass writes, are in `GameViewer.worldEdits.test.tsx`. */

playedGameSuite();

const character = (id: string, name: string, over: Partial<Entity> = {}): Entity =>
  ({ id, name, aiDescription: 'A quiet guard.', locations: ['harbor'], ...over }) as unknown as Entity;
/** A script that gives each named character a diary line on the turn `n`. */
const diaryOn = (n: number, ...lines: [name: string, line: string][]): Script => ({
  id: `d${n}`, timing: 'after', code: `if (turn.number === ${n}) { ${lines.map(([name, line]) => `entities[${JSON.stringify(name)}].diary(${JSON.stringify(line)});`).join(' ')} }`,
});
const worldOf = (entities: Entity[], over: Partial<World> = {}): World => ({ ...harborWorld({ entities }), ...over });

let game: PlayedGame;
let narrate = '';
/** The names on screen when the narration was asked for. */
let whileAsked: string[] = [];
let saves = 0;
const options: PlayedGameOptions = {
  settings: { characterDiaries: true }, replies: { narration: () => { whileAsked = game.state().visibleEntities.map(({ name }) => name); return narrate; }, choices: '1. Look around\n2. Wait', stats: '' },
};
beforeEach(() => { narrate = ''; });

function open(world: World, over: PlayedGameOptions = {}, picks: NewGamePicks = {}) {
  game = playedGame(world, { ...options, ...over });
  game.start(picks);
}
async function turn(narration: string) {
  narrate = narration;
  await game.send('I wait.');
}
/** Saves the game, edits the world as the World Editor does, and opens the save on it. */
async function edited(world: World): Promise<SaveRecord> {
  // Saves of one name are told apart by random ids only.
  const record = await game.save(`Slot ${(saves += 1)}`);
  game.unmount();
  game = await reopened(record, world, options);
  return record;
}

const reads = () => playReadsFrom(game.state(), game.host.play, game.host.run);
const inScene = () => recentParticipants(game.state().fullMessageHistory, IN_SCENE_TURNS, reads().participants());
/** The live on-screen list as the player's surfaces read it. */
const onScreen = () => sceneRowsNow(game.state().visibleEntities, latestTurnId(game.state().fullMessageHistory), reads().participants()).map(({ name }) => name);
/** Every diary as Memories lists it: the character's name, its id, and its script lines. */
const diaries = () => buildDiaries(game.state().fullMessageHistory, game.state().turnTextEdits, reads().participants())
  .map(({ name, id, entries }) => [name, id, entries.flatMap(({ scriptLines }) => scriptLines)]);
const stored = (): AITurnResult[] => game.state().fullMessageHistory
  .flatMap(({ role, content }) => (role === 'assistant' ? [parseTurnContent(content)!] : []));
/** The system prompt of the latest choices request, which lists who is in the scene. */
const asked = () => (JSON.parse(game.bodies('choices').at(-1)!) as { messages: { role: string; content: string }[] })
  .messages.find((m) => m.role === 'system')!.content;

describe('a character renamed in the World Editor', () => {
  it('stays in the scene and on screen under the new name, and keeps the diary', async () => {
    const scripts = [diaryOn(1, ['Grumald', 'I kept my watch.'])];
    open(worldOf([character('guard', 'Grumald')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora')], { scripts }));
    expect(inScene()).toEqual(['Vexora']);
    expect(onScreen()).toEqual(['Vexora']);
    expect(diaries()).toEqual([['Vexora', 'guard', ['I kept my watch.']]]);
    await turn('The wind drops.');
    expect(whileAsked).toEqual(['Vexora']);
    expect(asked()).toContain('**Vexora**');
    expect(asked()).not.toContain('Grumald');
  });

  it('stays on screen on a turn that a Stop ended', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    // A stopped turn keeps the list on screen, and saved no names.
    game.playStore.set('fullMessageHistory', (history) => [...history, { role: 'user', content: 'I wait.' }, { role: 'assistant', content: JSON.stringify(startedTurn('The wind', 'stopped')) }]);
    await edited(worldOf([character('guard', 'Vexora')]));
    expect(onScreen()).toEqual(['Vexora']);
  });

  it('is on the list of the page before under the new name, with no deleted character', async () => {
    open(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly')]));
    await turn('Grumald nods to Thessaly.');
    await turn('The wind drops.');
    await edited(worldOf([character('guard', 'Vexora')]));
    const { gameStates, fullMessageHistory } = game.state();
    expect(gameStates[0].visibleEntities.map(({ name }) => name)).toEqual(['Grumald', 'Thessaly']);
    expect(sceneRowsNow(gameStates[0].visibleEntities, pageTurnId(fullMessageHistory, 1), reads().participants()).map(({ name }) => name)).toEqual(['Vexora']);
  });

  it('is nobody new for the old name that Character Mentions adds to a turn', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await turn('The wind drops.');
    await edited(worldOf([character('guard', 'Vexora')]));
    const second = stored()[1].turnId;
    const due = dueDiscoveries(
      game.state().fullMessageHistory, ['Vexora'], reads().participants(), (turnId) => (turnId === second ? ['Captain Grumald', 'Doctor Vance'] : []),
    );
    expect(due.map(({ turnId, name }) => [turnId, name])).toEqual([[second, 'Doctor Vance']]);
  });

  it('is not the character who takes the old name', async () => {
    const scripts = [diaryOn(1, ['Grumald', 'I kept my watch.'])];
    open(worldOf([character('guard', 'Grumald')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora'), character('baker', 'Grumald')], { scripts }));
    expect(inScene()).toEqual(['Vexora']);
    expect(diaries()).toEqual([['Vexora', 'guard', ['I kept my watch.']]]);
  });

  it('has its past when a gate that had turned it off lets it back', async () => {
    const here: BooleanWorldOption = { id: 'here', name: 'Here', type: 'boolean', shownToPlayer: true, midGame: true, default: true, onPins: [], offPins: [] };
    const [on, off] = [optionValueRef(here, true).id, optionValueRef(here, false).id];
    const gate: Partial<Entity> = { enabledWhen: [{ all: [{ kind: 'option', id: 'here' }] }] };
    const scripts = [diaryOn(1, ['Grumald', 'I kept my watch.'])];
    open(worldOf([character('guard', 'Grumald', gate)], { options: [here], scripts }));
    await turn('Grumald lifts the lantern.');
    await game.setOption('here', on, off);
    expect(reads().allEntities()).toEqual([]);
    // While the guard is off, a baker has the old name.
    await edited(worldOf([character('guard', 'Vexora', gate), character('baker', 'Grumald')], { options: [here], scripts }));
    await turn('The wind drops.');
    expect(inScene()).toEqual(['Vexora']);
    expect(stored()[0].characterIds).toEqual({ Grumald: 'guard' });
    await game.setOption('here', off, on);
    expect(inScene()).toEqual(['Vexora']);
    expect(diaries()).toEqual([['Vexora', 'guard', ['I kept my watch.']]]);
  });
});

describe('an old name in a new reply', () => {
  /** A reply that names `name` as someone who acts, so that the reader takes it for a character. */
  const acts = (name: string) => `The wind drops. ${name} nods and says, "I am ${name}." The wind thanks ${name}, then ${name} smiles at the wind.`;
  const renamed = async (over: PlayedGameOptions = {}, scripts: Script[] = []) => {
    open(worldOf([character('guard', 'Grumald')], { scripts }), over);
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora')], { scripts }));
    // Saved games reopen with the default options.
    if (over.thinkingMode) {
      const record = await game.save('Staged');
      game.unmount();
      game = await reopened(record, worldOf([character('guard', 'Vexora')], { scripts }), { ...options, ...over });
    }
  };
  const last = () => stored().at(-1)!;

  it.each(['Grumald', 'Grumald Stone'])('counts the renamed character: %s', async (name) => {
    await renamed();
    await turn(acts(name));
    expect(last().entities).toEqual(['Vexora']);
    expect(last().characterIds).toEqual({ Vexora: 'guard' });
    expect(onScreen()).toEqual(['Vexora']);
    expect(dueDiaries(game.state().fullMessageHistory, reads().participants()).map((due) => due.name)).toContain('Vexora');
    expect(dueDiscoveries(game.state().fullMessageHistory, ['Vexora'], reads().participants())).toEqual([]);
  });

  it('counts whoever has the name now', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora'), character('baker', 'Grumald')]));
    await turn(acts('Grumald'));
    expect(last().entities).toEqual(['Grumald']);
    expect(last().characterIds).toEqual({ Grumald: 'baker' });
  });

  it('leaves a longer name of everyday words to a new character', async () => {
    open(worldOf([character('guard', 'Guard')]));
    await turn('The Guard lifts the lantern.');
    await edited(worldOf([character('guard', 'Ilsa')]));
    await turn(acts('Guard Vorn'));
    expect(last().entities).toEqual(['Guard Vorn']);
    expect(onScreen()).toEqual(['Guard Vorn']);
    await turn('The Guard waves.');
    expect(last().entities).toContain('Ilsa');
  });

  it('puts the renamed character on screen once when the planner casts the old name', async () => {
    await renamed({ thinkingMode: 'staged' });
    await turn('Grumald waits by the well.\nCast:\n- Grumald - by the well\n- Vexora - by the well');
    expect(last().entities).toEqual(['Vexora']);
    expect(game.state().visibleEntities.map(({ name }) => name)).toEqual(['Vexora']);
  });

  it('counts the renamed character after an edit of the story', async () => {
    await renamed();
    await turn('The wind drops.');
    rescanNarrationOver({ playStore: game.playStore, play: game.host.play, run: game.host.run }, 2, acts('Grumald'));
    expect(last().characterIds).toEqual({ Vexora: 'guard' });
    expect(onScreen()).toEqual(['Vexora']);
  });

  it.each(['turn', 'edit'])('meets the renamed character by the old name, in a %s', async (way) => {
    // Named while elsewhere, so not met until they come to the square.
    open(worldOf([character('guard', 'Grumald', { locations: ['elsewhere'] })]));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora')]));
    await turn('The wind drops.');
    expect(game.state().metEntities).not.toContain('guard');
    if (way === 'turn') await turn(acts('Grumald'));
    else rescanNarrationOver({ playStore: game.playStore, play: game.host.play, run: game.host.run }, 2, acts('Grumald'));
    expect(game.state().metEntities).toContain('guard');
  });

  it('counts the renamed character after a re-roll of the narration', async () => {
    await renamed();
    await turn('The wind drops.');
    narrate = acts('Grumald');
    await game.rerollNarration();
    expect(last().entities).toEqual(['Vexora']);
  });

  it('adds nobody when a script discovers it', async () => {
    await renamed({}, [{ id: 'found', timing: 'after', code: "if (turn.number === 2) { discover('Grumald', 'A guard.'); }" }]);
    await turn('The wind drops.');
    expect(last().entities ?? []).toEqual([]);
    expect(game.state().discoveredEntities).toEqual([]);
  });
});

describe('a character deleted in the World Editor', () => {
  const scripts = [diaryOn(1, ['Grumald', 'I kept my watch.'])];

  it('leaves the scene and the on-screen list, and its diary keeps its name', async () => {
    open(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly')], { scripts }));
    await turn('Grumald nods to Thessaly.');
    await edited(worldOf([character('baker', 'Thessaly')]));
    expect(inScene()).toEqual(['Thessaly']);
    expect(onScreen()).toEqual(['Thessaly']);
    expect(diaries()).toEqual([['Grumald', undefined, ['I kept my watch.']]]);
    await turn('The wind drops.');
    expect(asked()).not.toContain('Grumald');
  });

  it('hands its turns and diary to one built again under the name, who keeps them through a rename', async () => {
    open(worldOf([character('guard', 'Grumald')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard-2', 'grumald')]));
    expect(inScene()).toEqual(['grumald']);
    expect(diaries()).toEqual([['grumald', 'guard-2', ['I kept my watch.']]]);
    await turn('The wind drops.');
    await edited(worldOf([character('guard-2', 'Vexora')]));
    expect(inScene()).toEqual(['Vexora']);
    expect(diaries()).toEqual([['Vexora', 'guard-2', ['I kept my watch.']]]);
  });

  it('hands them to a character renamed to its name', async () => {
    open(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('baker', 'Grumald')]));
    expect(inScene()).toEqual(['Grumald']);
    expect(diaries()).toEqual([['Grumald', 'baker', ['I kept my watch.']]]);
  });

  it('gives nothing to a character that only had the name before', async () => {
    // The baker was Grumald first, and then the guard was.
    open(worldOf([character('baker', 'Grumald')]));
    await turn('Grumald kneads the dough.');
    await edited(worldOf([character('baker', 'Thessaly'), character('guard', 'Grumald')], { scripts: [diaryOn(2, ['Grumald', 'I kept my watch.'])] }));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('baker', 'Thessaly')]));
    expect(diaries()).toEqual([['Grumald', undefined, ['I kept my watch.']]]);
    const now = reads().participants();
    expect(stored().map(({ turnId }) => now.idOf('Grumald', turnId))).toEqual(['baker', undefined]);
  });

  it('gives nothing to a character whose longer name holds its name', async () => {
    open(worldOf([character('guard', 'Guard'), character('captain', 'Guard Captain Ilsa')], { scripts: [diaryOn(1, ['Guard', 'I kept my watch.'])] }));
    await turn('The Guard lifts the lantern.');
    expect(stored()[0].characterIds).toEqual({ Guard: 'guard' });
    await edited(worldOf([character('captain', 'Guard Captain Ilsa')]));
    expect(inScene()).toEqual([]);
    expect(diaries()).toEqual([['Guard', undefined, ['I kept my watch.']]]);
    // Her longer name matches his, so only the saved id keeps her from writing his diary.
    expect(dueDiaries(game.state().fullMessageHistory, reads().participants())).toEqual([]);
  });
});

describe('a deleted character in a new reply', () => {
  const acts = (name: string) => `The wind drops. ${name} nods and says, "I am ${name}." The wind thanks ${name}, then ${name} smiles at the wind.`;
  const last = () => stored().at(-1)!;
  const due = () => dueDiscoveries(game.state().fullMessageHistory, [], reads().participants()).map((found) => found.name);
  const shown = () => game.state().visibleEntities.map(({ name }) => name);
  /** Turn 1 names Grumald, and then the author deletes them. */
  const deleted = async (over: PlayedGameOptions = {}, scripts: Script[] = []) => {
    open(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly')], { scripts }), over);
    await turn('Grumald lifts the lantern.');
    const world = worldOf([character('baker', 'Thessaly')], { scripts });
    await edited(world);
    // Saved games reopen with the default options.
    if (over.thinkingMode) {
      const record = await game.save('Staged');
      game.unmount();
      game = await reopened(record, world, { ...options, ...over });
    }
  };
  /** The player deletes the character the story invented. */
  const playerDeletes = (name: string) => {
    game.playStore.set('discoveredEntities', (found) => found.filter(({ entity }) => entity.name !== name));
    game.playStore.set('suppressedCharacterNames', [name]);
  };
  /** Each character that a staged turn asked for a motivation. */
  const motivated = () => game.bodies('narration').flatMap((body) => /You ARE (\w+), .*decide what I want/.exec(body)?.[1] ?? []);
  const leftOut = () => {
    expect(last().entities).toEqual(['Mira']);
    expect(Object.keys(last().characterIds ?? {})).not.toContain('Grumald');
    expect(shown()).toEqual(['Mira']);
  };

  it('adds nobody, stores nothing and gives no scene row, beside a stranger who is described', async () => {
    await deleted();
    await turn(`${acts('Grumald')} ${acts('Mira')}`);
    leftOut();
    expect(due()).toEqual(['Mira']);
  });

  it('leaves them out of the planner’s cast', async () => {
    await deleted({ thinkingMode: 'staged' });
    await turn(`${acts('Mira')}\nCast:\n- Grumald - by the well\n- Mira - by the well`);
    leftOut();
  });

  it.each(['author', 'player'])('asks no motivation from a character the %s deleted, and still asks the others', async (who) => {
    if (who === 'author') await deleted({ thinkingMode: 'staged' });
    else {
      open(worldOf([]), { thinkingMode: 'staged' });
      playerDeletes('Grumald');
    }
    await turn('The wind drops.\nCast:\n- Grumald - by the well\n- Mira - by the well');
    expect(motivated()).toEqual(['Mira']);
  });

  it('skips the motivations and the storyboard when the planner casts only a deleted character', async () => {
    await deleted({ thinkingMode: 'staged' });
    await turn('The wind drops.\nCast:\n- Grumald - by the well');
    expect(motivated()).toEqual([]);
    // The harness counts each planner request as a narration: the director and the story are the two.
    expect(game.calls('narration')).toBe(2);
  });

  it('leaves them out of an edit of the story', async () => {
    await deleted();
    await turn('The wind drops.');
    const took = rescanNarrationOver({ playStore: game.playStore, play: game.host.play, run: game.host.run }, 2, `${acts('Grumald')} ${acts('Mira')}`);
    expect(took).toEqual(['Mira']);
    expect(Object.keys(last().characterIds ?? {})).not.toContain('Grumald');
    expect(shown()).toEqual(['Mira']);
  });

  it.each([['with', 'staged'], ['without', undefined]] as const)('treats a name the player deleted the same way, %s a planner', async (_, thinkingMode) => {
    open(worldOf([]), thinkingMode ? { settings: { characterDiaries: true, thinkingMode } } : {});
    playerDeletes('Grumald');
    await turn(`${acts('Grumald')} ${acts('Mira')}\nCast:\n- Grumald - by the well\n- Mira - by the well`);
    leftOut();
  });

  it.each(['author', 'player'])('leaves a longer name of everyday words to a new character, after the %s deletes one', async (who) => {
    if (who === 'author') {
      open(worldOf([character('guard', 'Guard')]));
      await turn('The Guard lifts the lantern.');
      await edited(worldOf([]));
    } else {
      open(worldOf([]));
      playerDeletes('Guard');
    }
    await turn(acts('Guard Vorn'));
    expect(last().entities).toEqual(['Guard Vorn']);
    expect(shown()).toEqual(['Guard Vorn']);
  });

  it('counts them again when the author builds the character again', async () => {
    await deleted();
    await edited(worldOf([character('guard-2', 'Grumald')]));
    await turn(acts('Grumald'));
    expect(last().characterIds).toEqual({ Grumald: 'guard-2' });
  });

  it('counts the living character who had the name before', async () => {
    open(worldOf([character('baker', 'Grumald')]));
    await turn('Grumald kneads the dough.');
    await edited(worldOf([character('baker', 'Thessaly'), character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('baker', 'Thessaly')]));
    await turn(acts('Grumald'));
    expect(last().characterIds).toEqual({ Thessaly: 'baker' });
  });

  /** Regenerates page one. Its Opening Action waits in the box for Send. */
  const regenerateFirst = async (reply: string) => {
    narrate = reply;
    game.actions.handleRegenerate();
    await game.settled();
    await game.send();
  };

  it('counts a renamed character in a re-roll of the only turn that named them', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await edited(worldOf([character('guard', 'Vexora')]));
    await regenerateFirst(acts('Grumald'));
    expect(last().characterIds).toEqual({ Vexora: 'guard' });
    expect(due()).toEqual([]);
  });

  it('adds nobody for a deleted one in a re-roll of the only turn that named them', async () => {
    await deleted();
    await regenerateFirst(`${acts('Grumald')} ${acts('Mira')}`);
    leftOut();
  });

  it('still knows both names after a second re-roll', async () => {
    await deleted();
    await regenerateFirst('The wind drops.');
    await regenerateFirst(`${acts('Grumald')} ${acts('Mira')}`);
    leftOut();
  });

  it('leaves them out of an edit of a re-rolled story', async () => {
    await deleted();
    await regenerateFirst('The wind drops.');
    const took = rescanNarrationOver({ playStore: game.playStore, play: game.host.play, run: game.host.run }, 1, `${acts('Grumald')} ${acts('Mira')}`);
    expect(took).toEqual(['Mira']);
  });

  it('keeps the next reply free to add a character that a re-roll dropped', async () => {
    const scripts: Script[] = [{ id: 'met', timing: 'after', code: "if (turn.narration.includes('arrives')) { discover('Mira', 'A traveler.'); }" }];
    open(worldOf([], { scripts }));
    await turn('The wind drops.');
    await turn('Mira arrives.');
    expect(game.state().discoveredEntities.map(({ entity }) => entity.name)).toEqual(['Mira']);
    narrate = acts('Mira');
    await game.rerollNarration();
    expect(last().entities).toEqual(['Mira']);
  });

  it.each([['author', '[Mira]'], ['player', '[Mira]'], ['renamed', '[Vexora,Mira]']])('lets no later script find a character that a discover may not add: %s', async (who, found) => {
    const scripts: Script[] = [
      // Mira is new, so the later script finds her: only the other name is held back.
      { id: 'found', timing: 'after', code: "if (turn.number === 2) { discover('Grumald', 'A guard.'); discover('Mira', 'A traveler.'); }" },
      { id: 'read', timing: 'after', code: "if (turn.number === 2) { memories.append('[' + Object.keys(entities).join(',') + ']'); }" },
    ];
    if (who === 'player') {
      open(worldOf([], { scripts }));
      playerDeletes('Grumald');
      await turn('The wind drops.');
    } else {
      open(worldOf([character('guard', 'Grumald')], { scripts }));
      await turn('Grumald lifts the lantern.');
      await edited(worldOf(who === 'renamed' ? [character('guard', 'Vexora')] : [], { scripts }));
    }
    await turn('The wind drops.');
    expect(last().codeMemory).toEqual([found]);
    expect(game.state().discoveredEntities.map(({ entity }) => entity.name)).toEqual(['Mira']);
  });
});

describe('two characters who swap names', () => {
  const [guard, baker] = [character('guard', 'Grumald'), character('baker', 'Thessaly')];
  const swapped = [character('guard', 'Thessaly'), character('baker', 'Grumald')];

  it('keep their own turns and diaries', async () => {
    open(worldOf([guard, baker], { scripts: [diaryOn(1, ['Grumald', 'I kept my watch.'], ['Thessaly', 'I burned the bread.'])] }));
    await turn('Grumald lifts the lantern. Thessaly waves.');
    await edited(worldOf(swapped));
    expect(diaries()).toEqual([['Thessaly', 'guard', ['I kept my watch.']], ['Grumald', 'baker', ['I burned the bread.']]]);
    const { turnId } = stored()[0];
    expect(['Grumald', 'Thessaly'].map((name) => reads().participants().nameNow(name, turnId))).toEqual(['Thessaly', 'Grumald']);
  });

  it('stay on screen as they were after a turn that fails', async () => {
    open(worldOf([guard, baker]));
    await turn('Grumald lifts the lantern. Thessaly waves.');
    game.playStore.set('visibleEntities', [{ name: 'Grumald', revealed: true }]);
    await edited(worldOf(swapped));
    expect(onScreen()).toEqual(['Thessaly']);
    narrate = '';
    game.viewStore.set('playerInput', 'I wait.');
    game.actions.handleSendAction();
    await game.settled();
    expect(game.calls('narration')).toBe(1);
    expect(stored()).toHaveLength(1);
    expect(onScreen()).toEqual(['Thessaly']);
  });

  it('get the right script lines on a turn stored before the swap', async () => {
    open(worldOf([guard, baker]));
    await turn('Grumald lifts the lantern.');
    // A trait's switch runs its script between turns, and the line lands on the stored turn.
    const mark = {
      id: 'mark', name: 'Mark', modifiers: [], playerToggle: true,
      scripts: [{ id: 'm', timing: 'switch', code: 'entities.Thessaly.diary("I am the guard."); entities.Grumald.diary("I am the baker.");' }],
    } as unknown as NonNullable<World['traits']>[number];
    await edited(worldOf(swapped, { traits: [mark] }));
    await game.toggle('mark', false);
    await game.toggle('mark', true);
    expect(stored()[0].codeDiaries).toEqual({ Grumald: ['I am the guard.'], 'Grumald (2)': ['I am the baker.'] });
    expect(diaries()).toEqual([['Thessaly', 'guard', ['I am the guard.']], ['Grumald', 'baker', ['I am the baker.']]]);
  });

  it('keep their script lines when an After the AI script swaps them', async () => {
    const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` });
    const turned: BooleanWorldOption = {
      id: 'turned', name: 'Turned', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
      onPins: [{ placeholderId: 'a', value: 'Thessaly' }, { placeholderId: 'b', value: 'Grumald' }],
      offPins: [{ placeholderId: 'a', value: 'Grumald' }, { placeholderId: 'b', value: 'Thessaly' }],
    };
    open(worldOf([character('guard', chip('a')), character('baker', chip('b'))], {
      options: [turned],
      placeholders: [{ id: 'a', name: 'A', values: phValues(['Grumald', 'Thessaly']) }, { id: 'b', name: 'B', values: phValues(['Thessaly', 'Grumald']) }],
      scripts: [{ id: 's', timing: 'after', code: 'entities.A.diary("I am the guard."); entities.B.diary("I am the baker."); options.Turned = true;' }],
    }));
    await turn('Grumald lifts the lantern. Thessaly waves.');
    expect(stored()[0]).toMatchObject({
      codeDiaries: { Thessaly: ['I am the guard.'], Grumald: ['I am the baker.'] }, characterIds: { Thessaly: 'guard', Grumald: 'baker' },
    });
    expect(diaries()).toEqual([['Thessaly', 'guard', ['I am the guard.']], ['Grumald', 'baker', ['I am the baker.']]]);
    expect(game.state().visibleEntities.map(({ name }) => name)).toEqual(['Thessaly', 'Grumald']);
  });
});

describe('a persona the player switched away from', () => {
  const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true };
  const mira = character('mira', 'Mira', { persona: true });
  const asWren: PersonaRef = { source: 'library', entityId: wren.id };
  const asMira: PersonaRef = { source: 'world', entityId: mira.id };
  const change = async (from: Entity, to: Entity, ref: PersonaRef) => {
    await game.runner.act({ kind: 'persona', from: { id: from.id, name: from.name }, to: { id: to.id, name: to.name }, ref });
    await game.render();
    game.runner.personaLoaded(personaKey(ref));
    await game.listIdle();
    expect(game.state().personaRef).toEqual(ref);
  };
  beforeEach(() => EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren }));

  it('keeps the script line of a library persona apart from an authored character of the same name', async () => {
    open(worldOf([mira, character('other', 'Wren')]), { host: { library: { persona: wren, additions: [] } } }, { persona: { ref: asWren, libraryEntity: wren } });
    await turn('Mira lifts the lantern.');
    await change(wren, mira, asMira);
    await turn('Wren waves.');
    // A script that runs before the change has rendered still finds the library persona, so its line lands on the stored turn.
    game.host.playStore.set('fullMessageHistory', (history) => withLatestTurnPatched(
      history, withCodeLines(stored().at(-1)!, { diary: [{ entity: 'l-wren', line: 'I let go.' }, { entity: 'other', line: 'I waved.' }] }, { 'l-wren': 'Wren', other: 'Wren' }),
    ));
    await edited(worldOf([mira, character('other', 'Vexora')]));
    expect(diaries()).toEqual([['Wren (2)', 'l-wren', ['I let go.']], ['Vexora', 'other', ['I waved.']]]);
  });

  it('keeps the turns of an authored persona through a rename', async () => {
    open(worldOf([mira]), { host: { library: { persona: wren, additions: [] } } }, { persona: { ref: asWren, libraryEntity: wren } });
    await turn('Mira lifts the lantern.');
    await change(wren, mira, asMira);
    await edited(worldOf([character('mira', 'Vexora', { persona: true })]));
    await turn('The wind drops.');
    expect(stored()[0].characterIds).toEqual({ Mira: 'mira' });
    await change(mira, wren, asWren);
    expect(inScene()).toEqual(['Vexora']);
  });
});
