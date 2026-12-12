// What a planning probe mode is: one file in `modes/`, named for the word that runs it.

export interface ModeArgs {
  flag: (name: string) => boolean;
  /** The value after an option, or undefined. */
  opt: (name: string) => string | undefined;
  /** The run folders: where the captures are read from and new runs are written. */
  runs: string;
}

export interface PlanningMode {
  /** One line for the mode list. */
  summary: string;
  run: (args: ModeArgs) => Promise<void>;
}
