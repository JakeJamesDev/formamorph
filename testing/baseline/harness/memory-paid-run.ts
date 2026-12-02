// Request bodies as the app sends them to Formamorph AI, and FormamorphServer's capped paid run over a list of them.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_GEN_MIN_P, DEFAULT_GEN_REPETITION_PENALTY, DEFAULT_GEN_TEMPERATURE, DEFAULT_GEN_TOP_K, DEFAULT_GEN_TOP_P, DEFAULT_MAX_TOKENS,
} from '@/contexts/settingsDefaults';
import { buildRequestBody, type AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { hostedEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { TurnPassRequest } from '@/lib/turnPipeline/turnPlan';
import { arg } from './memory-turn-model';

const settings: AiSettingsSnapshot = {
  resolveTarget: () => ({
    endpointId: 'smoke', url: '', apiToken: '', model: 'hosted', maxTokens: DEFAULT_MAX_TOKENS, localEngine: false, hosted: true,
    samplerOverrides: hostedEndpointSamplerOverrides(), reasoning: UNKNOWN_REASONING_CAPABILITY,
  }),
  thinkingMode: 'off', reasoningEffort: 'none', reasoningEngaged: false, promptReasoning: {}, promptReasoningBudget: {}, promptSamplers: {},
  promptMaxOutput: {}, genTemperature: DEFAULT_GEN_TEMPERATURE, genRepetitionPenalty: DEFAULT_GEN_REPETITION_PENALTY,
  genTopP: DEFAULT_GEN_TOP_P, genTopK: DEFAULT_GEN_TOP_K, genMinP: DEFAULT_GEN_MIN_P, paragraphLimit: 'auto', disableThinking: false,
};

/** One pass's body. `temperature` replaces the one its type sends. */
export const passBody = (request: TurnPassRequest, temperature?: number) => buildRequestBody(settings, {
  systemPrompt: request.systemPrompt, messages: request.messages, requestType: request.type, maxTokensOverride: request.maxTokens,
  ...(request.responseSchema && { responseSchema: request.responseSchema }),
  ...(temperature !== undefined && { samplerOverride: { temperature } }),
});

export interface Listed { id: string; arm: string; promptType: string; waitMs: number; body: object }

export interface Row {
  id: string; hash?: string; retry?: boolean; status: string; httpStatus?: number; code?: string | null; costClass: string | null; billedMicros: number | null; countedMicros: number;
  promptTokens: number; cachedTokens: number | null; outputTokens: number; reply?: string; thinkingChars?: number;
}

export const readRows = (dir: string) =>
  readFileSync(path.join(dir, 'rows.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Row);

/** Sends a list in order, and SPENDS MONEY. Rows go to `<dir>/rows.jsonl`; false when the run stopped. */
export function sendPaid(requests: Listed[], dir: string, cap: string): boolean {
  const server = path.resolve(arg('--server', '../FormamorphServer'), 'src/utils/runHostedLive.js');
  if (!existsSync(server)) throw new Error(`no paid run at ${server}`);
  mkdirSync(dir, { recursive: true });
  const list = path.join(dir, 'requests.json');
  writeFileSync(list, JSON.stringify(requests));
  return spawnSync(process.execPath, [server, '--requests', list, '--out', path.join(dir, 'rows.jsonl'), '--cap', cap], { stdio: 'inherit' }).status === 0;
}
