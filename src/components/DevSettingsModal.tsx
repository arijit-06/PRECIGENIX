import { useState } from 'react';
import { RotateCcw, Server, Wrench, X } from 'lucide-react';
import { getApiConfig, setApiConfig } from '../services/api';
import { useAppStore } from '../store/useAppStore';

interface DevSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function DevSettingsModal({ open, onClose }: DevSettingsModalProps) {
  const initial = getApiConfig();
  const [useMock, setUseMock] = useState(initial.useMock);
  const [apiBaseUrl, setApiBaseUrl] = useState(initial.apiBaseUrl);
  const [savedToast, setSavedToast] = useState(false);
  const resetDemoData = useAppStore((s) => s.resetDemoData);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setApiConfig({ useMock, apiBaseUrl });
    setSavedToast(true);
    window.setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 600);
  };

  const handleReset = () => {
    resetDemoData();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-teal-700" />
            <h2 id="dev-settings-title" className="text-base font-bold text-slate-900">
              Dev Settings (v1 / v2 Switch)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dev settings"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 cursor-pointer">
            <div>
              <span className="text-sm font-bold text-slate-900">
                USE_MOCK (v1 Local Mode)
              </span>
              <p className="text-xs text-slate-500">
                Toggle off to route triage &amp; doctor review to your live v2 backend.
              </p>
            </div>
            <input
              type="checkbox"
              checked={useMock}
              onChange={(e) => setUseMock(e.target.checked)}
              className="h-5 w-5 accent-teal-700"
            />
          </label>

          <div>
            <label
              htmlFor="api-base-url"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1"
            >
              <Server className="h-3.5 w-3.5" />
              API_BASE_URL (Cloudflare Tunnel / ngrok)
            </label>
            <input
              id="api-base-url"
              type="url"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="https://your-tunnel.trycloudflare.com"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-teal-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Stored in localStorage. Includes <code>ngrok-skip-browser-warning: true</code> when USE_MOCK is off.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </button>

          <button
            type="submit"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            {savedToast ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
