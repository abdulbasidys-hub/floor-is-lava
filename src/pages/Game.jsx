import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';

const SERVER      = import.meta.env.VITE_SERVER_URL || '';
const TOTAL_STEPS = 15;

const COLORS = ['#FF4500','#00FF88','#FFD700','#FF69B4','#00BFFF','#9B59B6','#F39C12','#1ABC9C'];
function colorFor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(31,h) + name.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

export default function Game() {
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const socketRef = useRef(null);
  const jumpLockRef = useRef(false); // brief lock after jumping to prevent double-tap

  const [phase, setPhase]         = useState('waiting');
  const [rule, setRule]           = useState('');
  const [players, setPlayers]     = useState({});  // socketId → {username, step, alive}
  const [myStep, setMyStep]       = useState(0);
  const [dead, setDead]           = useState(false);
  const [deathMsg, setDeathMsg]   = useState('');
  const [lavaStep, setLavaStep]   = useState(0);
  const [timeLeft, setTimeLeft]   = useState(90);
  const [countdown, setCountdown] = useState(null);
  // Number display
  const [currentNum, setCurrentNum]   = useState(null);
  const [numSafe, setNumSafe]         = useState(false);
  const [numFlash, setNumFlash]       = useState(''); // 'safe' | 'unsafe' | ''
  const [jumpFeedback, setJumpFeedback] = useState(''); // 'good' | 'dead' | ''
  const [ruleFlash, setRuleFlash]     = useState(false);
  const [gameResult, setGameResult]   = useState(null);

  const myStepRef  = useRef(0);
  const deadRef    = useRef(false);

  useEffect(() => {
    const socket = io(SERVER, { transports: ['websocket','polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join', { uid: user.uid, username: user.username });
    });

    socket.on('server_state', (s) => {
      setPhase(s.phase);
      setRule(s.rule);
      setPlayers(s.players || {});
      setLavaStep(s.lavaStep || 0);
      setTimeLeft(s.timeLeft || 90);
    });

    socket.on('phase_change', ({ phase: p, rule: r, players: pl }) => {
      setPhase(p);
      if (r) setRule(r);
      if (pl) setPlayers(pl);
      if (p === 'countdown') { setRuleFlash(true); setTimeout(() => setRuleFlash(false), 3000); }
    });

    socket.on('countdown_tick', ({ timeLeft: t }) => setCountdown(t));

    socket.on('game_start', ({ rule: r, players: pl }) => {
      setPhase('playing');
      setRule(r);
      setPlayers(pl || {});
      setDead(false); deadRef.current = false;
      setMyStep(0);   myStepRef.current = 0;
      setGameResult(null);
      setDeathMsg('');
      setCountdown(null);
      setRuleFlash(true);
      setTimeout(() => setRuleFlash(false), 3000);
    });

    socket.on('number_tick', ({ number, safe }) => {
      setCurrentNum(number);
      setNumSafe(safe);
      setNumFlash(safe ? 'safe' : 'unsafe');
      setTimeout(() => setNumFlash(''), 400);
    });

    socket.on('game_tick', ({ timeLeft: t, lavaStep: ls, players: pl }) => {
      setTimeLeft(t);
      setLavaStep(ls);
      setPlayers(pl || {});
    });

    socket.on('player_jumped', ({ socketId, step }) => {
      if (socketId === socket.id) {
        setMyStep(step);
        myStepRef.current = step;
        setJumpFeedback('good');
        setTimeout(() => setJumpFeedback(''), 400);
      }
      setPlayers(prev => ({
        ...prev,
        [socketId]: { ...(prev[socketId] || {}), step },
      }));
    });

    socket.on('player_died', ({ socketId, username, deathMsg: dm }) => {
      if (socketId === socket.id) {
        setDead(true); deadRef.current = true;
        setDeathMsg(dm);
        setJumpFeedback('dead');
        setTimeout(() => setJumpFeedback(''), 600);
      }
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

  // Keyboard — spacebar or up arrow to jump
  useEffect(() => {
    function onKey(e) {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        doJump();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function doJump() {
    if (deadRef.current || jumpLockRef.current) return;
    jumpLockRef.current = true;
    setTimeout(() => { jumpLockRef.current = false; }, 300);
    socketRef.current?.emit('jump');
  }

  const playerList = Object.values(players);
  const aliveCount = playerList.filter(p => p.alive).length;

  // Build stair rows from top (step 14) down to bottom (step 0)
  const steps = Array.from({ length: TOTAL_STEPS }, (_, i) => TOTAL_STEPS - 1 - i);

  return (
    <div className="page-game" onTouchEnd={e => { e.preventDefault(); doJump(); }}>

      {/* ── HUD ── */}
      <div className="game-hud">
        <div className={`hud-timer ${timeLeft <= 15 ? 'danger' : ''}`}>
          {timeLeft}s
        </div>
        <div className="hud-rule">
          <span>RULE</span>
          {rule.toUpperCase()}
        </div>
        <div className="hud-alive">🔥 {aliveCount} alive</div>
      </div>

      {/* ── Main area: staircase + sidebar ── */}
      <div className="game-area">

        {/* Staircase */}
        <div className="stair-wrapper">
          <div className="staircase">
            {steps.map(step => {
              const stepPlayers = playerList.filter(p => p.step === step && p.alive);
              const isLava      = step <= lavaStep;
              const isMyStep    = step === myStep && !dead;

              return (
                <div
                  key={step}
                  className={`stair-row 
                    ${isLava   ? 'stair-lava'  : ''}
                    ${isMyStep ? 'stair-mine'  : ''}
                  `}
                >
                  {/* Step label on left */}
                  <div className="stair-label">
                    {isLava ? '🔥' : `S${step + 1}`}
                  </div>

                  {/* Step platform */}
                  <div
                    className="stair-platform"
                    style={{ width: `${40 + step * 4}%` }}
                  >
                    {/* Player avatars on this step */}
                    <div className="stair-players">
                      {stepPlayers.map((p, i) => (
                        <div
                          key={p.socketId}
                          className={`stair-player-dot ${p.username === user.username ? 'my-dot' : ''}`}
                          style={{ background: colorFor(p.username) }}
                          title={p.username}
                        >
                          {p.username.charAt(0).toUpperCase()}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Lava fill */}
                  {isLava && <div className="stair-lava-fill" />}
                </div>
              );
            })}
          </div>

          {/* Lava pool at bottom */}
          <div className="lava-pool">
            <div className="lava-wave-top" />
            🌋
          </div>
        </div>

        {/* ── Right panel: number + player list ── */}
        <div className="game-right">

          {/* Number display */}
          <div className={`number-display ${numFlash}`}>
            <div className="nd-label">NUMBER</div>
            <div className="nd-number">{currentNum ?? '—'}</div>
            <div className={`nd-status ${numSafe ? 'safe' : 'unsafe'}`}>
              {currentNum === null ? '' : numSafe ? '✅ SAFE — JUMP!' : '❌ UNSAFE'}
            </div>
          </div>

          {/* Jump button (desktop fallback) */}
          {!dead && phase === 'playing' && (
            <button
              className={`jump-btn ${jumpFeedback}`}
              onPointerDown={e => { e.preventDefault(); doJump(); }}
            >
              {jumpFeedback === 'good' ? '⬆️ JUMPED!' : jumpFeedback === 'dead' ? '💀 DEAD' : '⬆️ JUMP'}
            </button>
          )}

          {/* Player list */}
          <div className="panel-title">PLAYERS</div>
          <div className="player-list">
            {playerList
              .sort((a,b) => (b.alive ? 1:-1) || b.step - a.step)
              .map(p => (
                <div key={p.socketId} className={`player-item ${!p.alive ? 'dead' : ''} ${p.username === user.username ? 'me' : ''}`}>
                  <span className="p-dot" style={{ background: colorFor(p.username) }} />
                  <span className="p-name">{p.username}</span>
                  <span className="p-pos">{p.alive ? `S${p.step+1}` : '💀'}</span>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* ── Mobile jump zone — big tap area ── */}
      {!dead && phase === 'playing' && (
        <div
          className="mobile-jump-zone"
          onPointerDown={e => { e.preventDefault(); doJump(); }}
        >
          <div className={`mobile-jump-btn ${jumpFeedback}`}>
            {jumpFeedback === 'good' ? '⬆️' : jumpFeedback === 'dead' ? '💀' : '⬆️ TAP TO JUMP'}
          </div>
        </div>
      )}

      {/* ── Rule flash overlay ── */}
      {ruleFlash && (
        <div className="rule-flash">
          <div className="rule-flash-label">THIS ROUND'S RULE:</div>
          <div className="rule-flash-text">{rule.toUpperCase()}</div>
          <div className="rule-flash-sub">Jump only when the number is SAFE</div>
        </div>
      )}

      {/* ── Countdown overlay ── */}
      {phase === 'countdown' && countdown !== null && (
        <div className="countdown-overlay">
          <div className="countdown-number">{countdown}</div>
          <div className="countdown-rule">{rule.toUpperCase()}</div>
          <div className="countdown-hint">Get ready to jump on safe numbers!</div>
        </div>
      )}

      {/* ── Death overlay (spectating) ── */}
      {dead && !gameResult && (
        <div className="death-overlay">
          <div className="death-icon">💀</div>
          <div className="death-title">YOU DIED</div>
          <div className="death-reason">{deathMsg}</div>
          <div className="death-sub">Spectating... {aliveCount} still alive</div>
        </div>
      )}

      {/* ── Results overlay ── */}
      {gameResult && (
        <div className="results-overlay">
          <h2 className="results-title">🌋 ROUND OVER</h2>

          {gameResult.survivors?.length > 0 ? (
            <>
              <div className="results-subtitle">
                {gameResult.survivors.length === 1 ? '1 survivor' : `${gameResult.survivors.length} survivors`}
              </div>
              <div className="results-winners">
                {gameResult.survivors.map((s, i) => (
                  <div key={i} className="winner-card">
                    <div className="winner-crown">{['🥇','🥈','🥉'][i] || '🏅'}</div>
                    <div className="winner-name">{s.username}</div>
                    <div className="winner-platform">Step {s.step + 1}</div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="no-winner">No survivors 😈 Lava wins.</div>
          )}

          {gameResult.deaths?.length > 0 && (
            <div className="results-deaths">
              <h3>How they fell</h3>
              {gameResult.deaths.slice(0,5).map((d,i) => (
                <div key={i} className="result-death-row">
                  <span className="rd-name">{d.username}</span>
                  <span className="rd-msg">{d.deathMsg}</span>
                </div>
              ))}
            </div>
          )}

          <div className="results-next">Next round in {gameResult.nextGameIn}s</div>
          <button className="btn btn-lava" onClick={() => navigate('/lobby')}>
            ← BACK TO LOBBY
          </button>
        </div>
      )}
    </div>
  );
}
