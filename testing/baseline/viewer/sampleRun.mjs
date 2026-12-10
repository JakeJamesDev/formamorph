// Sample run written through the shared writer, so the viewer has something to show before a real probe writes one.
import { openRun } from '../harness/runRecord.mjs';
import { TOKEN_ENDPOINT } from './runStore.mjs';

const SYSTEM_A = [
  'You narrate a text adventure in second person.',
  '',
  '## World',
  'A river town on stilts. The ferry runs at dawn and dusk.',
  '',
  '## Characters',
  'Mira keeps the ferry. Old Tam sells lamp oil.',
  '',
  '## Rules',
  'Write two short paragraphs. Never act for the player.',
  '',
].join('\n');
const SYSTEM_B = SYSTEM_A.replace('Write two short paragraphs.', 'Write one short paragraph.');

export const SAMPLE_HEADER = {
  probe: 'sample',
  model: 'default',
  endpoint: TOKEN_ENDPOINT,
  samplers: { temperature: 0.8, presence_penalty: 0 },
  labels: 'testing/baseline/viewer/sampleRun.mjs',
  arms: [
    { id: 'A', description: 'Two-paragraph narration rule (control)' },
    { id: 'B', description: 'One-paragraph narration rule' },
  ],
  metrics: [
    { id: 'covered', label: 'Covered', explain: 'Share of the needed characters that the reply names.', better: 'higher', primary: true },
    { id: 'missing', label: 'Missing', explain: 'Needed characters that the reply never names.', better: 'lower' },
    { id: 'words', label: 'Words', explain: 'Word count of the reply.', better: 'none' },
  ],
  legend: [
    { label: 'named', explain: 'The reply names a needed character.', tone: 'good' },
    { label: 'role', explain: 'The reply refers to a needed character by role, not name.', tone: 'good' },
    { label: 'absent', explain: 'A needed character the reply leaves out; marked where the prompt names them.', tone: 'bad' },
  ],
};

// Evidence by the first match of a phrase, in the output or in the system prompt.
const out = (phrase, label, note) => ({ target: 'output', phrase, label, note });
const sys = (phrase, label, note) => ({ target: 'request', message: 0, phrase, label, note });
const place = ({ phrase, ...e }, output, system) => {
  const start = (e.target === 'output' ? output : system).indexOf(phrase);
  if (start < 0) throw new Error(`sampleRun: no "${phrase}" in the ${e.target}`);
  return { ...e, start, end: start + phrase.length };
};

const CASES = [
  {
    id: 'ferry#1',
    input: { action: 'I ask Mira when the ferry leaves.' },
    outputs: {
      A: 'Mira squints at the low sun. "Dusk," she says, coiling a rope.\n\nBehind her, Old Tam lights the first lamp of the evening.',
      B: 'Mira squints at the sun and says the ferry leaves at dusk.',
    },
    metrics: { A: { covered: 1, missing: 0 }, B: { covered: 0.5, missing: 1 } },
    evidence: {
      A: [out('Mira', 'named'), out('Old Tam', 'named')],
      B: [out('Mira', 'named'), sys('Old Tam', 'absent', 'Old Tam is in the scene but the reply never mentions him.')],
    },
  },
  {
    id: 'ferry#2',
    input: { action: 'I buy lamp oil from Tam.' },
    outputs: {
      A: 'Old Tam weighs the coins twice before he hands over the flask.\n\nThe oil smells of smoke and pine.',
      B: 'The old lamp seller hands over a flask of oil that smells of pine.',
    },
    metrics: { A: { covered: 1, missing: 0 }, B: { covered: 1, missing: 0 } },
    evidence: { A: [out('Old Tam', 'named')], B: [out('old lamp seller', 'role', 'Role words for Old Tam.')] },
  },
  {
    id: 'ferry#3',
    input: { action: 'I wait on the dock until dawn.' },
    outputs: { A: 'The night passes slowly. At dawn, Mira unties the ferry and waves you aboard.' },
    metrics: { A: { covered: 1, missing: 0 } },
    evidence: { A: [out('Mira', 'named')] },
  },
];

/** Writes the sample run under `root` and returns the writer's handle. `git` replaces the real git state in tests. */
export function writeSampleRun(options = {}) {
  const run = openRun(SAMPLE_HEADER, { prompts: { 'narration A': SYSTEM_A, 'narration B': SYSTEM_B }, ...options });
  for (const sample of CASES) {
    for (const [arm, output] of Object.entries(sample.outputs)) {
      run.write({
        case: sample.id,
        arm,
        input: sample.input,
        request: { messages: [{ role: 'system', content: arm === 'A' ? SYSTEM_A : SYSTEM_B }, { role: 'user', content: sample.input.action }] },
        output,
        metrics: { ...sample.metrics[arm], words: output.split(/\s+/).filter(Boolean).length },
        evidence: (sample.evidence[arm] ?? []).map((e) => place(e, output, arm === 'A' ? SYSTEM_A : SYSTEM_B)),
      });
    }
  }
  return run;
}
