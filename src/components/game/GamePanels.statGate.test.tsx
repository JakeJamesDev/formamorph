import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderRightPanel, statFixture, type Gameplay } from '@/test/gamePanels';
import type { Daypart, EntityStatValues, Stat, TraitRequirementRow } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const PICTURE = 'data:image/png;base64,AAAA';
const YARD = { id: 'yard', name: 'Gate Yard', isStarting: true };
const ALL_DAY: Daypart[] = ['morning', 'afternoon', 'evening', 'night'];
const atTimes = (dayparts: Daypart[]): TraitRequirementRow[] => [{ all: [{ kind: 'time', dayparts }] }];
const grim = { id: 't-grim', name: 'Grim', modifiers: [] };
const isGrim: TraitRequirementRow[] = [{ all: [{ kind: 'trait', id: 't-grim' }] }];
const section = () => screen.queryByTestId('entity-stats');

describe('RightPanel — stat Enabled gates', () => {
  it('shows a world stat only while its gate holds', () => {
    const { unmount } = renderRightPanel({}, { stats: [statFixture('Vigor', 50, { enabledWhen: atTimes([]) }), statFixture('Calm', 5)] });
    expect(screen.queryByText('Vigor')).not.toBeInTheDocument();
    expect(screen.getByText('Calm')).toBeInTheDocument();
    unmount();

    renderRightPanel({}, { stats: [statFixture('Vigor', 50, { enabledWhen: atTimes(ALL_DAY) })] });
    expect(screen.getByText('Vigor')).toBeInTheDocument();
  });

  it('hides an entity stat while the entity lacks the trait its gate reads, and shows it once the entity holds it', () => {
    const trust = statFixture('Trust', 40, { enabledWhen: isGrim });
    const bram = {
      id: 'bram', name: 'Bram', image: PICTURE, locations: ['yard'], traits: [grim], stats: [trust as unknown as Stat],
    };
    const values: EntityStatValues = { bram: [trust, statFixture('Stock', 3)] };
    const scene = [{ name: 'Bram', revealed: true }];
    const withGrim = (chosen: string[]) => renderRightPanel({}, {
      world: { entities: [bram], locations: [YARD] } as never,
      turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard', entityStats: values }],
      seed: (g: Gameplay) => {
        g.setEntityStats(values); g.setVisibleEntities([{ name: 'Bram', revealed: true }]); g.setCurrentLocation(YARD as never);
        g.setOwnedTraits({ bram: { chosen, disabled: [] } }); g.setSelectedEntityId('bram');
      },
    });
    const { unmount } = withGrim([]);
    expect(within(section()!).queryByText('Trust')).not.toBeInTheDocument();
    expect(within(section()!).getByText('Stock')).toBeInTheDocument();
    unmount();

    withGrim(['t-grim']);
    expect(within(section()!).getByText('Trust')).toBeInTheDocument();
  });
});
