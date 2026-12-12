import { parseJsonReply } from '@/lib/aiRequest/jsonReply';

/** Whether a schema reply is no JSON. The game reads no operation from it, so a probe scores it as a miss. */
export const brokenReply = (raw: string): boolean => parseJsonReply(raw) === undefined;
