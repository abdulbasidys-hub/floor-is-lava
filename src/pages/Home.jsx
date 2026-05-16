import { useNavigate, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

export default function Home() {
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const [stats, setStats] = useState(null);
  const [pot, setPot]     = useState(null);
  const [timerText, setTimerText] = useState('🌋 Connecting...');
  const [timerPhase, setTimerPhase] = useState('waiting');

  useEffect(() => {
    let phaseEndsAt = 0, phase = 'waiting';

    function fetchAll() {
      fetch('/api/stats').then(r=>r.json()).then(d=>{
        setStats(d); phaseEndsAt = d.phaseEndsAt||0; phase = d.phase;
      }).catch(()=>{});
      fetch('/api/pot').then(r=>r.json()).then(setPot).catch(()=>{});
    }
    fetchAll();
    const pollId = setInterval(fetchAll, 5000);

    const tickId = setInterval(() => {
      const secs = phaseEndsAt ? Math.max(0, Math.round((phaseEndsAt - Date.now()) / 1000)) : 0;
      setTimerPhase(phase);
      switch (phase) {
        case 'lobby_open':  setTimerText(`🎯 Ready window open — ${secs}s left`); break;
        case 'countdown':   setTimerText(`🚀 Game starting in ${secs}s!`); break;
        case 'playing':     setTimerText(`🔥 Game in progress — ${secs}s remaining`); break;
        case 'post_game':   setTimerText(`⏳ Next game in ${secs}s`); break;
        default:            setTimerText('⏳ Waiting for players to ready up');
      }
    }, 1000);

    return () => { clearInterval(pollId); clearInterval(tickId); };
  }, []);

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

        {/* Timer — always shows something */}
        <div className={`home-timer-block home-timer-${timerPhase}`}>
          {timerText}
        </div>

        {/* Pot */}
        <div className="pot-display">
          <span className="pot-label">🏆 CURRENT POT</span>
          <span className="pot-amount">
            {pot?.sol > 0 ? `${Number(pot.sol).toFixed(4)} SOL` : 'Accumulating...'}
          </span>
          <span className="pot-sub">Split equally among survivors each round</span>
        </div>

        <div className="home-stats">
          <div className="stat-pill"><span className="stat-dot" />{stats?.online ?? 0} online</div>
          {(stats?.inGame ?? 0) > 0 && <div className="stat-pill">🎮 {stats.inGame} in game</div>}
          {(stats?.waiting ?? 0) > 0 && <div className="stat-pill">🕐 {stats.waiting} waiting</div>}
        </div>

        <button className="btn btn-lava btn-xl" onClick={() => navigate(user ? '/lobby' : '/auth')}>
          🌋 ENTER THE ARENA
        </button>

        <div className="rules-preview">
          {['Even Numbers','Odd Numbers','Prime Numbers','Fibonacci','Perfect Squares','Below 50'].map(r => (
            <div key={r} className="rule-chip">{r}</div>
          ))}
        </div>

        <Link to="/how-to-play" className="how-link">How does it work? →</Link>
      </div>
    </div>
  );
}
