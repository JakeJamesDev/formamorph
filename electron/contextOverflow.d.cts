export function fitMessages<M extends { role: string }>(messages: readonly M[], options: {
  policy: string;
  budget: number;
  count: (messages: M[]) => number | Promise<number>;
}): Promise<{ messages: M[]; tokens: number; cut?: boolean } | { overflow: { tokens: number; kept: number } }>;
