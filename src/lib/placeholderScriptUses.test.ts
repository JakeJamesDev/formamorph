import { describe, expect, it } from 'vitest';
import { scriptPlaceholderUses } from './placeholderScriptUses';

describe('the placeholder names a script reads', () => {
  it.each([
    ['the world map', 'return placeholders.Hue.value;'],
    ['a bracket key', 'return placeholders["Hue"].value;'],
    ['a template literal with no substitution', 'return placeholders[`Hue`].value;'],
    ['an optional chain', 'return placeholders?.Hue?.value;'],
    ['an entity', 'return entities.Molly.placeholders.Hue.value;'],
    ['the owner', 'return owner.placeholders.Hue.value;'],
    ['the persona', 'return persona.placeholders.Hue.value;'],
    ['an item', 'return items.Lamp.placeholders.Hue.value;'],
    ['a dictionary', 'return dictionaries.Lore.placeholders.Hue.value;'],
    ['an entity in a variable', 'const molly = entities.Molly; return molly.placeholders.Hue.value;'],
    ['a loop element', 'for (const who of present) who.placeholders.Hue.pin("red"); return 0;'],
    ['a computed entity', 'return entities[self.name].placeholders.Hue.value;'],
    ['a member spelled as a string', 'return owner["placeholders"].Hue.value;'],
    ['a member spelled in parentheses', 'return owner[("placeholders")].Hue.value;'],
    ['a key after a comment', 'return placeholders[/* c */ "Hue"].value;'],
  ])('takes a literal name through %s', (_way, code) => {
    expect(scriptPlaceholderUses(code)).toEqual({ names: ['Hue'], open: false });
  });

  it.each([
    ['a computed key', 'return placeholders[self.name].value;'],
    ['a template literal with a substitution', 'return placeholders[`H${1}`].value;'],
    ['a loop over the map', 'for (const key in placeholders) console.log(key); return 0;'],
    ['a stored map', 'const all = owner.placeholders; return all.Hue.value;'],
    ['an unpacked map', 'const { Hue } = placeholders; return Hue.value;'],
    ['a map unpacked from its owner', 'const { placeholders: mine } = owner; return mine.Hue.value;'],
    ['a map unpacked by a bracket key', 'const { ["placeholders"]: m } = owner; return m.Hue.value;'],
    ['a map unpacked by a template key', 'const { [`placeholders`]: m } = owner; return m.Hue.value;'],
    ['a map passed to a function', 'return Object.keys(entities.Molly.placeholders).length;'],
    ['a map passed by shorthand', 'return count({ placeholders });'],
    ['a method called on the map', 'return placeholders.hasOwnProperty("Hue") ? 1 : 0;'],
    ['a membership test', 'return "Hue" in placeholders ? 1 : 0;'],
    ['a test of the map itself', 'if (owner.placeholders) return 1; return 0;'],
    ['its own variable with the map’s name', 'const placeholders = { Hue: 1 }; return 0;'],
    ['its own parameter with the map’s name', 'const f = (placeholders) => 0; return f(1);'],
    ['code that does not parse', 'return (1 +;'],
  ])('can read any placeholder through %s', (_way, code) => {
    expect(scriptPlaceholderUses(code).open).toBe(true);
  });

  it('takes the name written after a computed key', () => {
    expect(scriptPlaceholderUses('return placeholders[self.name].Hue.value;')).toEqual({ names: ['Hue'], open: true });
  });

  it.each([
    ['a computed key on stats', 'return stats[self.name].value;'],
    ['a comment', '// placeholders[x] and placeholders.Hue\nreturn 0;'],
    ['plain text', 'return "placeholders.Hue";'],
    ['an object’s own key', 'const o = { placeholders: 1 }; return 0;'],
  ])('reads no placeholder through %s', (_way, code) => {
    expect(scriptPlaceholderUses(code)).toEqual({ names: [], open: false });
  });
});
