/** The models the page runs, in order. `queryPrefix` goes before an action, never before a memory. */
export const MODELS = [
  { name: 'MiniLM', id: 'Xenova/all-MiniLM-L6-v2', queryPrefix: '' },
  { name: 'LEAF', id: 'MongoDB/mdbr-leaf-mt', queryPrefix: 'Represent this sentence for searching relevant passages: ', leaf: true },
];
