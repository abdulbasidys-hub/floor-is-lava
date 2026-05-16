import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const isGame    = location.pathname === '/game';
  const [menuOpen, setMenuOpen] = useState(false);

  // Floating timer state — polls /api/stats
  const [timerInfo, setTimerInfo] = useState(null);

  useEffect(() => {
    function fetchStats() {
      fetch('/api/stats')
        .then(r => r.json())
        .then(d => setTimerInfo(d))
        .catch(() => {});
    }
    fetchStats();
    const id = setInterval(fetchStats, 2000);
    return () => clearInterval(id);
  }, []);

  if (isGame) return null; // no header during game

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  function timerLabel() {
    if (!timerInfo) return null;
    const { phase, timeLeft, phaseEndsAt } = timerInfo;
    // Calculate accurate time from server's phaseEndsAt
    const remaining = phaseEndsAt
      ? Math.max(0, Math.round((phaseEndsAt - Date.now()) / 1000))
      : timeLeft;

    if (phase === 'playing')   return { label: `🔥 ${remaining}s`, cls: 'timer-playing' };
    if (phase === 'countdown') return { label: `🚀 ${remaining}s`, cls: 'timer-countdown' };
    if (phase === 'post_game') return { label: `⏳ ${remaining}s`, cls: 'timer-post' };
    return null;
  }

  const timer = timerLabel();

  return (
    <>
      <header className="header">
        <Link to="/" className="header-logo" onClick={() => setMenuOpen(false)}>
          🌋 <span>FLOOR IS LAVA</span>
        </Link>

        {/* Floating timer — visible in header on all pages */}
        {timer && (
          <div className={`header-timer ${timer.cls}`}>
            {timer.label}
          </div>
        )}

        <nav className={`header-nav ${menuOpen ? 'open' : ''}`}>
          <Link to="/how-to-play" className="nav-link" onClick={() => setMenuOpen(false)}>HOW TO PLAY</Link>
          <Link to="/leaderboard" className="nav-link" onClick={() => setMenuOpen(false)}>LEADERBOARD</Link>
          {user ? (
            <>
              <Link to="/lobby" className="nav-link" onClick={() => setMenuOpen(false)}>LOBBY</Link>
              <span className="nav-username">👤 {user.username}</span>
              <button onClick={handleLogout} className="btn btn-outline btn-sm">LOGOUT</button>
            </>
          ) : (
            <Link to="/auth" className="btn btn-lava btn-sm" onClick={() => setMenuOpen(false)}>PLAY NOW</Link>
          )}
        </nav>

        <button
          className="hamburger"
          onClick={() => setMenuOpen(o => !o)}
          aria-label="Menu"
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </header>

      {/* Floating pill timer — bottom of every non-game page */}
      {timer && (
        <div className={`floating-timer ${timer.cls}`}>
          {timer.label}
          {timerInfo?.phase === 'playing' && <span className="ft-sub">game live</span>}
          {timerInfo?.phase === 'countdown' && <span className="ft-sub">starting</span>}
          {timerInfo?.phase === 'post_game' && <span className="ft-sub">next game</span>}
        </div>
      )}
    </>
  );
}
