import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquareHeart,
  PhoneCall,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { logEmergencyAlertApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';

interface EmergencyModalProps {
  open: boolean;
  symptomLogId: string | null;
  summary: string;
  onClose: () => void;
}

export function EmergencyModal({
  open,
  symptomLogId,
  summary,
  onClose,
}: EmergencyModalProps) {
  const patient = useAppStore((s) => s.patient);
  const markEmergencyContactAlerted = useAppStore(
    (s) => s.markEmergencyContactAlerted,
  );
  const [muted, setMuted] = useState(false);
  const [spouseAlertSent, setSpouseAlertSent] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    // Auto-dispatch simulated alert to emergency contact
    const timer = window.setTimeout(() => {
      setSpouseAlertSent(true);
      if (symptomLogId) {
        markEmergencyContactAlerted(symptomLogId);
      }
      void logEmergencyAlertApi(summary, patient.emergencyContactPhone);
    }, 600);

    return () => {
      window.clearTimeout(timer);
      setSpouseAlertSent(false);
    };
  }, [open, symptomLogId, markEmergencyContactAlerted, summary, patient.emergencyContactPhone]);

  useEffect(() => {
    if (!open || muted) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    const playBeep = () => {
      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextClass) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContextClass();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } catch {
        // Ignore Web Audio errors if blocked by browser autoplay policy
      }
    };

    playBeep();
    intervalRef.current = window.setInterval(playBeep, 1800);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [open, muted]);

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="emergency-title"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-red-700 p-5 text-white overflow-y-auto"
    >
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full bg-red-900/70 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="h-4 w-4" />
            High-Severity Alert
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4" /> Unmute
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" /> Mute Alarm
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close emergency modal"
              className="rounded-full bg-white/15 p-1.5 hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-red-800/80 p-5 border border-red-400/40 shadow-lg">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-8 w-8 shrink-0 text-amber-300 mt-0.5" />
            <div>
              <h2 id="emergency-title" className="text-2xl font-extrabold leading-tight">
                Please Seek Immediate Medical Care
              </h2>
              <p className="mt-2 text-sm text-red-100 leading-relaxed">
                {summary}
              </p>
            </div>
          </div>
        </div>

        {/* 1-tap emergency call buttons */}
        <div className="grid grid-cols-2 gap-3">
          <a
            href="tel:108"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-white py-4 px-3 text-red-700 font-extrabold shadow-lg active:scale-95 transition"
          >
            <PhoneCall className="h-6 w-6" />
            <span className="text-lg">Call 108</span>
            <span className="text-[11px] font-medium text-red-600">
              Ambulance (India)
            </span>
          </a>
          <a
            href="tel:112"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-amber-300 py-4 px-3 text-slate-900 font-extrabold shadow-lg active:scale-95 transition"
          >
            <PhoneCall className="h-6 w-6" />
            <span className="text-lg">Call 112</span>
            <span className="text-[11px] font-medium text-slate-800">
              National Emergency
            </span>
          </a>
        </div>

        {/* Simulated Emergency Contact Alert Card */}
        <div className="rounded-2xl bg-white text-slate-900 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <MessageSquareHeart className="h-5 w-5 text-red-600" />
              Emergency Contact ({patient.emergencyContactRelation})
            </div>
            {spouseAlertSent ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Dispatched
              </span>
            ) : (
              <span className="text-xs font-medium text-amber-700">
                Sending alert...
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm font-semibold">
            {patient.emergencyContactName} ({patient.emergencyContactPhone})
          </p>
          <p className="mt-1 text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
            [Simulated SMS/WhatsApp] &ldquo;Urgent alert from Between Visits: {patient.name} logged a high-severity symptom alert. Urgent flag also sent to Dr. Meera Sen&apos;s portal.&rdquo;
          </p>
        </div>

        <div className="rounded-xl bg-red-900/60 border border-red-400/30 p-3.5 text-xs text-red-100 leading-relaxed">
          <strong>Safety Reminder:</strong> Urgent red flag pushed to the Doctor Tab. Continue your dose as prescribed unless a doctor instructs you otherwise—never change your dose on your own.
        </div>
      </div>

      <div className="mx-auto w-full max-w-md pt-4">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl border border-white/40 bg-red-800/70 py-3 text-sm font-semibold text-white hover:bg-red-800"
        >
          Return to App
        </button>
      </div>
    </div>
  );
}
