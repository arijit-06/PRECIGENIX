import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Pill,
  RefreshCw,
  ScanLine,
  Send,
  ShieldAlert,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import {
  fetchLinkedPatients,
  fetchLinkedPatientSummary,
  getApiConfig,
  getAuthUser,
  requestDoctorReview,
  sendDoctorNoteApi,
  type LinkedPatientItem,
  type LinkedPatientSummary,
} from '../services/api';
import {
  getHighestActiveSeverity,
  STATIC_MOCK_PATIENTS,
  useAppStore,
} from '../store/useAppStore';
import type { DoctorReviewResponse, Severity } from '../types';
import { formatShortDate, formatTimestamp } from '../utils/dateFormat';

const ScanPatientQrModal = lazy(() =>
  import('../components/ScanPatientQrModal').then((m) => ({
    default: m.ScanPatientQrModal,
  })),
);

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
  const { useMock } = getApiConfig();

  // v1 mock store
  const mockPatient = useAppStore((s) => s.patient);
  const mockMedicines = useAppStore((s) => s.medicines);
  const mockSymptomLogs = useAppStore((s) => s.symptomLogs);
  const mockDoctorNotes = useAppStore((s) => s.doctorNotes);
  const acknowledgeAllFlags = useAppStore((s) => s.acknowledgeAllFlags);
  const addDoctorNote = useAppStore((s) => s.addDoctorNote);

  // Shared UI state
  const [selectedMockId, setSelectedMockId] = useState<string>(mockPatient.id);
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatientItem[]>([]);
  const [selectedHash, setSelectedHash] = useState<string | null>(null);
  const [selectedSummary, setSelectedSummary] = useState<LinkedPatientSummary | null>(null);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [scanQrOpen, setScanQrOpen] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<DoctorReviewResponse | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ msg: string; error?: boolean } | null>(null);

  const showToast = (msg: string, error = false) => {
    setActionFeedback({ msg, error });
    window.setTimeout(() => setActionFeedback(null), 4000);
  };

  const reloadQueue = async () => {
    if (useMock) return;
    setLoadingQueue(true);
    try {
      const list = await fetchLinkedPatients();
      setLinkedPatients(list);
      setSelectedHash((prev) =>
        prev && list.some((p) => p.patient_hash === prev)
          ? prev
          : list[0]?.patient_hash ?? null,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load linked patients.',
        true,
      );
    } finally {
      setLoadingQueue(false);
    }
  };

  const reloadSummary = async (hash: string) => {
    if (useMock) return;
    setLoadingSummary(true);
    try {
      const sum = await fetchLinkedPatientSummary(hash);
      setSelectedSummary(sum);
    } catch (err) {
      setSelectedSummary(null);
      showToast(
        err instanceof Error ? err.message : 'Failed to load patient summary.',
        true,
      );
    } finally {
      setLoadingSummary(false);
    }
  };

  useEffect(() => {
    if (useMock) return;
    let active = true;
    fetchLinkedPatients()
      .then((list) => {
        if (!active) return;
        setLinkedPatients(list);
        if (list.length > 0) {
          setSelectedHash((prev) => prev ?? list[0].patient_hash);
        }
      })
      .catch((err) => {
        if (!active) return;
        setActionFeedback({
          msg: err instanceof Error ? err.message : 'Failed to load linked patients.',
          error: true,
        });
      });
    return () => {
      active = false;
    };
  }, [useMock]);

  useEffect(() => {
    if (useMock || !selectedHash) return;
    let active = true;
    fetchLinkedPatientSummary(selectedHash)
      .then((sum) => {
        if (active) setSelectedSummary(sum);
      })
      .catch(() => {
        if (active) setSelectedSummary(null);
      });
    return () => {
      active = false;
    };
  }, [useMock, selectedHash]);

  // Derived view models for v1 mock vs v2 live Postgres
  const mockHighestSeverity = useMemo(
    () => getHighestActiveSeverity(mockSymptomLogs),
    [mockSymptomLogs],
  );

  const mockQueue = useMemo(() => {
    const arunEntry = {
      id: mockPatient.id,
      name: mockPatient.name,
      subtitle: mockPatient.conditions.join(' • '),
      highestSeverity: mockHighestSeverity,
      isLive: true,
    };
    const others = STATIC_MOCK_PATIENTS.map((p) => ({
      id: p.id,
      name: p.name,
      subtitle: p.conditions.join(' • '),
      highestSeverity: p.highestSeverity,
      isLive: false,
    }));
    return [arunEntry, ...others].sort(
      (a, b) => SEVERITY_RANK[b.highestSeverity] - SEVERITY_RANK[a.highestSeverity],
    );
  }, [mockPatient, mockHighestSeverity]);

  const activeLinkedItem = useMemo(
    () => linkedPatients.find((p) => p.patient_hash === selectedHash) ?? null,
    [linkedPatients, selectedHash],
  );

  const selectedStaticMock = STATIC_MOCK_PATIENTS.find((p) => p.id === selectedMockId);

  const handleClinicianNote = async (
    action: DoctorReviewResponse['action'],
    messageToPatient: string,
    clinicalNote = '',
  ) => {
    if (!useMock) {
      if (!selectedHash) {
        showToast('Select or link a patient first.', true);
        return false;
      }
      try {
        await sendDoctorNoteApi({
          patient_hash: selectedHash,
          action,
          message_to_patient: messageToPatient,
          clinical_note: clinicalNote,
        });
        await reloadSummary(selectedHash);
        showToast(`Saved (${action}) and delivered to patient.`);
        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to send note to server.',
          true,
        );
        return false;
      }
    }

    acknowledgeAllFlags();
    addDoctorNote({
      action,
      clinicalNote,
      messageToPatient,
      isSimulatedDoctor: true,
    });
    showToast(`Saved (${action}) — visible on Patient Home.`);
    return true;
  };

  const handleAcknowledge = () =>
    void handleClinicianNote(
      'Acknowledge',
      'Your doctor has reviewed your recent symptom logs. Continue your dose as prescribed and never change your dose without asking your doctor.',
    );

  const doctorDisplayName = (!useMock ? getAuthUser()?.full_name : null) ?? 'Dr. Meera Sen';

  const handleRequestEarlierVisit = () =>
    void handleClinicianNote(
      'Request Earlier Visit',
      `${doctorDisplayName} requests an earlier clinic visit this week to review your recent symptoms after your dose change. Continue your dose as prescribed until your visit.`,
    );

  const handleSendCustomNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customNote.trim()) return;
    const ok = await handleClinicianNote('Send Note', customNote.trim());
    if (ok) setCustomNote('');
  };

  const handleRunAiReview = async () => {
    setAiLoading(true);
    setAiResult(null);
    try {
      const payload = useMock
        ? {
            patientName: mockPatient.name,
            activeMedicines: mockMedicines.map((m) => ({
              name: m.name,
              dosage: m.dosage,
              lastDoseChangeDate: m.lastDoseChangeDate,
            })),
            flaggedLogs: mockSymptomLogs
              .filter((l) => !l.feelingFine)
              .map((l) => ({
                date: l.date,
                symptoms: l.symptoms,
                severity: l.severity,
                doctorSummary: l.doctorSummary,
              })),
          }
        : {
            ...(selectedHash ? { patient_hash: selectedHash } : {}),
            patientName: selectedSummary?.full_name ?? '',
            activeMedicines: [],
            flaggedLogs: [],
          };

      const result = await requestDoctorReview(payload);
      setAiResult(result);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to run AI Doctor Review.',
        true,
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendAiNote = async () => {
    if (!aiResult) return;
    const ok = await handleClinicianNote(
      aiResult.action,
      aiResult.messageToPatient,
      aiResult.clinicalNote,
    );
    if (ok) setAiResult(null);
  };

  // Unified detail panel data
  const showDetail = useMock ? selectedMockId === mockPatient.id : Boolean(selectedHash && selectedSummary);
  const displayName = useMock ? mockPatient.name : (selectedSummary?.full_name ?? '');
  const displaySubtitle = useMock
    ? `${mockPatient.conditions.join(' • ')} • Emergency Contact: ${mockPatient.emergencyContactName} (${mockPatient.emergencyContactPhone})`
    : `Tag: ${selectedHash ?? ''} • Emergency Contact: ${activeLinkedItem?.emergency_contact_phone ?? 'Not provided'}`;
  const displaySeverity: Severity = useMock
    ? mockHighestSeverity
    : (activeLinkedItem?.highest_severity ?? 'Low');

  const displayMedicines = useMock
    ? mockMedicines.map((m) => ({
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        schedule: `${m.slotLabel} • ${m.mealTiming}`,
        lastDoseChangeDate: m.lastDoseChangeDate ?? null,
      }))
    : (selectedSummary?.medicines ?? []).map((m) => ({
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        schedule: `${m.schedule_time} • ${m.meal_timing}`,
        lastDoseChangeDate: m.last_dose_change_date,
      }));

  const displayLogs = useMock
    ? mockSymptomLogs
        .filter((l) => !l.feelingFine)
        .map((l) => ({
          id: l.id,
          severity: l.severity,
          isHardRedFlag: l.isHardRedFlag,
          isRepeatedPattern: l.isRepeatedPattern,
          acknowledged: Boolean(l.acknowledgedByDoctor),
          dateLabel: `${formatShortDate(l.date)} • ${formatTimestamp(l.loggedAt)}`,
          symptoms: l.symptoms,
          doctorSummary: l.doctorSummary,
          alerted: Boolean(l.emergencyContactAlerted),
        }))
    : (selectedSummary?.symptom_logs ?? [])
        .filter((l) => l.log_type === 'checkin' && (l.symptoms.length > 0 || Boolean(l.free_text)))
        .map((l) => ({
          id: l.id,
          severity: l.triage_severity,
          isHardRedFlag: l.is_hard_red_flag,
          isRepeatedPattern: l.is_repeated_pattern,
          acknowledged: false,
          dateLabel: new Date(l.created_at).toLocaleString('en-IN'),
          symptoms: l.symptoms,
          doctorSummary: l.doctor_summary,
          alerted: false,
        }));

  const displayNotes = useMock
    ? mockDoctorNotes.map((n) => ({
        id: n.id,
        action: n.action,
        message: n.messageToPatient,
        createdAt: n.createdAt,
      }))
    : (selectedSummary?.reviews ?? []).map((r) => ({
        id: r.id,
        action: r.action,
        message: r.message_to_patient,
        createdAt: r.created_at,
      }));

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
                {useMock ? 'Simulated Clinician Mode (v1 Demo)' : 'Live v2 (PostgreSQL)'}
              </span>
            </h1>
            <p className="text-xs text-slate-500">
              {useMock
                ? 'Local demo queue sorted by highest active severity flag.'
                : 'Linked patients only — verified via QR + 6-digit code.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {actionFeedback && (
            <span
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                actionFeedback.error
                  ? 'bg-red-100 text-red-900'
                  : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {actionFeedback.msg}
            </span>
          )}
          {!useMock && (
            <button
              type="button"
              onClick={() => void reloadQueue()}
              disabled={loadingQueue}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
          <button
            type="button"
            onClick={() => setScanQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
          >
            <ScanLine className="h-4 w-4" />
            Scan Patient QR
          </button>
        </div>
      </div>

      {/* Desktop 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Patient Queue */}
        <aside className="lg:col-span-4 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
            {useMock
              ? `Patient Queue (${mockQueue.length})`
              : `Linked Patients (${linkedPatients.length})`}
          </h2>

          {useMock ? (
            mockQueue.map((item) => {
              const active = item.id === selectedMockId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedMockId(item.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition ${
                    active
                      ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">{item.name}</span>
                        {item.isLive && (
                          <span className="rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            LIVE
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{item.subtitle}</p>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-bold shrink-0 ${SEVERITY_STYLE[item.highestSeverity]}`}
                    >
                      {item.highestSeverity}
                    </span>
                  </div>
                </button>
              );
            })
          ) : linkedPatients.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500 space-y-2">
              <p className="font-semibold text-slate-700">No linked patients yet</p>
              <p>Click <strong>Scan Patient QR</strong> to link with a patient using their QR code and 6-digit exchange code.</p>
            </div>
          ) : (
            linkedPatients.map((lp) => {
              const active = lp.patient_hash === selectedHash;
              return (
                <button
                  key={lp.patient_hash}
                  type="button"
                  onClick={() => setSelectedHash(lp.patient_hash)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition ${
                    active
                      ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">{lp.full_name}</span>
                        <span className="rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          v2
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {lp.patient_hash} • {lp.flagged_logs_count} flagged
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-bold shrink-0 ${SEVERITY_STYLE[lp.highest_severity]}`}
                    >
                      {lp.highest_severity}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Patient Detail Panel */}
        <section className="lg:col-span-8 space-y-4">
          {!useMock && loadingSummary ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
              Loading patient record from PostgreSQL...
            </div>
          ) : showDetail ? (
            <>
              {/* Patient Header + Meds */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{displayName}</h2>
                    <p className="text-xs text-slate-500">{displaySubtitle}</p>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${SEVERITY_STYLE[displaySeverity]}`}
                  >
                    Highest Active Flag: {displaySeverity}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {displayMedicines.length === 0 ? (
                    <p className="text-xs text-slate-500">No active medicines recorded.</p>
                  ) : (
                    displayMedicines.map((med) => (
                      <div
                        key={med.id}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <Pill className="h-3.5 w-3.5 text-teal-700" />
                          {med.name} {med.dosage}
                        </div>
                        <p className="mt-0.5 text-slate-600">{med.schedule}</p>
                        {med.lastDoseChangeDate && (
                          <p className="mt-1 font-semibold text-teal-800">
                            Dose change: {formatShortDate(med.lastDoseChangeDate)}
                          </p>
                        )}
                      </div>
                    ))
                  )}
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
                    onClick={() => void handleRunAiReview()}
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
                      <strong>Draft Message to Patient:</strong> {aiResult.messageToPatient}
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
                        onClick={() => void handleSendAiNote()}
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

                <form onSubmit={(e) => void handleSendCustomNote(e)} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder={`Send a reassuring note to ${displayName.split(' ')[0]} (no dose changes)...`}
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
                  Flagged Discomforts &amp; Recent Check-Ins ({displayLogs.length})
                </h3>
                {displayLogs.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-emerald-950">
                        Newly linked — no discomfort alerts yet
                      </p>
                      <p className="text-emerald-800">
                        This patient is currently low-risk with zero flagged symptoms. New check-ins and red flags will appear here automatically.
                        {activeLinkedItem?.linked_at
                          ? ` Linked on ${new Date(activeLinkedItem.linked_at).toLocaleDateString('en-IN')}.`
                          : ''}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {displayLogs.map((log) => (
                      <div
                        key={log.id}
                        className={`rounded-xl border p-3 text-xs ${
                          log.severity === 'High' && !log.acknowledged
                            ? 'border-red-300 bg-red-50/70'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${SEVERITY_STYLE[log.severity]}`}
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
                            {log.acknowledged && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <UserCheck className="h-3.5 w-3.5" />
                                Acknowledged
                              </span>
                            )}
                          </div>
                          <span className="text-slate-500">{log.dateLabel}</span>
                        </div>
                        <p className="mt-1.5 font-semibold text-slate-900">
                          {log.symptoms.length > 0 ? log.symptoms.join(', ') : 'Free-text report'}
                        </p>
                        <p className="mt-1 text-slate-700">{log.doctorSummary}</p>
                        {log.alerted && (
                          <p className="mt-1 text-[11px] font-semibold text-red-700">
                            Emergency contact ({mockPatient.emergencyContactName}) alerted.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {displayNotes.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Sent Clinician Notes ({displayNotes.length})
                    </p>
                    {displayNotes.slice(0, 5).map((n) => (
                      <p key={n.id} className="text-xs text-slate-600">
                        <strong>[{n.action}]</strong> {n.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : useMock && selectedStaticMock ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedStaticMock.name}, {selectedStaticMock.age}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedStaticMock.conditions.join(' • ')} (Static Demo Context)
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${SEVERITY_STYLE[selectedStaticMock.highestSeverity]}`}
                >
                  {selectedStaticMock.highestSeverity}
                </span>
              </div>
              <p className="text-sm text-slate-700">{selectedStaticMock.flaggedSummary}</p>
              <div className="flex flex-wrap gap-2">
                {selectedStaticMock.activeMedicines.map((m) => (
                  <span
                    key={m.name}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    {m.name} {m.dosage}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              Select a linked patient on the left or scan a patient QR code to view their record.
            </div>
          )}
        </section>
      </div>

      {scanQrOpen && (
        <Suspense fallback={null}>
          <ScanPatientQrModal
            open={scanQrOpen}
            onClose={() => setScanQrOpen(false)}
            onLinked={(result) => {
              showToast(`Linked ${result.patient_name} (${result.patient_hash})`);
              setSelectedHash(result.patient_hash);
              void reloadQueue();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
