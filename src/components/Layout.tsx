import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  CalendarClock,
  Home,
  LogIn,
  LogOut,
  Pill,
  Settings,
  Shield,
  Stethoscope,
  User,
} from 'lucide-react';
import {
  AUTH_EXPIRED_EVENT,
  clearAuthSession,
  getAuthUser,
} from '../services/api';
import { getHighestActiveSeverity, useAppStore } from '../store/useAppStore';
import { DevSettingsModal } from './DevSettingsModal';

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isDoctorMode = location.pathname.startsWith('/doctor');
  const isWideMode = isDoctorMode || location.pathname.startsWith('/admin');
  const [devOpen, setDevOpen] = useState(false);

  const authUser = getAuthUser();
  const symptomLogs = useAppStore((s) => s.symptomLogs);
  const highestSeverity = getHighestActiveSeverity(symptomLogs);

  useEffect(() => {
    const onAuthExpired = () => navigate('/login', { replace: true });
    window.addEventListener(AUTH_EXPIRED_EVENT, onAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onAuthExpired);
  }, [navigate]);

  const handleLogout = () => {
    clearAuthSession();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div
          className={`mx-auto flex items-center justify-between px-4 py-2.5 ${
            isWideMode ? 'max-w-6xl' : 'max-w-md'
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-extrabold tracking-tight text-slate-900">
                Between Visits
              </span>
              <span className="ml-1.5 hidden sm:inline text-[10px] font-bold uppercase tracking-widest text-teal-700">
                PRECIGENIX
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Patient App <-> Doctor Tab Switcher */}
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => navigate('/')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  !isDoctorMode
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Patient App
              </button>
              <button
                type="button"
                onClick={() => navigate('/doctor')}
                className={`relative inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  isDoctorMode
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Doctor Tab
                {highestSeverity !== 'Low' && (
                  <span
                    aria-label={`${highestSeverity} severity alert`}
                    className={`ml-0.5 h-2 w-2 rounded-full ${
                      highestSeverity === 'High' ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('/admin')}
              aria-label="Open Admin Console"
              title="Admin Console"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <Shield className="h-4 w-4" />
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign Out"
                title={`Sign out (${authUser.username})`}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-700"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                aria-label="Sign In"
                title="Sign In"
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <LogIn className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDevOpen(true)}
              aria-label="Open Dev Settings"
              title="Dev Settings"
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full mx-auto px-4 pt-4 ${
          isWideMode ? 'max-w-6xl' : 'max-w-md pb-20'
        }`}
      >
        <Outlet />
      </main>

      {/* Patient Bottom Navigation */}
      {!isWideMode && !location.pathname.startsWith('/login') && (
        <nav
          aria-label="Patient Navigation"
          className="no-print fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs"
        >
          <div className="mx-auto grid max-w-md grid-cols-3">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs font-semibold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Home className="h-5 w-5" />
              <span>Home</span>
            </NavLink>
            <NavLink
              to="/timeline"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs font-semibold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <CalendarClock className="h-5 w-5" />
              <span>Timeline</span>
            </NavLink>
            <NavLink
              to="/meds"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs font-semibold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Pill className="h-5 w-5" />
              <span>Meds</span>
            </NavLink>
          </div>
        </nav>
      )}

      <DevSettingsModal open={devOpen} onClose={() => setDevOpen(false)} />
    </div>
  );
}
