import { forwardRef, Profiler, type ComponentProps } from 'react';
import type MainMenu from '@/views/MainMenu';
import type EnterWorldFlow from '@/views/EnterWorldFlow';
import type { EnterWorldFlowHandle } from '@/views/EnterWorldFlow';

type MainMenuModule = { default: typeof MainMenu };
type EnterWorldFlowModule = { default: typeof EnterWorldFlow };

let renders = 0;
let flowRenders = 0;

/**
 * A `vi.mock` factory body that wraps the real main menu in a Profiler, so every commit that renders
 * anything inside the menu counts. The App-shell harness installs it.
 */
export function countMainMenuRenders<M extends MainMenuModule>(original: M): M {
  const Real = original.default;
  function CountedMainMenu(props: ComponentProps<typeof MainMenu>) {
    return (
      <Profiler id="mainMenu" onRender={() => { renders += 1; }}>
        <Real {...props} />
      </Profiler>
    );
  }
  return { ...original, default: CountedMainMenu };
}

/** As `countMainMenuRenders`, for the world-entry flow. */
export function countEntryFlowRenders<M extends EnterWorldFlowModule>(original: M): M {
  const Real = original.default;
  const CountedFlow = forwardRef<EnterWorldFlowHandle, Omit<ComponentProps<typeof EnterWorldFlow>, 'ref'>>(
    function CountedFlow(props, ref) {
      return (
        <Profiler id="enterWorldFlow" onRender={() => { flowRenders += 1; }}>
          <Real ref={ref} {...props} />
        </Profiler>
      );
    },
  );
  return { ...original, default: CountedFlow };
}

/** Commits that rendered the main menu since the last reset. */
export function mainMenuRenders(): number {
  return renders;
}

/** Commits that rendered the world-entry flow since the last reset. */
export function entryFlowRenders(): number {
  return flowRenders;
}

export function resetRenderCounts(): void {
  renders = 0;
  flowRenders = 0;
}
