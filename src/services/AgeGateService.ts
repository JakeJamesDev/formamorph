import AuthService from './AuthService';
import { authHeaders } from './authRequest';
import { responseError } from './responseError';
import { i18n } from '@/i18n/instance';

interface AccountAgeGateState {
  accepted: boolean;
  requiredVersion: number;
  acceptedAt: string | null;
}

async function readResponse(response: Response, fallback: string): Promise<AccountAgeGateState> {
  if (!response.ok) throw await responseError(response, fallback);
  return (await response.json().catch(() => ({}))) as AccountAgeGateState;
}

class AgeGateService {
  async read(): Promise<AccountAgeGateState> {
    const response = await fetch(`${AuthService.API_URL}/policies/age-gate`, {
      headers: authHeaders(),
    });
    return readResponse(response, i18n.t(($) => $.shared.services.ageGate.failedCheckYourContentWarningAnswer));
  }

  async accept(acceptanceVersion: number): Promise<AccountAgeGateState> {
    const response = await fetch(`${AuthService.API_URL}/policies/age-gate/accept`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ acceptanceVersion }),
    });
    return readResponse(response, i18n.t(($) => $.shared.services.ageGate.failedRecordYourAnswer));
  }
}

export default new AgeGateService();
