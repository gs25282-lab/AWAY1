import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { auth, signIn, db, signOut } from './lib/firebase';
import { APIProvider } from '@vis.gl/react-google-maps';
import { cn } from './lib/utils';
import LandingPage from './pages/LandingPage';
import SignUpPage from './pages/SignUpPage';
import Dashboard from './pages/Dashboard';
import SchedulePlanner from './pages/SchedulePlanner';
import GroupDetail from './pages/GroupDetail';
import FriendsPage from './pages/FriendsPage';
import GroupsPage from './pages/GroupsPage';
import ProfilePage from './pages/ProfilePage';
import FriendProfilePage from './pages/FriendProfilePage';
import OnboardingPage from './pages/OnboardingPage';
import Navbar from './components/Navbar';

const MAPS_API_KEY = process.env.GOOGLE_MAPS_PLATFORM_KEY || '';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubSnap: (() => void) | null = null;
    
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Sync Profile with Listener
        const userRef = doc(db, 'users', u.uid);
        unsubSnap = onSnapshot(userRef, (snap) => {
          if (snap.exists()) {
            setUserData(snap.data());
          } else {
            setUserData({ onboardingComplete: false });
          }
          setLoading(false);
        });
      } else {
        setUserData(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (unsubSnap) unsubSnap();
    };
  }, []);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-stone-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-stone-800"></div>
      </div>
    );
  }

  const isBoarding = user && userData && userData.onboardingComplete === false;

  return (
    <APIProvider apiKey={MAPS_API_KEY || 'MOCK_KEY'} version="weekly">
      <div className="h-screen w-full bg-stone-100 flex justify-center items-center sm:p-4 font-sans text-stone-900">
        {/* iPhone Frame Container */}
        <div className="w-full sm:w-[430px] h-full sm:h-[932px] sm:max-h-[90vh] bg-white shadow-2xl relative flex flex-col overflow-hidden sm:rounded-[3.5rem] sm:border-[12px] sm:border-stone-900 sm:ring-4 sm:ring-stone-200">
          <Router>
            <div className="flex flex-col h-full bg-white overflow-hidden relative">
              {!MAPS_API_KEY && (
                <div className="bg-amber-100 text-amber-800 text-[10px] py-1 px-4 text-center font-bold uppercase tracking-widest z-[100] flex-shrink-0">
                  주의: Google Maps API 키가 없습니다.
                </div>
              )}
              {user && !isBoarding && <Navbar user={user} onSignOut={signOut} />}
              <main className={cn("flex-1 overflow-auto relative", user && !isBoarding ? "pb-32" : "pb-0")}>
                <Routes>
                  <Route path="/" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <Navigate to="/dashboard" />) : <LandingPage onSignIn={signIn} />} />
                  <Route path="/signup" element={user ? <Navigate to="/dashboard" /> : <SignUpPage />} />
                  <Route path="/onboarding" element={user ? (isBoarding ? <OnboardingPage /> : <Navigate to="/dashboard" />) : <Navigate to="/" />} />
                  <Route path="/dashboard" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <Dashboard />) : <Navigate to="/" />} />
                  <Route path="/friends" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <FriendsPage />) : <Navigate to="/" />} />
                  <Route path="/groups" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <GroupsPage user={user} />) : <Navigate to="/" />} />
                  <Route path="/groups/:id" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <GroupDetail user={user} />) : <Navigate to="/" />} />
                  <Route path="/schedule/:id" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <SchedulePlanner />) : <Navigate to="/" />} />
                  <Route path="/profile" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <ProfilePage user={user} />) : <Navigate to="/" />} />
                  <Route path="/profile/:id" element={user ? (isBoarding ? <Navigate to="/onboarding" /> : <FriendProfilePage />) : <Navigate to="/" />} />
                  <Route path="*" element={<Navigate to="/" />} />
                </Routes>
              </main>
            </div>
          </Router>
        </div>
      </div>
    </APIProvider>
  );
}
