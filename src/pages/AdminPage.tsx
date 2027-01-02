import { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  FileText,
  RefreshCw,
  RotateCcw,
  Server,
  Shield,
  Users,
} from 'lucide-react';
import {
  checkBackendHealth,
  fetchAdminAuditLogs,
  fetchAdminUsers,
  getApiConfig,
  getAuthUser,
  setApiConfig,
  toggleAdminUserStatusApi,
  type AuditLogEntry,
  type AuthUser,
} from '../services/api';
import { useAppStore } from '../store/useAppStore';

export function AdminPage() {
  const initialConfig = getApiConfig();
  const [useMock, setUseMock] = useState(initialConfig.useMock);
  const [apiBaseUrl, setApiBaseUrl] = useState(initialConfig.apiBaseUrl);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const currentAdmin = getAuthUser();
  const resetDemoData = useAppStore((s) => s.resetDemoData);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, l] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminAuditLogs(100, 0),
      ]);
      setUsers(u);
      setAuditLogs(l);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load admin data. Sign in as admin/admin when USE_MOCK is off.',
      );
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAdminUsers(), fetchAdminAuditLogs(100, 0)])
      .then(([u, l]) => {
        if (!active) return;
        setUsers(u);
        setAuditLogs(l);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load admin data. Sign in as admin/admin when USE_MOCK is off.',
        );
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    checkBackendHealth()
      .then((res) => {
        if (active) setHealthStatus(`Status: ${res.status} (DB: ${res.db})`);
      })
      .catch((err) => {
        if (active) {
          setHealthStatus(
            err instanceof Error ? `Error: ${err.message}` : 'Health check failed.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredLogs = auditLogs.filter((log) => {
    if (roleFilter !== 'all' && log.actor_role !== roleFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.trim().toLowerCase();
      return (
        log.action.toLowerCase().includes(q) ||
        (log.target_patient_hash ?? '').toLowerCase().includes(q) ||
        JSON.stringify(log.metadata ?? {}).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setApiConfig({ useMock, apiBaseUrl });
    setHealthStatus('Saved runtime config.');
    void loadData();
  };

  const handleHealthCheck = async () => {
    setHealthStatus('Checking...');
    try {
      const res = await checkBackendHealth();
      setHealthStatus(`Status: ${res.status} (DB: ${res.db})`);
    } catch (err) {
      setHealthStatus(
        err instanceof Error ? `Error: ${err.message}` : 'Health check failed.',
      );
    }
  };

  const handleToggleUserStatus = async (u: AuthUser) => {
    const actionLabel = u.is_active ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} "${u.username}" (${u.role})?`)) {
      return;
    }
    try {
      const updated = await toggleAdminUserStatusApi(u.id, !u.is_active);
      setUsers((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    }
  };

  const handleResetLocalDemo = () => {
    if (
      !window.confirm(
        'Reset local browser demo data (localStorage only)? This does NOT modify PostgreSQL.',
      )
    ) {
      return;
    }
    resetDemoData();
    setHealthStatus('Local browser demo data reset.');
  };

  const handleLoadMoreLogs = async () => {
    try {
      const more = await fetchAdminAuditLogs(100, auditLogs.length);
      if (more.length === 0) return;
      setAuditLogs((prev) => [...prev, ...more]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more logs.');
    }
  };

  const handleExportCsv = () => {
    const header = ['timestamp', 'action', 'actor_role', 'target_patient_hash', 'metadata'];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = filteredLogs.map((l) =>
      [
        l.created_at,
        l.action,
        l.actor_role,
        l.target_patient_hash ?? '',
        JSON.stringify(l.metadata ?? {}),
      ]
        .map(escape)
        .join(','),
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `between-visits-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Admin Console</h1>
            <p className="text-xs text-slate-500">
              Users, roles, audit logs, and v2 tunnel configuration.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </div>
      )}

      {/* Dev Settings Panel */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Server className="h-4 w-4 text-teal-700" />
            Dev Settings &amp; Backend Health
          </h2>
          {healthStatus && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <Activity className="h-3 w-3 text-teal-700" />
              {healthStatus}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 flex items-center justify-between rounded-xl border border-slate-200 p-2.5 cursor-pointer">
            <span className="text-xs font-bold text-slate-900">
              USE_MOCK (v1 Local)
            </span>
            <input
              type="checkbox"
              checked={useMock}
              onChange={(e) => setUseMock(e.target.checked)}
              className="h-4 w-4 accent-teal-700"
            />
          </label>

          <div className="md:col-span-8">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              API_BASE_URL (Cloudflare Tunnel / ngrok)
            </label>
            <input
              type="url"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="https://your-tunnel.trycloudflare.com"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            Save Settings
          </button>
          <button
            type="button"
            onClick={() => void handleHealthCheck()}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Check /api/health
          </button>
          <button
            type="button"
            onClick={handleResetLocalDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Local Browser Demo Data
          </button>
        </div>
      </form>

      {/* Users & Roles Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Users className="h-4 w-4 text-teal-700" />
          Users &amp; Roles ({users.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Username</th>
                <th className="py-2 pr-3">Full Name</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">patient_hash</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-semibold text-slate-900">{u.username}</td>
                  <td className="py-2 pr-3">{u.full_name}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-teal-800">
                    {u.patient_hash ?? '—'}
                  </td>
                  <td className="py-2 flex items-center gap-2">
                    <span
                      className={`font-semibold ${
                        u.is_active ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {!useMock && (
                      <button
                        type="button"
                        disabled={currentAdmin?.id === u.id}
                        title={
                          currentAdmin?.id === u.id
                            ? 'You cannot deactivate your own admin account'
                            : undefined
                        }
                        onClick={() => void handleToggleUserStatus(u)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Logs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <FileText className="h-4 w-4 text-teal-700" />
            Audit Logs ({filteredLogs.length})
          </h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Search action or hash..."
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs focus:border-teal-600 focus:outline-none"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-teal-600 focus:outline-none"
            >
              <option value="all">All roles</option>
              <option value="patient">patient</option>
              <option value="doctor">doctor</option>
              <option value="admin">admin</option>
              <option value="anonymous">anonymous</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>
        {!loaded ? (
          <p className="text-xs text-slate-500 py-4 text-center">Loading audit logs...</p>
        ) : filteredLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
            No matching audit logs found. Try clearing your search or changing the role filter.
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredLogs.map((log) => {
              const usedLlm = log.metadata?.used_llm;
              return (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900">{log.action}</span>
                      <span className="text-slate-500">({log.actor_role})</span>
                      {log.target_patient_hash && (
                        <span className="font-mono text-[11px] text-teal-800">
                          target: {log.target_patient_hash}
                        </span>
                      )}
                      {typeof usedLlm === 'boolean' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            usedLlm
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {usedLlm ? 'LLM: LIVE' : 'LLM: FALLBACK'}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(log.created_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <p className="font-mono text-[10px] text-slate-500 break-all">
                      {JSON.stringify(log.metadata)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!useMock && auditLogs.length >= 100 && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => void handleLoadMoreLogs()}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Load More Logs
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
