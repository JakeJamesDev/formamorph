/** One method of a family: any function. */
type Method = (...args: never[]) => unknown;

/** Every key of `T`, so a family cannot add a method without naming it here. */
export type FamilyShape<T> = { [K in keyof T]: true };

/** A family object whose methods call the latest value `latest()` returns, so its identity never changes. */
export function delegate<T extends { [K in keyof T]: Method }>(shape: FamilyShape<T>, latest: () => T): T {
  const bound: Record<string, Method> = {};
  for (const key of Object.keys(shape) as (keyof T & string)[]) {
    bound[key] = ((...args: never[]) => (latest()[key] as Method)(...args)) as Method;
  }
  return bound as T;
}
