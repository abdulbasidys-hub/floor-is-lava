// src/firebase.js
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: 'AIzaSyCv94m7XlC1G3rAdkb94Mo4uVDMAZ-KKt8',
  authDomain: 'the-floor-is-lava-8aaaf.firebaseapp.com',
  projectId: 'the-floor-is-lava-8aaaf',
  storageBucket: 'the-floor-is-lava-8aaaf.firebasestorage.app',
  messagingSenderId: '293794258044',
  appId: '1:293794258044:web:6dd9c9feb124aaa458bdf9',
  measurementId: 'G-VF2Y2PRPMT',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Analytics only in browser
if (typeof window !== 'undefined') {
  getAnalytics(app);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Convert username → internal Firebase email
// Users never see this email — they only type their username
export const toEmail = (username) =>
  `${username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '')}@floorislava.com`;

// Extract username back from Firebase email
export const fromEmail = (email) =>
  email?.replace('@floorislava.com', '') ?? '';
