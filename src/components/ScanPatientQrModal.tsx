import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, Loader2, ScanLine, X } from 'lucide-react';
import { claimLinkQr, type LinkClaimResponse } from '../services/api';

interface ScanPatientQrModalProps {
  open: boolean;
  onClose: () => void;
  onLinked: (result: LinkClaimResponse) => void;
}

const READER_ID = 'bv-qr-scanner-region';

export function ScanPatientQrModal({
  open,
  onClose,
  onLinked,
}: ScanPatientQrModalProps) {
  const [signedToken, setSignedToken] = useState('');
  const [exchangeCode, setExchangeCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<LinkClaimResponse | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        const s = scannerRef.current;
        scannerRef.current = null;
        try {
          if (s.isScanning) void s.stop().finally(() => s.clear());
          else s.clear();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  if (!open) return null;

  const startCameraScan = async () => {
    setError(null);
    try {
      await stopScanner();
      const scanner = new Html5Qrcode(READER_ID);
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 200, height: 200 } },
        (decodedText) => {
          setSignedToken(decodedText);
          void stopScanner();
        },
        () => {
          // ignore per-frame scan misses
        },
      );
    } catch (err) {
      setScanning(false);
      setError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. Use manual paste below.`
          : 'Camera unavailable. Please paste the patient QR token below.',
      );
    }
  };

  const handleClose = () => {
    void stopScanner();
    setSignedToken('');
    setExchangeCode('');
    setError(null);
    setSuccess(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signedToken.trim() || exchangeCode.trim().length !== 6) {
      setError('Provide the QR token and the 6-digit exchange code.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await claimLinkQr(signedToken.trim(), exchangeCode.trim());
      setSuccess(res);
      onLinked(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-qr-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-slate-900" />
            <h2 id="scan-qr-title" className="text-base font-bold text-slate-900">
              Scan Patient QR &amp; Verify Code
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close scanner modal"
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {success ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Patient Linked Successfully
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                {success.patient_name} ({success.patient_hash}) is now linked to your Doctor Portal.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center">
              <div id={READER_ID} className="mx-auto overflow-hidden rounded-lg" />
              {!scanning ? (
                <button
                  type="button"
                  onClick={() => void startCameraScan()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Camera className="h-4 w-4" />
                  Start Camera Scanner
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  Stop Camera
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                QR Signed Token (scanned or pasted manually)
              </label>
              <textarea
                rows={2}
                required
                value={signedToken}
                onChange={(e) => setSignedToken(e.target.value)}
                placeholder="Paste patient QR token here if camera is unavailable..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                6-Digit Exchange Code (from patient&apos;s screen)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={exchangeCode}
                onChange={(e) =>
                  setExchangeCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="e.g., 482910"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-base tracking-[0.25em] text-center focus:border-teal-600 focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  'Verify & Link'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
