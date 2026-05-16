// claimFees.js — Auto-claims creator fees from pump.fun and PumpSwap every 30s
// Run this as a SEPARATE process on Railway alongside server.js
// Railway start command: node claimFees.js
//
// What it does:
//   1. Every 30s, builds a claim instruction for pump.fun creator vault
//   2. Every 30s, builds a claim instruction for PumpSwap (Raydium) creator vault
//   3. Sends transactions, stores accumulated pot balance in Firestore
//
// Firestore path: /pot/current { lamports, sol, lastClaimed, lastTx }

import 'dotenv/config';
import cron from 'node-cron';
import {
  Connection, Keypair, PublicKey, Transaction,
  TransactionInstruction, SystemProgram, LAMPORTS_PER_SOL
} from '@solana/web3.js';
import bs58 from 'bs58';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

// ─── Validate env ────────────────────────────────────────────────────────────
const REQUIRED = ['TOKEN_CA','CREATOR_WALLET','CREATOR_PRIVATE_KEY','SOLANA_RPC','FIREBASE_SERVICE_ACCOUNT_JSON'];
const missing  = REQUIRED.filter(k => !process.env[k]);
if (missing.length > 0) {
  console.error('❌ Missing env vars:', missing.join(', '));
  process.exit(1);
}

const MIN_CLAIM = parseInt(process.env.MIN_CLAIM_LAMPORTS || '1000000', 10);

// ─── Firebase Admin ───────────────────────────────────────────────────────────
if (!getApps().length) {
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
}
const db = getFirestore();

// ─── Solana Setup ─────────────────────────────────────────────────────────────
const connection = new Connection(process.env.SOLANA_RPC, 'confirmed');
const creatorKP  = Keypair.fromSecretKey(bs58.decode(process.env.CREATOR_PRIVATE_KEY));
const TOKEN_CA   = new PublicKey(process.env.TOKEN_CA);
const CREATOR    = new PublicKey(process.env.CREATOR_WALLET);

// Verify key matches wallet
if (creatorKP.publicKey.toBase58() !== CREATOR.toBase58()) {
  console.error('❌ Key mismatch! CREATOR_PRIVATE_KEY does not match CREATOR_WALLET');
  process.exit(1);
}
console.log('✅ Wallet:', CREATOR.toBase58());

// ─── Program IDs ──────────────────────────────────────────────────────────────
const PUMP_PROGRAM     = new PublicKey('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P');
const PUMPSWAP_PROGRAM = new PublicKey('pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA');

// ─── Discriminators ───────────────────────────────────────────────────────────
const PUMP_DISCRIMINATOR     = Buffer.from([20, 22, 86, 123, 198, 28, 219, 132]);
const PUMPSWAP_DISCRIMINATOR = Buffer.from([160, 57, 89, 42, 181, 139, 43, 66]);

// ─── PDA helpers ──────────────────────────────────────────────────────────────
async function getPumpVault() {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('creator-vault'), CREATOR.toBytes()],
    PUMP_PROGRAM
  );
  return pda;
}

async function getPumpSwapVault() {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('creator_vault'), CREATOR.toBytes()],
    PUMPSWAP_PROGRAM
  );
  return pda;
}

async function getEventAuthority(program) {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('__event_authority')],
    program
  );
  return pda;
}

// ─── Retry wrapper ────────────────────────────────────────────────────────────
async function withRetry(fn, label, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    try { return await fn(); }
    catch (e) {
      if (i === retries) throw e;
      console.warn(`[${label}] retry ${i+1}/${retries}:`, e.message);
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

// ─── Claim from pump.fun ──────────────────────────────────────────────────────
async function claimPump() {
  const vault = await getPumpVault();
  const eventAuth = await getEventAuthority(PUMP_PROGRAM);

  const balance = await withRetry(
    () => connection.getBalance(vault),
    'pump.getBalance'
  );
  if (balance < MIN_CLAIM) {
    console.log(`[pump.fun] vault balance ${balance} lamports < minimum, skipping`);
    return 0;
  }

  const ix = new TransactionInstruction({
    programId: PUMP_PROGRAM,
    keys: [
      { pubkey: CREATOR,       isSigner: true,  isWritable: true  },
      { pubkey: vault,         isSigner: false, isWritable: true  },
      { pubkey: eventAuth,     isSigner: false, isWritable: false },
      { pubkey: PUMP_PROGRAM,  isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: PUMP_DISCRIMINATOR,
  });

  const tx = new Transaction().add(ix);
  const { blockhash } = await withRetry(
    () => connection.getLatestBlockhash(),
    'pump.blockhash'
  );
  tx.recentBlockhash = blockhash;
  tx.feePayer = creatorKP.publicKey;
  tx.sign(creatorKP);

  const sig = await withRetry(
    () => connection.sendRawTransaction(tx.serialize(), { skipPreflight: false }),
    'pump.send'
  );
  await connection.confirmTransaction(sig, 'confirmed');

  const claimed = balance; // approximate — vault should be empty now
  console.log(`[pump.fun] ✅ Claimed ~${(claimed / LAMPORTS_PER_SOL).toFixed(4)} SOL | tx: ${sig}`);
  return claimed;
}

// ─── Claim from PumpSwap (Raydium) ────────────────────────────────────────────
async function claimPumpSwap() {
  const vault = await getPumpSwapVault();
  const eventAuth = await getEventAuthority(PUMPSWAP_PROGRAM);

  const balance = await withRetry(
    () => connection.getBalance(vault),
    'pumpswap.getBalance'
  );
  if (balance < MIN_CLAIM) {
    console.log(`[PumpSwap] vault balance ${balance} lamports < minimum, skipping`);
    return 0;
  }

  const ix = new TransactionInstruction({
    programId: PUMPSWAP_PROGRAM,
    keys: [
      { pubkey: CREATOR,            isSigner: true,  isWritable: true  },
      { pubkey: TOKEN_CA,           isSigner: false, isWritable: false },
      { pubkey: vault,              isSigner: false, isWritable: true  },
      { pubkey: eventAuth,          isSigner: false, isWritable: false },
      { pubkey: PUMPSWAP_PROGRAM,   isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: PUMPSWAP_DISCRIMINATOR,
  });

  const tx = new Transaction().add(ix);
  const { blockhash } = await withRetry(
    () => connection.getLatestBlockhash(),
    'pumpswap.blockhash'
  );
  tx.recentBlockhash = blockhash;
  tx.feePayer = creatorKP.publicKey;
  tx.sign(creatorKP);

  const sig = await withRetry(
    () => connection.sendRawTransaction(tx.serialize(), { skipPreflight: false }),
    'pumpswap.send'
  );
  await connection.confirmTransaction(sig, 'confirmed');

  const claimed = balance;
  console.log(`[PumpSwap] ✅ Claimed ~${(claimed / LAMPORTS_PER_SOL).toFixed(4)} SOL | tx: ${sig}`);
  return claimed;
}

// ─── Update pot in Firestore ──────────────────────────────────────────────────
async function updatePot(claimedLamports, source) {
  if (claimedLamports <= 0) return;
  await db.doc('pot/current').set({
    lamports:    FieldValue.increment(claimedLamports),
    sol:         FieldValue.increment(claimedLamports / LAMPORTS_PER_SOL),
    lastClaimed: new Date().toISOString(),
    lastSource:  source,
  }, { merge: true });
  console.log(`[Firestore] Pot updated +${(claimedLamports / LAMPORTS_PER_SOL).toFixed(4)} SOL from ${source}`);
}

// ─── Main claim cycle ─────────────────────────────────────────────────────────
async function runClaim() {
  console.log(`[${new Date().toISOString()}] Running claim cycle...`);

  try {
    const pumpClaimed = await claimPump();
    await updatePot(pumpClaimed, 'pump.fun');
  } catch (e) {
    console.error('[pump.fun] Claim failed:', e.message);
  }

  try {
    const swapClaimed = await claimPumpSwap();
    await updatePot(swapClaimed, 'PumpSwap');
  } catch (e) {
    console.error('[PumpSwap] Claim failed:', e.message);
  }

  // Log current pot
  try {
    const potDoc = await db.doc('pot/current').get();
    if (potDoc.exists) {
      const { sol } = potDoc.data();
      console.log(`[pot] Current pot: ${(sol || 0).toFixed(4)} SOL`);
    }
  } catch {}
}

// ─── Schedule every 30 seconds ───────────────────────────────────────────────
console.log('🔥 claimFees.js started — claiming every 30 seconds');
cron.schedule('*/30 * * * * *', runClaim);

// Run once immediately on start
runClaim();
