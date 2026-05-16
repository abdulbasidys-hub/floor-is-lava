import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';

const SERVER = import.meta.env.VITE_SERVER_URL || '';
const COLS = 10, ROWS = 10, TOTAL = 100;

const TOKEN_COLORS = ['#FF4500','#00FF88','#FFD700','#FF69B4','#00BFFF','#9B59B6','#F39C12','#1ABC9C'];
function colorFor(username = '') {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (Math.imul(31, h) + username.charCodeAt(i)) | 0;
  return TOKEN_COLORS[Math.abs(h) % TOKEN_COLORS.length];
}
function idToRowCol(id) {
  return { row: Math.floor((id - 1) / COLS), col: (id - 1) % COLS };
}

export default function Game() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const socketRef = useRef(null);

  const [phase, setPhase]         = useState('waiting');
  const [rule, setRule]           = useState('');
  const [safeIds, setSafeIds]     = useState([]);
  const [lavaLevel, setLavaLevel] = useState(0);
  const [timeLeft, setTimeLeft]   = useState(60);
  const [players, setPlayers]     = useState({});
  const [myPlatform, setMyPlatform] = useState(1);
  const [dead, setDead]           = useState(false);
  const [deaths, setDeaths]       = useState([]);
  const [gameResult, setGameResult] = useState(null); // {winners, deaths, nextGameIn}
  const [ruleFlash, setRuleFlash] = useState('');
  const [countdown, setCountdown] = useState(null);

  const myPlatformRef = useRef(1);
  const deadRef       = useRef(false);

  useEffect(() => {
    const socket = io(SERVER, { transports: ['websocket','polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join', { uid: user.uid, username: user.username });
    });

    socket.on('server_state', (s) => {
      setPhase(s.phase);
      setRule(s.rule);
      setSafeIds(s.safeIds || []);
      setLavaLevel(s.lavaLevel || 0);
      setPlayers(s.players || {});
      if (s.timeLeft) setTimeLeft(s.timeLeft);
    });

    socket.on('game_start', ({ rule, safeIds, players: pl }) => {
      setPhase('playing');
      setRule(rule);
      setSafeIds(safeIds);
      setPlayers(pl || {});
      setDead(false);
      deadRef.current = false;
      setMyPlatform(1);
      myPlatformRef.current = 1;
      setGameResult(null);
      setDeaths([]);
      setRuleFlash(rule);
      setTimeout(() => setRuleFlash(''), 3500);
    });

    socket.on('game_tick', ({ timeLeft: t, lavaLevel: ll, safeIds: si, players: pl }) => {
      setTimeLeft(t);
      setLavaLevel(ll);
      setSafeIds(si);
      setPlayers(pl || {});
    });

    socket.on('countdown_tick', ({ timeLeft: t }) => setCountdown(t));
    socket.on('phase_change', ({ phase, rule }) => {
      setPhase(phase);
      if (rule) setRule(rule);
      setCountdown(null);
    });

    socket.on('player_moved', ({ socketId, platformId }) => {
      if (socketId === socket.id) {
        setMyPlatform(platformId);
        myPlatformRef.current = platformId;
      }
      setPlayers(prev => ({
        ...prev,
        [socketId]: { ...(prev[socketId] || {}), platformId },
      }));
    });

    socket.on('player_died', ({ socketId, username, deathMsg }) => {
      if (socketId === socket.id) {
        setDead(true);
        deadRef.current = true;
      }
      setDeaths(d => [{ username, deathMsg, ts: Date.now() }, ...d.slice(0, 15)]);
      setPlayers(prev => ({
        ...prev,
        [socketId]: { ...(prev[socketId] || {}), alive: false },
      }));
    });

    socket.on('game_end', (result) => {
      setPhase('post_game');
      setGameResult(result);
    });

    return () => socket.disconnect();
  }, []);

  // Keyboard movement
  useEffect(() => {
    function onKey(e) {
      if (deadRef.current || phase !== 'playing') return;
      const cur = idToRowCol(myPlatformRef.current);
      let r = cur.row, c = cur.col;
      if (e.key === 'ArrowUp'    || e.key === 'w') r++;
      else if (e.key === 'ArrowDown'  || e.key === 's') r--;
      else if (e.key === 'ArrowLeft'  || e.key === 'a') c--;
      else if (e.key === 'ArrowRight' || e.key === 'd') c++;
      else return;
      e.preventDefault();
      r = Math.max(0, Math.min(ROWS-1, r));
      c = Math.max(0, Math.min(COLS-1, c));
      socketRef.current?.emit('player_move', { platformId: r * COLS + c + 1 });
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const handlePlatformClick = useCallback((id) => {
    if (dead || phase !== 'playing') return;
    const cur = idToRowCol(myPlatformRef.current);
    const tgt = idToRowCol(id);
    const rowDiff = tgt.row - cur.row;
    const colDiff = Math.abs(tgt.col - cur.col);
    if (rowDiff > 2 || rowDiff < -1 || colDiff > 3) return;
    socketRef.current?.emit('player_move', { platformId: id });
  }, [dead, phase]);

  const lavaRow      = Math.floor(lavaLevel / COLS);
  const lavaPct      = (lavaLevel / TOTAL) * 100;
  const playerList   = Object.values(players);
  const aliveCount   = playerList.filter(p => p.alive).length;
  const myPos        = idToRowCol(myPlatform);

  return (
    <div className="page-game">

      {/* ── HUD ── */}
      <div className="game-hud">
        <div className={`hud-timer ${timeLeft <= 15 ? 'danger' : ''}`}>
          {timeLeft}s
        </div>
        <div className="hud-rule">
          <span>RULE</span>
          {rule.toUpperCase()}
        </div>
        <div className="hud-alive">
          🔥 {aliveCount} alive
        </div>
      </div>

      {/* ── Tower Grid ── */}
      <div className="game-area">
        <div className="tower-wrapper">
          <div className="tower-grid">
            {Array.from({ length: TOTAL }, (_, i) => {
              const id  = TOTAL - i; // render row 9 first (top)
              const pos = idToRowCol(id);
              const inLava   = pos.row < lavaRow;
              const isSafe   = safeIds.includes(id);
              const isMine   = id === myPlatform;
              const reachable = !dead && phase === 'playing' &&
                Math.abs(pos.row - myPos.row) <= 2 && pos.row >= myPos.row - 1 &&
                Math.abs(pos.col - myPos.col) <= 3;

              let cls = 'platform';
              if (inLava)        cls += ' platform-lava';
              else if (isSafe)   cls += ' platform-safe';
              else               cls += ' platform-unsafe';
              if (isMine && !inLava) cls += ' platform-mine';
              if (!reachable && !inLava && phase === 'playing' && !dead) cls += ' platform-far';

              return (
                <div
                  key={id}
                  className={cls}
                  onClick={() => handlePlatformClick(id)}
                  title={`Platform ${id}`}
                >
                  <span className="platform-num">{id}</span>
                  {/* Player tokens on this platform */}
                  {playerList.filter(p => p.platformId === id && p.alive).map((p, j) => (
                    <div
                      key={p.socketId}
                      className={`player-dot ${p.username === user.username ? 'my-dot' : ''}`}
                      style={{ background: colorFor(p.username), left: `${20 + j * 12}%` }}
                      title={p.username}
                    />
                  ))}
                </div>
              );
            })}
          </div>

          {/* Lava overlay */}
          <div className="lava-overlay" style={{ height: `${lavaPct}%` }}>
            <div className="lava-surface">
              <div className="lava-wave" />
              <div className="lava-wave lava-wave-2" />
            </div>
          </div>
        </div>

        {/* ── Side Panel ── */}
        <div className="side-panel">
          <div className="panel-title">PLAYERS</div>
          <div className="player-list">
            {playerList.map((p, i) => (
              <div key={p.socketId} className={`player-item ${!p.alive ? 'dead' : ''} ${p.username === user.username ? 'me' : ''}`}>
                <span className="p-dot" style={{ background: colorFor(p.username) }} />
                <span className="p-name">{p.username}</span>
                <span className="p-pos">{p.alive ? `P${p.platformId}` : '💀'}</span>
              </div>
            ))}
          </div>

          <div className="panel-title" style={{ marginTop: 16 }}>DEATHS</div>
          <div className="death-feed">
            {deaths.map((d, i) => (
              <div key={i} className="death-item">
                <span className="death-name">{d.username}</span>
                <span className="death-msg">{d.deathMsg}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Touch controls (mobile) ── */}
      <div className="touch-controls">
        <button className="touch-btn" onTouchEnd={e=>{e.preventDefault();const c=idToRowCol(myPlatformRef.current);socketRef.current?.emit('player_move',{platformId:Math.max(0,c.row-1)*COLS+c.col+1})}}>↓</button>
        <div className="touch-row">
          <button className="touch-btn" onTouchEnd={e=>{e.preventDefault();const c=idToRowCol(myPlatformRef.current);socketRef.current?.emit('player_move',{platformId:c.row*COLS+Math.max(0,c.col-1)+1})}}>←</button>
          <button className="touch-btn" onTouchEnd={e=>{e.preventDefault();const c=idToRowCol(myPlatformRef.current);socketRef.current?.emit('player_move',{platformId:Math.min(ROWS-1,c.row+1)*COLS+c.col+1})}}>↑</button>
          <button className="touch-btn" onTouchEnd={e=>{e.preventDefault();const c=idToRowCol(myPlatformRef.current);socketRef.current?.emit('player_move',{platformId:c.row*COLS+Math.min(COLS-1,c.col+1)+1})}}>→</button>
        </div>
      </div>

      {/* ── Rule Flash ── */}
      {ruleFlash && (
        <div className="rule-flash">
          <div className="rule-flash-label">THIS ROUND'S RULE:</div>
          <div className="rule-flash-text">{ruleFlash.toUpperCase()}</div>
        </div>
      )}

      {/* ── Countdown overlay ── */}
      {phase === 'countdown' && countdown !== null && (
        <div className="countdown-overlay">
          <div className="countdown-number">{countdown}</div>
          <div className="countdown-rule">{rule.toUpperCase()}</div>
        </div>
      )}

      {/* ── Death overlay ── */}
      {dead && !gameResult && (
        <div className="spectator-banner">
          💀 YOU DIED — Spectating...
        </div>
      )}

      {/* ── Results overlay ── */}
      {gameResult && (
        <div className="results-overlay">
          <h2 className="results-title">🏆 ROUND OVER</h2>
          <div className="results-winners">
            {gameResult.winners?.length > 0 ? (
              gameResult.winners.map((w, i) => (
                <div key={i} className="winner-card">
                  <div className="winner-crown">{['👑','🥈','🥉'][i] || '🏅'}</div>
                  <div className="winner-name">{w.username}</div>
                  <div className="winner-platform">Platform {w.platform}</div>
                </div>
              ))
            ) : (
              <div className="no-winner">No survivors 😈</div>
            )}
          </div>

          {gameResult.deaths?.length > 0 && (
            <div className="results-deaths">
              <h3>💀 How they fell</h3>
              {gameResult.deaths.slice(0,5).map((d,i) => (
                <div key={i} className="result-death-row">
                  <span className="rd-name">{d.username}</span>
                  <span className="rd-msg">{d.deathMsg}</span>
                </div>
              ))}
            </div>
          )}

          <div className="results-next">
            Next round starting in {gameResult.nextGameIn}s
          </div>
          <button className="btn btn-lava" onClick={() => navigate('/lobby')}>
            ← BACK TO LOBBY
          </button>
        </div>
      )}
    </div>
  );
}
