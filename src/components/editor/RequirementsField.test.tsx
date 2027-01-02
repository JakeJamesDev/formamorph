import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADD_FIRST, ADD_REQUIREMENT, ADD_TO_REQUIREMENT, FieldHarness, sentences, writtenRequirements, type FieldInput } from '@/test/requirements';
import type { ClauseHost } from '@/lib/traitGates';
import type { Trait, Requirement } from '@/types';

const T = (id: string, name: string, extra: Partial<Trait> = {}): Trait => ({ id, name, modifiers: [], ...extra });

// Paladin and Healer are global; Mira owns Knight, Squire and the Arms group and can be played; Albus and Sylvie are personas.
const input: FieldInput = {
  global: { traits: [T('paladin', 'Paladin'), T('healer', 'Healer')], groups: [] },
  owners: [{
    id: 'mira', name: 'Mira',
    traits: [T('knight', 'Knight', { groupId: 'arms' }), T('squire', 'Squire', { groupId: 'arms' })],
    groups: [{ id: 'arms', name: 'Arms', parentId: null }],
  }],
  entities: [{ id: 'mira', name: 'Mira', customPersona: true }, { id: 'albus', name: 'Albus', persona: true }, { id: 'sylvie', name: 'Sylvie', persona: true }],
};
// The Conditions sit on Ash, who holds none of the targets.
const ASH: ClauseHost = { kind: 'entity', id: 'ash', name: 'Ash' };
const knight = { kind: 'trait', id: 'knight' } as const;
const arms = { kind: 'group', id: 'arms' } as const;
const albus = { kind: 'playingAs', id: 'albus' } as const;
const threeKinds: Requirement = { all: [knight, arms, albus] };

const field = (initial: Requirement[] = [], extra: Partial<Parameters<typeof FieldHarness>[0]> = {}) =>
  render(<FieldHarness input={input} host={ASH} initial={initial} {...extra} />);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const optionNames = () => screen.getAllByRole('option').map((o) => o.textContent);
/** The add menu's rows under one page's section, such as "Mira Traits": a target can sit on Persona and on its holder's page. */
const onPage = (heading: string) => within(screen.getByRole('group', { name: heading }));

describe('the empty label', () => {
  it('describes the add control, leaves at the first Requirement and returns when the last Requirement goes', async () => {
    field([], { emptyLabel: 'Always on' });
    const shown = () => document.querySelector('[data-requirements-empty]');
    expect(button(ADD_FIRST)).toHaveAccessibleDescription('Always on');

    fireEvent.click(button(ADD_FIRST));
    fireEvent.click(await screen.findByRole('option', { name: /^Healer/ }));
    expect(shown()).toBeNull();
    expect(screen.getByRole('button', { name: ADD_REQUIREMENT, hidden: true })).not.toHaveAttribute('aria-describedby');

    await userEvent.keyboard('{Escape}');
    await userEvent.click(button(/^Delete requirement:/));
    expect(shown()).toHaveTextContent('Always on');
    expect(button(ADD_FIRST)).toHaveAccessibleDescription('Always on');
  });

  it('shows nothing for a host with no words for it', () => {
    field();
    expect(document.querySelector('[data-requirements-empty]')).toBeNull();
    expect(button(ADD_FIRST)).not.toHaveAttribute('aria-describedby');
  });
});

it('puts the named ⓘ after the group label and before a label-side control', () => {
  field([], { info: 'Applies while any requirement is met', labelAside: <button type="button">Reset</button> });
  const info = button('More about Requires');
  expect(info.closest('label')).toBeNull();
  expect(info.previousElementSibling).toHaveTextContent('Requires');
  expect(info.nextElementSibling).toBe(button('Reset'));
  expect(screen.getByRole('group', { name: 'Requires' })).toBeInTheDocument();
});

describe('the Requires field as sentences', () => {
  it('reads a trait, a group and a persona Condition as the grammar table writes them', () => {
    field([threeKinds]);
    expect(sentences()).toEqual(['Ash has Knight and Ash has a trait in Arms and the player is Albus and…']);
    expect(screen.getAllByRole('button', { name: 'Owner: Ash' })).toHaveLength(2);
    for (const name of ['Target: Knight', 'Target: Arms', 'Target: Albus', "Change to “doesn't have”", 'Change to “has no trait in”', 'Change to “is not”']) {
      expect(button(name)).toBeInTheDocument();
    }
  });

  it('holds each Condition and its own "and" in one box', () => {
    field([threeKinds]);
    const boxes = [...document.querySelectorAll('[data-clause]')];
    expect(boxes.map((b) => b.textContent?.trim())).toEqual(['Ash has Knight and', 'Ash has a trait in Arms and', 'the player is Albus and…']);
    expect(boxes[2].querySelector(`[aria-label="${ADD_TO_REQUIREMENT}"]`)).not.toBeNull();
  });

  it('flips Not on the verb and back', () => {
    field([{ all: [knight] }]);
    fireEvent.click(button("Change to “doesn't have”"));
    expect(writtenRequirements()).toEqual([{ all: [{ ...knight, not: true }] }]);
    expect(sentences()).toEqual(["Ash doesn't have Knight and…"]);
    fireEvent.click(button('Change to “has”'));
    expect(writtenRequirements()).toEqual([{ all: [knight] }]);
  });

  it('writes the owner picked in the owner token, and clears it with no owner', async () => {
    const user = userEvent.setup();
    const { unmount } = field([{ all: [knight] }]);
    // Ash holds no Knight, so no owner is offered only while it is the stored choice (Q43).
    await user.click(button('Owner: Ash'));
    expect(optionNames()).toEqual(['Ash', 'The player', 'Mira']);
    expect(screen.getByRole('option', { name: 'Ash' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('option', { name: 'Mira' }));
    expect(writtenRequirements()).toEqual([{ all: [{ ...knight, owner: { kind: 'entity', id: 'mira', name: 'Mira' } }] }]);
    expect(sentences()).toEqual(['Mira has Knight and…']);
    await user.click(button('Owner: Mira'));
    expect(optionNames()).toEqual(['The player', 'Mira']);
    unmount();
    // On Mira's own field she is the no-owner choice, shown once, and a pick clears the owner.
    render(<FieldHarness input={input} host={{ kind: 'entity', id: 'mira', name: 'Mira' }} initial={[{ all: [{ ...knight, owner: { kind: 'you' as const } }] }]} />);
    await user.click(button('Owner: The player'));
    expect(optionNames()).toEqual(['Mira', 'The player']);
    await user.click(screen.getByRole('option', { name: 'Mira' }));
    expect(writtenRequirements()).toEqual([{ all: [knight] }]);
  });

  it('reads an owner token as plain text off-world', () => {
    field([{ all: [knight] }], { offWorld: true });
    expect(screen.queryByRole('button', { name: /^Owner:/ })).toBeNull();
    expect(sentences()).toEqual(['Ash has Knight and…']);
  });

  it('swaps the target for one of the same kind, keeping an owner the new target allows', async () => {
    const user = userEvent.setup();
    const mira = { kind: 'entity', id: 'mira', name: 'Mira' } as const;
    field([{ all: [{ ...knight, owner: mira, not: true }] }]);
    await user.click(button('Target: Knight'));
    expect(optionNames()).toEqual(['PaladinGlobal', 'HealerGlobal', 'KnightMira › Arms', 'SquireMira › Arms']);
    await user.click(screen.getByRole('option', { name: /^Squire/ }));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'trait', id: 'squire', owner: mira, not: true }] }]);
    // Paladin is global, so it names no owner and the Mira owner goes.
    await user.click(button('Target: Squire'));
    await user.click(screen.getByRole('option', { name: /^Paladin/ }));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'trait', id: 'paladin', not: true }] }]);
  });

  it('lists only personas in a persona target, and Open calls the host', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    field([{ all: [albus] }], { onOpen });
    await user.click(button('Target: Albus'));
    expect(optionNames()).toEqual(['AlbusPersona', 'SylviePersona']);
    await user.click(button('Open Albus'));
    expect(onOpen).toHaveBeenCalledWith(albus);
  });

  it('offers no Open where the host has nowhere to open the target', async () => {
    const user = userEvent.setup();
    field([{ all: [albus] }], { opens: () => false });
    await user.click(button('Target: Albus'));
    expect(screen.queryByRole('button', { name: 'Open Albus' })).toBeNull();
  });

  it('adds with "and…" to its Requirement and with "or…" as a Requirement, naming the entity that holds the target, with no owner page', async () => {
    const user = userEvent.setup();
    const mira = { kind: 'entity', id: 'mira', name: 'Mira' } as const;
    field();
    await user.click(button(ADD_FIRST));
    await user.click(onPage('Mira Traits').getByRole('option', { name: /^Knight/ }));
    expect(writtenRequirements()).toEqual([{ all: [{ ...knight, owner: mira }] }]);
    expect(sentences()).toEqual(['Mira has Knight and…']);
    await user.click(button(ADD_TO_REQUIREMENT));
    await user.click(onPage('Mira Groups').getByRole('option', { name: /^Arms/ }));
    expect(writtenRequirements()).toEqual([{ all: [{ ...knight, owner: mira }, { ...arms, owner: mira }] }]);
    await user.click(button(ADD_REQUIREMENT));
    await user.click(onPage('Mira Traits').getByRole('option', { name: /^Squire/ }));
    expect(screen.queryByRole('button', { name: 'Back to targets' })).toBeNull();
    expect(writtenRequirements()).toEqual([{ all: [{ ...knight, owner: mira }, { ...arms, owner: mira }] }, { all: [{ kind: 'trait', id: 'squire', owner: mira }] }]);
    expect(screen.getByText('or')).toBeInTheDocument();
  });

  it('adds a global trait with no owner', async () => {
    const user = userEvent.setup();
    field();
    await user.click(button(ADD_FIRST));
    await user.click(screen.getByRole('option', { name: /^Paladin/ }));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'trait', id: 'paladin' }] }]);
  });

  it('removes one Condition with ×, the Requirement with its last one, and a whole Requirement with its delete button', () => {
    field([{ all: [knight, arms] }, { all: [albus] }, { all: [{ kind: 'trait', id: 'paladin' }] }]);
    fireEvent.click(button('Remove Ash has Knight'));
    expect(writtenRequirements()).toEqual([{ all: [arms] }, { all: [albus] }, { all: [{ kind: 'trait', id: 'paladin' }] }]);
    fireEvent.click(button('Remove the player is Albus'));
    expect(writtenRequirements()).toEqual([{ all: [arms] }, { all: [{ kind: 'trait', id: 'paladin' }] }]);
    fireEvent.click(button('Delete requirement: Ash has a trait in Arms'));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'trait', id: 'paladin' }] }]);
    fireEvent.click(button('Remove Paladin is active'));
    expect(writtenRequirements()).toEqual([]);
    expect(button(ADD_FIRST)).toBeInTheDocument();
  });

  describe('the duplicate guard', () => {
    it('disables a verb flip and a target that would repeat a Condition in the Requirement', async () => {
      const user = userEvent.setup();
      field([{ all: [knight, { ...knight, not: true }, { kind: 'trait', id: 'squire' }] }]);
      // Knight's flip would repeat its Not twin; Squire's flip is free.
      const [knightFlip, squireFlip] = screen.getAllByRole('button', { name: "Change to “doesn't have”" });
      expect(knightFlip).toBeDisabled();
      expect(squireFlip).toBeEnabled();
      await user.click(button('Target: Squire'));
      expect(screen.getByRole('option', { name: /^Knight/ })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('option', { name: /^Paladin/ })).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('disables an owner that would turn a one-Condition Requirement into a copy of another Requirement', async () => {
      const user = userEvent.setup();
      const mira = { kind: 'entity', id: 'mira', name: 'Mira' } as const;
      field([{ all: [{ ...knight, owner: mira }] }, { all: [knight] }]);
      await user.click(button('Owner: Ash'));
      expect(screen.getByRole('option', { name: 'Mira' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('option', { name: 'The player' })).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('disables a picker row already in the Requirement', async () => {
      const user = userEvent.setup();
      field([{ all: [{ ...knight, owner: { kind: 'entity' as const, id: 'mira', name: 'Mira' } }] }]);
      await user.click(button(ADD_TO_REQUIREMENT));
      expect(onPage('Mira Traits').getByRole('option', { name: /^Knight/ })).toHaveAttribute('aria-disabled', 'true');
      // From Persona it names the player, a different Condition.
      expect(onPage('Persona Traits').getByRole('option', { name: /^Knight/ })).not.toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('a Condition with no subject (Q25)', () => {
    it('takes its owner from the target popover and then reads its subject', async () => {
      const user = userEvent.setup();
      // On a Global Trait, a Blueprint trait with no owner names no one (Q38); Mira links Knight.
      const world: FieldInput = {
        ...input,
        global: { traits: [T('knight', 'Knight', { groupId: 'bp' })], groups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }] },
        owners: [{ id: 'mira', name: 'Mira', traits: [T('knight', 'Knight')], groups: [] }],
      };
      render(<FieldHarness input={world} host={{ kind: 'world' }} initial={[{ all: [knight] }]} />);
      expect(sentences()).toEqual(['Knight is active and…']);
      expect(screen.queryByRole('button', { name: /^Owner:/ })).toBeNull();
      await user.click(button('Target: Knight'));
      await user.click(button('The player'));
      expect(writtenRequirements()).toEqual([{ all: [{ ...knight, owner: { kind: 'you' } }] }]);
      expect(sentences()).toEqual(['The player has Knight and…']);
    });
  });

  // Q45: Ash holds no Knight, so "Ash has Knight" reads nothing until the Condition names an owner.
  it('marks the target red when the host does not hold it and no owner is named', () => {
    const { unmount } = field([{ all: [knight, { ...knight, owner: { kind: 'entity' as const, id: 'mira', name: 'Mira' } }] }]);
    const [ownerless, named] = screen.getAllByRole('button', { name: 'Target: Knight' });
    expect(ownerless).toHaveAttribute('data-broken');
    expect(ownerless).toHaveAccessibleDescription('This trait needs an owner.');
    expect(named).not.toHaveAttribute('data-broken');
    unmount();
    // On Mira's own field, Knight with no owner reads Mira and holds.
    render(<FieldHarness input={input} host={{ kind: 'entity', id: 'mira', name: 'Mira' }} initial={[{ all: [knight] }]} />);
    expect(button('Target: Knight')).not.toHaveAttribute('data-broken');
  });

  it('marks a missing owner red with a warning, as a token and as plain text off-world', () => {
    const gone = { ...knight, owner: { kind: 'entity' as const, id: 'gone', name: 'Old Hand' } };
    const { unmount } = field([{ all: [gone] }]);
    const token = button('Owner: Old Hand');
    expect(token).toHaveAttribute('data-broken');
    expect(token).toHaveAccessibleDescription('This owner no longer exists.');
    expect(token.querySelector('svg')).not.toBeNull();
    unmount();
    field([{ all: [gone] }], { offWorld: true });
    const plain = screen.getByLabelText('Old Hand: This owner no longer exists.');
    expect(plain).toHaveAttribute('data-broken');
    expect(plain.querySelector('svg')).not.toBeNull();
  });

  it('marks a missing target red, with the reason in its name', () => {
    field([{ all: [{ kind: 'trait', id: 'gone', name: 'Old' }] }]);
    const target = button('Target: Old');
    expect(target).toHaveAttribute('data-broken');
    expect(target).toHaveAccessibleDescription('This trait no longer exists.');
  });
});
