import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import VideoBackground from '../components/VideoBackground.jsx';

const SOLSCAN = 'https://solscan.io/tx/';

export default function Profile() {
  const { uid }  = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [wins, setWins]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    async function load() {
      try {
        // Fetch leaderboard to find this user's profile stats
        const lb   = await fetch('/api/leaderboard').then(r=>r.json());
        const user = lb.find(u => u.uid === uid);
        setProfile(user || null);

        // Fetch this user's individual wins
        const winsData = await fetch(`/api/wins/${uid}`).then(r=>r.json());
        setWins(winsData);
      } catch (e) {
        setError('Could not load profile.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [uid]);

  function formatDate(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-GB', {
      day:'numeric', month:'short', year:'numeric',
      hour:'2-digit', minute:'2-digit',
    });
  }

  if (loading) return (
    <div className="page-profile">
      <VideoBackground overlayOpacity={0.8} />
      <div className="profile-content"><div className="loading-msg">⏳ Loading...</div></div>
    </div>
  );

  if (error || !profile) return (
    <div className="page-profile">
      <VideoBackground overlayOpacity={0.8} />
      <div className="profile-content">
        <div className="loading-msg">⚠️ {error || 'Player not found.'}</div>
        <button className="btn btn-outline" onClick={() => navigate('/leaderboard')}>← Back</button>
      </div>
    </div>
  );

  return (
    <div className="page-profile">
      <VideoBackground overlayOpacity={0.78} />
      <div className="profile-content">

        <button className="btn btn-outline btn-sm profile-back" onClick={() => navigate('/leaderboard')}>
          ← Leaderboard
        </button>

        {/* Profile header */}
        <div className="profile-header">
          <div className="profile-avatar">{profile.username.charAt(0).toUpperCase()}</div>
          <div className="profile-info">
            <h1 className="profile-name">{profile.username}</h1>
            {profile.walletAddress && (
              <a
                href={`https://solscan.io/account/${profile.walletAddress}`}
                target="_blank" rel="noopener noreferrer"
                className="profile-wallet"
              >
                {profile.walletAddress.slice(0,8)}...{profile.walletAddress.slice(-6)} ↗
              </a>
            )}
          </div>
        </div>

        {/* Stats row */}
        <div className="profile-stats">
          <div className="pstat"><span className="pstat-val">{profile.wins || 0}</span><span className="pstat-lbl">Wins</span></div>
          <div className="pstat"><span className="pstat-val">{profile.totalGames || 0}</span><span className="pstat-lbl">Games</span></div>
          <div className="pstat">
            <span className="pstat-val pstat-sol">
              {profile.totalEarned > 0 ? `${Number(profile.totalEarned).toFixed(4)}` : '0'}
            </span>
            <span className="pstat-lbl">SOL Earned</span>
          </div>
          <div className="pstat"><span className="pstat-val">{profile.totalDeaths || 0}</span><span className="pstat-lbl">Deaths</span></div>
        </div>

        {/* Win history */}
        <h2 className="wins-title">Win History</h2>

        {wins.length === 0 ? (
          <div className="no-wins">No wins recorded yet — or Firebase not connected.</div>
        ) : (
          <div className="wins-list">
            {wins.map((w, i) => (
              <div key={w.id || i} className="win-card">
                <div className="win-left">
                  <div className="win-rule">{w.rule || 'Unknown rule'}</div>
                  <div className="win-date">{formatDate(w.timestamp)}</div>
                  <div className="win-meta">
                    {w.survivors > 1 ? `${w.survivors} survivors split the pot` : 'Sole survivor 🏆'}
                  </div>
                </div>
                <div className="win-right">
                  {w.amountSol > 0 ? (
                    <div className="win-amount">+{Number(w.amountSol).toFixed(4)} SOL</div>
                  ) : (
                    <div className="win-amount zero">—</div>
                  )}
                  {w.txHash ? (
                    <a
                      href={`${SOLSCAN}${w.txHash}`}
                      target="_blank" rel="noopener noreferrer"
                      className="win-tx"
                    >
                      View on Solscan ↗
                    </a>
                  ) : (
                    <span className="win-tx no-tx">No tx</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
