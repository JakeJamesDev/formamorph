/**
 * The database-open helper (`src/lib/idb.ts`) accepts only a Player Store or a cache by name, so a direct
 * `indexedDB.open` would open a database that neither list holds.
 */
const isIndexedDb = (node) => (node.type === 'Identifier' && node.name === 'indexedDB')
  || (node.type === 'MemberExpression' && !node.computed && node.property.name === 'indexedDB');

export const noDirectIdbOpenRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Forbid a direct `indexedDB.open`; open through the helper.' },
    schema: [],
    messages: {
      directOpen: 'Open through openDatabase or cachedConnection in @/lib/idb, so the database is on the Player Store or cache list.',
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        const name = node.computed ? node.property.value : node.property.name;
        if (name === 'open' && isIndexedDb(node.object)) context.report({ node, messageId: 'directOpen' });
      },
    };
  },
};
