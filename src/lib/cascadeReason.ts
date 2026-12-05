/** What caused a trait cascade: the named pick, or a kind of change with its own sentence. */
export type CascadeReason =
  | { kind: 'name'; name: string }
  | { kind: 'itemChange' | 'worldChange' | 'personaChange' | 'worldOptionChange' | 'script' };

/** The named pick when there is a name, else the kind of change. */
export const cascadeReason = (name: string | null | undefined, fallback: 'personaChange' | 'worldOptionChange'): CascadeReason =>
  name != null ? { kind: 'name', name } : { kind: fallback };
