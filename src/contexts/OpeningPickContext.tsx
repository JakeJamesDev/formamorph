import { createContext, useContext } from 'react';
import type { OpeningPickHandle } from '@/lib/testBench/useOpeningPick';

const OpeningPickContext = createContext<OpeningPickHandle | null>(null);

/** The World Editor's Opening pick: the Test Bench's pick, and the Openings each Test Code box picks from. */
export const OpeningPickProvider = OpeningPickContext.Provider;

/** The editor's Opening pick, or null outside the World Editor, where Test Code shows no picker and reads None. */
export const useOpeningPickContext = (): OpeningPickHandle | null => useContext(OpeningPickContext);
