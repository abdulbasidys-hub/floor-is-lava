import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

const RULES_PREVIEW = [
  { icon: '2️⃣', label: 'Even Numbers' },
  { icon: '🔢', label: 'Multiples of 5' },
  { icon: '🌀', label: 'Fibonacci' },
  { icon: '⭐', label: 'Perfect Squares' },
  { icon: '🔴', label: 'Prime Numbers' },
  { icon: '🎯', label: 'Below 50 Only' },
];

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ online: 0 });

  useEffect(() => {
    fetch('/api/stats').then(r => r.json()).then(setStats).catch(() => {});
    const id = setInterval(() => {
      fetch('/api/stats').then(r => r.json()).then(setStats).catch(() => {});
    }, 5000);
    return () => clearInterval(id);
  }, []);

  function handlePlay() {
    navigate(user ? '/lobby' : '/auth');
  }

  return (
    <div className="page-home">
      <VideoBackground overlayOpacity={0.65} />

      <div className="home-content">
        <div className="home-badge">🔥 LIVE MULTIPLAYER MATH SURVIVAL</div>

        <h1 className="home-title">
          THE FLOOR<br />
          <span className="lava-text">IS LAVA</span>
        </h1>

        <p className="home-subtitle">
          100 platforms. Rising lava. One math rule.<br />
          Only the correct numbers keep you alive.
        </p>

        <div className="home-stats">
          <div className="stat-pill">
            <span className="stat-dot" />
            {stats.online} online
          </div>
        </div>

        <button className="btn btn-lava btn-xl" onClick={handlePlay}>
          🌋 ENTER THE ARENA
        </button>

        <div className="rules-preview">
          {RULES_PREVIEW.map(r => (
            <div key={r.label} className="rule-chip">
              {r.icon} {r.label}
            </div>
          ))}
        </div>

        <a href="/how-to-play" className="how-link">How does it work? →</a>
      </div>

      <div className="home-scroll-indicator">↓</div>
    </div>
  );
}
