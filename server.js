// server.js — Floor is Lava Game Server
// Deploy to Railway. Frontend (Vite) deploys to Vercel separately.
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

// ─── Firebase Admin ───────────────────────────────────────────────────────────
let db = null;
let FieldValue = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const fstore = await import('firebase-admin/firestore');
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
    db = fstore.getFirestore();
    FieldValue = fstore.FieldValue;
    console.log('✅ Firebase Admin connected');
  } catch (e) { console.warn('⚠️  Firebase Admin failed:', e.message); }
} else {
  console.warn('⚠️  No FIREBASE_SERVICE_ACCOUNT_JSON — persistence disabled');
}

// ─── Solana (optional — for pot distribution) ─────────────────────────────────
let solConnection = null, creatorKP = null, solReady = false;
if (process.env.SOLANA_RPC && process.env.CREATOR_PRIVATE_KEY) {
  try {
    const solana = await import('@solana/web3.js');
    const bs58   = await import('bs58');
    solConnection = new solana.Connection(process.env.SOLANA_RPC, 'confirmed');
    creatorKP     = solana.Keypair.fromSecretKey(bs58.default.decode(process.env.CREATOR_PRIVATE_KEY));
    solReady      = true;
    console.log('✅ Solana configured — pot distribution enabled');
  } catch (e) { console.warn('⚠️  Solana not available:', e.message); }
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
function randomRule() { const k = Object.keys(RULES); return k[Math.floor(Math.random()*k.length)]; }

// ─── Death messages ───────────────────────────────────────────────────────────
const DEATHS = [
  'failed the math check 🤡','jumped on the wrong number 💀','skill issue 📉',
  'math said no ❌','got eaten by lava 🌋','tried to be clever, wasn\'t 😬',
  'statistically eliminated 📊','lava called, they picked up 📞','bro can\'t count 🔢',
  'yikes 😵','too slow, too dead ⏱️','lava doesn\'t negotiate 🔥',
  'evaporated ⚗️','got mathed to death 🧮','the odds were not in their favour 🎲',
];
const randDeath = () => DEATHS[Math.floor(Math.random() * DEATHS.length)];

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_PLAYERS     = 10;
const TOTAL_STEPS     = 15;
const GAME_DURATION   = 90;
const NUMBER_INTERVAL = 1500;
const LAVA_INTERVAL   = 6;
const LOBBY_OPEN_SECS = 25;   // window for eligible players to press Ready
const COUNTDOWN_SECS  = 10;
const POST_GAME_SECS  = 20;

// ─── State ────────────────────────────────────────────────────────────────────
// Everyone not in active game sits in queue
const queue = new Map(); // socketId → { socketId, uid, username, walletAddress, readied }

// During lobby_open, only these socketIds can press Ready
let eligibleIds = new Set();

let game = {
  phase:       'waiting',   // waiting | lobby_open | countdown | playing | post_game
  players:     new Map(),
  rule:        randomRule(),
  currentNum:  null,
  lavaStep:    0,
  timeLeft:    GAME_DURATION,
  phaseEndsAt: 0,
  deaths:      [],
  gameId:      null,
};

// Recent chat history — sent to new joiners so they see context
const chatHistory = [];
const CHAT_HISTORY_MAX = 50;

let gameInterval   = null;
let numberInterval = null;
let phaseTimer     = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function numIsSafe(n)   { return n !== null && RULES[game.rule]?.check(n); }
function randomNum()    { return Math.floor(Math.random() * 100) + 1; }
function getAlive()     { return [...game.players.values()].filter(p => p.alive); }
function queueSnap()    { return [...queue.values()].map((p,i) => ({ socketId: p.socketId, username: p.username, readied: p.readied, position: i+1 })); }
function playersSnap()  { const o = {}; game.players.forEach((p,s)=>{ o[s]={...p}; }); return o; }

// ─── Phase Machine ────────────────────────────────────────────────────────────

// Called when server starts and after post_game ends
function openLobby() {
  clearInterval(phaseTimer);
  game.phase       = 'lobby_open';
  game.phaseEndsAt = Date.now() + LOBBY_OPEN_SECS * 1000;

  // First MAX_PLAYERS in queue are eligible to ready up
  const ordered = [...queue.values()];
  eligibleIds = new Set(ordered.slice(0, MAX_PLAYERS).map(p => p.socketId));

  // Reset readied state for everyone
  queue.forEach(p => { p.readied = false; });

  io.emit('phase_change', {
    phase:       'lobby_open',
    nextPhaseIn: LOBBY_OPEN_SECS,
    rule:        RULES[game.rule].name,
    eligibleIds: [...eligibleIds],
  });
  io.emit('queue_update', { queue: queueSnap() });

  let t = LOBBY_OPEN_SECS;
  phaseTimer = setInterval(() => {
    t--;
    io.emit('countdown_tick', { timeLeft: t });
    if (t <= 0) { clearInterval(phaseTimer); closeLobby(); }
  }, 1000);
}

function closeLobby() {
  const readied = [...queue.values()].filter(p => eligibleIds.has(p.socketId) && p.readied);

  if (readied.length === 0) {
    // Nobody readied — wait 15s then try again
    game.phase       = 'waiting';
    game.phaseEndsAt = Date.now() + 15 * 1000;
    io.emit('phase_change', { phase: 'waiting', nextPhaseIn: 15 });
    phaseTimer = setTimeout(openLobby, 15 * 1000);
    return;
  }

  // Move readied players into the game
  game.players.clear();
  game.gameId = `game_${Date.now()}`;
  readied.forEach(p => {
    queue.delete(p.socketId);
    game.players.set(p.socketId, {
      socketId: p.socketId, uid: p.uid, username: p.username,
      walletAddress: p.walletAddress, step: 0, alive: true,
    });
  });
  eligibleIds.clear();

  io.emit('queue_update', { queue: queueSnap() });
  startCountdown();
}

function startCountdown() {
  game.phase       = 'countdown';
  game.rule        = randomRule();
  game.deaths      = [];
  game.lavaStep    = 0;
  game.currentNum  = null;
  game.phaseEndsAt = Date.now() + COUNTDOWN_SECS * 1000;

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

  io.emit('game_start', { rule: RULES[game.rule].name, ruleKey: game.rule, players: playersSnap() });

  numberInterval = setInterval(() => {
    game.currentNum = randomNum();
    io.emit('number_tick', { number: game.currentNum, safe: numIsSafe(game.currentNum) });
  }, NUMBER_INTERVAL);

  let elapsed = 0;
  gameInterval = setInterval(() => {
    elapsed++;
    game.timeLeft = GAME_DURATION - elapsed;

    const newLava = Math.floor(elapsed / LAVA_INTERVAL);
    if (newLava > game.lavaStep) {
      game.lavaStep = newLava;
      game.players.forEach((p, sid) => {
        if (p.alive && p.step <= game.lavaStep) killPlayer(sid, p, 'lava');
      });
    }

    io.emit('game_tick', { timeLeft: game.timeLeft, lavaStep: game.lavaStep, players: playersSnap() });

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

  // Read current pot from Firestore
  let potLamports = 0, potSol = 0;
  if (db) {
    try {
      const potDoc = await db.doc('pot/current').get();
      if (potDoc.exists) {
        potLamports = potDoc.data().lamports || 0;
        potSol      = potDoc.data().sol || 0;
      }
    } catch {}
  }

  const sharePerSurvivor = survivors.length > 0 ? potLamports / survivors.length : 0;

  io.emit('game_end', {
    survivors:  survivors.map(p => ({ username: p.username, step: p.step, uid: p.uid })),
    deaths:     game.deaths.slice(-6),
    nextGameIn: POST_GAME_SECS,
    potSol:     potSol.toFixed(4),
    sharePerSurvivor: (sharePerSurvivor / 1e9).toFixed(4),
  });

  // Distribute SOL and record wins
  if (survivors.length > 0 && sharePerSurvivor > 0) {
    await distributePot(survivors, sharePerSurvivor, potLamports);
  } else if (db && survivors.length > 0) {
    // Record wins even with 0 pot (for stats)
    for (const s of survivors) {
      if (!s.uid) continue;
      try {
        await db.collection('wins').add({
          uid: s.uid, username: s.username, walletAddress: s.walletAddress || null,
          amountSol: 0, txHash: null, gameId: game.gameId,
          survivors: survivors.length, rule: RULES[game.rule].name,
          timestamp: new Date().toISOString(),
        });
        await db.doc(`users/${s.uid}`).set({
          username: s.username, wins: FieldValue.increment(1),
          totalGames: FieldValue.increment(1), lastWin: new Date().toISOString(),
        }, { merge: true });
      } catch (e) { console.error('Firestore win save error:', e.message); }
    }
  }

  // Return game players to queue as non-ready
  game.players.forEach(p => {
    if (io.sockets.sockets.get(p.socketId)) {
      queue.set(p.socketId, { socketId: p.socketId, uid: p.uid, username: p.username, walletAddress: p.walletAddress, readied: false });
    }
  });
  game.players.clear();

  phaseTimer = setTimeout(() => {
    io.emit('queue_update', { queue: queueSnap() });
    openLobby();
  }, POST_GAME_SECS * 1000);
}

// ─── SOL Distribution ────────────────────────────────────────────────────────
async function distributePot(survivors, shareLamports, totalLamports) {
  if (!solReady || !db) return;

  const { PublicKey, Transaction, SystemProgram, LAMPORTS_PER_SOL } = await import('@solana/web3.js');
  const txHashes = [];

  for (const s of survivors) {
    if (!s.walletAddress) continue;
    try {
      const toPubkey = new PublicKey(s.walletAddress);
      const tx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: creatorKP.publicKey,
          toPubkey,
          lamports: Math.floor(shareLamports),
        })
      );
      const { blockhash } = await solConnection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = creatorKP.publicKey;
      tx.sign(creatorKP);

      const sig = await solConnection.sendRawTransaction(tx.serialize());
      await solConnection.confirmTransaction(sig, 'confirmed');
      txHashes.push({ uid: s.uid, sig });
      console.log(`💸 Sent ${(shareLamports/LAMPORTS_PER_SOL).toFixed(4)} SOL to ${s.walletAddress} | tx: ${sig}`);
    } catch (e) { console.error(`Distribution to ${s.walletAddress} failed:`, e.message); }
  }

  // Record wins in Firestore
  for (const s of survivors) {
    if (!s.uid) continue;
    const txEntry = txHashes.find(t => t.uid === s.uid);
    try {
      await db.collection('wins').add({
        uid: s.uid, username: s.username, walletAddress: s.walletAddress || null,
        amountSol: shareLamports / 1e9, txHash: txEntry?.sig || null,
        gameId: game.gameId, survivors: survivors.length,
        rule: RULES[game.rule].name, timestamp: new Date().toISOString(),
      });
      await db.doc(`users/${s.uid}`).set({
        username: s.username, wins: FieldValue.increment(1),
        totalGames: FieldValue.increment(1), lastWin: new Date().toISOString(),
        totalEarned: FieldValue.increment(shareLamports / 1e9),
      }, { merge: true });
    } catch (e) { console.error('Firestore win save:', e.message); }
  }

  // Reset pot in Firestore
  try {
    await db.doc('pot/current').set({ lamports: 0, sol: 0, lastReset: new Date().toISOString() }, { merge: true });
  } catch {}
}

// ─── Socket Events ────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] ${socket.id}`);

  // Send current state + recent chat history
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
    eligibleIds: [...eligibleIds],
    chatHistory: chatHistory.slice(-20), // send last 20 messages to newcomer
  });

  // Join queue
  socket.on('join', ({ uid, username, walletAddress }) => {
    if (!username) return;
    queue.set(socket.id, {
      socketId: socket.id, uid: uid || null,
      username, walletAddress: walletAddress || null, readied: false,
    });
    io.emit('queue_update',  { queue: queueSnap() });
    io.emit('online_count',  { count: io.engine.clientsCount });
  });

  // Ready up — ONLY allowed during lobby_open AND if in eligible set
  socket.on('set_ready', ({ ready }) => {
    if (game.phase !== 'lobby_open') return;
    if (!eligibleIds.has(socket.id)) return; // not their turn
    const p = queue.get(socket.id);
    if (!p) return;
    p.readied = !!ready;
    io.emit('queue_update', { queue: queueSnap() });
  });

  // Jump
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

  // Chat — server validates, broadcasts, persists
  const cooldown = new Map();
  socket.on('chat_message', ({ username, message }) => {
    if (!username || !message) return;
    const now = Date.now();
    if (now - (cooldown.get(socket.id) || 0) < 1200) return; // 1.2s cooldown
    cooldown.set(socket.id, now);

    const clean = String(message).slice(0, 120).trim();
    if (!clean) return;

    const msg = {
      username: String(username).slice(0, 24),
      message:  clean,
      timestamp: now,
      socketId:  socket.id,
    };

    // Keep in memory history
    chatHistory.push(msg);
    if (chatHistory.length > CHAT_HISTORY_MAX) chatHistory.shift();

    // Broadcast to ALL clients
    io.emit('chat_message', msg);

    // Persist to Firestore (best-effort)
    if (db) {
      db.collection('messages').add({ ...msg, socketId: undefined }).catch(() => {});
    }
  });

  socket.on('disconnect', () => {
    queue.delete(socket.id);
    eligibleIds.delete(socket.id);
    const gp = game.players.get(socket.id);
    if (gp) { gp.alive = false; game.players.delete(socket.id); }
    io.emit('queue_update',  { queue: queueSnap() });
    io.emit('online_count',  { count: io.engine.clientsCount });
    console.log(`[-] ${socket.id}`);
  });
});

// ─── REST API ─────────────────────────────────────────────────────────────────
app.get('/api/stats', (_req, res) => {
  res.json({
    online:      io.engine.clientsCount,
    phase:       game.phase,
    rule:        RULES[game.rule].name,
    timeLeft:    Math.max(0, game.timeLeft),
    inGame:      game.players.size,
    waiting:     queue.size,
    phaseEndsAt: game.phaseEndsAt,
  });
});

app.get('/api/pot', async (_req, res) => {
  if (!db) return res.json({ lamports: 0, sol: 0 });
  try {
    const doc = await db.doc('pot/current').get();
    if (!doc.exists) return res.json({ lamports: 0, sol: 0 });
    res.json(doc.data());
  } catch { res.json({ lamports: 0, sol: 0 }); }
});

app.get('/api/leaderboard', async (_req, res) => {
  if (!db) return res.json([]);
  try {
    const snap = await db.collection('users').orderBy('wins','desc').limit(50).get();
    res.json(snap.docs.map(d => ({ uid: d.id, ...d.data() })));
  } catch { res.json([]); }
});

app.get('/api/wins/:uid', async (req, res) => {
  if (!db) return res.json([]);
  try {
    const snap = await db.collection('wins')
      .where('uid', '==', req.params.uid)
      .orderBy('timestamp', 'desc')
      .limit(50)
      .get();
    res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  } catch { res.json([]); }
});

// ─── Start server + open first lobby ─────────────────────────────────────────
httpServer.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║  🌋  THE FLOOR IS LAVA - SERVER 🌋  ║
║  http://localhost:${PORT}              ║
╚══════════════════════════════════════╝`);
  // Open first lobby after 5 seconds to let players connect
  setTimeout(openLobby, 5000);
});
