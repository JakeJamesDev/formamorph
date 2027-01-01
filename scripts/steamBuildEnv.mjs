/** The environment of a Steam build. `VITE_STEAM_BUILD=true` is the one switch; it sets the rest. */
export function applySteamBuildEnv(env, fileKeys = []) {
  if (env.VITE_STEAM_BUILD !== 'true') return env;
  // An .env file on the build machine must not put an endpoint or a token into the package. A set value, even
  // an empty one, wins over the file.
  for (const key of [...fileKeys, ...Object.keys(env)]) if (key.startsWith('VITE_DEFAULT_')) env[key] = '';
  return Object.assign(env, {
    FORMAMORPH_AVATARS: 'none',
    FORMAMORPH_LOSSLESS_WORLDS: '1',
    VITE_SFW_TAGS: 'true',
  });
}
