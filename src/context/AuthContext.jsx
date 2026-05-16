import { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, toEmail, fromEmail } from '../firebase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const username = fbUser.displayName || fromEmail(fbUser.email);
        // Try to get wallet from Firestore
        let walletAddress = '';
        try {
          const snap = await getDoc(doc(db, 'users', fbUser.uid));
          if (snap.exists()) walletAddress = snap.data().walletAddress || '';
        } catch {}
        setUser({ uid: fbUser.uid, username, email: fbUser.email, walletAddress });
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function register(username, password, walletAddress) {
    const email = toEmail(username);
    const cred  = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: username });
    await setDoc(doc(db, 'users', cred.user.uid), {
      username, email, walletAddress: walletAddress || '',
      wins: 0, totalGames: 0, totalDeaths: 0, totalEarned: 0,
      createdAt: serverTimestamp(),
    });
    setUser({ uid: cred.user.uid, username, email, walletAddress: walletAddress || '' });
    return cred.user;
  }

  async function login(username, password) {
    const email = toEmail(username);
    const cred  = await signInWithEmailAndPassword(auth, email, password);
    const username2 = cred.user.displayName || fromEmail(cred.user.email);
    let walletAddress = '';
    try {
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      if (snap.exists()) walletAddress = snap.data().walletAddress || '';
    } catch {}
    setUser({ uid: cred.user.uid, username: username2, email: cred.user.email, walletAddress });
    return cred.user;
  }

  async function logout() {
    await signOut(auth);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, register, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
