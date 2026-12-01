import { Profiler, type ComponentProps } from 'react';
import type MainMenu from '@/views/MainMenu';

type MainMenuModule = { default: typeof MainMenu };

let renders = 0;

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

/** Commits that rendered the main menu since the last reset. */
export function mainMenuRenders(): number {
  return renders;
}

export function resetMainMenuRenders(): void {
  renders = 0;
}
