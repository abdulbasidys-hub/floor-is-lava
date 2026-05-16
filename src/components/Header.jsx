import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isGame = location.pathname === '/game';
  if (isGame) return null; // hide header during game

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="header">
      <Link to="/" className="header-logo">
        🌋 <span>FLOOR IS LAVA</span>
      </Link>

      <nav className="header-nav">
        <Link to="/how-to-play" className="nav-link">HOW TO PLAY</Link>
        <Link to="/leaderboard" className="nav-link">LEADERBOARD</Link>
        {user ? (
          <>
            <Link to="/lobby" className="nav-link">LOBBY</Link>
            <span className="nav-username">👤 {user.username}</span>
            <button onClick={handleLogout} className="btn btn-outline btn-sm">LOGOUT</button>
          </>
        ) : (
          <>
            <Link to="/auth" className="btn btn-lava btn-sm">PLAY NOW</Link>
          </>
        )}
      </nav>

      <button
        className="hamburger"
        onClick={() => document.querySelector('.header-nav').classList.toggle('open')}
        aria-label="Menu"
      >
        ☰
      </button>
    </header>
  );
}
