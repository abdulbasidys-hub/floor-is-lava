import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Header from './components/Header.jsx';
import Home from './pages/Home.jsx';
import Auth from './pages/Auth.jsx';
import Lobby from './pages/Lobby.jsx';
import Game from './pages/Game.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import HowToPlay from './pages/HowToPlay.jsx';
import Profile from './pages/Profile.jsx';

// Guard: redirect to /auth if not logged in
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><span className="loading-emoji">🌋</span></div>;
  if (!user) return <Navigate to="/auth" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Header />
      <Routes>
        <Route path="/"             element={<Home />} />
        <Route path="/auth"         element={<Auth />} />
        <Route path="/how-to-play"  element={<HowToPlay />} />
        <Route path="/leaderboard"  element={<Leaderboard />} />
        <Route path="/lobby"        element={<Protected><Lobby /></Protected>} />
        <Route path="/game"         element={<Protected><Game /></Protected>} />
        <Route path="/profile/:uid"  element={<Profile />} />
        <Route path="*"             element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
