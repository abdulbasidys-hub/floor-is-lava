import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

const SERVER = import.meta.env.VITE_SERVER_URL || '';

const COLORS = ['#FF4500','#00FF88','#FFD700','#FF69B4','#00BFFF','#9B59B6','#F39C12','#1ABC9C'];
function colorFor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(31,h) + name.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

export default function Lobby() {
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const socketRef = useRef(null);

  const [phase, setPhase]       = useState('waiting');
  const [queue, setQueue]       = useState([]);
  const [rule, setRule]         = useState('...');
  const [countdown, setCountdown] = useState(null);
  const [isReady, setIsReady]   = useState(false);
  const [chat, setChat]         = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [online, setOnline]     = useState(0);
  const [inGame, setInGame]     = useState(false); // are WE in the active game?

  useEffect(() => {
    const socket = io(SERVER, { transports: ['websocket','polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join', { uid: user.uid, username: user.username });
    });

    socket.on('server_state', (s) => {
      setPhase(s.phase);
      setRule(s.rule);
      setQueue(s.queue || []);
      setOnline(s.online);
    });

    socket.on('queue_update', ({ queue: q }) => setQueue(q));

    socket.on('phase_change', ({ phase: p, rule: r, nextPhaseIn, players }) => {
      setPhase(p);
      if (r) setRule(r);
      if (p === 'countdown') setCountdown(nextPhaseIn);
      if (p === 'waiting')   { setCountdown(null); setIsReady(false); }
      // Check if we are in the game
      if (players && socket.id in players) setInGame(true);
    });

    socket.on('countdown_tick', ({ timeLeft }) => setCountdown(timeLeft));

    socket.on('game_start', ({ players }) => {
      if (socket.id in (players || {})) {
        navigate('/game');
      }
    });

    socket.on('online_count', ({ count }) => setOnline(count));

    socket.on('chat_message', (msg) => {
      setChat(c => [...c.slice(-80), msg]);
    });

    socket.on('player_left', ({ username }) => {
      setChat(c => [...c.slice(-80), { system: true, message: `${username} left` }]);
    });

    return () => socket.disconnect();
  }, []);

  function toggleReady() {
    if (phase !== 'waiting') return;
    const newReady = !isReady;
    setIsReady(newReady);
    socketRef.current?.emit('set_ready', { ready: newReady });
  }

  function sendChat() {
    const msg = chatInput.trim();
    if (!msg) return;
    socketRef.current?.emit('chat_message', { username: user.username, message: msg });
    setChatInput('');
  }

  const myQueueEntry = queue.find(p => p.username === user.username);
  const readyCount   = queue.filter(p => p.ready).length;
  const myPosition   = queue.findIndex(p => p.username === user.username) + 1;
  const inFirst10    = myPosition > 0 && myPosition <= 10;

  return (
    <div className="page-lobby">
      <VideoBackground overlayOpacity={0.72} />

      <div className="lobby-content">
        <h1 className="lobby-title">🌋 LOBBY</h1>

        {/* Status banner */}
        <div className={`phase-banner phase-${phase}`}>
          {phase === 'waiting' && `${readyCount} / ${queue.length} players ready`}
          {phase === 'countdown' && `🚀 Game starting in ${countdown}s!`}
          {phase === 'playing'   && `🔥 Game in progress — ${queue.length} waiting for next round`}
          {phase === 'post_game' && `🏆 Round ended — next game in ${countdown}s`}
        </div>

        {/* Current rule */}
        <div className="rule-banner">
          <span className="rule-label">CURRENT RULE</span>
          <span className="rule-name">{rule}</span>
        </div>

        {/* Ready button — only when waiting and in queue */}
        {phase === 'waiting' && (
          <div className="ready-section">
            <button
              className={`btn btn-ready ${isReady ? 'is-ready' : ''}`}
              onClick={toggleReady}
            >
              {isReady ? '✅ READY!' : '⚡ READY UP'}
            </button>
            {inFirst10 && (
              <div className="queue-pos">You are #{myPosition} — in the next game</div>
            )}
            {!inFirst10 && myPosition > 10 && (
              <div className="queue-pos waiting">You are #{myPosition} — waiting for a slot</div>
            )}
            <p className="ready-hint">
              First {Math.min(10, readyCount + (queue.length - readyCount))} ready players start the game.
              If you don't ready up, next in queue takes your spot.
            </p>
          </div>
        )}

        {phase !== 'waiting' && (
          <div className="in-progress-note">
            Game is running. You'll join the next round automatically when it ends.
          </div>
        )}

        {/* Queue grid — first 10 are in next game, rest are waiting */}
        <div className="queue-section">
          <div className="queue-label">
            Next Game ({Math.min(queue.filter(p=>p.ready).length, 10)} / 10)
          </div>
          <div className="player-grid">
            {queue.slice(0, 10).map((p) => (
              <div
                key={p.socketId}
                className={`player-card ${p.username === user.username ? 'me' : ''} ${p.ready ? 'ready' : ''}`}
                style={{ '--pc': colorFor(p.username) }}
              >
                <div className="player-avatar-lg">{p.username.charAt(0).toUpperCase()}</div>
                <div className="player-card-name">{p.username}</div>
                <div className="player-card-status">
                  {p.ready ? '✅ Ready' : '⏳ Waiting'}
                </div>
              </div>
            ))}
            {/* Empty slots up to 10 */}
            {Array.from({ length: Math.max(0, 10 - queue.slice(0,10).length) }).map((_, i) => (
              <div key={`empty-${i}`} className="player-card empty">
                <div className="player-avatar-lg empty-slot">?</div>
                <div className="player-card-name muted">Empty</div>
                <div className="player-card-status muted">Waiting</div>
              </div>
            ))}
          </div>

          {/* Overflow queue */}
          {queue.length > 10 && (
            <div className="overflow-queue">
              <div className="overflow-label">Also waiting ({queue.length - 10})</div>
              <div className="overflow-list">
                {queue.slice(10).map((p, i) => (
                  <span key={p.socketId} className={`overflow-name ${p.username === user.username ? 'me' : ''}`}>
                    {p.username}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chat */}
        <div className="lobby-chat">
          <div className="chat-feed">
            {chat.map((m, i) => (
              <div key={i} className={`chat-msg ${m.system ? 'system' : ''}`}>
                {m.system ? (
                  <span className="chat-system">{m.message}</span>
                ) : (
                  <>
                    <span className="chat-user" style={{ color: colorFor(m.username) }}>{m.username}:</span>
                    {' '}<span className="chat-text">{m.message}</span>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="chat-input-row">
            <input
              className="chat-input" placeholder="Say something..."
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendChat()}
              maxLength={120}
            />
            <button className="btn btn-lava btn-sm" onClick={sendChat}>SEND</button>
          </div>
        </div>

        <div className="lobby-footer">{online} online</div>
      </div>
    </div>
  );
}
