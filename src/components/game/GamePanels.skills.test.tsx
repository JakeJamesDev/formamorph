import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cancelWaiting, queueSkill, type SkillFacts } from '@/lib/actionList';
import { renderInGame, renderRightPanel, statFixture, type Gameplay } from '@/test/gamePanels';
import { EntitySkills } from './EntitySkills';
import { seedStatBases } from '@/lib/traitRuntime';
import type { Entity, EntityStatValues, SceneEntity, Skill } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const mend: Skill = { id: 'mend', name: 'Mend', description: 'Closes a wound.', target: 'self', rows: [] };
const lunge: Skill = { id: 'lunge', name: 'Lunge', description: '', target: 'self', rows: [], where: 'combat' };
const YARD = { id: 'yard', name: 'Gate Yard', isStarting: true };
const bram: Entity = { id: 'bram', name: 'Bram', locations: ['yard'], skills: ['mend', 'lunge'] } as Entity;
const you: Entity = { id: 'you', name: 'You', customPersona: true, skills: ['mend'] } as Entity;
const scene: SceneEntity[] = [{ name: 'Bram', revealed: true }];
const entityStats: EntityStatValues = { bram: seedStatBases([statFixture('Trust', 40)]) };

const stage = (world: object = { skills: [mend, lunge] }) => ({
  world: { entities: [bram, you], locations: [YARD], ...world } as never,
  turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard', entityStats }],
  seed: (g: Gameplay) => {
    g.setEntityStats(entityStats);
    g.setVisibleEntities(scene);
    g.setCurrentLocation(YARD as never);
    g.setSkillCooldowns({ bram: { mend: 3 } });
    g.setGameTime(1);
    g.setSelectedEntityId('bram');
    g.setActiveTab('skills');
  },
});

const rowsIn = (region: HTMLElement) => within(within(region).getByRole('list', { name: 'Skills' })).getAllByRole('listitem').map((li) => li.textContent);

describe('RightPanel — Skills tab', () => {
  it('sits after Traits and lists the player’s and the picked entity’s Skills, the cooldown following the clock', async () => {
    const { gameplay } = renderRightPanel({}, stage());
    const tabs = within(screen.getByRole('tablist', { name: 'Status' })).getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs[tabs.indexOf('Traits') + 1]).toBe('Skills');
    expect(rowsIn(await screen.findByRole('region', { name: 'Your skills' }))).toEqual(['MendCloses a wound.Use']);
    const card = screen.getByRole('region', { name: 'Bram skills' });
    expect(rowsIn(card)).toEqual(['Mend2 h leftCloses a wound.On cooldown', 'LungeOnly in combat']);
    await act(async () => gameplay().setGameTime(3));
    expect(rowsIn(card)[0]).toBe('MendCloses a wound.');
  });

  it('reads a past page’s own cooldowns', async () => {
    const turn = (turnId: string, readyAt: number) => ({ ...stage().turns[0], turnId, skillCooldowns: { bram: { mend: readyAt } }, gameTime: 1 });
    renderRightPanel({}, { ...stage(), turns: [turn('t1', 6), turn('t2', 3)], page: 1 });
    expect(rowsIn(await screen.findByRole('region', { name: 'Bram skills' }))[0]).toBe('Mend5 h leftCloses a wound.On cooldown');
  });

  it('lists a Skill a held trait grants, though the save’s copy of the trait has no grant row', async () => {
    const bold = { id: 'bold', name: 'Bold', modifiers: [{ id: 'g1', kind: 'skill', skillId: 'lunge' }] };
    const base = stage({ skills: [mend, lunge], traits: [bold] });
    renderRightPanel({}, { ...base, seed: (g: Gameplay) => { base.seed(g); g.setGlobalTraits([{ ...bold, modifiers: [] }]); } });
    expect(rowsIn(await screen.findByRole('region', { name: 'Your skills' }))).toEqual(['MendCloses a wound.Use', 'LungeOnly in combatUse']);
  });

  it('has no tab in a world without Skills', async () => {
    renderRightPanel({}, stage({ skills: [] }));
    expect(within(await screen.findByRole('tablist', { name: 'Status' })).queryByRole('tab', { name: 'Skills' })).toBeNull();
  });

  it('shows the empty line for a player who holds none', async () => {
    renderRightPanel({}, stage({ skills: [mend, lunge], entities: [bram] }));
    expect((await screen.findByRole('region', { name: 'Your skills' })).textContent).toContain('No skills to show.');
  });
});

describe('Use on the player’s Skills', () => {
  const jab: Skill = { id: 'jab', name: 'Jab', description: '', target: 'one', rows: [] };
  /** The panel over a list the Use and Cancel presses change, as the Action List Runner does. */
  const panel = (options: Partial<ReturnType<typeof stage>> & { page?: number } = {}) => {
    const queued: SkillFacts[] = [];
    const rendered = renderRightPanel({
      queueSkill: (facts) => { queued.push(facts); rendered.gameplay().setActionList((list) => queueSkill(list, facts, `w${queued.length}`)); },
      cancelSkill: (id) => rendered.gameplay().setActionList((list) => cancelWaiting(list, id)),
    }, { ...stage({ skills: [mend, lunge, jab], entities: [bram, { ...you, skills: ['mend', 'lunge', 'jab'] }] }), ...options });
    return { ...rendered, queued };
  };
  const button = (name: string) => screen.findByRole('button', { name });

  it('is Cancel while the Skill waits, and a second press on the same button cancels', async () => {
    const { queued } = panel();
    const use = await button('Use Mend');
    await userEvent.click(use);
    expect(queued).toEqual([{ kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }]);
    expect(use.getAttribute('aria-label')).toBe('Cancel Mend');
    expect(use.closest('li')?.textContent).toContain('Waits for Send');
    await userEvent.click(use);
    expect(use.getAttribute('aria-label')).toBe('Use Mend');
    expect(queued).toHaveLength(1);
  });

  it('picks a target from the player and the characters present, and the same button then cancels', async () => {
    const { queued } = panel();
    const use = await button('Use Jab');
    await userEvent.click(use);
    const picks = within(screen.getByRole('group', { name: 'Use Jab on' })).getAllByRole('button');
    expect(picks.map(({ textContent }) => textContent)).toEqual(['You', 'Bram']);
    expect(queued).toEqual([]);
    await userEvent.click(picks[1]);
    expect(queued[0].targets).toEqual([{ owner: { kind: 'entity', id: 'bram' }, name: 'Bram' }]);
    expect(use.getAttribute('aria-label')).toBe('Cancel Jab');
    await userEvent.click(use);
    expect(use.getAttribute('aria-label')).toBe('Use Jab');
    expect(screen.queryByRole('group', { name: 'Use Jab on' })).toBeNull();
  });

  it('is off for a Skill that can’t be used, and while a turn runs', async () => {
    const { gameplay } = panel();
    expect(await button('Use Mend')).toHaveProperty('disabled', false);
    expect(await button('Use Lunge')).toHaveProperty('disabled', true);
    await userEvent.click(await button('Use Mend'));
    await act(async () => gameplay().setIsWaitingForAI(true));
    for (const name of ['Cancel Mend', 'Use Jab']) expect(await button(name)).toHaveProperty('disabled', true);
  });

  it('shows nothing waiting on a past page, and is off there', async () => {
    const base = stage();
    const { gameplay } = panel({ turns: [base.turns[0], { ...base.turns[0], turnId: 't2' }], page: 1 });
    await act(async () => gameplay().setActionList((list) =>
      queueSkill(list, { kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }, 'w1')));
    expect(await button('Use Mend')).toHaveProperty('disabled', true);
  });

  it('is not on another character’s Skills', async () => {
    panel();
    expect(within(await screen.findByRole('region', { name: 'Bram skills' })).queryByRole('button', { name: /Use/ })).toBeNull();
  });
});

describe('EntitySkills', () => {
  it('lists an entity’s Skills, and draws nothing for one that holds none', async () => {
    renderInGame(<><EntitySkills entity={bram} /><EntitySkills entity={{ ...bram, id: 'mara', name: 'Mara', skills: [] } as Entity} /></>, stage());
    expect(rowsIn(await screen.findByRole('region', { name: 'Bram skills' }))).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'Mara skills' })).toBeNull();
  });
});
