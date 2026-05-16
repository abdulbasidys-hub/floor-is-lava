// server.js — Floor is Lava Game Server
// Deploy to Railway. Frontend deploys to Vercel separately.
import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const io = new Server(httpServer, {
  cors: { origin: [CLIENT_URL, 'http://localhost:3000'], methods: ['GET','POST'] }
});

app.use(cors({ origin: [CLIENT_URL, 'http://localhost:3000'] }));
app.use(express.json());

// ─── Firebase Admin (optional — for leaderboard) ────────────────────────────
let db = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    initializeApp({ credential: cert(sa) });
    db = getFirestore();
    console.log('✅ Firebase Admin connected');
  } catch (e) {
    console.warn('⚠️  Firebase Admin failed:', e.message);
  }
} else {
  console.warn('⚠️  No FIREBASE_SERVICE_ACCOUNT_JSON — leaderboard disabled');
}

// ─── Math Rules ──────────────────────────────────────────────────────────────
const RULES = {
  even:           { name: 'Even Numbers Only',      check: n => n % 2 === 0 },
  odd:            { name: 'Odd Numbers Only',       check: n => n % 2 !== 0 },
  prime:          { name: 'Prime Numbers Only',     check: isPrime },
  mult3:          { name: 'Multiples of 3',         check: n => n % 3 === 0 },
  mult4:          { name: 'Multiples of 4',         check: n => n % 4 === 0 },
  mult5:          { name: 'Multiples of 5',         check: n => n % 5 === 0 },
  fibonacci:      { name: 'Fibonacci Numbers Only', check: isFib },
  no7s:           { name: 'No 7s Allowed',          check: n => !String(n).includes('7') },
  perfectSquares: { name: 'Perfect Squares Only',   check: n => Number.isInteger(Math.sqrt(n)) },
  below50:        { name: 'Below 50 Only',          check: n => n < 50 },
};

function isPrime(n) {
  if (n < 2) return false;
  for (let i = 2; i <= Math.sqrt(n); i++) if (n % i === 0) return false;
  return true;
}
function isFib(n) {
  const fib = [1,1,2,3,5,8,13,21,34,55,89];
  return fib.includes(n);
}
function randomRule() {
  const keys = Object.keys(RULES);
  return keys[Math.floor(Math.random() * keys.length)];
}
function getSafeIds(ruleKey) {
  const rule = RULES[ruleKey];
  const ids = [];
  for (let i = 1; i <= 100; i++) if (rule.check(i)) ids.push(i);
  return ids;
}

// ─── Death Messages ──────────────────────────────────────────────────────────
const DEATH_MSGS = [
  'got roasted by lava 🔥', 'failed the math check 🤡', 'skill issue 💀',
  'got dunked on by mathematics 📉', 'tried touching lava (why?) 🌋',
  'forgot how to count 🔢', 'math said no ❌', 'statistically eliminated 📊',
  'did not survive the vibe check 💀', 'the floor was indeed lava 🫠',
  'bro thought they could math 💔', 'number blindness claimed another 👓',
  'lava called, they picked up 📞', 'too hot to handle 🥵',
  'evaporated by incorrect math ⚗️', 'yikes 😬', 'gone like a wrong answer 📝',
  'got zero on the math test of life 🎓', 'the odds were not in their favour 🎲',
  'got mathed to death 🧮', 'lava said no 🚫', 'gravity + lava = dead ⬇️',
  'touched the wrong platform 🫢',
];
const randDeath = () => DEATH_MSGS[Math.floor(Math.random() * DEATH_MSGS.length)];

// ─── Game State ───────────────────────────────────────────────────────────────
const GAME_DURATION   = 60;   // seconds
const COUNTDOWN_SECS  = 10;   // wait before game starts
const POST_GAME_SECS  = 30;   // wait after game ends
const COLS = 10, ROWS = 10, TOTAL = 100;

let phase        = 'waiting';  // waiting | countdown | playing | post_game
let phaseEndsAt  = 0;
let currentRule  = randomRule();
let safeIds      = getSafeIds(currentRule);
let lavaLevel    = 0;
let gameTimer    = null;
let phaseTimer   = null;
let gameDeaths   = [];         // [{uid, username, deathMsg, platformId}]

// players: Map<socketId, {uid, username, platformId, alive, row, col}>
const players = new Map();

function getPlayerCount()  { return players.size; }
function getAlivePlayers() { return [...players.values()].filter(p => p.alive); }

function platformToRowCol(id) {
  const idx = id - 1;
  return { row: Math.floor(idx / COLS), col: idx % COLS };
}

// ─── Phase Control ────────────────────────────────────────────────────────────
function startCountdown() {
  if (phase === 'countdown' || phase === 'playing') return;
  phase = 'countdown';
  phaseEndsAt = Date.now() + COUNTDOWN_SECS * 1000;
  currentRule = randomRule();
  safeIds = getSafeIds(currentRule);
  lavaLevel = 0;
  gameDeaths = [];

  io.emit('phase_change', {
    phase, nextPhaseIn: COUNTDOWN_SECS,
    rule: RULES[currentRule].name, safeIds,
  });

  let t = COUNTDOWN_SECS;
  phaseTimer = setInterval(() => {
    t--;
    io.emit('countdown_tick', { timeLeft: t });
    if (t <= 0) {
      clearInterval(phaseTimer);
      startGame();
    }
  }, 1000);
}

function startGame() {
  phase = 'playing';
  phaseEndsAt = Date.now() + GAME_DURATION * 1000;
  lavaLevel = 0;

  // Assign all connected players to platform 1 (bottom-left) to start
  players.forEach((p, sid) => {
    p.platformId = 1;
    p.row = 0;
    p.col = 0;
    p.alive = true;
  });

  io.emit('game_start', {
    rule: RULES[currentRule].name, safeIds,
    players: Object.fromEntries(players),
  });

  let elapsed = 0;
  gameTimer = setInterval(() => {
    elapsed++;
    lavaLevel = Math.floor((elapsed / GAME_DURATION) * TOTAL);
    const lavaRow = Math.floor(lavaLevel / COLS);
    const timeLeft = GAME_DURATION - elapsed;

    // Kill players in lava
    players.forEach((p, sid) => {
      if (!p.alive) return;
      if (p.row < lavaRow) {
        killPlayer(sid, p, 'lava');
      }
    });

    io.emit('game_tick', {
      timeLeft, lavaLevel, safeIds,
      players: Object.fromEntries(players),
    });

    if (timeLeft <= 0 || getAlivePlayers().length === 0) {
      clearInterval(gameTimer);
      endGame();
    }
  }, 1000);
}

function killPlayer(sid, p, reason) {
  if (!p.alive) return;
  p.alive = false;
  const deathMsg = randDeath();
  const deathInfo = { socketId: sid, username: p.username, deathMsg, platformId: p.platformId, reason };
  gameDeaths.push(deathInfo);
  io.emit('player_died', deathInfo);
}

function endGame() {
  phase = 'post_game';
  const winners = getAlivePlayers().sort((a,b) => b.row - a.row || b.col - a.col).slice(0, 3);
  const deaths  = gameDeaths.slice(-8);

  io.emit('game_end', { winners: winners.map(p => ({ username: p.username, platform: p.platformId })), deaths, nextGameIn: POST_GAME_SECS });

  // Save to Firestore if available
  if (db && winners.length > 0) {
    const { FieldValue } = await import('firebase-admin/firestore').catch(()=>({}));
    winners.forEach(async (w, i) => {
      if (!w.uid) return;
      try {
        await db.doc(`users/${w.uid}`).set({
          wins: FieldValue?.increment(1) ?? 0,
          totalGames: FieldValue?.increment(1) ?? 0,
          lastWin: new Date().toISOString(),
          username: w.username,
        }, { merge: true });
      } catch {}
    });
  }

  phaseTimer = setTimeout(() => {
    io.emit('phase_change', { phase: 'waiting', nextPhaseIn: 5 });
    phase = 'waiting';
    setTimeout(() => {
      if (players.size >= 2) startCountdown();
    }, 5000);
  }, POST_GAME_SECS * 1000);
}

// ─── Leaderboard API ──────────────────────────────────────────────────────────
app.get('/api/leaderboard', async (req, res) => {
  if (!db) return res.json([]);
  try {
    const snap = await db.collection('users').orderBy('wins','desc').limit(50).get();
    const data = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    res.json(data);
  } catch (e) {
    res.json([]);
  }
});

app.get('/api/stats', (req, res) => {
  res.json({
    online: players.size,
    alive: getAlivePlayers().length,
    phase,
    rule: RULES[currentRule].name,
    timeLeft: Math.max(0, Math.round((phaseEndsAt - Date.now()) / 1000)),
  });
});

// ─── Socket Events ────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] ${socket.id}`);

  socket.emit('server_state', {
    phase,
    rule: RULES[currentRule].name,
    safeIds,
    lavaLevel,
    players: Object.fromEntries(players),
    online: players.size,
    timeLeft: Math.max(0, Math.round((phaseEndsAt - Date.now()) / 1000)),
  });

  // Join game
  socket.on('join', ({ uid, username }) => {
    if (!username) return socket.emit('error_msg', { message: 'Username required' });

    const { row, col } = platformToRowCol(1);
    players.set(socket.id, { socketId: socket.id, uid: uid || null, username, platformId: 1, row, col, alive: phase === 'playing' });

    io.emit('online_count', { count: players.size });
    io.emit('player_joined', { socketId: socket.id, username });

    if (phase === 'waiting' && players.size >= 2) {
      setTimeout(startCountdown, 2000);
    }
  });

  // Move
  socket.on('player_move', ({ platformId }) => {
    if (phase !== 'playing') return;
    const p = players.get(socket.id);
    if (!p || !p.alive) return;
    if (!Number.isInteger(platformId) || platformId < 1 || platformId > TOTAL) return;

    const { row: newRow, col: newCol } = platformToRowCol(platformId);
    const rowDiff = newRow - p.row;
    const colDiff = Math.abs(newCol - p.col);

    // Anti-cheat
    if (rowDiff > 2 || rowDiff < -1 || colDiff > 3) {
      return socket.emit('error_msg', { message: 'Illegal move!' });
    }

    const lavaRow = Math.floor(lavaLevel / COLS);
    if (newRow < lavaRow) {
      return killPlayer(socket.id, p, 'lava');
    }

    if (!safeIds.includes(platformId)) {
      p.platformId = platformId; p.row = newRow; p.col = newCol;
      killPlayer(socket.id, p, `violates rule: ${RULES[currentRule].name}`);
      return;
    }

    p.platformId = platformId; p.row = newRow; p.col = newCol;
    io.emit('player_moved', { socketId: socket.id, username: p.username, platformId });
  });

  // Chat
  const chatCooldown = new Map();
  socket.on('chat_message', ({ username, message }) => {
    const now = Date.now();
    const last = chatCooldown.get(socket.id) || 0;
    if (now - last < 1500) return;
    chatCooldown.set(socket.id, now);
    const clean = String(message).slice(0, 120).trim();
    if (!clean) return;
    io.emit('chat_message', { username: String(username).slice(0,20), message: clean, timestamp: now });
  });

  socket.on('disconnect', () => {
    const p = players.get(socket.id);
    players.delete(socket.id);
    if (p) io.emit('player_left', { socketId: socket.id, username: p.username });
    io.emit('online_count', { count: players.size });
    console.log(`[-] ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║  🌋  THE FLOOR IS LAVA - SERVER 🌋  ║
║  http://localhost:${PORT}              ║
╚══════════════════════════════════════╝`);
});
