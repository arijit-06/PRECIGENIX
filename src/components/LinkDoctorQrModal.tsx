import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { generateLinkQr, type LinkGenerateResponse } from '../services/api';

interface LinkDoctorQrModalProps {
  open: boolean;
  onClose: () => void;
}

function formatRemaining(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LinkDoctorQrModal({ open, onClose }: LinkDoctorQrModalProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<LinkGenerateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadQr = async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await generateLinkQr();
      setData(res);
      setNowMs(Date.now());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not generate QR link token.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    generateLinkQr()
      .then((res) => {
        if (active) {
          setData(res);
          setNowMs(Date.now());
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Could not generate QR link token.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !data) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, data]);

  if (!open) return null;

  const expiresMs = data ? new Date(data.expires_at).getTime() : 0;
  const remainingMs = data ? Math.max(0, expiresMs - nowMs) : 0;
  const isExpired = Boolean(data) && remainingMs === 0;

  const handleClose = () => {
    // Clear stale QR data on close so reopening never flashes an expired code
    setData(null);
    setError(null);
    setCopied(false);
    setShowManual(false);
    onClose();
  };

  const handleCopyToken = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.signed_token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleManageDoctors = () => {
    handleClose();
    navigate('/profile');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-qr-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-teal-700" />
            <h2 id="link-qr-title" className="text-base font-bold text-slate-900">
              Link Doctor (QR + Code)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close QR modal"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading || (!data && !error) ? (
          <div className="flex flex-col items-center justify-center py-10 text-slate-500 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
            <p className="text-xs">Generating single-use QR code...</p>
          </div>
        ) : error ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void loadQr()}
              className="w-full rounded-xl bg-teal-700 py-2 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        ) : data ? (
          <div className="space-y-3 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold font-mono ${
                  isExpired
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : remainingMs < 120_000
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-teal-200 bg-teal-50 text-teal-800'
                }`}
              >
                <Clock className="h-3 w-3" />
                {isExpired ? 'Expired — generate new code' : `Expires in ${formatRemaining(remainingMs)}`}
              </span>
            </div>

            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <QRCodeSVG
                value={data.signed_token}
                size={172}
                level="M"
                className={isExpired ? 'opacity-30' : ''}
              />
            </div>

            <div className="rounded-xl bg-teal-50 border border-teal-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                6-Digit Exchange Code
              </p>
              <p className="mt-0.5 font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-950">
                {data.exchange_code}
              </p>
            </div>

            {/* Plain-language privacy box */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-left text-[11px] text-slate-700 space-y-1">
              <p className="flex items-center gap-1.5 font-bold text-slate-900">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
                Privacy Summary
              </p>
              <p>
                <strong>Doctor sees:</strong> active medicines, dose changes, symptom logs &amp; emergency contact phone.
              </p>
              <p>
                <strong>Doctor doesn&apos;t see:</strong> your password, login username, or other doctors.
              </p>
            </div>

            {/* Collapsible manual token fallback */}
            <div className="rounded-xl border border-slate-200 bg-white text-left">
              <button
                type="button"
                onClick={() => setShowManual((s) => !s)}
                className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 rounded-xl"
              >
                <span>Trouble scanning? Manual fallback</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showManual ? 'rotate-180' : ''}`}
                />
              </button>
              {showManual && (
                <div className="border-t border-slate-100 px-3 py-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Share this code only with your doctor:</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyToken()}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800 hover:bg-teal-100 shrink-0"
                  >
                    <Copy className="h-3 w-3" />
                    {copied ? 'Copied!' : 'Copy token'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void loadQr()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                New Code
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 rounded-xl bg-teal-700 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                Done
              </button>
            </div>

            <button
              type="button"
              onClick={handleManageDoctors}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold text-slate-600 hover:text-teal-800 hover:bg-slate-50 transition"
            >
              <span>Manage Linked Doctors → Profile</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
