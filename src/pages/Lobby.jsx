import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

const SERVER = import.meta.env.VITE_SERVER_URL || '';
const COLORS  = ['#FF4500','#00FF88','#FFD700','#FF69B4','#00BFFF','#9B59B6','#F39C12','#1ABC9C'];

function colorFor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(31,h) + name.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

export default function Lobby() {
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const socketRef = useRef(null);

  const [phase, setPhase]           = useState('waiting');
  const [queue, setQueue]           = useState([]);
  const [rule, setRule]             = useState('...');
  const [eligibleIds, setEligibleIds] = useState([]);
  const [timeLeft, setTimeLeft]     = useState(null);
  const [isReady, setIsReady]       = useState(false);
  const [chat, setChat]             = useState([]);
  const [chatInput, setChatInput]   = useState('');
  const [online, setOnline]         = useState(0);
  const [pot, setPot]               = useState(null);
  const chatFeedRef = useRef(null); // for auto-scroll
  const mySocketId  = useRef(null);

  // Auto-scroll chat to bottom whenever chat changes
  useEffect(() => {
    if (chatFeedRef.current) {
      chatFeedRef.current.scrollTop = chatFeedRef.current.scrollHeight;
    }
  }, [chat]);

  // Fetch pot
  useEffect(() => {
    fetch('/api/pot').then(r=>r.json()).then(setPot).catch(()=>{});
    const id = setInterval(() => {
      fetch('/api/pot').then(r=>r.json()).then(setPot).catch(()=>{});
    }, 10000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const socket = io(SERVER, { transports: ['websocket','polling'] });
    socketRef.current = socket;
    mySocketId.current = null;

    socket.on('connect', () => {
      mySocketId.current = socket.id;
      socket.emit('join', {
        uid:           user.uid,
        username:      user.username,
        walletAddress: user.walletAddress || '',
      });
    });

    socket.on('server_state', (s) => {
      setPhase(s.phase);
      setRule(s.rule);
      setQueue(s.queue || []);
      setOnline(s.online);
      setEligibleIds(s.eligibleIds || []);
      if (s.chatHistory) setChat(s.chatHistory);
    });

    socket.on('queue_update', ({ queue: q }) => setQueue(q));

    socket.on('phase_change', ({ phase: p, rule: r, nextPhaseIn, eligibleIds: eids, players }) => {
      setPhase(p);
      if (r) setRule(r);
      if (eids) setEligibleIds(eids);
      if (nextPhaseIn) setTimeLeft(nextPhaseIn);
      if (p === 'waiting')    { setTimeLeft(null); setIsReady(false); }
      if (p === 'lobby_open') setIsReady(false);
      // If we're in the game players list, go to game page
      if (players && socket.id in players) navigate('/game');
    });

    socket.on('countdown_tick', ({ timeLeft: t }) => setTimeLeft(t));

    socket.on('game_start', ({ players }) => {
      if (players && socket.id in players) navigate('/game');
    });

    socket.on('online_count', ({ count }) => setOnline(count));

    socket.on('chat_message', (msg) => {
      setChat(prev => [...prev.slice(-80), msg]);
    });

    return () => socket.disconnect();
  }, []);

  function toggleReady() {
    if (phase !== 'lobby_open') return;
    if (!amIEligible()) return;
    const newReady = !isReady;
    setIsReady(newReady);
    socketRef.current?.emit('set_ready', { ready: newReady });
  }

  function amIEligible() {
    return mySocketId.current && eligibleIds.includes(mySocketId.current);
  }

  function sendChat() {
    const msg = chatInput.trim();
    if (!msg || !socketRef.current?.connected) return;
    socketRef.current.emit('chat_message', { username: user.username, message: msg });
    setChatInput('');
  }

  const myQueueEntry = queue.find(p => p.socketId === mySocketId.current);
  const myPosition   = myQueueEntry?.position ?? null;
  const readyCount   = queue.filter(p => p.readied).length;
  const eligible     = amIEligible();

  function phaseMessage() {
    switch (phase) {
      case 'lobby_open':
        if (eligible)   return `🎯 Ready window open — ${timeLeft ?? ''}s — Press READY to join!`;
        if (myPosition) return `You are #${myPosition} in queue. Wait for your turn.`;
        return `Ready window open — ${timeLeft ?? ''}s`;
      case 'countdown': return `🚀 Game starting in ${timeLeft}s!`;
      case 'playing':   return `🔥 Game in progress — ${queue.length} waiting for next round`;
      case 'post_game': return `🏆 Round ended — next game in ${timeLeft}s`;
      default:          return `${readyCount} / ${queue.length} players in queue`;
    }
  }

  return (
    <div className="page-lobby">
      <VideoBackground overlayOpacity={0.72} />
      <div className="lobby-content">
        <h1 className="lobby-title">🌋 LOBBY</h1>

        {/* Pot */}
        {pot && pot.sol > 0 && (
          <div className="pot-display pot-lobby">
            <span className="pot-label">🏆 CURRENT POT</span>
            <span className="pot-amount">{Number(pot.sol).toFixed(4)} SOL</span>
            <span className="pot-sub">Split among survivors</span>
          </div>
        )}

        <div className={`phase-banner phase-${phase}`}>{phaseMessage()}</div>

        <div className="rule-banner">
          <span className="rule-label">CURRENT RULE</span>
          <span className="rule-name">{rule}</span>
        </div>

        {/* Ready button — only when lobby_open AND eligible */}
        {phase === 'lobby_open' && eligible && (
          <div className="ready-section">
            <button className={`btn-ready ${isReady ? 'is-ready' : ''}`} onClick={toggleReady}>
              {isReady ? '✅ READY!' : '⚡ READY UP'}
            </button>
            <p className="ready-hint">
              You have {timeLeft ?? '...'}s. If you don't ready up, your slot goes to next in queue.
            </p>
          </div>
        )}

        {phase === 'lobby_open' && !eligible && myPosition && (
          <div className="not-eligible-notice">
            You are <strong>#{myPosition}</strong> in queue.
            {myPosition <= 10
              ? ' You were selected — press READY!'
              : ` Wait for your turn — you'll be eligible when the current 10 finish.`
            }
          </div>
        )}

        {phase !== 'waiting' && phase !== 'lobby_open' && (
          <div className="in-progress-note">
            Game is running. You will join the next round automatically.
          </div>
        )}

        {/* Queue — first 10 are eligible this round */}
        <div className="queue-section">
          <div className="queue-label">
            Next Game Slots ({Math.min(readyCount, 10)} / 10 ready)
          </div>
          <div className="player-grid">
            {queue.slice(0, 10).map(p => (
              <div
                key={p.socketId}
                className={`player-card
                  ${p.socketId === mySocketId.current ? 'me' : ''}
                  ${p.readied ? 'ready' : ''}
                  ${eligibleIds.includes(p.socketId) ? 'eligible' : ''}
                `}
                style={{ '--pc': colorFor(p.username) }}
              >
                <div className="player-avatar-lg">{p.username.charAt(0).toUpperCase()}</div>
                <div className="player-card-name">{p.username}</div>
                <div className="player-card-status">
                  {p.readied ? '✅ Ready' : eligibleIds.includes(p.socketId) ? '⚡ Can ready' : '⏳ Waiting'}
                </div>
              </div>
            ))}
            {Array.from({ length: Math.max(0, 10 - queue.slice(0,10).length) }).map((_,i) => (
              <div key={`e${i}`} className="player-card empty">
                <div className="player-avatar-lg empty-slot">?</div>
                <div className="player-card-name muted">Empty</div>
                <div className="player-card-status muted">—</div>
              </div>
            ))}
          </div>

          {queue.length > 10 && (
            <div className="overflow-queue">
              <div className="overflow-label">Also in queue ({queue.length - 10})</div>
              <div className="overflow-list">
                {queue.slice(10).map(p => (
                  <span key={p.socketId} className={`overflow-name ${p.socketId === mySocketId.current ? 'me' : ''}`}>
                    #{p.position} {p.username}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chat */}
        <div className="lobby-chat">
          <div className="chat-feed" ref={chatFeedRef}>
            {chat.length === 0 && (
              <div className="chat-empty">No messages yet — say something!</div>
            )}
            {chat.map((m, i) => (
              <div key={i} className={`chat-msg ${m.system ? 'system' : ''}`}>
                {m.system ? (
                  <span className="chat-system">{m.message}</span>
                ) : (
                  <>
                    <span className="chat-user" style={{ color: colorFor(m.username) }}>
                      {m.username}:
                    </span>
                    {' '}
                    <span className="chat-text">{m.message}</span>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="chat-input-row">
            <input
              className="chat-input"
              placeholder="Say something..."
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
