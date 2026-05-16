import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import VideoBackground from '../components/VideoBackground.jsx';

const DEMO = [
  { uid:'demo1', username:'MathWizard99',  wins:47, totalGames:64, totalDeaths:17, totalEarned:0.82 },
  { uid:'demo2', username:'LavaRunner',    wins:38, totalGames:62, totalDeaths:24, totalEarned:0.61 },
  { uid:'demo3', username:'PrimeTime',     wins:31, totalGames:53, totalDeaths:22, totalEarned:0.48 },
  { uid:'demo4', username:'EvenSteven',    wins:28, totalGames:51, totalDeaths:23, totalEarned:0.40 },
  { uid:'demo5', username:'FibonacciKing', wins:25, totalGames:48, totalDeaths:23, totalEarned:0.35 },
];

export default function Leaderboard() {
  const navigate = useNavigate();
  const [data, setData]   = useState([]);
  const [demo, setDemo]   = useState(false);
  const [sort, setSort]   = useState('wins');

  useEffect(() => {
    fetch('/api/leaderboard')
      .then(r => r.json())
      .then(d => {
        if (!d || d.length === 0) { setData(DEMO); setDemo(true); }
        else { setData(d); setDemo(false); }
      })
      .catch(() => { setData(DEMO); setDemo(true); });
  }, []);

  const sorted = [...data].sort((a,b) => (b[sort]||0) - (a[sort]||0));

  return (
    <div className="page-leaderboard">
      <VideoBackground overlayOpacity={0.78} />
      <div className="lb-content">
        <h1 className="lb-title">🏆 LEADERBOARD</h1>
        {demo && (
          <div className="lb-demo-note">
            ⚠️ Demo data — connect Firebase Admin to see real stats
          </div>
        )}

        {/* Podium */}
        <div className="podium">
          {[sorted[1], sorted[0], sorted[2]].map((p, i) => p && (
            <div
              key={p.uid}
              className={`podium-place podium-${[2,1,3][i]} clickable`}
              onClick={() => navigate(`/profile/${p.uid}`)}
              title={`View ${p.username}'s profile`}
            >
              <div className="podium-crown">{['🥈','👑','🥉'][i]}</div>
              <div className="podium-name">{p.username}</div>
              <div className="podium-wins">{p.wins} wins</div>
              {p.totalEarned > 0 && <div className="podium-earned">{Number(p.totalEarned).toFixed(3)} SOL</div>}
              <div className={`podium-bar bar-${[2,1,3][i]}`} />
            </div>
          ))}
        </div>

        {/* Sort */}
        <div className="sort-row">
          {[
            { key:'wins',        label:'🏆 Wins' },
            { key:'totalGames',  label:'🎮 Games' },
            { key:'totalEarned', label:'💰 Earned' },
            { key:'totalDeaths', label:'💀 Deaths' },
          ].map(s => (
            <button key={s.key} className={`sort-btn ${sort===s.key?'active':''}`} onClick={()=>setSort(s.key)}>
              {s.label}
            </button>
          ))}
        </div>

        {/* Table — click row to see profile */}
        <div className="lb-table-wrap">
          <table className="lb-table">
            <thead>
              <tr>
                <th>#</th><th>Player</th><th>Wins</th><th>Games</th>
                <th>SOL Earned</th><th>Deaths</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, i) => (
                <tr
                  key={p.uid}
                  className={`lb-row ${i<3 ? `top-${i+1}` : ''}`}
                  onClick={() => navigate(`/profile/${p.uid}`)}
                  title={`View ${p.username}'s wins`}
                >
                  <td className="rank-cell">{['🥇','🥈','🥉'][i] || `#${i+1}`}</td>
                  <td>
                    <span className="lb-avatar">{p.username.charAt(0).toUpperCase()}</span>
                    {p.username}
                  </td>
                  <td>{p.wins || 0}</td>
                  <td>{p.totalGames || 0}</td>
                  <td className="sol-cell">
                    {p.totalEarned > 0 ? `${Number(p.totalEarned).toFixed(3)} SOL` : '—'}
                  </td>
                  <td>{p.totalDeaths || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lb-click-hint">👆 Click any player to see their win history</p>
      </div>
    </div>
  );
}
