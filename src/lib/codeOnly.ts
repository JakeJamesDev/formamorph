/** `code` with comments, string text and regular expressions blanked; a template's `${}` stays code. A `/` after a
 *  value divides. */
export function codeOnly(code: string): string {
  let out = '';
  const templates: number[] = [];
  let braces = 0;
  let last = '';
  let at = 0;
  const skipQuoted = (quote: string) => {
    for (at += 1; at < code.length && code[at] !== quote && code[at] !== '\n'; at += 1) if (code[at] === '\\') at += 1;
    at += 1;
  };
  const skipTemplateText = () => {
    for (; at < code.length; at += 1) {
      if (code[at] === '\\') { at += 1; continue; }
      if (code[at] === '`') { at += 1; return; }
      if (code[at] === '$' && code[at + 1] === '{') { at += 2; templates.push(braces); return; }
    }
  };
  while (at < code.length) {
    const char = code[at];
    const next = code[at + 1];
    if (char === '/' && next === '/') {
      while (at < code.length && code[at] !== '\n') at += 1;
    } else if (char === '/' && next === '*') {
      const end = code.indexOf('*/', at + 2);
      at = end < 0 ? code.length : end + 2;
    } else if (char === '"' || char === "'") {
      skipQuoted(char);
      out += ' "" ';
      last = '"';
    } else if (char === '`') {
      at += 1;
      skipTemplateText();
      out += ' "" ';
      last = '"';
    } else if (char === '/' && (/^$|[(,=:[!&|?{};~]/.test(last) || /\b(?:return|typeof|case|in|of|void|delete|new|instanceof|throw|yield|await)\s*$/.test(out.slice(-32)))) {
      // A regular expression: its text is no code.
      let inClass = false;
      for (at += 1; at < code.length && code[at] !== '\n'; at += 1) {
        if (code[at] === '\\') { at += 1; continue; }
        if (code[at] === '[') inClass = true;
        else if (code[at] === ']') inClass = false;
        else if (code[at] === '/' && !inClass) break;
      }
      at += 1;
      out += ' "" ';
      last = '"';
    } else {
      if (char === '{') braces += 1;
      if (char === '}') {
        if (templates.length && templates[templates.length - 1] === braces) {
          templates.pop();
          at += 1;
          skipTemplateText();
          out += ' "" ';
          last = '"';
          continue;
        }
        braces -= 1;
      }
      out += char;
      if (!/\s/.test(char)) last = char;
      at += 1;
    }
  }
  return out;
}
