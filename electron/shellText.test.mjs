// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import shellLanguage from './shellLanguage.cjs';
import { GENERATED_LANGUAGE, accentText } from './generatedLanguage.cjs';

const { CATALOG_DIR, createShellText, createPinnedShellText, shellT, useShellText } = shellLanguage;

const MUST_KEEP = 'The messages this request must keep need more than {{budget}} tokens. Raise “Context Size”.';
const mustKeep = (budget) => MUST_KEEP.replace('{{budget}}', budget);
const mustKeepText = (text, budget) => text.t(($) => $.shell.contextOverflow.mustKeep, { budget });

let profileDir;
beforeEach(() => {
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-shell-text-'));
});
afterEach(() => {
  fs.rmSync(profileDir, { recursive: true, force: true });
  useShellText(null);
});

describe('numbers in shell sentences', () => {
  it('take the format of the operating system region with the picked language', () => {
    const text = (region) => createShellText({ profileDir, device: ['en-US'], region });
    expect(mustKeepText(text('en-US'), 1234)).toBe(mustKeep('1,234'));
    expect(mustKeepText(text('de_DE'), 1234)).toBe(mustKeep('1.234'));
    expect(mustKeepText(text(''), 1234)).toBe(mustKeep('1,234'));
  });

  it('take the first preferred language region when the regional-format locale names none', () => {
    const text = createShellText({ profileDir, device: ['en-DE'], region: '' });
    expect(mustKeepText(text, 1234)).toBe(mustKeep('1.234'));
  });

  it('show every decimal of the value', () => {
    expect(mustKeepText(createShellText({ profileDir, region: 'en-US' }), 1234.5678)).toBe(mustKeep('1,234.5678'));
  });

  it('give the format locale with the language to a process that follows the pick', () => {
    expect(createShellText({ profileDir, device: ['en-US'], region: 'de-DE' }).pick()).toEqual({ language: 'en', formatLocale: 'en-DE' });
  });
});

describe('a process that follows the main process pick', () => {
  it('writes English in the fixed format before a language arrives, and the sent language after', () => {
    const text = createPinnedShellText();
    expect(mustKeepText(text, 1234)).toBe(mustKeep('1,234'));
    expect(text.setLanguage({ language: GENERATED_LANGUAGE, formatLocale: 'de-DE' })).toBe(true);
    expect(mustKeepText(text, 1234)).toBe(accentText(MUST_KEEP).replace('{{budget}}', '1.234'));
  });

  it('ignores a value that is not a language tag', () => {
    const text = createPinnedShellText();
    expect(text.setLanguage({ language: 'x;rm -rf', formatLocale: 'en-US' })).toBe(false);
    expect(text.setLanguage({ language: GENERATED_LANGUAGE })).toBe(false);
    expect(text.language()).toBe('en');
  });
});

describe('the process shell text', () => {
  it('reads English from the catalog until a start sets one', () => {
    expect(shellT(($) => $.shell.contextMenu.addToDictionary)).toBe('Add To Dictionary');
    const text = createPinnedShellText();
    text.setLanguage({ language: GENERATED_LANGUAGE, formatLocale: 'en-US' });
    useShellText(text);
    expect(shellT(($) => $.shell.contextMenu.addToDictionary)).toBe(accentText('Add To Dictionary'));
  });

  it('tells its listeners after each language switch', () => {
    const text = createShellText({ profileDir, catalogDirs: [CATALOG_DIR], generated: true });
    const picks = [];
    text.onChange(() => picks.push(text.pick().language));
    text.setSaved(GENERATED_LANGUAGE);
    text.setSaved(null);
    expect(picks).toEqual([GENERATED_LANGUAGE, 'en']);
  });
});
