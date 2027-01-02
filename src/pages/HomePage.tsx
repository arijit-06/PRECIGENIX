import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  HeartPulse,
  MessageSquareText,
  Pill,
  QrCode,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { CheckInModal } from '../components/CheckInModal';
import { EmergencyModal } from '../components/EmergencyModal';
import { LinkDoctorQrModal } from '../components/LinkDoctorQrModal';
import { useDoseReminders } from '../hooks/useDoseReminders';
import {
  fetchPatientNotesApi,
  fetchPatientSummaryApi,
  getApiConfig,
  getAuthUser,
  recordAdherenceApi,
  type PatientSummaryResponse,
} from '../services/api';
import { getTodayIsoDate, useAppStore } from '../store/useAppStore';
import type { AdherenceLog, MealTiming, Medicine } from '../types';
import { formatShortDate, formatTime12h, formatTimestamp } from '../utils/dateFormat';

export function HomePage() {
  const patient = useAppStore((s) => s.patient);
  const storeMedicines = useAppStore((s) => s.medicines);
  const adherenceLogs = useAppStore((s) => s.adherenceLogs);
  const doctorNotes = useAppStore((s) => s.doctorNotes);
  const markDoseTaken = useAppStore((s) => s.markDoseTaken);
  const backfillMissedDose = useAppStore((s) => s.backfillMissedDose);
  const markNoteRead = useAppStore((s) => s.markNoteRead);

  const [serverSummary, setServerSummary] = useState<PatientSummaryResponse | null>(null);
  const [serverTakenIds, setServerTakenIds] = useState<Record<string, string>>({});

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [linkQrOpen, setLinkQrOpen] = useState(false);
  const [checkInContextMed, setCheckInContextMed] = useState<string | undefined>();
  const [demoReminderStage, setDemoReminderStage] = useState<null | '30min' | '5min'>(null);
  const [backfillLog, setBackfillLog] = useState<AdherenceLog | null>(null);
  const [backfillDate, setBackfillDate] = useState('');
  const [backfillTime, setBackfillTime] = useState('');
  const [backfillError, setBackfillError] = useState<string | null>(null);
  const [emergencyState, setEmergencyState] = useState<{
    open: boolean;
    logId: string | null;
    summary: string;
  }>({ open: false, logId: null, summary: '' });

  const openBackfillModal = (log: AdherenceLog) => {
    setBackfillLog(log);
    setBackfillDate(log.date);
    setBackfillTime(log.scheduledTime);
    setBackfillError(null);
  };

  const applyBackfillOffset = (minutesLate: number) => {
    if (!backfillLog) return;
    const base = new Date(`${backfillLog.date}T${backfillLog.scheduledTime}:00`);
    if (Number.isNaN(base.getTime())) return;
    base.setMinutes(base.getMinutes() + minutesLate);
    const yyyy = base.getFullYear();
    const mm = String(base.getMonth() + 1).padStart(2, '0');
    const dd = String(base.getDate()).padStart(2, '0');
    const hh = String(base.getHours()).padStart(2, '0');
    const min = String(base.getMinutes()).padStart(2, '0');
    setBackfillDate(`${yyyy}-${mm}-${dd}`);
    setBackfillTime(`${hh}:${min}`);
    setBackfillError(null);
  };

  const handleSaveBackfill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!backfillLog || !backfillDate || !backfillTime) return;
    const consumed = new Date(`${backfillDate}T${backfillTime}:00`);
    if (!Number.isNaN(consumed.getTime()) && consumed.getTime() > Date.now()) {
      setBackfillError('Please choose a date and time in the past.');
      return;
    }
    const iso = Number.isNaN(consumed.getTime())
      ? new Date().toISOString()
      : consumed.toISOString();
    backfillMissedDose(backfillLog.id, 'backfilled', iso);
    void recordAdherenceApi({
      medicine_name: backfillLog.medicineName,
      dosage: backfillLog.dosage,
      status: 'backfilled',
      consumed_at: iso,
    });
    setBackfillLog(null);
    setBackfillError(null);
  };

  const today = getTodayIsoDate();
  const { useMock } = getApiConfig();
  const [serverNotes, setServerNotes] = useState<
    { id: string; action: string; messageToPatient: string; createdAt: string }[]
  >([]);

  const refreshServerNotes = () => {
    if (useMock) return;
    fetchPatientNotesApi()
      .then((notes) => setServerNotes(notes))
      .catch(() => {});
  };

  useEffect(() => {
    if (useMock) return;
    let active = true;
    const load = () => {
      fetchPatientNotesApi()
        .then((notes) => {
          if (active) setServerNotes(notes);
        })
        .catch(() => {});
      fetchPatientSummaryApi()
        .then((sum) => {
          if (!active) return;
          setServerSummary(sum);
          const takenMap: Record<string, string> = {};
          const todayPrefix = getTodayIsoDate();
          for (const log of sum.symptom_logs) {
            if (log.log_type === 'taken' && log.created_at.startsWith(todayPrefix)) {
              for (const m of sum.medicines) {
                if (log.doctor_summary.includes(`${m.name} ${m.dosage}`)) {
                  takenMap[m.id] = log.created_at;
                }
              }
            }
          }
          setServerTakenIds(takenMap);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 30_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [useMock]);

  const medicines = useMemo<Medicine[]>(() => {
    if (useMock || !serverSummary) return storeMedicines;
    return serverSummary.medicines.map((m) => {
      const hour = Number.parseInt(m.schedule_time.split(':')[0] ?? '8', 10);
      const slotLabel: Medicine['slotLabel'] =
        hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 20 ? 'Evening' : 'Night';
      return {
        id: m.id,
        name: m.name,
        dosage: m.dosage,
        time: m.schedule_time,
        slotLabel,
        mealTiming: m.meal_timing as MealTiming,
        lastDoseChangeDate: m.last_dose_change_date ?? undefined,
        doseChanges: [],
      };
    });
  }, [useMock, serverSummary, storeMedicines]);

  const missedLogs = useMemo(
    () => (useMock ? adherenceLogs.filter((l) => l.status === 'missed') : []),
    [useMock, adherenceLogs],
  );

  const takenTodayMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!useMock) {
      for (const [k, v] of Object.entries(serverTakenIds)) {
        map.set(k, v);
      }
      return map;
    }
    for (const log of adherenceLogs) {
      if (log.date === today && log.status === 'taken') {
        map.set(log.medicineId, log.loggedAt);
      }
    }
    return map;
  }, [useMock, serverTakenIds, adherenceLogs, today]);

  const sortedMedicines = useMemo(
    () => [...medicines].sort((a, b) => a.time.localeCompare(b.time)),
    [medicines],
  );

  const nextUntakenMed = useMemo(
    () => sortedMedicines.find((m) => !takenTodayMap.has(m.id)) ?? sortedMedicines[0],
    [sortedMedicines, takenTodayMap],
  );

  const takenIdSet = useMemo(() => new Set(takenTodayMap.keys()), [takenTodayMap]);
  const { supported: notifSupported, notifEnabled, requestPermission } =
    useDoseReminders(medicines, takenIdSet);

  const handleMarkTaken = (medicineId: string, label: string) => {
    if (useMock) {
      markDoseTaken(medicineId);
    } else {
      const med = medicines.find((m) => m.id === medicineId);
      const nowIso = new Date().toISOString();
      setServerTakenIds((prev) => ({ ...prev, [medicineId]: nowIso }));
      if (med) {
        void recordAdherenceApi({
          medicine_name: med.name,
          dosage: med.dosage,
          status: 'taken',
          consumed_at: nowIso,
        });
      }
    }
    setDemoReminderStage(null);
    setCheckInContextMed(label);
    setCheckInOpen(true);
  };

  const handleTriggerDemoReminder = () => {
    setDemoReminderStage((prev) => (prev === '30min' ? '5min' : '30min'));
  };

  const getReminderBadge = (medTime: string, isTaken: boolean) => {
    if (isTaken) return null;
    if (demoReminderStage && nextUntakenMed?.time === medTime) {
      return demoReminderStage === '5min'
        ? { label: 'Due in 5 min', style: 'bg-amber-100 text-amber-800 border-amber-200' }
        : { label: 'In 30 min', style: 'bg-sky-100 text-sky-800 border-sky-200' };
    }

    const now = new Date();
    const [h, m] = medTime.split(':').map((v) => Number.parseInt(v, 10));
    const medMinutes = (h ?? 0) * 60 + (m ?? 0);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const diff = medMinutes - nowMinutes;

    if (diff >= -15 && diff <= 5) {
      return { label: '5-min reminder', style: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
    if (diff > 5 && diff <= 30) {
      return { label: '30-min reminder', style: 'bg-sky-100 text-sky-800 border-sky-200' };
    }
    if (diff < -15) {
      return { label: 'Due now', style: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    return { label: 'Upcoming', style: 'bg-slate-100 text-slate-600 border-slate-200' };
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Greeting Header Card */}
      <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-800 p-4 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-teal-100">
              {formatShortDate(today)} • Daily Companion
            </p>
            <h1 className="mt-0.5 text-xl font-bold">
              Hello,{' '}
              {(
                (!useMock ? getAuthUser()?.full_name : null) ?? patient.name
              ).split(' ')[0]}
            </h1>
            <p className="mt-1 text-xs text-teal-100/90">
              {useMock
                ? patient.conditions.join(' • ')
                : 'Daily medication & symptom tracker'}
            </p>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCheckInContextMed(undefined);
                setCheckInOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/25 transition"
            >
              <HeartPulse className="h-4 w-4" />
              How I Feel
            </button>
            <button
              type="button"
              onClick={() => setLinkQrOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-900/50 border border-teal-300/30 px-3 py-1.5 text-[11px] font-semibold text-teal-50 hover:bg-teal-900/70 transition"
            >
              <QrCode className="h-3.5 w-3.5" />
              Link Doctor (QR)
            </button>
          </div>
        </div>

        {(useMock || (notifSupported && !notifEnabled)) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-900/40 px-3 py-2 text-[11px] text-teal-100">
            {notifSupported && !notifEnabled ? (
              <button
                type="button"
                onClick={() => void requestPermission()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition"
              >
                <Bell className="h-3.5 w-3.5" />
                Enable Medicine Alerts
              </button>
            ) : (
              <span>Presentation helper:</span>
            )}
            {useMock && (
              <button
                type="button"
                onClick={handleTriggerDemoReminder}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-300 px-2.5 py-1 text-[11px] font-bold text-slate-900 hover:bg-amber-200 transition"
              >
                <BellRing className="h-3.5 w-3.5" />
                Demo: Trigger Due Reminder
              </button>
            )}
          </div>
        )}
      </section>

      {/* Active Demo Reminder Banner */}
      {demoReminderStage && nextUntakenMed && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm animate-in fade-in">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    {demoReminderStage === '5min'
                      ? '5-Min Medicine Reminder'
                      : '30-Min Heads-Up'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDemoReminderStage((s) => (s === '5min' ? '30min' : '5min'))
                    }
                    className="text-[11px] underline text-amber-700 hover:text-amber-900"
                  >
                    Switch to {demoReminderStage === '5min' ? '30-min' : '5-min'}
                  </button>
                </div>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {nextUntakenMed.name} {nextUntakenMed.dosage}
                </p>
                <p className="text-xs text-slate-600">
                  {formatTime12h(nextUntakenMed.time)} • {nextUntakenMed.mealTiming}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                handleMarkTaken(
                  nextUntakenMed.id,
                  `${nextUntakenMed.name} ${nextUntakenMed.dosage}`,
                )
              }
              className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800 shrink-0"
            >
              Mark Taken
            </button>
          </div>
        </section>
      )}

      {/* Doctor Notes from Clinician Tab (v2 Postgres only when USE_MOCK=false) */}
      {(useMock ? doctorNotes.length > 0 : serverNotes.length > 0) && (
        <section className="space-y-2">
          {!useMock && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={refreshServerNotes}
                className="text-[11px] font-semibold text-teal-700 hover:underline"
              >
                Refresh notes
              </button>
            </div>
          )}
          {!useMock && serverNotes.slice(0, 3).map((note) => (
            <div
              key={`srv-${note.id}`}
              className={`rounded-2xl border p-4 shadow-xs ${
                note.action === 'Request Earlier Visit'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-teal-200 bg-teal-50'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-800">
                <Stethoscope className="h-4 w-4" />
                Doctor Note (Live) • {note.action}
              </div>
              <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">
                {note.messageToPatient}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Received at {formatTimestamp(note.createdAt)}
              </p>
            </div>
          ))}
          {useMock && doctorNotes.slice(0, 2).map((note) => (
            <div
              key={note.id}
              className={`rounded-2xl border p-4 shadow-xs ${
                note.action === 'Request Earlier Visit'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-teal-200 bg-teal-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-800">
                  <Stethoscope className="h-4 w-4" />
                  Doctor Note • {note.action}
                </div>
                {!note.read && (
                  <button
                    type="button"
                    onClick={() => markNoteRead(note.id)}
                    className="text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    Mark read
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">
                {note.messageToPatient}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Received at {formatTimestamp(note.createdAt)}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Missed Log Recovery Banner */}
      {missedLogs.length > 0 && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4">
          <div className="flex items-start gap-3">
            <MessageSquareText className="h-5 w-5 shrink-0 text-indigo-700 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-indigo-950">
                Missed last night&apos;s log? Tap to log or mark as skipped — no broken streaks
              </p>
              <div className="mt-2.5 space-y-2">
                {missedLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-indigo-100"
                  >
                    <div className="text-xs">
                      <span className="font-bold text-slate-900">
                        {log.medicineName} {log.dosage}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({formatShortDate(log.date)} • {formatTime12h(log.scheduledTime)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openBackfillModal(log)}
                        className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Took it
                      </button>
                      <button
                        type="button"
                        onClick={() => backfillMissedDose(log.id, 'skipped')}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Mark Skipped
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Today's Medicine Schedule */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Today&apos;s Medicines
          </h2>
          <span className="text-xs font-medium text-slate-500">
            {takenTodayMap.size} of {sortedMedicines.length} taken
          </span>
        </div>

        {sortedMedicines.map((med) => {
          const takenAt = takenTodayMap.get(med.id);
          const isTaken = Boolean(takenAt);
          const badge = getReminderBadge(med.time, isTaken);

          return (
            <div
              key={med.id}
              className={`rounded-2xl border p-4 transition ${
                isTaken
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-slate-200 bg-white shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      isTaken
                        ? 'bg-emerald-600 text-white'
                        : 'bg-teal-50 text-teal-700'
                    }`}
                  >
                    {isTaken ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Pill className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {med.name} {med.dosage}
                      </h3>
                      {badge && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {med.slotLabel} • {formatTime12h(med.time)} • {med.mealTiming}
                      </span>
                    </div>
                    {med.lastDoseChangeDate && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                        <Sparkles className="h-3 w-3" />
                        Dose updated on {formatShortDate(med.lastDoseChangeDate)}
                      </p>
                    )}
                  </div>
                </div>

                {isTaken ? (
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                      <Check className="h-3.5 w-3.5" /> Taken
                    </span>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {takenAt ? formatTimestamp(takenAt) : ''}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      handleMarkTaken(med.id, `${med.name} ${med.dosage}`)
                    }
                    className="rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-800 active:scale-95 transition shrink-0"
                  >
                    Mark Taken
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Missed Dose Consumption Time Modal */}
      {backfillLog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="backfill-title"
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveBackfill}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  Missed Log Recovery
                </p>
                <h2 id="backfill-title" className="text-lg font-bold text-slate-900">
                  When did you take it?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBackfillLog(null)}
                aria-label="Close backfill modal"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <strong>
                {backfillLog.medicineName} {backfillLog.dosage}
              </strong>{' '}
              — scheduled for {formatShortDate(backfillLog.date)} at{' '}
              {formatTime12h(backfillLog.scheduledTime)}.
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1.5">
                Quick select
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyBackfillOffset(0)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  At scheduled time
                </button>
                <button
                  type="button"
                  onClick={() => applyBackfillOffset(30)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  ~30 min late
                </button>
                <button
                  type="button"
                  onClick={() => applyBackfillOffset(60)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  ~1 hr late
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="backfill-date"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Date taken
                </label>
                <input
                  id="backfill-date"
                  type="date"
                  required
                  max={today}
                  value={backfillDate}
                  onChange={(e) => {
                    setBackfillDate(e.target.value);
                    setBackfillError(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="backfill-time"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Time taken
                </label>
                <input
                  id="backfill-time"
                  type="time"
                  required
                  value={backfillTime}
                  onChange={(e) => {
                    setBackfillTime(e.target.value);
                    setBackfillError(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {backfillError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {backfillError}
              </p>
            )}

            <p className="rounded-lg bg-teal-50 border border-teal-100 px-3 py-2 text-[11px] text-teal-900">
              Logging the actual time helps your doctor spot patterns accurately. Continue your regular schedule—never double up or change your dose without asking your doctor.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBackfillLog(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
              >
                Save Log
              </button>
            </div>
          </form>
        </div>
      )}

      <CheckInModal
        open={checkInOpen}
        contextMedicineName={checkInContextMed}
        onClose={() => setCheckInOpen(false)}
        onHighSeverityTriggered={(logId, summary) =>
          setEmergencyState({ open: true, logId, summary })
        }
      />

      <EmergencyModal
        open={emergencyState.open}
        symptomLogId={emergencyState.logId}
        summary={emergencyState.summary}
        onClose={() =>
          setEmergencyState({ open: false, logId: null, summary: '' })
        }
      />

      <LinkDoctorQrModal
        open={linkQrOpen}
        onClose={() => setLinkQrOpen(false)}
      />
    </div>
  );
}
