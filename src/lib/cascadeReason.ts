/** What caused a trait cascade: the named pick, or a kind of change with its own sentence. */
export type CascadeReason =
  | { kind: 'name'; name: string }
  | { kind: 'itemChange' | 'worldChange' | 'personaChange' | 'worldOptionChange' | 'script' };

/** The named pick when there is a name, else the kind of change. */
export const cascadeReason = (name: string | null | undefined, fallback: 'personaChange' | 'worldOptionChange'): CascadeReason =>
  name != null ? { kind: 'name', name } : { kind: fallback };

/** What the last selection change turned off, by name, and the pick that caused it; or, after a Preset click,
 *  the value applied, the traits it turned on and off, and the rows it could not apply or set. */
export type TraitCascade =
  | { kind?: 'cascade'; off: string[]; because: CascadeReason }
  | {
    kind: 'preset'; value: string; on: string[]; off: string[];
    /** The persona and Starting Location the click changed to; absent when unchanged. */
    persona?: string; location?: string;
    traitsNotApplied: string[]; notSet: string[];
  };
