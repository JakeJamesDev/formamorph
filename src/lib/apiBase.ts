/**
 * Where the community server lives for this build.
 *
 * A leaf module, so a component that builds an avatar or thumbnail URL does not pull a service into
 * its bundle.
 */
export const API_BASE_URL: string = import.meta.env.MODE === 'production'
  ? import.meta.env.VITE_API_URL_PROD
  : import.meta.env.VITE_API_URL_DEV;
