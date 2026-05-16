import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

export default function Home() {
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const [stats, setStats]     = useState(null);
  const [countdown, setCountdown] = useState(null);

  useEffect(() => {
    let serverPhaseEndsAt = null;
    let phase = 'waiting';

    function fetchStats() {
      fetch('/api/stats')
        .then(r => r.json())
        .then(d => {
          setStats(d);
          serverPhaseEndsAt = d.phaseEndsAt || null;
          phase = d.phase;
        })
        .catch(() => {});
    }

    fetchStats();
    const pollId = setInterval(fetchStats, 5000);

    // Local countdown tick — updates every second from phaseEndsAt
    const tickId = setInterval(() => {
      if (!serverPhaseEndsAt || phase === 'waiting') {
        setCountdown(null);
        return;
      }
      const secs = Math.max(0, Math.round((serverPhaseEndsAt - Date.now()) / 1000));
      setCountdown({ phase, secs });
    }, 1000);

    return () => { clearInterval(pollId); clearInterval(tickId); };
  }, []);

  function handlePlay() {
    navigate(user ? '/lobby' : '/auth');
  }

  function timerDisplay() {
    if (!countdown) return null;
    const { phase, secs } = countdown;
    if (phase === 'playing')   return { text: `🔥 Game live — ${secs}s remaining`,     cls: 'home-timer-playing' };
    if (phase === 'countdown') return { text: `🚀 Game starting in ${secs}s!`,          cls: 'home-timer-countdown' };
    if (phase === 'post_game') return { text: `⏳ Next game in ${secs}s`,               cls: 'home-timer-post' };
    return null;
  }

  const timer = timerDisplay();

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
          A staircase. Rising lava. One math rule.<br />
          Jump only on safe numbers — or burn.
        </p>

        {/* Live timer block */}
        {timer ? (
          <div className={`home-timer-block ${timer.cls}`}>
            {timer.text}
          </div>
        ) : (
          <div className="home-timer-block home-timer-waiting">
            ⏳ Waiting for players to ready up
          </div>
        )}

        <div className="home-stats">
          <div className="stat-pill">
            <span className="stat-dot" />
            {stats?.online ?? 0} online
          </div>
          {stats?.inGame > 0 && (
            <div className="stat-pill">
              🎮 {stats.inGame} in game
            </div>
          )}
          {stats?.waiting > 0 && (
            <div className="stat-pill">
              🕐 {stats.waiting} waiting
            </div>
          )}
        </div>

        <button className="btn btn-lava btn-xl" onClick={handlePlay}>
          🌋 ENTER THE ARENA
        </button>

        <div className="rules-preview">
          {['Even Numbers','Odd Numbers','Prime Numbers','Fibonacci','Perfect Squares','Below 50'].map(r => (
            <div key={r} className="rule-chip">{r}</div>
          ))}
        </div>

        <a href="/how-to-play" className="how-link">How does it work? →</a>
      </div>
    </div>
  );
}
