import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useSession } from '../../app/providers';

/**
 * Sign-in / registration.
 *
 * Personal use first: the first account created on a deployment becomes the
 * owner. Authentication is session-cookie based, so there is no token to store
 * in the browser.
 */
export function SignInView() {
  const { user, refresh } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Redirect once the session is known — never during render.
  if (user) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') {
        await api.post('/auth/register', { email, password });
      } else {
        await api.post('/auth/login', { email, password });
      }
      await refresh();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'var(--bg0)',
      }}
    >
      <div style={{ width: 'min(400px, 100%)' }}>
        <div className="logo" style={{ marginBottom: 18 }}>
          <div className="dot" aria-hidden="true" />
          WORKBENCH <span>SOLO WEB VULN OS</span>
        </div>

        <div
          style={{
            border: '1px solid var(--line)',
            borderRadius: 6,
            background: 'var(--bg1)',
            padding: 18,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
            {mode === 'login' ? 'Sign in' : 'Create an account'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--tx2)', marginBottom: 14, lineHeight: 1.6 }}>
            {mode === 'login'
              ? 'Your progress, notes and reviews are stored in the database and follow you across devices.'
              : 'Create the first account to claim this deployment.'}
          </div>

          <form onSubmit={submit}>
            <label style={{ display: 'block', marginBottom: 10 }}>
              <span style={{ fontSize: 9.5, letterSpacing: '.14em', color: 'var(--tx2)' }}>EMAIL</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                style={inputStyle}
              />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={{ fontSize: 9.5, letterSpacing: '.14em', color: 'var(--tx2)' }}>PASSWORD</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={10}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                style={inputStyle}
              />
            </label>

            {error ? (
              <div
                role="alert"
                style={{
                  border: '1px solid #6b2c2c',
                  background: 'rgba(224,89,78,.07)',
                  color: 'var(--red)',
                  borderRadius: 4,
                  padding: '8px 10px',
                  fontSize: 11.5,
                  marginBottom: 12,
                }}
              >
                {error}
              </div>
            ) : null}

            <button type="submit" className="btn p" style={{ width: '100%' }} disabled={busy}>
              {busy ? 'WORKING…' : mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
            </button>
          </form>

          <button
            type="button"
            className="act"
            style={{ background: 'none', marginTop: 12, fontSize: 11, color: 'var(--sig)' }}
            onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
          >
            {mode === 'login' ? 'No account yet? Create one →' : 'Already have an account? Sign in →'}
          </button>
        </div>

        <div style={{ marginTop: 14, fontSize: 10.5, color: 'var(--tx2)', lineHeight: 1.7 }}>
          The catalogue, the search index and every practice target are public and readable without an account.
          Only your progress, notes and reviews require one.
        </div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  marginTop: 4,
  background: 'var(--bg2)',
  border: '1px solid var(--line)',
  borderRadius: 3,
  color: 'var(--tx0)',
  fontFamily: 'var(--f)',
  fontSize: 12,
  padding: '8px 9px',
};
