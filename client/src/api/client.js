const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

class ApiError extends Error {
  constructor(message, status, code, errors, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.details = details;
  }
}

// One refresh at a time. A dashboard that fires five requests at once would
// otherwise rotate the refresh token five times and revoke its own session.
let refreshPromise = null;

/**
 * Exchanges the httpOnly refresh cookie for a fresh access cookie.
 * Resolves with the user, or `null` when the session is gone.
 */
function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) return null;
        const payload = await response.json().catch(() => null);
        return payload?.data?.user || null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function perform(path, { method = 'GET', body, headers = {}, isForm = false, signal } = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      signal,
      headers: isForm
        ? headers
        : {
            'Content-Type': 'application/json',
            ...headers,
          },
      body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    // An aborted request is not a failure: the caller replaced it with a newer
    // one, so its AbortError must survive instead of reading as a network error.
    if (error?.name === 'AbortError') throw error;

    throw new ApiError(
      'Cannot reach the Book Arena API. Make sure the server is running, then retry.',
      0,
      'NETWORK_ERROR'
    );
  }

  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  return { response, payload };
}

export async function api(path, options = {}) {
  const { skipAuthRefresh = false, ...requestOptions } = options;
  let result = await perform(path, requestOptions);

  // A 401 from a normal endpoint usually means the short access token expired
  // while the refresh session is still valid, so it is refreshed and the call is
  // replayed once. Auth endpoints are excluded to avoid recursion.
  if (result.response.status === 401 && !skipAuthRefresh) {
    const refreshedUser = await refreshSession();
    if (refreshedUser) {
      result = await perform(path, requestOptions);
    }
  }

  const { response, payload } = result;

  if (!response.ok) {
    const message = payload?.message
      ? payload.message
      : response.status >= 500
        ? 'The Book Arena API is not responding. Make sure the server is running, then retry.'
        : 'Request failed. Please try again.';

    throw new ApiError(
      message,
      response.status,
      payload?.code,
      payload?.errors,
      payload?.details
    );
  }

  return payload;
}

export function toQuery(params = {}) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    query.set(key, String(value));
  });

  const string = query.toString();
  return string ? `?${string}` : '';
}
