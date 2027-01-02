import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  CalendarClock,
  Download,
  Home,
  LogIn,
  LogOut,
  Pill,
  RefreshCw,
  Settings,
  Shield,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import {
  AUTH_EXPIRED_EVENT,
  clearAuthSession,
  getApiConfig,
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

  const { useMock } = getApiConfig();
  const authUser = getAuthUser();
  const canShowPatientNav = useMock || authUser?.role === 'patient';
  const showRoleSwitcher = useMock;
  const showAdminIcon = useMock || authUser?.role === 'admin';
  const showDevGear = useMock || authUser?.role === 'admin';
  const symptomLogs = useAppStore((s) => s.symptomLogs);
  const highestSeverity = getHighestActiveSeverity(symptomLogs);
  const {
    isInstalled,
    updateAvailable,
    statusMessage,
    showInstructions,
    setShowInstructions,
    triggerInstallOrUpdate,
  } = usePwaInstall();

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
            {/* Patient App <-> Doctor Tab Switcher (v1 demo mode only) */}
            {showRoleSwitcher ? (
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
            ) : authUser ? (
              <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-bold capitalize text-slate-700">
                {authUser.role}
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => void triggerInstallOrUpdate()}
              aria-label={isInstalled || updateAvailable ? 'Update App' : 'Install App'}
              title={
                updateAvailable
                  ? 'Update available — tap to update'
                  : isInstalled
                    ? 'Check for app updates'
                    : 'Install Between Visits app'
              }
              className="relative rounded-xl p-1.5 text-teal-700 hover:bg-teal-50"
            >
              {isInstalled || updateAvailable ? (
                <RefreshCw className="h-4 w-4" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {updateAvailable && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              )}
            </button>
            {showAdminIcon && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                aria-label="Open Admin Console"
                title="Admin Console"
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <Shield className="h-4 w-4" />
              </button>
            )}
            {authUser ? (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign Out"
                title={`Sign out (${authUser.username})`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                aria-label="Sign In"
                title="Sign In"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in</span>
              </button>
            )}
            {showDevGear && (
              <button
                type="button"
                onClick={() => setDevOpen(true)}
                aria-label="Open Dev Settings"
                title="Dev Settings"
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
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
      {!isWideMode && !location.pathname.startsWith('/login') && canShowPatientNav && (
        <nav
          aria-label="Patient Navigation"
          className="no-print fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs"
        >
          <div className="mx-auto grid max-w-md grid-cols-4">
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
            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs font-semibold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <User className="h-5 w-5" />
              <span>Profile</span>
            </NavLink>
          </div>
        </nav>
      )}

      <DevSettingsModal open={devOpen} onClose={() => setDevOpen(false)} />

      {/* PWA Install / Update Toast */}
      {statusMessage && (
        <div
          role="status"
          className="no-print fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {statusMessage}
        </div>
      )}

      {/* Fallback Install Instructions Modal (iOS Safari / browsers without prompt) */}
      {showInstructions && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-base font-bold text-slate-900">
                Install Between Visits
              </h2>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Close install instructions"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Add <strong>Between Visits</strong> to your home screen for quick 1-tap access. Future updates apply automatically (or tap the refresh button in the header).
            </p>
            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
              <p>
                <strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon, then choose <strong>Add to Home Screen</strong>.
              </p>
              <p>
                <strong>Android / Desktop (Chrome/Edge):</strong> Open the browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="w-full rounded-xl bg-teal-700 py-2 text-xs font-bold text-white hover:bg-teal-800"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
