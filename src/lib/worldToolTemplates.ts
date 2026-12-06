/**
 * The bundled World Tool templates, written around `args`. A `param` slot names the Parameter each one reads, so
 * the author picks it from their own Tool. On Call templates return a short reply; the others leave the Reply to
 * the Tool. Each reads its bounds from the stat it writes.
 */
import { i18n } from '@/i18n/instance';
import type { CodeTemplate } from './statCodeTemplates';

/* eslint-disable no-restricted-syntax -- template ids and timing ids; names and descriptions are in the catalog */
export const WORLD_TOOL_TEMPLATES: readonly CodeTemplate[] = [
  {
    id: 'builtin-tool-report-stat',
    kind: 'worldTool',
    timings: ['call'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.reportStat.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.reportStat.description); },
    code: `const name = {{stat:stat}};
const stat = stats[name];
return name + " is " + stat.value + ", from " + stat.min + " to " + stat.max + ".";`,
  },
  {
    id: 'builtin-tool-roll-dice',
    kind: 'worldTool',
    timings: ['call'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.rollDice.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.rollDice.description); },
    code: `const sent = Math.floor(Number(args[{{sides:param(number)=sides}}]));
const sides = sent >= 2 ? sent : {{defaultSides:number=20}};
const roll = Math.floor(Math.random() * sides) + 1;
return "Rolled " + roll + " on a d" + sides + ".";`,
  },
  {
    id: 'builtin-tool-change-stat',
    kind: 'worldTool',
    timings: ['call', 'after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.changeStat.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.changeStat.description); },
    code: `const name = {{stat:stat}};
const stat = stats[name];
const amount = Number(args[{{amount:param(number)=amount}}]) || 0;
stat.value = Math.min(stat.max, Math.max(stat.min, stat.value + amount));
return name + " is now " + stat.value + ".";`,
  },
  {
    id: 'builtin-tool-move-location',
    kind: 'worldTool',
    timings: ['call', 'after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.moveLocation.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.moveLocation.description); },
    code: `const place = String(args[{{place:param(string)=place}}] ?? "").trim();
if (place) location.move(place);
return place ? "Moved to " + place + "." : "No place to move to.";`,
  },
  {
    id: 'builtin-tool-pass-time',
    kind: 'worldTool',
    timings: ['call', 'after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.passTime.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.passTime.description); },
    code: `const minutes = Math.max(0, Math.round(Number(args[{{minutes:param(number)=minutes}}]) || 0));
if (minutes > 0) clock.advance(minutes);
return minutes + " minutes pass.";`,
  },
  {
    id: 'builtin-tool-discover-entity',
    kind: 'worldTool',
    timings: ['call', 'after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.discoverEntity.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.discoverEntity.description); },
    code: `const name = String(args[{{name:param(string)=name}}] ?? "").trim();
if (name) discover(name);
return name ? name + " joins the scene." : "No one to add.";`,
  },
  {
    id: 'builtin-tool-pin-memory',
    kind: 'worldTool',
    timings: ['call', 'after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.pinMemory.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.pinMemory.description); },
    code: `const line = String(args[{{line:param(string)=line}}] ?? "").trim();
if (line) memories.pin(line);
return line ? "Pinned." : "Nothing to pin.";`,
  },
  {
    id: 'builtin-tool-diary-line',
    kind: 'worldTool',
    timings: ['after'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.diaryLine.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.diaryLine.description); },
    code: `const line = String(args[{{line:param(string)=line}}] ?? "").trim();
if (line) entities[{{entity:entity}}].diary(line);`,
  },
  {
    id: 'builtin-tool-highlight-name',
    kind: 'worldTool',
    timings: ['output'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.highlightName.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.highlightName.description); },
    code: `const name = String(args[{{name:param(string)=name}}] ?? "").trim();
// A name the AI already bolded stays as it is.
if (name && !narration.sentence.includes("**" + name + "**")) {
  narration.sentence = narration.sentence.split(name).join("**" + name + "**");
}`,
  },
  {
    id: 'builtin-tool-replace-word',
    kind: 'worldTool',
    timings: ['output'],
    get name() { return i18n.t(($) => $.game.worldToolTemplates.replaceWord.name); },
    get description() { return i18n.t(($) => $.game.worldToolTemplates.replaceWord.description); },
    code: `const word = String(args[{{word:param(string)=word}}] ?? "").trim();
if (word) narration.sentence = narration.sentence.split(word).join("{{replacement:text=[redacted]}}");`,
  },
];
/* eslint-enable no-restricted-syntax */
