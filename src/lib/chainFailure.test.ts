import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { landsNothing } from './chainFailure';
import { SandboxFailed } from './scriptSandbox';
import { ScriptChainStopped } from './scriptChainPace';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

describe('landsNothing', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('lands nothing and shows the toast when the sandbox failed', () => {
    expect(landsNothing('label')(new SandboxFailed('crashed'))).toBeNull();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('lands nothing quietly when the chain stopped', () => {
    expect(landsNothing('label')(new ScriptChainStopped())).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('passes any other error to its caller', () => {
    const error = new Error('a Script bug');
    expect(() => landsNothing('label')(error)).toThrow(error);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
