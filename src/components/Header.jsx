import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const isGame    = location.pathname === '/game';
  const [menuOpen, setMenuOpen] = useState(false);

  // Stats from server — polled every 2 seconds
  const [stats, setStats]       = useState(null);
  // Locally ticking countdown derived from phaseEndsAt
  const [display, setDisplay]   = useState({ text: '🌋 Connecting...', cls: 'timer-waiting' });

  useEffect(() => {
    let phaseEndsAt = 0;
    let phase       = 'waiting';

    function fetchStats() {
      fetch('/api/stats')
        .then(r => r.json())
        .then(d => {
          setStats(d);
          phaseEndsAt = d.phaseEndsAt || 0;
          phase       = d.phase;
        })
        .catch(() => {});
    }

    fetchStats();
    const pollId = setInterval(fetchStats, 3000);

    // Local tick every second for smooth countdown
    const tickId = setInterval(() => {
      const secs = phaseEndsAt
        ? Math.max(0, Math.round((phaseEndsAt - Date.now()) / 1000))
        : 0;

      let text, cls;
      switch (phase) {
        case 'lobby_open':
          text = `🎯 Ready window: ${secs}s`;
          cls  = 'timer-lobby';
          break;
        case 'countdown':
          text = `🚀 Game starts: ${secs}s`;
          cls  = 'timer-countdown';
          break;
        case 'playing':
          text = `🔥 Game live: ${secs}s`;
          cls  = 'timer-playing';
          break;
        case 'post_game':
          text = `⏳ Next game: ${secs}s`;
          cls  = 'timer-post';
          break;
        default:
          text = '⏳ Waiting for players';
          cls  = 'timer-waiting';
      }
      setDisplay({ text, cls });
    }, 1000);

    return () => { clearInterval(pollId); clearInterval(tickId); };
  }, []);

  if (isGame) return null;

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <>
      <header className="header">
        <Link to="/" className="header-logo" onClick={() => setMenuOpen(false)}>
          🌋 <span>FLOOR IS LAVA</span>
        </Link>

        {/* Timer — ALWAYS visible */}
        <div className={`header-timer ${display.cls}`}>
          {display.text}
        </div>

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

        <button className="hamburger" onClick={() => setMenuOpen(o => !o)} aria-label="Menu">
          {menuOpen ? '✕' : '☰'}
        </button>
      </header>

      {/* Floating timer pill — always rendered at bottom-right */}
      <div className={`floating-timer ${display.cls}`}>
        <span className="ft-main">{display.text}</span>
        {stats?.waiting > 0 && (
          <span className="ft-sub">{stats.waiting} in queue</span>
        )}
      </div>
    </>
  );
}
