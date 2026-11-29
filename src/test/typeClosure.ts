/**
 * A text dump of a type and every project type it reaches, from the compiler API: each named type's members with
 * their optional marks, literal unions sorted. Any change to the closure changes the text.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  resolveJsonModule: true,
  jsx: ts.JsxEmit.ReactJSX,
  types: [],
  baseUrl: ROOT,
  paths: { '@/*': ['./src/*'] },
};

const isProjectFile = (fileName: string) => !fileName.includes('/node_modules/') && fileName.replace(/\\/g, '/').startsWith(ROOT.replace(/\\/g, '/') + '/src/');

/** The closure of `typeName`, exported from `entry` (a path from the repo root). */
export function typeClosure(entry: string, typeName: string): string {
  const program = ts.createProgram([path.join(ROOT, entry)], OPTIONS);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(path.join(ROOT, entry));
  if (!source) throw new Error(`No source file ${entry}`);
  const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).find((s) => s.name === typeName);
  if (!exported) throw new Error(`${entry} exports no ${typeName}`);
  const root = checker.getDeclaredTypeOfSymbol(exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported);

  const definitions = new Map<string, string>();
  const pending: Array<[string, ts.Type]> = [];

  const ours = (symbol: ts.Symbol | undefined) => !!symbol?.declarations?.some((d) => isProjectFile(d.getSourceFile().fileName));

  const name = (symbol: ts.Symbol, args: readonly ts.Type[] | undefined, structure: ts.Type): string => {
    const label = args?.length ? `${symbol.name}<${args.map(describe).join(', ')}>` : symbol.name;
    if (!definitions.has(label)) {
      definitions.set(label, '');
      pending.push([label, structure]);
    }
    return label;
  };

  function members(type: ts.Type): string {
    const props = checker.getPropertiesOfType(type).map((prop) => {
      const optional = prop.flags & ts.SymbolFlags.Optional ? '?' : '';
      return `${prop.name}${optional}: ${describe(checker.getTypeOfSymbol(prop))}`;
    }).sort();
    const indexes = checker.getIndexInfosOfType(type).map((info) => `[key: ${describe(info.keyType)}]: ${describe(info.type)}`);
    const calls = type.getCallSignatures().map((sig) => checker.signatureToString(sig));
    return `{ ${[...calls, ...indexes, ...props].join('; ')} }`;
  }

  /** A reference: the name of a project type, else its structure. */
  function describe(type: ts.Type): string {
    if (type.aliasSymbol && ours(type.aliasSymbol)) return name(type.aliasSymbol, type.aliasTypeArguments, type);
    const symbol = type.getSymbol();
    if (type.flags & ts.TypeFlags.Object && symbol && ours(symbol) && symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.Class)) {
      const args = (type as ts.TypeReference).target ? checker.getTypeArguments(type as ts.TypeReference) : undefined;
      return name(symbol, args, type);
    }
    return structure(type);
  }

  /** A type spelled out one level, its parts by reference. */
  function structure(type: ts.Type): string {
    if (type.isUnion()) return [...new Set(type.types.map(describe))].sort().join(' | ');
    if (type.isIntersection()) return type.types.map(describe).sort().join(' & ');
    if (checker.isArrayType(type)) {
      const element = describe(checker.getTypeArguments(type as ts.TypeReference)[0]);
      return /[|&]/.test(element) ? `(${element})[]` : `${element}[]`;
    }
    if (checker.isTupleType(type)) return `[${checker.getTypeArguments(type as ts.TypeReference).map(describe).join(', ')}]`;
    if (!(type.flags & ts.TypeFlags.Object)) return checker.typeToString(type);
    const symbol = type.getSymbol();
    if (symbol && !ours(symbol) && symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.Class)) return checker.typeToString(type);
    return members(type);
  }

  const top = describe(root);
  while (pending.length) {
    const [label, type] = pending.shift()!;
    definitions.set(label, structure(type));
  }
  return [`root ${top}`, ...[...definitions].sort(([a], [b]) => a.localeCompare(b)).map(([label, body]) => `${label} = ${body}`)].join('\n') + '\n';
}
