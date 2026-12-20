import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCheck,
  Loader2,
  Pill,
  Send,
  ShieldAlert,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { requestDoctorReview } from '../services/api';
import {
  getHighestActiveSeverity,
  STATIC_MOCK_PATIENTS,
  useAppStore,
} from '../store/useAppStore';
import type { DoctorReviewResponse, Severity } from '../types';
import { formatShortDate, formatTimestamp } from '../utils/dateFormat';

const SEVERITY_RANK: Record<Severity, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const SEVERITY_STYLE: Record<Severity, string> = {
  High: 'bg-red-100 text-red-800 border-red-200',
  Medium: 'bg-amber-100 text-amber-800 border-amber-200',
  Low: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export function DoctorPage() {
  const patient = useAppStore((s) => s.patient);
  const medicines = useAppStore((s) => s.medicines);
  const symptomLogs = useAppStore((s) => s.symptomLogs);
  const doctorNotes = useAppStore((s) => s.doctorNotes);
  const acknowledgeAllFlags = useAppStore((s) => s.acknowledgeAllFlags);
  const addDoctorNote = useAppStore((s) => s.addDoctorNote);

  const [selectedPatientId, setSelectedPatientId] = useState<string>(patient.id);
  const [customNote, setCustomNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<DoctorReviewResponse | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const arunHighestSeverity = useMemo(
    () => getHighestActiveSeverity(symptomLogs),
    [symptomLogs],
  );

  const queue = useMemo(() => {
    const arunEntry = {
      id: patient.id,
      name: patient.name,
      age: patient.age,
      conditions: patient.conditions,
      highestSeverity: arunHighestSeverity,
      isLive: true,
      lastLogDate: symptomLogs[0]?.date ?? 'Today',
    };

    const others = STATIC_MOCK_PATIENTS.map((p) => ({
      ...p,
      isLive: false,
    }));

    return [arunEntry, ...others].sort(
      (a, b) => SEVERITY_RANK[b.highestSeverity] - SEVERITY_RANK[a.highestSeverity],
    );
  }, [patient, arunHighestSeverity, symptomLogs]);

  const selectedStaticPatient = STATIC_MOCK_PATIENTS.find(
    (p) => p.id === selectedPatientId,
  );
  const isArunSelected = selectedPatientId === patient.id;

  const flaggedLogs = useMemo(
    () => symptomLogs.filter((s) => !s.feelingFine),
    [symptomLogs],
  );

  const showToast = (msg: string) => {
    setActionFeedback(msg);
    window.setTimeout(() => setActionFeedback(null), 3500);
  };

  const handleAcknowledge = () => {
    acknowledgeAllFlags();
    addDoctorNote({
      action: 'Acknowledge',
      messageToPatient:
        'Your doctor has reviewed your recent symptom logs. Continue your dose as prescribed and never change your dose without asking your doctor.',
      isSimulatedDoctor: true,
    });
    showToast('Flags acknowledged and confirmation sent to Patient Home.');
  };

  const handleRequestEarlierVisit = () => {
    acknowledgeAllFlags();
    addDoctorNote({
      action: 'Request Earlier Visit',
      messageToPatient:
        'Dr. Verma requests an earlier clinic visit this week to review your recent symptoms after your dose change. Continue your dose as prescribed until your visit.',
      isSimulatedDoctor: true,
    });
    showToast('Earlier visit request sent to Patient Home.');
  };

  const handleSendCustomNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customNote.trim()) return;
    addDoctorNote({
      action: 'Send Note',
      messageToPatient: customNote.trim(),
      isSimulatedDoctor: true,
    });
    setCustomNote('');
    showToast('Note sent to Patient Home.');
  };

  const handleRunAiReview = async () => {
    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await requestDoctorReview({
        patientName: patient.name,
        activeMedicines: medicines.map((m) => ({
          name: m.name,
          dosage: m.dosage,
          lastDoseChangeDate: m.lastDoseChangeDate,
        })),
        flaggedLogs: flaggedLogs.map((l) => ({
          date: l.date,
          symptoms: l.symptoms,
          severity: l.severity,
          doctorSummary: l.doctorSummary,
        })),
      });
      setAiResult(result);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to run AI Doctor Review.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendAiNote = () => {
    if (!aiResult) return;
    acknowledgeAllFlags();
    addDoctorNote({
      action: aiResult.action,
      clinicalNote: aiResult.clinicalNote,
      messageToPatient: aiResult.messageToPatient,
      isSimulatedDoctor: true,
    });
    setAiResult(null);
    showToast('AI Doctor Review decision sent to Patient Home.');
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Portal Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Doctor Portal{' '}
              <span className="ml-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                Simulated Clinician Mode in Demo
              </span>
            </h1>
            <p className="text-xs text-slate-500">
              Live triage queue sorted by highest active severity flag.
            </p>
          </div>
        </div>
        {actionFeedback && (
          <span className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
            {actionFeedback}
          </span>
        )}
      </div>

      {/* Desktop 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Patient Queue */}
        <aside className="lg:col-span-4 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
            Patient Queue ({queue.length})
          </h2>
          {queue.map((item) => {
            const active = item.id === selectedPatientId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedPatientId(item.id)}
                className={`w-full text-left rounded-2xl border p-3.5 transition ${
                  active
                    ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">
                        {item.name}
                      </span>
                      <span className="text-xs text-slate-500">({item.age}y)</span>
                      {item.isLive && (
                        <span className="rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          LIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.conditions.join(' • ')}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                      SEVERITY_STYLE[item.highestSeverity]
                    }`}
                  >
                    {item.highestSeverity}
                  </span>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Patient Detail Panel */}
        <section className="lg:col-span-8 space-y-4">
          {isArunSelected ? (
            <>
              {/* Patient Header + Meds */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {patient.name}, {patient.age}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {patient.conditions.join(' • ')} • Emergency Contact:{' '}
                      {patient.emergencyContactName} ({patient.emergencyContactPhone})
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      SEVERITY_STYLE[arunHighestSeverity]
                    }`}
                  >
                    Highest Active Flag: {arunHighestSeverity}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {medicines.map((med) => (
                    <div
                      key={med.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Pill className="h-3.5 w-3.5 text-teal-700" />
                        {med.name} {med.dosage}
                      </div>
                      <p className="mt-0.5 text-slate-600">
                        {med.slotLabel} • {med.mealTiming}
                      </p>
                      {med.lastDoseChangeDate && (
                        <p className="mt-1 font-semibold text-teal-800">
                          Dose change: {formatShortDate(med.lastDoseChangeDate)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Clinician Actions */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Clinician Actions
                  </h3>
                  <button
                    type="button"
                    onClick={handleRunAiReview}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Running AI Doctor Review...
                      </>
                    ) : (
                      <>
                        <Bot className="h-4 w-4" />
                        Run AI Doctor Review
                      </>
                    )}
                  </button>
                </div>

                {aiResult && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                        AI Recommended Action: {aiResult.action}
                      </span>
                      <span className="text-[11px] font-medium text-indigo-700">
                        Simulated Clinician
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      <strong>Clinical Note:</strong> {aiResult.clinicalNote}
                    </p>
                    <p className="text-xs text-slate-800 bg-white rounded-lg p-2.5 border border-indigo-100">
                      <strong>Draft Message to Patient:</strong>{' '}
                      {aiResult.messageToPatient}
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAiResult(null)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={handleSendAiNote}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Approve &amp; Send to Patient
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAcknowledge}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    <CheckCheck className="h-4 w-4" />
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    onClick={handleRequestEarlierVisit}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <CalendarClock className="h-4 w-4" />
                    Request Earlier Visit
                  </button>
                </div>

                <form onSubmit={handleSendCustomNote} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Send a reassuring note to Arun (no dose changes)..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Note
                  </button>
                </form>
              </div>

              {/* Flagged Discomforts & Live Timeline */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Flagged Discomforts &amp; Recent Check-Ins ({flaggedLogs.length})
                </h3>
                {flaggedLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No discomforts logged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {flaggedLogs.map((log) => (
                      <div
                        key={log.id}
                        className={`rounded-xl border p-3 text-xs ${
                          log.severity === 'High' && !log.acknowledgedByDoctor
                            ? 'border-red-300 bg-red-50/70'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                SEVERITY_STYLE[log.severity]
                              }`}
                            >
                              {log.severity}
                            </span>
                            {log.isHardRedFlag && (
                              <span className="inline-flex items-center gap-1 font-bold text-red-700">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Red Flag
                              </span>
                            )}
                            {log.isRepeatedPattern && (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Repeated Pattern
                              </span>
                            )}
                            {log.acknowledgedByDoctor && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <UserCheck className="h-3.5 w-3.5" />
                                Acknowledged
                              </span>
                            )}
                          </div>
                          <span className="text-slate-500">
                            {formatShortDate(log.date)} • {formatTimestamp(log.loggedAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 font-semibold text-slate-900">
                          {log.symptoms.length > 0
                            ? log.symptoms.join(', ')
                            : 'Free-text report'}
                        </p>
                        <p className="mt-1 text-slate-700">{log.doctorSummary}</p>
                        {log.emergencyContactAlerted && (
                          <p className="mt-1 text-[11px] font-semibold text-red-700">
                            Emergency contact ({patient.emergencyContactName}) alerted.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {doctorNotes.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Sent Clinician Notes ({doctorNotes.length})
                    </p>
                    {doctorNotes.slice(0, 3).map((n) => (
                      <p key={n.id} className="text-xs text-slate-600">
                        <strong>[{n.action}]</strong> {n.messageToPatient}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : selectedStaticPatient ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedStaticPatient.name}, {selectedStaticPatient.age}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedStaticPatient.conditions.join(' • ')} (Static Demo Context)
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    SEVERITY_STYLE[selectedStaticPatient.highestSeverity]
                  }`}
                >
                  {selectedStaticPatient.highestSeverity}
                </span>
              </div>
              <p className="text-sm text-slate-700">
                {selectedStaticPatient.flaggedSummary}
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedStaticPatient.activeMedicines.map((m) => (
                  <span
                    key={m.name}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    {m.name} {m.dosage}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
