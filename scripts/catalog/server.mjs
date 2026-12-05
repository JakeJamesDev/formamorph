// The two staff calls of a release: read the accepted corrections, upload the catalog snapshot.
// The address and the staff sign-in come from the environment only; the token is never printed or written.

/** The server address and staff token from the environment; throws naming each missing variable. */
export function serverFrom(env) {
  const missing = ['FORMAMORPH_API_BASE', 'FORMAMORPH_STAFF_TOKEN'].filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`Set ${missing.join(' and ')} in the environment.`);
  return { base: env.FORMAMORPH_API_BASE.trim().replace(/\/+$/, ''), token: env.FORMAMORPH_STAFF_TOKEN.trim() };
}

async function call(server, method, route, body) {
  const response = await fetch(`${server.base}/api/translations${route}`, {
    method,
    headers: { Authorization: `Bearer ${server.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // A refusal from a proxy can be HTML; the status line below is enough.
  }
  if (!response.ok) {
    const detail = json?.code ? ` ${json.code}: ${json.error ?? ''}` : '';
    throw new Error(`${method} ${route} was refused with ${response.status}.${detail}`);
  }
  if (!json) throw new Error(`${method} ${route} answered with no JSON.`);
  return json;
}

/** The accepted corrections that are not shipped yet. */
export async function fetchAccepted(server) {
  const { data } = await call(server, 'GET', '/corrections/accepted');
  if (!Array.isArray(data)) throw new Error('GET /corrections/accepted answered with no list.');
  return data;
}

/** Uploads a snapshot body and gives the server's counts. */
export async function uploadSnapshot(server, body) {
  const { data } = await call(server, 'PUT', '/snapshot', body);
  return data;
}
