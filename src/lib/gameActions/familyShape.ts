/** Every key of `T`, so a list of a family's methods cannot miss one. */
export type FamilyShape<T> = { [K in keyof T]: true };
