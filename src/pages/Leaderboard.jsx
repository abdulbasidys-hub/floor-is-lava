import { useEffect, useState } from 'react';
import VideoBackground from '../components/VideoBackground.jsx';

const DEMO = [
  { username:'MathWizard99',  wins:47, totalGames:64, totalDeaths:17 },
  { username:'LavaRunner',    wins:38, totalGames:62, totalDeaths:24 },
  { username:'PrimeTime',     wins:31, totalGames:53, totalDeaths:22 },
  { username:'EvenSteven',    wins:28, totalGames:51, totalDeaths:23 },
  { username:'FibonacciKing', wins:25, totalGames:48, totalDeaths:23 },
  { username:'OddJobber',     wins:22, totalGames:45, totalDeaths:23 },
];

export default function Leaderboard() {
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
            <div key={p.username} className={`podium-place podium-${[2,1,3][i]}`}>
              <div className="podium-crown">{['🥈','👑','🥉'][i]}</div>
              <div className="podium-name">{p.username}</div>
              <div className="podium-wins">{p.wins} wins</div>
              <div className={`podium-bar bar-${[2,1,3][i]}`} />
            </div>
          ))}
        </div>

        {/* Sort buttons */}
        <div className="sort-row">
          {['wins','totalGames','totalDeaths'].map(s => (
            <button
              key={s}
              className={`sort-btn ${sort === s ? 'active' : ''}`}
              onClick={() => setSort(s)}
            >
              {s === 'wins' ? '🏆 Wins' : s === 'totalGames' ? '🎮 Games' : '💀 Deaths'}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="lb-table-wrap">
          <table className="lb-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Wins</th>
                <th>Games</th>
                <th>Deaths</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, i) => (
                <tr key={p.username} className={i < 3 ? `top-${i+1}` : ''}>
                  <td className="rank-cell">{i < 3 ? ['🥇','🥈','🥉'][i] : `#${i+1}`}</td>
                  <td>
                    <span className="lb-avatar">{p.username.charAt(0).toUpperCase()}</span>
                    {p.username}
                  </td>
                  <td>{p.wins}</td>
                  <td>{p.totalGames}</td>
                  <td>{p.totalDeaths}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
