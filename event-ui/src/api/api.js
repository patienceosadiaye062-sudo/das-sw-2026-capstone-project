const SESSION_KEY = 'gather-event-ui-session';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export function getSession() {
  const saved = localStorage.getItem(SESSION_KEY);
  if (!saved) return null;
  try {
    const session = JSON.parse(saved);
    return typeof session?.token === 'string' && session.user
      ? session
      : null;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function request(path, { method = 'GET', body, authenticated = true, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const session = authenticated ? getSession() : null;
  if (session?.token) headers.authorization = `Bearer ${session.token}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error(`Could not reach the ticketing API: ${error.message}`);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The ticketing API returned an invalid response.');
  }
  if (!response.ok) {
    const error = new Error(result.error?.message || 'The request failed.');
    error.status = response.status;
    error.code = result.error?.code || 'REQUEST_FAILED';
    throw error;
  }
  return result;
}

export async function signUp(credentials) {
  const session = await request('/auth/signup', {
    method: 'POST',
    body: credentials,
    authenticated: false,
  });
  return saveSession(session);
}

export async function logIn(credentials) {
  const session = await request('/auth/login', {
    method: 'POST',
    body: credentials,
    authenticated: false,
  });
  return saveSession(session);
}

export async function listEvents(criteria = {}, { signal } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(criteria)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const suffix = query.size ? `?${query.toString()}` : '';
  return request(`/events${suffix}`, { authenticated: false, signal });
}

export function getEvent(eventId, { signal } = {}) {
  return request(`/events/${encodeURIComponent(eventId)}`, {
    authenticated: false,
    signal,
  });
}

export function createBooking(input) {
  return request('/bookings', { method: 'POST', body: input });
}

export function pay(reference) {
  return request(`/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: { decline: false },
  });
}

export function joinWaitlist(input) {
  return request('/waitlist', { method: 'POST', body: input });
}
