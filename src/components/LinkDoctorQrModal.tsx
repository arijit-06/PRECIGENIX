import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import {
  generateLinkQr,
  revokeLinkApi,
  type LinkGenerateResponse,
} from '../services/api';

interface LinkDoctorQrModalProps {
  open: boolean;
  onClose: () => void;
}

export function LinkDoctorQrModal({ open, onClose }: LinkDoctorQrModalProps) {
  const [data, setData] = useState<LinkGenerateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeMsg, setRevokeMsg] = useState<string | null>(null);

  const loadQr = async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    setRevokeMsg(null);
    try {
      const res = await generateLinkQr();
      setData(res);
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

  if (!open) return null;

  const handleClose = () => {
    // Clear stale QR data on close so reopening never flashes an expired code
    setData(null);
    setError(null);
    setCopied(false);
    setRevokeMsg(null);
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

  const handleRevoke = async () => {
    if (!data) return;
    if (!window.confirm('Revoke all linked doctors from viewing your records?')) return;
    try {
      const res = await revokeLinkApi(data.patient_hash);
      setRevokeMsg(`Revoked ${res.removed} doctor link(s).`);
    } catch (err) {
      setRevokeMsg(
        err instanceof Error ? err.message : 'No active links to revoke.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-qr-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4">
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
            <p className="text-xs">Generating single-use QR token...</p>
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
          <div className="space-y-4 text-center">
            <p className="text-xs text-slate-600">
              Ask your doctor to scan this QR code and enter the 6-digit code below. Expires in 10 minutes.
            </p>

            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              <QRCodeSVG value={data.signed_token} size={184} level="M" />
            </div>

            <div className="rounded-xl bg-teal-50 border border-teal-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                6-Digit Exchange Code
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-950">
                {data.exchange_code}
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Tag: {data.patient_hash}</span>
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy token'}
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-left text-[11px] text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
              <span>Single-use encrypted link. Your doctor only sees logs after verifying this code.</span>
            </div>

            {revokeMsg && (
              <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-900">
                {revokeMsg}
              </p>
            )}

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
              onClick={() => void handleRevoke()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
            >
              <Unlink className="h-3.5 w-3.5" />
              Revoke Doctor Access
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
