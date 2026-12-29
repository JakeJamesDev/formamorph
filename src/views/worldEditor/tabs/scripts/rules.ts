import { holdsScript } from '@/managers/useWorldScriptsAdapter';
import { worldRules } from '../rules';

export const scriptsRules = worldRules((id, world) => holdsScript(id, world));
