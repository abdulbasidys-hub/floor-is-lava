import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import VideoBackground from '../components/VideoBackground.jsx';

const SERVER = import.meta.env.VITE_SERVER_URL || '';

const TOKEN_COLORS = ['#FF4500','#00FF88','#FFD700','#FF69B4','#00BFFF','#9B59B6','#F39C12','#1ABC9C'];
function colorFor(username) {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (Math.imul(31, h) + username.charCodeAt(i)) | 0;
  return TOKEN_COLORS[Math.abs(h) % TOKEN_COLORS.length];
}

export default function Lobby() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const socketRef = useRef(null);

  const [phase, setPhase]       = useState('waiting');
  const [players, setPlayers]   = useState({});
  const [rule, setRule]         = useState('...');
  const [timeLeft, setTimeLeft] = useState(null);
  const [chat, setChat]         = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [online, setOnline]     = useState(0);

  useEffect(() => {
    const socket = io(SERVER, { transports: ['websocket','polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join', { uid: user.uid, username: user.username });
    });

    socket.on('server_state', (state) => {
      setPhase(state.phase);
      setRule(state.rule);
      setPlayers(state.players || {});
      setOnline(state.online);
      if (state.timeLeft) setTimeLeft(state.timeLeft);
    });

    socket.on('phase_change', ({ phase, nextPhaseIn, rule }) => {
      setPhase(phase);
      if (rule) setRule(rule);
      if (nextPhaseIn) setTimeLeft(nextPhaseIn);
    });

    socket.on('countdown_tick', ({ timeLeft }) => setTimeLeft(timeLeft));

    socket.on('game_start', () => {
      navigate('/game', { state: { socketId: socket.id } });
    });

    socket.on('player_joined', ({ username }) => {
      setChat(c => [...c.slice(-50), { system: true, message: `${username} entered the arena 🌋` }]);
    });

    socket.on('player_left', ({ username }) => {
      setChat(c => [...c.slice(-50), { system: true, message: `${username} left` }]);
    });

    socket.on('online_count', ({ count }) => setOnline(count));

    socket.on('chat_message', (msg) => {
      setChat(c => [...c.slice(-80), msg]);
    });

    return () => socket.disconnect();
  }, []);

  function sendChat() {
    const msg = chatInput.trim();
    if (!msg || !socketRef.current) return;
    socketRef.current.emit('chat_message', { username: user.username, message: msg });
    setChatInput('');
  }

  const playerList = Object.values(players);

  return (
    <div className="page-lobby">
      <VideoBackground overlayOpacity={0.7} />

      <div className="lobby-content">
        <h1 className="lobby-title">WAITING ROOM</h1>

        {/* Phase banner */}
        <div className={`phase-banner phase-${phase}`}>
          {phase === 'waiting' && `⏳ Waiting for players... (${online} online)`}
          {phase === 'countdown' && `🚀 Game starting in ${timeLeft}s — GET READY!`}
          {phase === 'playing' && `🔥 Game in progress — next round in ${timeLeft}s`}
          {phase === 'post_game' && `🏆 Round ended — next in ${timeLeft}s`}
        </div>

        {/* Current rule */}
        <div className="rule-banner">
          <span className="rule-label">THIS ROUND'S RULE</span>
          <span className="rule-name">{rule}</span>
        </div>

        {/* Player grid */}
        <div className="player-grid">
          {playerList.map((p) => (
            <div
              key={p.socketId}
              className={`player-card ${p.username === user.username ? 'me' : ''}`}
              style={{ '--player-color': colorFor(p.username) }}
            >
              <div className="player-avatar-lg">{p.username.charAt(0).toUpperCase()}</div>
              <div className="player-card-name">{p.username}</div>
              <div className="player-card-status">
                {p.username === user.username ? '⭐ You' : '👤 Player'}
              </div>
            </div>
          ))}
          {playerList.length === 0 && (
            <div className="empty-lobby">No players yet — share the link!</div>
          )}
        </div>

        {/* Chat */}
        <div className="lobby-chat">
          <div className="chat-feed" id="chat-feed">
            {chat.map((m, i) => (
              <div key={i} className={`chat-msg ${m.system ? 'system' : ''}`}>
                {m.system ? (
                  <span className="chat-system">{m.message}</span>
                ) : (
                  <>
                    <span className="chat-user" style={{ color: colorFor(m.username) }}>
                      {m.username}:
                    </span>
                    {' '}<span className="chat-text">{m.message}</span>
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
      </div>
    </div>
  );
}
