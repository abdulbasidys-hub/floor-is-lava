import { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, toEmail, fromEmail } from '../firebase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);   // { uid, username, email }
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const username = firebaseUser.displayName || fromEmail(firebaseUser.email);
        setUser({ uid: firebaseUser.uid, username, email: firebaseUser.email });
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  // Register: only needs username + password + confirmPassword
  async function register(username, password) {
    const email = toEmail(username);
    const cred  = await createUserWithEmailAndPassword(auth, email, password);

    // Set display name so we can read it back without Firestore
    await updateProfile(cred.user, { displayName: username });

    // Save profile to Firestore
    await setDoc(doc(db, 'users', cred.user.uid), {
      username,
      email,
      wins: 0,
      totalGames: 0,
      totalDeaths: 0,
      createdAt: serverTimestamp(),
    });

    setUser({ uid: cred.user.uid, username, email });
    return cred.user;
  }

  // Login: only needs username + password
  async function login(username, password) {
    const email = toEmail(username);
    const cred  = await signInWithEmailAndPassword(auth, email, password);
    const displayName = cred.user.displayName || fromEmail(cred.user.email);
    setUser({ uid: cred.user.uid, username: displayName, email: cred.user.email });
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
