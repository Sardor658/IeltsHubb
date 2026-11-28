import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Practice from './pages/Practice';
import Packs from './pages/Packs';
import Vocabulary from './pages/Vocabulary';
import Leaderboard from './pages/Leaderboard';
import Achievements from './pages/Achievements';
import ModulePractice from './pages/ModulePractice';
import Admin from './pages/Admin';
import Profile from './pages/Profile';
import SettingsPage from './pages/SettingsPage';
import LandingPage from './pages/LandingPage';
import Auth from './pages/Auth';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Toaster } from 'react-hot-toast';

import FilesPage from './pages/FilesPage';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(localStorage.getItem('ielts_user_logged_in') === 'true');
  const [membershipReady, setMembershipReady] = useState(
    !isLoggedIn ||
    sessionStorage.getItem('ielts_admin_logged') === 'true' ||
    !localStorage.getItem('ielts_current_user_email')
  );

  useEffect(() => {
    if (!isLoggedIn || sessionStorage.getItem('ielts_admin_logged') === 'true') {
      return;
    }

    const email = localStorage.getItem('ielts_current_user_email');
    if (!email) return;

    let cancelled = false;
    const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'http://localhost:5001'
      : '';

    let initialSync = true;
    const syncMembership = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/users/membership?email=${encodeURIComponent(email)}`);
        if (!response.ok) throw new Error(`Membership sync failed (${response.status})`);
        const { plan } = await response.json();
        if (
          ['free', 'pro', 'pro_plus'].includes(plan) &&
          localStorage.getItem('ielts_user_membership_precise') !== plan
        ) {
          localStorage.setItem('ielts_user_membership_precise', plan);
          window.dispatchEvent(new Event('ielts_profile_update'));
        }
      } catch (error) {
        console.error('Membership sync failed:', error);
      } finally {
        if (!cancelled && initialSync) {
          initialSync = false;
          setMembershipReady(true);
        }
      }
    };

    syncMembership();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncMembership();
    }, 60_000);
    window.addEventListener('focus', syncMembership);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncMembership);
    };
  }, [isLoggedIn]);

  const handleLogin = () => {
    localStorage.setItem('ielts_user_logged_in', 'true');
    setMembershipReady(
      sessionStorage.getItem('ielts_admin_logged') === 'true' ||
      !localStorage.getItem('ielts_current_user_email')
    );
    setIsLoggedIn(true);
  };

  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || "274855913473-o2iluirqai5jl32rbera2getdoqpr7c9.apps.googleusercontent.com"}>
      <Router>
        {isLoggedIn && !membershipReady ? (
          <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#64748b' }}>
            Tarif ma’lumotlari yangilanmoqda...
          </div>
        ) : (
        <Routes>
        {isLoggedIn ? (
          // Logged In (Protected) Routes
          <Route path="/" element={<Layout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="practice" element={<Practice />} />
            <Route path="practice/:moduleId" element={<ModulePractice />} />
            <Route path="packs" element={<Packs />} />
            <Route path="vocabulary" element={<Vocabulary />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="achievements" element={<Achievements />} />
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="files" element={<FilesPage />} />
            <Route path="admin" element={<Admin />} />
            {/* Catch-all to dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        ) : (
          // Logged Out (Public) Routes
          <>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Auth onLogin={handleLogin} />} />
            {/* Catch-all to landing page */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
      )}
    </Router>
    <Toaster 
      position="top-right" 
      toastOptions={{
        className: 'ielts-toast',
        duration: 4000,
        style: {
          background: 'var(--toast-bg, #ffffff)',
          color: 'var(--toast-color, #1f2937)',
          borderRadius: '0.75rem',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          border: '1px solid var(--toast-border, #e5e7eb)',
          fontFamily: "'Outfit', 'Inter', sans-serif",
          fontWeight: 500,
        }
      }} 
    />
    </GoogleOAuthProvider>
  );
}

export default App;
