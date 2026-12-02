import { useEffect, useState } from 'react';
import { clearSession, getSession, logIn, signUp } from '../api/api.js';
import Home from './Home.jsx';
import EventPage from './EventPage.jsx';

function getEventIdFromHash() {
  const match = window.location.hash.match(/^#event\/(.+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default function App() {
  const [session, setSession] = useState(getSession);
  const [eventId, setEventId] = useState(getEventIdFromHash);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    const updateRoute = () => setEventId(getEventIdFromHash());
    window.addEventListener('hashchange', updateRoute);
    return () => window.removeEventListener('hashchange', updateRoute);
  }, []);

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    const form = event.currentTarget;
    const values = new FormData(form);
    const credentials = {
      email: String(values.get('email')).trim(),
      password: String(values.get('password')),
    };
    try {
      const result = authMode === 'signup'
        ? await signUp({
          ...credentials,
          role: String(values.get('role') || 'attendee'),
        })
        : await logIn(credentials);
      setSession(result);
      form.reset();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  function signOut() {
    clearSession();
    setSession(null);
  }

  function showHome() {
    window.location.hash = '';
    setEventId(null);
  }

  return (
    <>
      <header className="site-header">
        <button className="brand" type="button" onClick={showHome}>Gather<span>.</span></button>
        <div className="account-area">
          {session?.user ? (
            <div className="signed-in">
              <span>{session.user.email} · {session.user.role}</span>
              <button className="text-button" type="button" onClick={signOut}>Sign out</button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submitAuth}>
              <input aria-label="Email" name="email" type="email" placeholder="Email" required />
              <input aria-label="Password" name="password" type="password" placeholder="Password" minLength="8" required />
              {authMode === 'signup' && (
                <select aria-label="Account role" name="role" defaultValue="attendee">
                  <option value="attendee">Attendee</option>
                  <option value="organizer">Organizer</option>
                  <option value="staff">Staff</option>
                </select>
              )}
              <button className="button button-primary" type="submit" disabled={authLoading}>
                {authLoading ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
              <button
                className="text-button auth-toggle"
                type="button"
                onClick={() => {
                  setAuthMode((mode) => mode === 'login' ? 'signup' : 'login');
                  setAuthError('');
                }}
              >
                {authMode === 'login' ? 'Create account' : 'I have an account'}
              </button>
              {authError && <span className="auth-error" role="alert">{authError}</span>}
            </form>
          )}
        </div>
      </header>
      {eventId
        ? <EventPage eventId={eventId} user={session?.user} onBack={showHome} />
        : <Home onSelectEvent={(id) => { window.location.hash = `event/${encodeURIComponent(id)}`; }} />}
      <footer className="site-footer">
        <p>Gather · Find your people, find your event.</p>
      </footer>
    </>
  );
}
