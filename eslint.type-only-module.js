/**
 * Keeps a module free of runtime code: it may hold types, type-only imports and type-only re-exports, and nothing
 * the compiler emits. A value import through it would make every importer depend on every file it re-exports.
 */

const TYPE_DECLARATIONS = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSDeclareFunction']);

/** Whether a declaration emits no JS: a type, or an ambient `declare` form. */
const emitsNothing = (node) => TYPE_DECLARATIONS.has(node.type) || node.declare === true;

/** Whether every specifier of an import or export is type-only; an empty list is a side-effect import. */
const allTypeSpecifiers = (node, kind) => node.specifiers.length > 0 && node.specifiers.every((specifier) => specifier[kind] === 'type');

/** The names a module binds without emitting JS, which a local `export { x }` may name. */
const typeNames = (body) => {
  const names = new Set();
  for (const statement of body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration && emitsNothing(declaration) && declaration.id?.type === 'Identifier') names.add(declaration.id.name);
    if (declaration?.type === 'VariableDeclaration' && declaration.declare) {
      for (const declarator of declaration.declarations) if (declarator.id.type === 'Identifier') names.add(declarator.id.name);
    }
    if (statement.type === 'TSImportEqualsDeclaration' && statement.importKind === 'type') names.add(statement.id.name);
    if (statement.type === 'ImportDeclaration') {
      for (const specifier of statement.specifiers) {
        if (statement.importKind === 'type' || specifier.importKind === 'type') names.add(specifier.local.name);
      }
    }
  }
  return names;
};

export const typeOnlyModuleRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Forbid runtime code in a types module.' },
    schema: [],
    messages: {
      valueDeclaration: 'A types file emits no JS: move this value to a lib module.',
      valueImport: 'Import types only: use `import type`.',
      valueExport: 'Export types only: use `export type`.',
      defaultExport: 'A types file has no default export.',
    },
  },
  create(context) {
    const report = (node, messageId) => context.report({ node, messageId });
    return {
      Program(program) {
        const types = typeNames(program.body);
        for (const node of program.body) {
          switch (node.type) {
            case 'EmptyStatement':
              break;
            case 'ImportDeclaration':
              if (node.importKind !== 'type' && !allTypeSpecifiers(node, 'importKind')) report(node, 'valueImport');
              break;
            case 'TSImportEqualsDeclaration':
              if (node.importKind !== 'type') report(node, 'valueImport');
              break;
            case 'ExportAllDeclaration':
              if (node.exportKind !== 'type') report(node, 'valueExport');
              break;
            case 'ExportNamedDeclaration':
              if (node.declaration) {
                if (!emitsNothing(node.declaration)) report(node, 'valueDeclaration');
              } else if (node.specifiers.some((specifier) => specifier.exported.name === 'default')) {
                report(node, 'defaultExport');
              } else if (node.exportKind !== 'type' && !allTypeSpecifiers(node, 'exportKind')) {
                const local = !node.source && node.specifiers.every((specifier) => types.has(specifier.local.name));
                if (!local) report(node, 'valueExport');
              }
              break;
            case 'ExportDefaultDeclaration':
            case 'TSExportAssignment':
              report(node, 'defaultExport');
              break;
            default:
              if (!emitsNothing(node)) report(node, 'valueDeclaration');
          }
        }
      },
    };
  },
};
