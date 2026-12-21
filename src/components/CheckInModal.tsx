import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  ShieldCheck,
  Smile,
  Stethoscope,
  X,
} from 'lucide-react';
import { recordFeelingFineApi, triageCheckIn } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { TriageResponse } from '../types';

const PRESET_SYMPTOMS = [
  'Headache',
  'Nausea',
  'Dizziness',
  'Tiredness',
  'Pain',
  'Sleep',
  'Mood',
];

interface CheckInModalProps {
  open: boolean;
  contextMedicineName?: string;
  onClose: () => void;
  onHighSeverityTriggered: (logId: string, summary: string) => void;
}

type Step = 'initial' | 'details' | 'result';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function CheckInModal({
  open,
  contextMedicineName,
  onClose,
  onHighSeverityTriggered,
}: CheckInModalProps) {
  const patient = useAppStore((s) => s.patient);
  const medicines = useAppStore((s) => s.medicines);
  const symptomLogs = useAppStore((s) => s.symptomLogs);
  const addSymptomLog = useAppStore((s) => s.addSymptomLog);

  const [step, setStep] = useState<Step>('initial');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [freeText, setFreeText] = useState('');
  const [userSeverity, setUserSeverity] = useState<'Mild' | 'Moderate' | 'Severe'>('Mild');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<TriageResponse | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (
          window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionInstance;
            webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
          }
        ).webkitSpeechRecognition
      : undefined;

  if (!open) return null;

  const resetAndClose = () => {
    if (recognitionRef.current && listening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setStep('initial');
    setSelectedSymptoms([]);
    setFreeText('');
    setUserSeverity('Mild');
    setSubmitting(false);
    setError(null);
    setTriageResult(null);
    setListening(false);
    onClose();
  };

  const handleFeelingFine = () => {
    void recordFeelingFineApi().catch(() => {
      // Keep local log even if offline
    });
    addSymptomLog({
      feelingFine: true,
      symptoms: [],
      freeText: '',
      severity: 'Low',
      isHardRedFlag: false,
      isRepeatedPattern: false,
      patternSummary: null,
      doctorSummary: 'Patient checked in: Feeling fine.',
      patientMessage:
        'Great to hear! Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.',
    });
    setTriageResult({
      severity: 'Low',
      isHardRedFlag: false,
      isRepeatedPattern: false,
      patternSummary: null,
      doctorSummary: 'Patient checked in: Feeling fine.',
      patientMessage:
        'Great to hear! Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.',
    });
    setStep('result');
  };

  const toggleSymptom = (symptom: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom)
        ? prev.filter((s) => s !== symptom)
        : [...prev, symptom],
    );
  };

  const toggleVoiceInput = () => {
    if (!SpeechRecognitionCtor) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setFreeText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSubmitDiscomfort = async () => {
    if (selectedSymptoms.length === 0 && !freeText.trim()) {
      setError('Please select at least one symptom or describe how you feel.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const response = await triageCheckIn({
        patientId: patient.id,
        symptoms: selectedSymptoms,
        freeText: freeText.trim(),
        userSeverity,
        activeMedicines: medicines.map((m) => ({
          name: m.name,
          dosage: m.dosage,
          lastDoseChangeDate: m.lastDoseChangeDate,
        })),
        recentLogs: symptomLogs
          .filter((l) => !l.feelingFine)
          .map((l) => ({
            date: l.date,
            symptoms: l.symptoms,
            severity: l.severity,
          })),
      });

      const savedLog = addSymptomLog({
        feelingFine: false,
        symptoms: selectedSymptoms,
        freeText: freeText.trim(),
        userSeverity,
        severity: response.severity,
        isHardRedFlag: response.isHardRedFlag,
        isRepeatedPattern: response.isRepeatedPattern,
        patternSummary: response.patternSummary,
        doctorSummary: response.doctorSummary,
        patientMessage: response.patientMessage,
      });

      if (response.severity === 'High') {
        resetAndClose();
        onHighSeverityTriggered(savedLog.id, response.doctorSummary);
        return;
      }

      setTriageResult(response);
      setStep('result');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach triage service. Check Dev Settings.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-title"
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              30-Second Check-In
            </p>
            <h2 id="checkin-title" className="text-lg font-bold text-slate-900">
              {contextMedicineName
                ? `After taking ${contextMedicineName}`
                : 'How are you feeling right now?'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close check-in"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === 'initial' && (
          <div className="mt-5 space-y-3">
            <p className="text-sm text-slate-600">
              Tap one option so your doctor has an accurate record between visits.
            </p>
            <div className="grid grid-cols-1 gap-3 pt-1">
              <button
                type="button"
                onClick={handleFeelingFine}
                className="flex items-center gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-4 text-left transition hover:bg-emerald-100 active:scale-[0.99]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Smile className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-base font-bold text-emerald-950">
                    Feeling fine
                  </div>
                  <div className="text-xs text-emerald-800">
                    No side effects or discomfort today
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep('details')}
                className="flex items-center gap-3 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-left transition hover:bg-amber-100 active:scale-[0.99]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-base font-bold text-amber-950">
                    Something&apos;s off
                  </div>
                  <div className="text-xs text-amber-800">
                    Log a symptom or note for your doctor
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {step === 'details' && (
          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Select any symptoms
              </label>
              <div className="flex flex-wrap gap-2">
                {PRESET_SYMPTOMS.map((symptom) => {
                  const active = selectedSymptoms.includes(symptom);
                  return (
                    <button
                      key={symptom}
                      type="button"
                      onClick={() => toggleSymptom(symptom)}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition border ${
                        active
                          ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {symptom}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="symptom-other"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Other / In your own words
                </label>
                {SpeechRecognitionCtor ? (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      listening
                        ? 'bg-red-100 text-red-700 animate-pulse'
                        : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                    }`}
                  >
                    {listening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" /> Listening...
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" /> Speak
                      </>
                    )}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Voice unsupported in this browser
                  </span>
                )}
              </div>
              <textarea
                id="symptom-other"
                rows={3}
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="e.g., mild headache after breakfast, or feeling dizzy when standing..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                How intense is it?
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Mild', 'Moderate', 'Severe'] as const).map((level) => {
                  const active = userSeverity === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setUserSeverity(level)}
                      className={`rounded-xl py-2 text-sm font-semibold border transition ${
                        active
                          ? level === 'Severe'
                            ? 'border-red-600 bg-red-600 text-white'
                            : level === 'Moderate'
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('initial')}
                disabled={submitting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleSubmitDiscomfort}
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Logging...
                  </>
                ) : (
                  'Save Check-In'
                )}
              </button>
            </div>
          </div>
        )}

        {step === 'result' && triageResult && (
          <div className="mt-5 space-y-4">
            <div
              className={`rounded-2xl p-4 border ${
                triageResult.severity === 'Medium'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {triageResult.severity === 'Medium' ? (
                  <Stethoscope className="h-6 w-6 shrink-0 text-amber-700 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700 mt-0.5" />
                )}
                <div className="space-y-1.5">
                  <div className="text-sm font-bold">
                    {triageResult.severity === 'Medium'
                      ? 'Flagged for Your Doctor'
                      : 'Check-In Recorded'}
                  </div>
                  {triageResult.patternSummary && (
                    <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-amber-900 border border-amber-200">
                      Pattern noticed: {triageResult.patternSummary}
                    </div>
                  )}
                  <p className="text-sm leading-relaxed">
                    {triageResult.patientMessage}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
              <span>
                <strong>Safety reminder:</strong> Continue your dose as prescribed. Never change your dose without asking your doctor.
              </span>
            </div>

            <button
              type="button"
              onClick={resetAndClose}
              className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
