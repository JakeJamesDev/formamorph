/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engines loading through their filesystem paths.)
 */
// What a run hands the sandbox must cross a Worker's structured clone whole (Q-A).
import { expect, it, vi } from 'vitest';
import { executeStatCode } from './statCodeExecutor';
import { runInSandbox } from './scriptSandbox';
import { BASE, gold, health, money } from '@/test/parityWorld';

vi.mock(import('./scriptSandbox'), { spy: true });

it('ships state and data that a structured clone carries whole', async () => {
  const code = "if (typeof placeholders.Mood.roll() === 'string') currencies.Credits.pay('Mira', 'Rook', 5);";
  const result = await executeStatCode(code, [health, gold], null, { ...BASE, money: money() });
  expect(result.error).toBeNull();
  expect(result.payments).toEqual([expect.objectContaining({ amount: 5, paid: true })]);
  const { program, engine, hooks } = vi.mocked(runInSandbox).mock.lastCall![0];
  expect(Object.keys(hooks?.state ?? {})).toHaveLength(2);
  const shipped = { program, engine, state: hooks?.state, data: hooks?.data };
  expect(structuredClone(shipped)).toEqual(shipped);
});
