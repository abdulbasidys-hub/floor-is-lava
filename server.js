// server.js — Floor is Lava | Staircase Edition
import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app        = express();
const httpServer = createServer(app);
const PORT       = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const io = new Server(httpServer, {
  cors: { origin: [CLIENT_URL, 'http://localhost:3000'], methods: ['GET','POST'] },
});

app.use(cors({ origin: [CLIENT_URL, 'http://localhost:3000'] }));
app.use(express.json());

// ─── Firebase Admin (optional) ───────────────────────────────────────────────
let db = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore }        = await import('firebase-admin/firestore');
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
    db = getFirestore();
    console.log('✅ Firebase Admin connected');
  } catch (e) {
    console.warn('⚠️  Firebase Admin failed:', e.message);
  }
}

// ─── Math Rules ───────────────────────────────────────────────────────────────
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
function isFib(n) { return [1,2,3,5,8,13,21,34,55,89].includes(n); }
function randomRule() {
  const keys = Object.keys(RULES);
  return keys[Math.floor(Math.random() * keys.length)];
}

// ─── Death Messages ───────────────────────────────────────────────────────────
const DEATH_MSGS = [
  'failed the math check 🤡','jumped on the wrong number 💀',
  'skill issue 📉','math said no ❌','got eaten by lava 🌋',
  'tried to be clever, wasn\'t 😬','statistically eliminated 📊',
  'lava called, they picked up 📞','bro can\'t count 🔢',
  'yikes 😵','too slow, too dead ⏱️','lava doesn\'t negotiate 🔥',
  'number blindness claimed another 👓','evaporated ⚗️',
  'got mathed to death 🧮','the odds were not in their favour 🎲',
];
const randDeath = () => DEATH_MSGS[Math.floor(Math.random() * DEATH_MSGS.length)];

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_PLAYERS     = 10;
const TOTAL_STEPS     = 15;
const GAME_DURATION   = 90;   // seconds
const NUMBER_INTERVAL = 1500; // ms — how fast numbers cycle
const LAVA_INTERVAL   = 6;    // seconds per lava step rise
const POST_GAME_SECS  = 20;
const COUNTDOWN_SECS  = 10;

// ─── State ────────────────────────────────────────────────────────────────────
// Waiting queue: everyone not in an active game
const waitingQueue = new Map(); // socketId → { socketId, uid, username, ready }

let game = {
  phase:       'waiting',
  players:     new Map(),   // socketId → { socketId, uid, username, step, alive }
  rule:        randomRule(),
  currentNum:  null,
  lavaStep:    0,
  timeLeft:    GAME_DURATION,
  phaseEndsAt: 0,
  deaths:      [],
};

let gameInterval   = null;
let numberInterval = null;
let phaseTimer     = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function numIsSafe(num) {
  return num !== null && RULES[game.rule]?.check(num);
}
function randomNum()    { return Math.floor(Math.random() * 100) + 1; }
function getAlive()     { return [...game.players.values()].filter(p => p.alive); }
function queueSnap()    { return [...waitingQueue.values()].map(p => ({ socketId: p.socketId, username: p.username, ready: p.ready })); }
function playersSnap()  {
  const obj = {};
  game.players.forEach((p, sid) => { obj[sid] = { ...p }; });
  return obj;
}

// ─── Game Flow ────────────────────────────────────────────────────────────────
function tryStart() {
  if (game.phase !== 'waiting') return;
  const ready = [...waitingQueue.values()].filter(p => p.ready);
  if (ready.length === 0) return;

  const selected = ready.slice(0, MAX_PLAYERS);

  game.players.clear();
  selected.forEach(p => {
    waitingQueue.delete(p.socketId);
    game.players.set(p.socketId, {
      socketId: p.socketId, uid: p.uid, username: p.username,
      step: 0, alive: true,
    });
  });

  game.phase       = 'countdown';
  game.rule        = randomRule();
  game.deaths      = [];
  game.lavaStep    = 0;
  game.currentNum  = null;
  game.phaseEndsAt = Date.now() + COUNTDOWN_SECS * 1000;

  io.emit('queue_update',  { queue: queueSnap() });
  io.emit('phase_change', {
    phase: 'countdown', nextPhaseIn: COUNTDOWN_SECS,
    rule: RULES[game.rule].name, ruleKey: game.rule,
    players: playersSnap(),
  });

  let t = COUNTDOWN_SECS;
  phaseTimer = setInterval(() => {
    t--;
    io.emit('countdown_tick', { timeLeft: t });
    if (t <= 0) { clearInterval(phaseTimer); startGame(); }
  }, 1000);
}

function startGame() {
  game.phase       = 'playing';
  game.timeLeft    = GAME_DURATION;
  game.lavaStep    = 0;
  game.phaseEndsAt = Date.now() + GAME_DURATION * 1000;

  io.emit('game_start', {
    rule: RULES[game.rule].name, ruleKey: game.rule,
    players: playersSnap(),
  });

  // Numbers cycle every NUMBER_INTERVAL ms
  numberInterval = setInterval(() => {
    game.currentNum = randomNum();
    const safe = numIsSafe(game.currentNum);
    io.emit('number_tick', { number: game.currentNum, safe });
  }, NUMBER_INTERVAL);

  // Game tick — every second
  let elapsed = 0;
  gameInterval = setInterval(() => {
    elapsed++;
    game.timeLeft = GAME_DURATION - elapsed;

    // Lava rises every LAVA_INTERVAL seconds
    const newLava = Math.floor(elapsed / LAVA_INTERVAL);
    if (newLava > game.lavaStep) {
      game.lavaStep = newLava;
      game.players.forEach((p, sid) => {
        if (p.alive && p.step <= game.lavaStep) killPlayer(sid, p, 'lava');
      });
    }

    io.emit('game_tick', {
      timeLeft: game.timeLeft,
      lavaStep: game.lavaStep,
      players:  playersSnap(),
    });

    if (game.timeLeft <= 0 || getAlive().length === 0) {
      clearInterval(gameInterval);
      clearInterval(numberInterval);
      endGame();
    }
  }, 1000);
}

function killPlayer(sid, p, reason) {
  if (!p.alive) return;
  p.alive = false;
  const deathMsg = randDeath();
  game.deaths.push({ socketId: sid, username: p.username, deathMsg, step: p.step });
  io.emit('player_died', { socketId: sid, username: p.username, deathMsg, step: p.step, reason });
}

async function endGame() {
  const survivors = getAlive().sort((a,b) => b.step - a.step);
  game.phase = 'post_game';

  io.emit('game_end', {
    survivors:  survivors.map(p => ({ username: p.username, step: p.step, uid: p.uid })),
    deaths:     game.deaths.slice(-6),
    nextGameIn: POST_GAME_SECS,
  });

  // Save survivors to Firestore
  if (db) {
    for (const s of survivors) {
      if (!s.uid) continue;
      try {
        const { FieldValue } = await import('firebase-admin/firestore');
        await db.doc(`users/${s.uid}`).set({
          username: s.username,
          wins:       FieldValue.increment(1),
          totalGames: FieldValue.increment(1),
          lastWin:    new Date().toISOString(),
        }, { merge: true });
      } catch {}
    }
  }

  // Return game players to waiting queue as non-ready
  game.players.forEach(p => {
    if (io.sockets.sockets.get(p.socketId)) {
      waitingQueue.set(p.socketId, { socketId: p.socketId, uid: p.uid, username: p.username, ready: false });
    }
  });
  game.players.clear();

  phaseTimer = setTimeout(() => {
    game.phase = 'waiting';
    io.emit('phase_change', { phase: 'waiting', nextPhaseIn: 0 });
    io.emit('queue_update', { queue: queueSnap() });
  }, POST_GAME_SECS * 1000);
}

// ─── Socket Events ────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] ${socket.id}`);

  socket.emit('server_state', {
    phase:       game.phase,
    rule:        RULES[game.rule].name,
    ruleKey:     game.rule,
    lavaStep:    game.lavaStep,
    timeLeft:    game.timeLeft,
    players:     playersSnap(),
    queue:       queueSnap(),
    online:      io.engine.clientsCount,
    phaseEndsAt: game.phaseEndsAt,
  });

  socket.on('join', ({ uid, username }) => {
    if (!username) return;
    waitingQueue.set(socket.id, { socketId: socket.id, uid: uid||null, username, ready: false });
    io.emit('queue_update',  { queue: queueSnap() });
    io.emit('online_count',  { count: io.engine.clientsCount });
  });

  socket.on('set_ready', ({ ready }) => {
    const p = waitingQueue.get(socket.id);
    if (!p || game.phase !== 'waiting') return;
    p.ready = !!ready;
    io.emit('queue_update', { queue: queueSnap() });

    // Attempt start after short delay (let others ready up)
    const readyCount = [...waitingQueue.values()].filter(x => x.ready).length;
    if (readyCount >= 1) {
      clearTimeout(phaseTimer);
      phaseTimer = setTimeout(() => {
        if (game.phase === 'waiting') tryStart();
      }, 3000);
    }
  });

  // Player taps JUMP
  socket.on('jump', () => {
    if (game.phase !== 'playing') return;
    const p = game.players.get(socket.id);
    if (!p || !p.alive) return;
    if (game.currentNum === null) return;

    if (!numIsSafe(game.currentNum)) {
      killPlayer(socket.id, p, `jumped on unsafe number ${game.currentNum}`);
      return;
    }

    if (p.step < TOTAL_STEPS - 1) {
      p.step++;
      io.emit('player_jumped', { socketId: socket.id, username: p.username, step: p.step });
    }
  });

  const cooldown = new Map();
  socket.on('chat_message', ({ username, message }) => {
    const now = Date.now();
    if (now - (cooldown.get(socket.id)||0) < 1500) return;
    cooldown.set(socket.id, now);
    const clean = String(message).slice(0,120).trim();
    if (!clean) return;
    io.emit('chat_message', { username: String(username).slice(0,20), message: clean, timestamp: now });
  });

  socket.on('disconnect', () => {
    waitingQueue.delete(socket.id);
    const gp = game.players.get(socket.id);
    if (gp) { gp.alive = false; game.players.delete(socket.id); }
    io.emit('queue_update', { queue: queueSnap() });
    io.emit('online_count',  { count: io.engine.clientsCount });
    console.log(`[-] ${socket.id}`);
  });
});

// ─── REST ─────────────────────────────────────────────────────────────────────
app.get('/api/stats', (_req, res) => {
  res.json({
    online:      io.engine.clientsCount,
    phase:       game.phase,
    rule:        RULES[game.rule].name,
    timeLeft:    Math.max(0, game.timeLeft),
    inGame:      game.players.size,
    waiting:     waitingQueue.size,
    phaseEndsAt: game.phaseEndsAt,
  });
});

app.get('/api/leaderboard', async (_req, res) => {
  if (!db) return res.json([]);
  try {
    const snap = await db.collection('users').orderBy('wins','desc').limit(50).get();
    res.json(snap.docs.map(d => ({ uid: d.id, ...d.data() })));
  } catch { res.json([]); }
});

httpServer.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║  🌋  THE FLOOR IS LAVA - SERVER 🌋  ║
║  http://localhost:${PORT}              ║
╚══════════════════════════════════════╝`);
});
