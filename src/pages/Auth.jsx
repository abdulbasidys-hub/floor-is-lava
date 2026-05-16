import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

export default function Auth() {
  const [tab, setTab]         = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [wallet, setWallet]     = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  function switchTab(t) { setTab(t); setError(''); setConfirm(''); setWallet(''); }

  function getFirebaseError(code) {
    const map = {
      'auth/user-not-found':     'Wrong username or password.',
      'auth/wrong-password':     'Wrong username or password.',
      'auth/invalid-credential': 'Wrong username or password.',
      'auth/email-already-in-use': 'Username already taken.',
      'auth/weak-password':      'Password must be at least 6 characters.',
      'auth/too-many-requests':  'Too many attempts. Try again in a minute.',
    };
    return map[code] || 'Something went wrong. Try again.';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!username.trim())           return setError('Username is required.');
    if (username.length < 3)        return setError('Username must be at least 3 characters.');
    if (password.length < 6)        return setError('Password must be at least 6 characters.');
    if (tab === 'register') {
      if (password !== confirm)     return setError('Passwords do not match.');
      if (!wallet.trim())           return setError('Wallet address is required to receive rewards.');
    }

    setLoading(true);
    try {
      if (tab === 'login') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password, wallet.trim());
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

        <div className="auth-tabs">
          <button className={`auth-tab ${tab==='login' ? 'active' : ''}`} onClick={() => switchTab('login')}>Login</button>
          <button className={`auth-tab ${tab==='register' ? 'active' : ''}`} onClick={() => switchTab('register')}>Register</button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input type="text" className="form-input" placeholder="your_username"
              value={username} onChange={e => setUsername(e.target.value)}
              autoComplete="username" autoFocus disabled={loading} />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input type="password" className="form-input" placeholder="••••••••"
              value={password} onChange={e => setPassword(e.target.value)}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              disabled={loading} />
          </div>

          {tab === 'register' && (
            <>
              <div className="form-group">
                <label className="form-label">Confirm Password</label>
                <input type="password" className="form-input" placeholder="••••••••"
                  value={confirm} onChange={e => setConfirm(e.target.value)}
                  autoComplete="new-password" disabled={loading} />
              </div>

              <div className="form-group">
                <label className="form-label">Solana Wallet Address</label>
                <input type="text" className="form-input"
                  placeholder="Your Solana wallet (e.g. 7xKX...)"
                  value={wallet} onChange={e => setWallet(e.target.value)}
                  autoComplete="off" disabled={loading} />
                <span className="form-hint">
                  Winners receive SOL rewards directly to this wallet. Must be a valid Solana address.
                </span>
              </div>
            </>
          )}

          {error && <div className="form-error">⚠️ {error}</div>}

          <button type="submit" className="btn btn-lava btn-full" disabled={loading}>
            {loading ? '...' : tab === 'login' ? '🔥 LET ME IN' : '🌋 CREATE ACCOUNT'}
          </button>
        </form>

        <p className="auth-switch">
          {tab === 'login' ? "No account? " : 'Already have one? '}
          <button className="link-btn" onClick={() => switchTab(tab === 'login' ? 'register' : 'login')}>
            {tab === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </div>
    </div>
  );
}
