import ts from 'typescript';

/** One help slot of one file: a `Hint`'s children, or a `hint=` / `emptyHint=` prop. */
export interface HelpLine {
  file: string;
  line: number;
  /** The slot's source on one line; what an exemption names. */
  source: string;
  /** The longest arm's word count, or null when an arm can't be read. */
  words: number | null;
  /** The longest arm's text, with `{}` for what can't be read. */
  text: string;
}

export interface HelpLineSources {
  /** The file's text, or null when there is no such file. */
  read: (file: string) => string | null;
  /** The file an import specifier names, or null when it's outside the source tree. */
  resolve: (from: string, specifier: string) => string | null;
  /** The English catalog text at a key path (`['game', 'memoryManager', 'title']`), or null when none. */
  catalog?: (path: readonly string[]) => string | null;
}

const HELP_PROPS = new Set(['hint', 'emptyHint']);
/** Stands for what can't be read: one word beside readable text, and an unreadable slot on its own. */
const HOLE = '￼';
/** Markup that starts a line of its own, so its text never touches what's around it. */
const BLOCK_TAG = /^(?:p|div|li|ul|ol|br|h\d)$/;
/** Past this many arms, only the longest and the wordless arms of each part are joined. */
const MAX_ARMS = 256;

/** The texts an expression can show. */
type Arms = string[];

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&apos;': "'", '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>' };
const decode = (text: string) => text.replace(/&[a-z]+;/g, (entity) => ENTITIES[entity] ?? entity);

const countWords = (text: string): number => text.split(/\s+/).filter((word) => /[\p{L}\p{N}￼]/u.test(word)).length;
const longestOf = (arms: Arms): string => arms.reduce((a, b) => (countWords(b) > countWords(a) ? b : a), '');
const isWordless = (arm: string): boolean => countWords(arm.replaceAll(HOLE, ' ')) === 0;
const isUnreadable = (arm: string): boolean => arm.includes(HOLE) && isWordless(arm);

const unique = (arms: Arms): Arms => [...new Set(arms)];
const trimmed = (arms: Arms): Arms => unique([longestOf(arms), ...arms.filter(isWordless)]);
const join = (parts: Arms[]): Arms => parts.reduce<Arms>((left, right) => {
  const [heads, tails] = left.length * right.length > MAX_ARMS ? [trimmed(left), trimmed(right)] : [left, right];
  return unique(heads.flatMap((head) => tails.map((tail) => head + tail)));
}, ['']);

/** Reads every help slot of a file, following constants through its imports. */
export function createHelpLineScan(sources: HelpLineSources): (file: string) => HelpLine[] {
  const parsed = new Map<string, ts.SourceFile | null>();
  const parse = (file: string): ts.SourceFile | null => {
    if (!parsed.has(file)) {
      const text = sources.read(file);
      parsed.set(file, text === null ? null : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
    }
    return parsed.get(file) ?? null;
  };

  /** The declaration behind a module's export, through re-exports. */
  const exported = (file: string, name: string, seen = new Set<string>()): ts.Node | null => {
    const key = `${file}#${name}`;
    const source = parse(file);
    if (!source || seen.has(key)) return null;
    seen.add(key);
    for (const statement of source.statements) {
      if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const clause = statement.exportClause;
      const match = clause && ts.isNamedExports(clause) ? clause.elements.find((e) => e.name.text === name) : undefined;
      if (clause && !match) continue;
      const target = sources.resolve(file, statement.moduleSpecifier.text);
      const found = target && exported(target, match?.propertyName?.text ?? name, seen);
      if (found) return found;
    }
    return declaredIn(source, name);
  };

  /** What a name refers to at a node: a declaration around it, or the one it imports. */
  const lookUp = (at: ts.Node, name: string): ts.Node | null => {
    for (let scope: ts.Node | undefined = at; scope; scope = scope.parent) {
      const found = declaredIn(scope, name);
      if (found) return found;
    }
    const source = at.getSourceFile();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const named = statement.importClause?.namedBindings;
      const element = named && ts.isNamedImports(named) ? named.elements.find((e) => e.name.text === name) : undefined;
      if (!element) continue;
      const target = sources.resolve(source.fileName, statement.moduleSpecifier.text);
      return target ? exported(target, element.propertyName?.text ?? name) : null;
    }
    return null;
  };

  /** The object and array literals an expression can be; null when one is unknown. */
  const valuesOf = (node: ts.Expression, seen: Set<ts.Node>): ts.Expression[] | null => {
    const bare = unwrap(node);
    if (seen.has(bare)) return null;
    const next = new Set(seen).add(bare);
    if (ts.isObjectLiteralExpression(bare) || ts.isArrayLiteralExpression(bare)) return [bare];
    if (ts.isConditionalExpression(bare)) return allValues([bare.whenTrue, bare.whenFalse], next);
    if (ts.isIdentifier(bare)) {
      const declaration = lookUp(bare, bare.text);
      const init = constantOf(declaration);
      if (init) return valuesOf(init, next);
      const list = mappedList(declaration);
      return list && allValues(itemsOf(list, next), next);
    }
    return allValues(membersOf(bare, next), next);
  };

  const allValues = (nodes: readonly ts.Expression[] | null, seen: Set<ts.Node>): ts.Expression[] | null => {
    const all = nodes?.map((node) => valuesOf(node, seen));
    return !all || all.some((values) => values === null) ? null : all.flatMap((values) => values ?? []);
  };

  /** A constant array's items. */
  const itemsOf = (node: ts.Expression, seen: Set<ts.Node>): ts.Expression[] | null => {
    const items: ts.Expression[] = [];
    for (const holder of valuesOf(node, seen) ?? [node]) {
      if (!ts.isArrayLiteralExpression(holder) || holder.elements.some(ts.isSpreadElement)) return null;
      items.push(...holder.elements);
    }
    return items;
  };

  /** A getter's value: the expression of its body's single `return`, or null for any other body. */
  const getterReturn = (getter: ts.GetAccessorDeclaration): ts.Expression | null => {
    const [only, ...rest] = getter.body?.statements ?? [];
    return only && !rest.length && ts.isReturnStatement(only) && only.expression ? only.expression : null;
  };

  /** What `record.key` or `record[key]` can be; a computed key reads every value. */
  const membersOf = (node: ts.Expression, seen: Set<ts.Node>): ts.Expression[] | null => {
    if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) return null;
    const holders = valuesOf(node.expression, seen);
    if (!holders) return null;
    const key = ts.isPropertyAccessExpression(node) ? node.name.text
      : ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : null;
    const found: ts.Expression[] = [];
    for (const holder of holders) {
      if (ts.isArrayLiteralExpression(holder)) {
        if (key !== null || holder.elements.some(ts.isSpreadElement)) return null;
        found.push(...holder.elements);
        continue;
      }
      if (!ts.isObjectLiteralExpression(holder)) return null;
      for (const property of holder.properties) {
        if (!property.name || ts.isComputedPropertyName(property.name)) return null;
        if (key !== null && property.name.text !== key) continue;
        if (ts.isPropertyAssignment(property)) found.push(property.initializer);
        else {
          const value = ts.isGetAccessorDeclaration(property) ? getterReturn(property) : null;
          if (!value) return null;
          found.push(value);
        }
      }
    }
    return found.length ? found : null;
  };

  /** The English arms of a catalog key: its text, or each plural form. Values read as holes, tags as their text. */
  const catalogArms = (selector: ts.Node | undefined): Arms | null => {
    const path = selector && keyPath(selector);
    if (!path || !sources.catalog) return null;
    const texts = [path, [...path.slice(0, -1), `${path.at(-1)}_one`], [...path.slice(0, -1), `${path.at(-1)}_other`]]
      .map((key) => sources.catalog?.(key) ?? null).filter((text): text is string => text !== null);
    return texts.length ? unique(texts.map((text) => text.replace(/\{\{[^}]*\}\}/g, HOLE).replace(/<\/?\w+\s*\/?>/g, ''))) : null;
  };

  /** What a call to a local function can return: every `return` of its own body. */
  const returnsOf = (call: ts.CallExpression): ts.Expression[] | null => {
    const callee = unwrap(call.expression);
    const declaration = ts.isIdentifier(callee) ? lookUp(callee, callee.text) : callee;
    const fn = declaration && ts.isFunctionDeclaration(declaration) ? declaration
      : declaration && (ts.isArrowFunction(declaration) || ts.isFunctionExpression(declaration)) ? declaration
      : constantOf(declaration);
    if (!fn || !(ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || !fn.body) return null;
    if (!ts.isBlock(fn.body)) return [fn.body];
    const found: ts.Expression[] = [];
    const walk = (node: ts.Node): void => {
      if (ts.isFunctionLike(node)) return;
      if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
      ts.forEachChild(node, walk);
    };
    ts.forEachChild(fn.body, walk);
    return found.length ? found : null;
  };

  const read = (node: ts.Node, seen: Set<ts.Node>): Arms => {
    const bare = ts.isExpression(node) ? unwrap(node) : node;
    if (seen.has(bare)) return [HOLE];
    const next = new Set(seen).add(bare);
    const either = (...nodes: ts.Node[]): Arms => unique(nodes.flatMap((arm) => read(arm, next)));
    if (ts.isStringLiteralLike(bare) || ts.isNumericLiteral(bare)) return [bare.text];
    if (ts.isTemplateExpression(bare)) {
      return join([[bare.head.text], ...bare.templateSpans.flatMap((span) => [read(span.expression, next), [span.literal.text]])]);
    }
    if (isEmpty(bare)) return [''];
    if (ts.isConditionalExpression(bare)) return either(bare.whenTrue, bare.whenFalse);
    if (ts.isBinaryExpression(bare)) {
      const op = bare.operatorToken.kind;
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) return unique(['', ...read(bare.right, next)]);
      if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) return either(bare.left, bare.right);
      return op === ts.SyntaxKind.PlusToken ? join([read(bare.left, next), read(bare.right, next)]) : [HOLE];
    }
    // A component's own `hint`: its callers are the slots that hold the text, and its default is its own.
    if (isOwnHint(bare)) {
      const declaration = ts.isIdentifier(bare) ? lookUp(bare, bare.text) : null;
      return declaration && ts.isBindingElement(declaration) && declaration.initializer ? either(declaration.initializer) : [''];
    }
    if (ts.isIdentifier(bare)) {
      const init = constantOf(lookUp(bare, bare.text));
      return init ? read(init, next) : [HOLE];
    }
    if (ts.isPropertyAccessExpression(bare) || ts.isElementAccessExpression(bare)) {
      const members = membersOf(bare, next);
      return members ? either(...members) : [HOLE];
    }
    if (ts.isCallExpression(bare) && /^(?:\w+\.)?t$/.test(bare.expression.getText())) return catalogArms(bare.arguments[0]) ?? [HOLE];
    if (ts.isCallExpression(bare)) {
      const returns = returnsOf(bare);
      if (returns) return either(...returns);
    }
    if (ts.isJsxFragment(bare)) return readChildren(bare.children, next);
    if (ts.isJsxElement(bare)) {
      const inner = readChildren(bare.children, next);
      return BLOCK_TAG.test(bare.openingElement.tagName.getText()) ? join([[' '], inner, [' ']]) : inner;
    }
    if (ts.isJsxSelfClosingElement(bare)) {
      if (bare.tagName.getText() === 'Trans') {
        const key = bare.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === 'i18nKey');
        const value = key && ts.isJsxAttribute(key) && key.initializer && ts.isJsxExpression(key.initializer) ? key.initializer.expression : undefined;
        return catalogArms(value) ?? [HOLE];
      }
      const hidden = bare.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === 'aria-hidden');
      if (hidden || /^[a-z]/.test(bare.tagName.getText())) return [' '];
    }
    return [HOLE];
  };

  const readChildren = (children: readonly ts.Node[], seen: Set<ts.Node>): Arms => join(children.flatMap((child) => {
    // JSX drops whitespace that holds a line break at an edge.
    if (ts.isJsxText(child)) return [[decode(child.text.replace(/^\s*\n\s*/, '').replace(/\s*\n\s*$/, '').replace(/\s+/g, ' '))]];
    const inner = ts.isJsxExpression(child) ? child.expression : child;
    return inner ? [read(inner, seen)] : [];
  }));

  const isOwnHint = (node: ts.Node): boolean => {
    if (ts.isIdentifier(node)) return HELP_PROPS.has(node.text) && isComponentProp(lookUp(node, node.text));
    return ts.isPropertyAccessExpression(node) && HELP_PROPS.has(node.name.text) && ts.isIdentifier(node.expression)
      && node.expression.text === 'props' && isComponentProp(lookUp(node, 'props'));
  };

  return (file) => {
    const text = sources.read(file);
    if (text === null) throw new Error(`No source file at ${file}`);
    const source = /<Hint\b|\b(?:hint|emptyHint)=/.test(text) ? parse(file) : null;
    if (!source) return [];
    const lines: HelpLine[] = [];
    const add = (at: ts.Node, slotSource: string, arms: Arms) => {
      const longest = longestOf(arms);
      lines.push({
        file,
        line: source.getLineAndCharacterOfPosition(at.getStart()).line + 1,
        source: slotSource.replace(/\s+/g, ' ').trim(),
        words: arms.some(isUnreadable) ? null : countWords(longest),
        text: longest.replaceAll(HOLE, '{}').replace(/\s+/g, ' ').trim(),
      });
    };
    const visit = (node: ts.Node): void => {
      if (ts.isJsxAttribute(node) && HELP_PROPS.has(node.name.getText()) && node.initializer) {
        const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
        if (value) add(node, value.getText(), read(value, new Set()));
        // A `Hint` inside the prop is the same slot.
        return;
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'Hint') {
        add(node, node.children.map((child) => child.getText()).join(''), readChildren(node.children, new Set()));
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return lines;
  };
}

/** A slot the cap doesn't judge, named by its exact source. */
export interface HelpExemption {
  file: string;
  source: string;
  reason: string;
}

/** Every line that breaks the cap, and every exemption that no longer excuses anything. */
export function helpCapFailures(
  lines: readonly HelpLine[], exemptions: readonly HelpExemption[], maxWords: number,
): string[] {
  const offending = lines.filter((l) => l.words === null || l.words > maxWords);
  const matched = exemptions.map((exemption) => ({
    exemption, hits: offending.filter((l) => l.file === exemption.file && l.source === exemption.source),
  }));
  const exempt = new Set(matched.flatMap(({ hits }) => hits));
  const open = offending.filter((l) => !exempt.has(l));
  return [
    ...open.filter((l) => l.words === null).map((l) => `${l.file}:${l.line} can't be read: ${l.source}`),
    ...open.filter((l) => l.words !== null).map((l) => `${l.file}:${l.line} has ${l.words} words: ${l.text}`),
    // One exemption per line, so a copy of an exempt slot can't slip in behind it.
    ...matched.filter(({ hits }) => hits.length !== 1)
      .map(({ exemption, hits }) => `${exemption.file} exemption matches ${hits.length} lines: ${exemption.source}`),
  ];
}

/** The key path a selector arrow names, such as `['game', 'a', 'b']`; null for any other shape. */
const keyPath = (node: ts.Node): string[] | null => {
  if (!ts.isArrowFunction(node) || node.parameters.length !== 1 || !ts.isIdentifier(node.parameters[0].name)) return null;
  const root = node.parameters[0].name.text;
  const path: string[] = [];
  let at: ts.Node = node.body;
  while (ts.isPropertyAccessExpression(at)) {
    path.unshift(at.name.text);
    at = at.expression;
  }
  return ts.isIdentifier(at) && at.text === root && path.length ? path : null;
};

const unwrap = (node: ts.Expression): ts.Expression => {
  let bare = node;
  while (ts.isParenthesizedExpression(bare) || ts.isAsExpression(bare) || ts.isSatisfiesExpression(bare) || ts.isNonNullExpression(bare)) {
    bare = bare.expression;
  }
  return bare;
};

const isEmpty = (node: ts.Node): boolean =>
  node.kind === ts.SyntaxKind.NullKeyword || node.kind === ts.SyntaxKind.FalseKeyword || node.kind === ts.SyntaxKind.TrueKeyword
  || (ts.isIdentifier(node) && node.text === 'undefined');

/** A `const`'s value. A parameter, a destructured name and a `let` have none to read. */
const constantOf = (node: ts.Node | null): ts.Expression | null =>
  node && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer
  && (node.parent.flags & ts.NodeFlags.Const) ? node.initializer : null;

/** The list a `.map` callback's first parameter walks. */
const mappedList = (node: ts.Node | null): ts.Expression | null => {
  if (!node || !ts.isParameter(node) || !ts.isArrowFunction(node.parent) || node.parent.parameters[0] !== node) return null;
  const call = node.parent.parent;
  return ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'map'
    ? call.expression.expression : null;
};

/** A function's component wrapper, or null when the function isn't passed to a call. */
const wrapperOf = (node: ts.Node): string | null =>
  ts.isCallExpression(node.parent) ? node.parent.expression.getText().replace(/^.*\./, '') : null;

/** A name a component takes from its props: `props` itself, or a name destructured from its first parameter. */
const isComponentProp = (node: ts.Node | null): boolean => {
  let at = node;
  while (at && (ts.isBindingElement(at) || ts.isObjectBindingPattern(at))) at = at.parent;
  if (!at || !ts.isParameter(at) || at.parent.parameters[0] !== at) return false;
  const wrapper = wrapperOf(at.parent);
  if (wrapper !== null && wrapper !== 'memo' && wrapper !== 'forwardRef') return false;
  return at !== node || (ts.isIdentifier(at.name) && at.name.text === 'props');
};

/** The declaration a binding makes for `name`, inside a destructuring pattern too. */
const bound = (declaration: ts.VariableDeclaration | ts.ParameterDeclaration | ts.BindingElement, name: string): ts.Node | null => {
  if (ts.isIdentifier(declaration.name)) return declaration.name.text === name ? declaration : null;
  for (const element of declaration.name.elements) {
    const found = ts.isOmittedExpression(element) ? null : bound(element, name);
    if (found) return found;
  }
  return null;
};

/** What a scope node itself declares under a name. */
function declaredIn(scope: ts.Node, name: string): ts.Node | null {
  if (ts.isFunctionLike(scope)) {
    for (const parameter of scope.parameters) {
      const found = bound(parameter, name);
      if (found) return found;
    }
  }
  const statements = ts.isBlock(scope) || ts.isSourceFile(scope) ? scope.statements
    : ts.isCaseBlock(scope) ? scope.clauses.flatMap((clause) => [...clause.statements]) : [];
  for (const statement of statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement;
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const found = bound(declaration, name);
      if (found) return found;
    }
  }
  return null;
}
