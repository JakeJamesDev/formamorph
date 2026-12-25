import type { SemanticSearch } from '@/components/formaquestion/useSemanticSearch';

/** A Semantic Search switch that is off and idle. */
export const IDLE_SEMANTIC_SEARCH: SemanticSearch = {
  on: false, downloading: false, progress: null, error: null,
  setOn: () => {},
};
