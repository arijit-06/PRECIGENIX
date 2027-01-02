import { useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FileDown,
  MinusCircle,
  Sparkles,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { PrintableSummary } from '../components/PrintableSummary';
import { SeveritySparkline } from '../components/SeveritySparkline';
import {
  fetchPatientSummaryApi,
  getApiConfig,
  type PatientSummaryResponse,
} from '../services/api';
import { getTodayIsoDate, useAppStore } from '../store/useAppStore';
import type {
  AdherenceLog,
  DoctorNote,
  DoseChangeRecord,
  MealTiming,
  Medicine,
  Severity,
  SymptomLog,
} from '../types';
import { daysSince, formatShortDate, formatTime12h, formatTimestamp } from '../utils/dateFormat';

type TimelineEvent =
  | { kind: 'dose-change'; sortKey: string; date: string; medName: string; record: DoseChangeRecord }
  | { kind: 'symptom'; sortKey: string; date: string; log: SymptomLog }
  | { kind: 'adherence'; sortKey: string; date: string; log: AdherenceLog }
  | { kind: 'doctor-note'; sortKey: string; date: string; note: DoctorNote };

type FilterKey = 'all' | 'symptom' | 'dose-change' | 'adherence' | 'doctor-note';

const FILTER_OPTIONS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'symptom', label: 'Symptoms' },
  { key: 'dose-change', label: 'Dose Changes' },
  { key: 'adherence', label: 'Adherence' },
  { key: 'doctor-note', label: 'Doctor Notes' },
];

const SEVERITY_BADGE: Record<Severity, string> = {
  Low: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Medium: 'bg-amber-100 text-amber-800 border-amber-200',
  High: 'bg-red-100 text-red-800 border-red-200',
};

export function TimelinePage() {
  const { useMock } = getApiConfig();
  const patient = useAppStore((s) => s.patient);
  const storeMedicines = useAppStore((s) => s.medicines);
  const storeAdherenceLogs = useAppStore((s) => s.adherenceLogs);
  const storeSymptomLogs = useAppStore((s) => s.symptomLogs);
  const storeDoctorNotes = useAppStore((s) => s.doctorNotes);

  const [serverSummary, setServerSummary] = useState<PatientSummaryResponse | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');

  useEffect(() => {
    if (useMock) return;
    let active = true;
    fetchPatientSummaryApi()
      .then((sum) => {
        if (active) setServerSummary(sum);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [useMock]);

  const medicines = useMemo<Medicine[]>(() => {
    if (useMock || !serverSummary) return storeMedicines;
    return serverSummary.medicines.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      time: m.schedule_time,
      slotLabel: 'Morning',
      mealTiming: m.meal_timing as MealTiming,
      lastDoseChangeDate: m.last_dose_change_date ?? undefined,
      doseChanges: serverSummary.dose_changes
        .filter((dc) => dc.medicine_id === m.id)
        .map((dc) => ({
          id: dc.id,
          date: dc.changed_at.slice(0, 10),
          previousDosage: dc.old_dosage,
          newDosage: dc.new_dosage,
        })),
    }));
  }, [useMock, serverSummary, storeMedicines]);

  const symptomLogs = useMemo<SymptomLog[]>(() => {
    if (useMock || !serverSummary) return storeSymptomLogs;
    return serverSummary.symptom_logs
      .filter((l) => l.log_type === 'checkin')
      .map((l) => ({
        id: l.id,
        date: l.created_at.slice(0, 10),
        loggedAt: l.created_at,
        feelingFine: l.symptoms.length === 0 && !l.free_text,
        symptoms: l.symptoms,
        freeText: l.free_text,
        severity: l.triage_severity,
        isHardRedFlag: l.is_hard_red_flag,
        isRepeatedPattern: l.is_repeated_pattern,
        patternSummary: l.pattern_summary,
        doctorSummary: l.doctor_summary,
        patientMessage: '',
      }));
  }, [useMock, serverSummary, storeSymptomLogs]);

  const adherenceLogs = useMemo<AdherenceLog[]>(() => {
    if (useMock || !serverSummary) return storeAdherenceLogs;
    return serverSummary.symptom_logs
      .filter((l) => l.log_type === 'taken' || l.log_type === 'missed' || l.log_type === 'backfilled')
      .map((l) => ({
        id: l.id,
        medicineId: '',
        medicineName: l.doctor_summary,
        dosage: '',
        date: l.created_at.slice(0, 10),
        scheduledTime: '08:00',
        status: l.log_type as AdherenceLog['status'],
        loggedAt: l.created_at,
      }));
  }, [useMock, serverSummary, storeAdherenceLogs]);

  const doctorNotes = useMemo<DoctorNote[]>(() => {
    if (useMock || !serverSummary) return storeDoctorNotes;
    return serverSummary.reviews.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      action: r.action,
      messageToPatient: r.message_to_patient,
      clinicalNote: r.clinical_note,
      isSimulatedDoctor: r.is_simulated_doctor,
    }));
  }, [useMock, serverSummary, storeDoctorNotes]);

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${patient.name.replace(/\s+/g, '_')}_Visit_Summary`,
  });

  // 3-stat summary strip values
  const stats = useMemo(() => {
    const takenCount = adherenceLogs.filter(
      (l) => l.status === 'taken' || l.status === 'backfilled',
    ).length;
    const missedCount = adherenceLogs.filter(
      (l) => l.status === 'missed' || l.status === 'skipped',
    ).length;
    const total = takenCount + missedCount;
    const adherencePct = total > 0 ? Math.round((takenCount / total) * 100) : 100;
    const discomfortCount = symptomLogs.filter((s) => !s.feelingFine).length;
    const fineDays = new Set(symptomLogs.filter((s) => s.feelingFine).map((s) => s.date)).size;
    return { adherencePct, discomfortCount, fineDays };
  }, [adherenceLogs, symptomLogs]);

  // Compute pattern banner anchored to the most recent dose change
  const patternCallout = useMemo(() => {
    const changedMeds = medicines
      .filter((m) => Boolean(m.lastDoseChangeDate))
      .sort((a, b) =>
        (b.lastDoseChangeDate ?? '').localeCompare(a.lastDoseChangeDate ?? ''),
      );
    const anchorMed = changedMeds[0];
    if (!anchorMed || !anchorMed.lastDoseChangeDate) return null;

    const anchorDate = anchorMed.lastDoseChangeDate;
    const totalDays = Math.max(1, daysSince(anchorDate));
    const logsSince = symptomLogs.filter(
      (s) => !s.feelingFine && s.date >= anchorDate,
    );

    const counts = new Map<string, Set<string>>();
    for (const log of logsSince) {
      for (const sym of log.symptoms) {
        if (!counts.has(sym)) counts.set(sym, new Set());
        counts.get(sym)!.add(log.date);
      }
    }

    let topSym = '';
    let topDays = 0;
    for (const [sym, dateSet] of counts.entries()) {
      if (dateSet.size > topDays) {
        topSym = sym;
        topDays = dateSet.size;
      }
    }

    if (topDays >= 2) {
      return `${topSym} reported on ${topDays} of ${totalDays} days since ${anchorMed.name} ${anchorMed.dosage} dose increase`;
    }
    return null;
  }, [medicines, symptomLogs]);

  // Merge dose changes, symptoms, adherence, and doctor notes into chronological vertical timeline (newest first)
  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    const events: TimelineEvent[] = [];

    for (const med of medicines) {
      for (const dc of med.doseChanges) {
        events.push({
          kind: 'dose-change',
          sortKey: `${dc.date}T00:00:00.000Z`,
          date: dc.date,
          medName: med.name,
          record: dc,
        });
      }
    }

    for (const log of symptomLogs) {
      events.push({
        kind: 'symptom',
        sortKey: log.loggedAt,
        date: log.date,
        log,
      });
    }

    for (const log of adherenceLogs) {
      events.push({
        kind: 'adherence',
        sortKey: log.loggedAt,
        date: log.date,
        log,
      });
    }

    for (const note of doctorNotes) {
      events.push({
        kind: 'doctor-note',
        sortKey: note.createdAt,
        date: note.createdAt.slice(0, 10),
        note,
      });
    }

    return events.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [medicines, symptomLogs, adherenceLogs, doctorNotes]);

  const filteredEvents = useMemo(
    () =>
      activeFilter === 'all'
        ? timelineEvents
        : timelineEvents.filter((ev) => ev.kind === activeFilter),
    [timelineEvents, activeFilter],
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Responsive Header — stacks cleanly on narrow phones */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Visit Summary</h1>
          <p className="text-xs text-slate-500">
            Adherence, dose changes, and symptom patterns for your doctor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handlePrint()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800 shrink-0 w-full sm:w-auto"
        >
          <FileDown className="h-4 w-4" />
          Save / Print 1-Page PDF
        </button>
      </div>

      {/* Auto-Computed Pattern Banner */}
      {patternCallout && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
          <div className="flex items-start gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Pattern Noticed
              </p>
              <p className="mt-0.5 text-sm font-semibold text-amber-950">
                {patternCallout}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3-Stat Summary Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
          <p className="text-lg font-extrabold text-teal-800">{stats.adherencePct}%</p>
          <p className="text-[11px] font-medium text-slate-500">Adherence</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
          <p className="text-lg font-extrabold text-amber-700">{stats.discomfortCount}</p>
          <p className="text-[11px] font-medium text-slate-500">Discomfort Logs</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
          <p className="text-lg font-extrabold text-emerald-700">{stats.fineDays}</p>
          <p className="text-[11px] font-medium text-slate-500">Feeling Fine Days</p>
        </div>
      </div>

      {/* Symptom Severity Sparkline */}
      <SeveritySparkline logs={symptomLogs} />

      {/* Interactive Filter Pills */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter timeline">
        {FILTER_OPTIONS.map((opt) => {
          const active = activeFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveFilter(opt.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                active
                  ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Chronological Vertical Timeline */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
          No entries match this filter yet.
        </div>
      ) : (
        <div className="relative pl-5 space-y-3 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {filteredEvents.map((ev) => {
            if (ev.kind === 'doctor-note') {
              return (
                <div key={ev.note.id} className="relative">
                  <span className="absolute -left-5 top-3 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-700 ring-4 ring-slate-50">
                    <Stethoscope className="h-2.5 w-2.5 text-white" />
                  </span>
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                      <span>Doctor Note • {ev.note.action}</span>
                      <span>{formatShortDate(ev.date)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-800 leading-relaxed">
                      {ev.note.messageToPatient}
                    </p>
                  </div>
                </div>
              );
            }

            if (ev.kind === 'dose-change') {
              return (
                <div key={ev.record.id} className="relative">
                  <span className="absolute -left-5 top-3 flex h-4 w-4 items-center justify-center rounded-full bg-teal-700 ring-4 ring-slate-50">
                    <ArrowUpRight className="h-2.5 w-2.5 text-white" />
                  </span>
                  <div className="rounded-2xl border-2 border-teal-200 bg-teal-50 p-3.5">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-teal-800">
                      <span>Dose Change Marker</span>
                      <span>{formatShortDate(ev.date)}</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      {ev.medName} updated: {ev.record.previousDosage} →{' '}
                      {ev.record.newDosage}
                    </p>
                    {ev.record.note && (
                      <p className="mt-0.5 text-xs text-slate-600">{ev.record.note}</p>
                    )}
                  </div>
                </div>
              );
            }

            if (ev.kind === 'symptom') {
              const { log } = ev;
              return (
                <div key={log.id} className="relative">
                  <span
                    className={`absolute -left-5 top-3.5 h-3.5 w-3.5 rounded-full ring-4 ring-slate-50 ${
                      log.severity === 'High'
                        ? 'bg-red-600'
                        : log.severity === 'Medium'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                  />
                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500">
                        {formatShortDate(log.date)} • {formatTimestamp(log.loggedAt)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${SEVERITY_BADGE[log.severity]}`}
                      >
                        {log.feelingFine ? 'Feeling Fine' : `${log.severity} Severity`}
                      </span>
                    </div>

                    {!log.feelingFine && (
                      <>
                        {log.symptoms.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {log.symptoms.map((sym) => (
                              <span
                                key={sym}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800"
                              >
                                {sym}
                              </span>
                            ))}
                          </div>
                        )}
                        {log.freeText && (
                          <p className="mt-1.5 text-xs text-slate-700 italic">
                            &ldquo;{log.freeText}&rdquo;
                          </p>
                        )}
                        <p className="mt-1.5 text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                          {log.doctorSummary}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              );
            }

            const { log } = ev;
            const isMissed = log.status === 'missed';
            const isSkipped = log.status === 'skipped';
            return (
              <div key={log.id} className="relative">
                <span
                  className={`absolute -left-5 top-3 h-3 w-3 rounded-full ring-4 ring-slate-50 ${
                    isMissed
                      ? 'bg-rose-400'
                      : isSkipped
                        ? 'bg-slate-400'
                        : 'bg-teal-500'
                  }`}
                />
                <div
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                    isMissed
                      ? 'border-rose-200 bg-rose-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isMissed ? (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    ) : isSkipped ? (
                      <MinusCircle className="h-4 w-4 text-slate-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                    <div>
                      <span className="font-semibold text-slate-900">
                        {log.medicineName} {log.dosage}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({formatTime12h(log.scheduledTime)})
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-semibold capitalize ${
                        isMissed
                          ? 'text-rose-700'
                          : isSkipped
                            ? 'text-slate-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {log.status === 'backfilled' ? 'Taken (Backfilled)' : log.status}
                    </span>
                    <p className="text-[10px] text-slate-400">
                      {formatShortDate(log.date)}
                      {log.status === 'backfilled'
                        ? ` • Taken ${formatTimestamp(log.loggedAt)}`
                        : ''}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden Printable 1-Page Clinical Handoff Sheet */}
      <PrintableSummary
        ref={printRef}
        patient={patient}
        medicines={medicines}
        adherenceLogs={adherenceLogs}
        symptomLogs={symptomLogs}
        doctorNotes={doctorNotes}
        patternCallout={patternCallout}
        generatedDate={formatShortDate(getTodayIsoDate())}
      />

      {/* Visual hint if high severity exists */}
      {symptomLogs.some((s) => s.severity === 'High' && !s.acknowledgedByDoctor) && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>An urgent symptom flag is active on the Doctor Tab.</span>
        </div>
      )}
    </div>
  );
}
