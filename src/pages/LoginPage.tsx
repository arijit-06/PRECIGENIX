import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { getApiConfig, getAuthUser, loginApi, registerApi } from '../services/api';

export function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'patient' | 'doctor'>('patient');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemoCreds, setShowDemoCreds] = useState(false);

  const currentUser = getAuthUser();
  const config = getApiConfig();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await loginApi(username, password)
          : await registerApi({
              username,
              password,
              full_name: fullName,
              role,
              emergency_contact_phone: emergencyPhone || undefined,
            });
      if (res.user.role === 'admin') {
        navigate('/admin');
      } else if (res.user.role === 'doctor') {
        navigate('/doctor');
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm py-6 space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              {mode === 'login' ? (
                <KeyRound className="h-5 w-5" />
              ) : (
                <UserPlus className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </h1>
              <span
                className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  config.useMock
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    config.useMock ? 'bg-amber-600' : 'bg-emerald-600'
                  }`}
                />
                {config.useMock ? 'Demo Mode' : 'Connected to Clinic'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'register' : 'login'));
              setError(null);
            }}
            className="text-xs font-bold text-teal-700 hover:underline"
          >
            {mode === 'login' ? 'Create Account' : 'Back to Sign In'}
          </button>
        </div>

        {currentUser && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
            Signed in as <strong>{currentUser.full_name}</strong> ({currentUser.role})
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Rahul Verma"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['patient', 'doctor'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl border py-2 text-xs font-bold capitalize transition ${
                      role === r
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Username
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="patient, doctor, or admin"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {mode === 'register' && role === 'patient' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Emergency Contact Phone (Optional)
              </label>
              <input
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === 'login' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : (
              <>
                {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </>
            )}
          </button>
        </form>

        {mode === 'login' && (config.useMock || showDemoCreds ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                Demo Accounts
              </p>
              {!config.useMock && (
                <button
                  type="button"
                  onClick={() => setShowDemoCreds(false)}
                  className="text-[11px] font-semibold text-slate-500 hover:underline"
                >
                  Hide
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['patient', 'doctor', 'admin'] as const).map((acct) => (
                <button
                  key={acct}
                  type="button"
                  onClick={() => {
                    setUsername(acct);
                    setPassword(acct);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {acct} / {acct}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowDemoCreds(true)}
              className="text-[11px] font-semibold text-slate-400 hover:text-teal-700 hover:underline"
            >
              Show demo credentials
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
