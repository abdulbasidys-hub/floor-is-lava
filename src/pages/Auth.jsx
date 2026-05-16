import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

export default function Auth() {
  const [tab, setTab]           = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  function getFirebaseError(code) {
    switch (code) {
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Wrong username or password.';
      case 'auth/email-already-in-use':
        return 'Username already taken. Try a different one.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Try again in a minute.';
      default:
        return 'Something went wrong. Try again.';
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    // Validation
    if (!username.trim()) return setError('Username is required.');
    if (username.length < 3) return setError('Username must be at least 3 characters.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (tab === 'register' && password !== confirm) return setError('Passwords do not match.');

    setLoading(true);
    try {
      if (tab === 'login') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password);
      }
      navigate('/lobby');
    } catch (err) {
      setError(getFirebaseError(err.code));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-auth">
      <VideoBackground overlayOpacity={0.75} />

      <div className="auth-card">
        <div className="auth-logo">🌋</div>
        <h2 className="auth-title">
          {tab === 'login' ? 'WELCOME BACK' : 'JOIN THE ARENA'}
        </h2>

        {/* Tab switcher */}
        <div className="auth-tabs">
          <button
            className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
            onClick={() => { setTab('login'); setError(''); setConfirm(''); }}
          >
            Login
          </button>
          <button
            className={`auth-tab ${tab === 'register' ? 'active' : ''}`}
            onClick={() => { setTab('register'); setError(''); }}
          >
            Register
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {/* Username — note: no email shown to user */}
          <div className="form-group">
            <label className="form-label">Username</label>
            <input
              type="text"
              className="form-input"
              placeholder="your_username"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              disabled={loading}
            />
            {tab === 'register' && (
              <span className="form-hint">
                Your username is your identity in the arena.
              </span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-input"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              disabled={loading}
            />
          </div>

          {/* Confirm password — only on register */}
          {tab === 'register' && (
            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                autoComplete="new-password"
                disabled={loading}
              />
            </div>
          )}

          {error && (
            <div className="form-error">
              ⚠️ {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-lava btn-full"
            disabled={loading}
          >
            {loading
              ? '...'
              : tab === 'login'
                ? '🔥 LET ME IN'
                : '🌋 CREATE ACCOUNT'
            }
          </button>
        </form>

        <p className="auth-switch">
          {tab === 'login' ? "No account? " : 'Already have one? '}
          <button
            className="link-btn"
            onClick={() => { setTab(tab === 'login' ? 'register' : 'login'); setError(''); setConfirm(''); }}
          >
            {tab === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </div>
    </div>
  );
}
