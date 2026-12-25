/** Where the steps after a load wait for the render that carries it. One per mounted game. */
export interface LoadRenderWait {
  /** A committed render carried save load `loads`; `ready` when no library persona was pending in it. */
  rendered: (loads: number, ready: boolean) => void;
  /** Resolves true once a render carries `loads` ready, also one that came before the wait; false when a later
   *  load's render comes first or the game ends. */
  wait: (loads: number) => Promise<boolean>;
  /** The game ended: every wait resolves false. */
  end: () => void;
}

/** The wait, starting from the render that mounted the game. */
export const createLoadRenderWait = (loads: number, ready: boolean): LoadRenderWait => {
  let last = { loads, ready };
  let ended = false;
  let waits: { loads: number; resolve: (rendered: boolean) => void }[] = [];
  const settle = () => {
    const pending = waits;
    waits = [];
    for (const wait of pending) {
      if (ended || wait.loads < last.loads) wait.resolve(false);
      else if (wait.loads === last.loads && last.ready) wait.resolve(true);
      else waits.push(wait);
    }
  };
  return {
    rendered: (at, isReady) => {
      last = { loads: at, ready: isReady };
      settle();
    },
    wait: (at) => new Promise((resolve) => {
      waits.push({ loads: at, resolve });
      settle();
    }),
    end: () => {
      ended = true;
      settle();
    },
  };
};
