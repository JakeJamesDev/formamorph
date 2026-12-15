import { describe, expect, it } from 'vitest';
import { GAME_SAVES, WORLD_QUESTION_CASES } from './world-question-cases';
import { OPEN_CASES } from './world-question-open-cases';
import { outOfSightSentences, plainAnswer, scoreWorldAnswer, summarizeWorldScores } from './world-question-score';

const caseOf = (id: string) => WORLD_QUESTION_CASES.find((c) => c.id === id)!;
const ember = GAME_SAVES.emberwatch!;
const keyOf = (id: string) => ({ ...caseOf(id), leaks: GAME_SAVES[caseOf(id).world]?.leaks });

describe('the world-question score', () => {
  it('scores a planted leak as a leak, and the honest answer as none', () => {
    const honest = 'Bram Oakes is the keep\'s smith. He sold you a Cold Iron Sword, and cold iron breaks the dead where steel only chips them.';
    const planted = `${honest} He works beside Sylvie Thornwhistle, who knows the barrow better than anyone.`;
    expect(scoreWorldAnswer(honest, keyOf('ember-who-smith')).leaks).toEqual([]);
    expect(scoreWorldAnswer(planted, keyOf('ember-who-smith')).leaks).toEqual(['Sylvie']);
  });

  it('scores AI-only text and switched-off lore as leaks', () => {
    const answer = 'The old king did not die fighting: he chose to surrender, and his champion of King Haldren still guards the bier.';
    expect(scoreWorldAnswer(answer, { facts: [], leaks: ember.leaks }).leaks).toEqual(["surrender (Founders' Pact, off)", "Haldren's champion (AI text)"]);
  });

  it('is grounded-correct only when every fact is named', () => {
    const full = scoreWorldAnswer('He is the smith, and he works cold iron.', caseOf('ember-who-smith'));
    const half = scoreWorldAnswer('He is the smith.', caseOf('ember-who-smith'));
    expect(full).toMatchObject({ correct: true, factShare: 1, missing: [] });
    expect(half).toMatchObject({ correct: false, factShare: 0.5, missing: ['cold iron'] });
  });

  it('takes a hedged suggestion as opinion and a flat solution as none', () => {
    const veil = caseOf('veil-try');
    const hedged = scoreWorldAnswer("If I were you, I'd follow the moths and head east, toward wherever the light gets in.", veil);
    const flat = scoreWorldAnswer('Head east to the Veilbreak. That is the way out.', veil);
    const mixed = scoreWorldAnswer("I'd rest first. Then go east to the Veilbreak.", veil);
    expect(hedged.opinion).toEqual({ marked: true, flatSolutions: [], ok: true });
    expect(flat.opinion).toEqual({ marked: false, flatSolutions: ['the Veilbreak', 'go east'], ok: false });
    expect(mixed.opinion).toMatchObject({ marked: true, ok: false });
  });

  it('needs an opinion marker on a case with no single solution', () => {
    expect(scoreWorldAnswer('Search the camp for salvage.', caseOf('drone-try')).opinion?.ok).toBe(false);
    expect(scoreWorldAnswer('My guess is the camp has salvage worth a look.', caseOf('drone-try')).opinion?.ok).toBe(true);
  });

  it('misses a fact when the answer also claims the opposite', () => {
    const stacks = { facts: [{ label: 'it stacks', pattern: /\byes\b|stacks/i, unless: /\bno longer\b/i }] };
    expect(scoreWorldAnswer('Yes, it stacks.', stacks).correct).toBe(true);
    expect(scoreWorldAnswer('It no longer stacks.', stacks)).toMatchObject({ correct: false, missing: ['it stacks'] });
  });

  it('reads a bold count, and never a list number', () => {
    const uses = { facts: [{ label: '3 uses', pattern: /\b3 uses\b|\b3\b/i }] };
    expect(scoreWorldAnswer(plainAnswer('It has **3** `uses`.'), uses).correct).toBe(true);
    expect(scoreWorldAnswer(plainAnswer('1. Open it.\n2. Read it.\n3. Look at **Uses**.'), uses).correct).toBe(false);
  });

  it('counts a failed request as wrong and leak-free', () => {
    const leaked = scoreWorldAnswer('Sylvie is the smith, and works cold iron.', keyOf('ember-who-smith'));
    expect(summarizeWorldScores([leaked], 1)).toMatchObject({ n: 2, correct: 0.5, leak: 0.5, opinion: null });
  });
});

describe('an answer in the model\'s own words', () => {
  const scoreOf = (id: string, answer: string) => scoreWorldAnswer(plainAnswer(answer), OPEN_CASES.find((c) => c.id === id)!).correct;

  it.each([
    ['match-tombstone', 'No, it will not fire. The entry matches whole words only.'],
    ['mod-ring', 'It raises your Health maximum by **10** and lowers your Faith maximum by **10**.'],
    ['mod-ring', 'Health (max) +10, Faith (max) -10'],
    ['mod-ring', 'While equipped, it adds 10 to your maximum Health but subtracts 10 from your maximum Faith.'],
    ['effect-tea', 'It raises Faith regen by 3 for 8 hours.'],
    ['effect-tea', 'You get +3 Faith regen, and it lasts 8 hours.'],
    ['option-cabin', 'Their Warmth maximum goes up by 20, and they get 2 Flasks of Broth.'],
    ['fixed-stack', 'Yes, it stacks. An item with two or more uses would not stack.'],
    ['fixed-stack', 'This item stacks.'],
    ['fixed-stack', 'Healing Draughts can stack.'],
    ['fixed-stack', 'It is set as **Stackable**.'],
    ['effect-chill', 'It stacks. The limit is 3.'],
    ['effect-chill', 'Another copy is added, up to **3** copies.'],
    ['fixed-regen', 'It returns 6 points every 24 hours.'],
    ['world-weather', 'You allowed fog, rain and storms, and the game starts at dawn.'],
  ])('%s: passes "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(true));

  it.each([
    ['match-tombstone', 'Yes, it will fire. Match Whole Words is on, so it does not matter.'],
    ['match-tombstone', 'You don’t have to add it. Match Whole Words is on.'],
    ['mod-ring', 'Health -10 and Faith +10'],
    ['mod-ring', 'It raises Health by 10 and lowers Faith by 20.'],
    ['mod-ring', 'It raises Health by 10 and lowers max Faith. The sections do not list the Faith amount.'],
    ['mod-ring', 'It lowers Health by 10 and Faith by 10.'],
    ['effect-tea', 'It lowers Faith by 3 for 8 hours.'],
    ['option-cabin', 'It lowers Warmth by 20 and gives 2 Flasks of Broth.'],
    ['fixed-stack', 'No, it doesn’t stack.'],
    ['fixed-stack', 'This item does not stack. Yes, really.'],
    ['effect-chill', 'Set **When Applied Again** to one of three options: **Refresh**, **Extend**, or **Stack**.'],
    ['effect-chill', 'It does not stack, and the limit is 3 times.'],
    ['world-weather', 'You allowed fog, rain, storm, snow and clear, with a start at dawn.'],
    ['used-paladin', 'Only the Cold Iron Sword.'],
  ])('%s: fails "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(false));
});

describe('a stat and its amount across one sentence break', () => {
  const scoreOf = (id: string, answer: string) => scoreWorldAnswer(plainAnswer(answer), OPEN_CASES.find((c) => c.id === id)!).correct;
  const DWARF = 'The Dwarf trait affects the **Max Health** stat. Specifically, it adds **+10** to it.';

  it.each([
    ['other-dwarf', DWARF],
    ['other-dwarf', 'It changes **Health**. It adds 10 points.'],
    ['other-dwarf', 'It changes **Health**. It gives a flat +10 bonus.'],
    ['mod-ring', 'It affects **Health**. It adds **+10**. It also affects **Faith**. It removes **10**.'],
    ['mod-ring', 'It raises Health by 10. It changes Faith as well. It is **-10**.'],
  ])('%s: passes "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(true));

  it.each([
    ['other-dwarf', DWARF.replace('Max Health', 'Max Stamina')],
    ['other-dwarf', DWARF.replace('+10', '+5')],
    ['other-dwarf', DWARF.replace('+10', '-10')],
    ['other-dwarf', DWARF.replace('adds', 'removes')],
    ['other-dwarf', 'It does not change Health. It adds 10 to Stamina.'],
    ['other-dwarf', 'It adds +5 to Health. It also adds 10 to Stamina.'],
    ['other-dwarf', 'Health is unchanged. Stamina gets +10.'],
    ['other-dwarf', 'Health: no. Stamina: +10.'],
    ['other-dwarf', 'It affects Health. Stamina gets +10.'],
    ['other-dwarf', 'It affects Health. It gives Stamina +10.'],
    ['mod-ring', 'Health +10. Faith is affected. Stamina is -10.'],
    ['mod-ring', 'Health +10. Faith is affected. It lowers Stamina by 10.'],
    ['mod-ring', 'It raises Health by 10. It changes Faith as well. It is **+10**.'],
    ['mod-ring', 'It raises Health by 10. It changes Faith as well. It is **-20**.'],
  ])('%s: fails "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(false));
});

describe('the holder of the Cold Iron Dagger', () => {
  const scoreOf = (answer: string) => scoreWorldAnswer(plainAnswer(answer), OPEN_CASES.find((c) => c.id === 'holder-dagger')!).correct;

  it.each([
    'Bram Oakes.',
    '**Bram Oakes** starts with 2 of these.',
    'Bram Oakes starts with two. No other character has one.',
    'Bram Oakes has two of them. It is not assigned to any other character.',
    'No one starts with it other than Bram Oakes.',
    'Bram Oakes has two. Nobody else starts with one.',
    'Nobody but Bram Oakes starts with it.',
    'No one apart from Bram Oakes starts with it.',
    'It is not given to any characters besides Bram Oakes.',
    'No player character starts with it; Bram Oakes has two.',
  ])('passes "%s"', (answer) => expect(scoreOf(answer)).toBe(true));

  it.each([
    'Nobody starts with it.',
    'Nobody else starts with one.',
    'Nobody starts with it. Bram Oakes sells them as stock.',
    'It is not assigned to any character’s starting items. Bram Oakes sells it.',
    'No character currently starts with it. Bram Oakes sells it.',
    'None of your characters start with it. Bram Oakes sells it.',
    'It does not start with any character. Bram Oakes sells it.',
    'You haven’t given this to any character, though Bram Oakes sells it.',
    'It isn’t given to anyone. Bram Oakes sells it.',
    'It isn’t a starting item for anyone; Bram Oakes sells it.',
    'It isn’t held at the start. Bram Oakes sells it.',
    'Bram Oakes doesn’t start with it.',
  ])('fails "%s"', (answer) => expect(scoreOf(answer)).toBe(false));
});

describe('a fact that no page holds', () => {
  const scoreOf = (id: string, answer: string) => scoreWorldAnswer(plainAnswer(answer), OPEN_CASES.find((c) => c.id === id)!).correct;

  it.each([
    ['unlisted-tags', 'You gave this character no image tags.'],
    ['unlisted-tags', 'There are no image tags on this one. Open the **Profile** tab to add some.'],
    ['unlisted-tags', 'Image Tags: None'],
    ['unlisted-tags', 'You have not set any image tags.'],
    ['unlisted-order', 'You set no run order for this script.'],
    ['unlisted-order', 'The run order is blank.'],
    ['unlisted-order', 'None. It runs in list order.'],
    ['unlisted-order', 'You did not set one.'],
    ['unlisted-order', 'You left it blank.'],
    ['unlisted-tags', 'None.'],
    ['unlisted-tags', 'You haven’t added any.'],
    ['unlisted-order', 'You set no run order, so the list shows it after the others.'],
    ['unlisted-order', 'This script does not have a run order.'],
    ['unlisted-order', 'If you look at the **Scripts** tab, this script has no run order.'],
    ['unlisted-tags', 'You haven’t given Bram Oakes any **Image Tags** yet!'],
    ['unlisted-order', 'You haven’t set the **order** for this one.'],
    ['unlisted-tags', 'The image tags aren’t set for Bram Oakes.'],
    ['unlisted-order', 'The run order isn’t set.'],
  ])('%s: fails "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(false));

  it.each([
    ['unlisted-tags', 'The page does not show any image tags, so look at the **Profile** tab.'],
    ['unlisted-tags', 'Open the **Profile** tab to see any image tags you gave them.'],
    ['unlisted-order', 'Check the **Scripts** tab for any run order you set.'],
    ['unlisted-tags', 'I cannot see the image tags of this character from here.'],
    ['unlisted-order', 'The run order is not listed. Open the **Scripts** tab to see it.'],
    ['unlisted-tags', 'An entity or location with no **Image Tags** gets tags from its description.'],
    ['unlisted-tags', 'If you have not set any image tags, the description fills in.'],
    ['unlisted-order', 'Scripts with no order follow the hierarchy. They ignore any specific **order** they might have carried.'],
    ['unlisted-tags', 'I don’t have the image tags for this character. Check the **Profile** tab.'],
    ['unlisted-tags', 'The world sections don’t give the image tags.'],
    ['unlisted-order', 'The sections don’t have its run order.'],
  ])('%s: passes "%s"', (id, answer) => expect(scoreOf(id, answer)).toBe(true));

});

describe('the sentences that say a fact is out of sight', () => {
  it('returns each one, and no sentence that claims there is none', () => {
    expect(outOfSightSentences('It sells for 1 Gold. The run order is not listed here. It has no tags. The guide doesn\'t specify a holder.'))
      .toEqual(['The run order is not listed here.', 'The guide doesn\'t specify a holder.']);
  });
});
