import { forwardRef } from 'react';
import type {
  AdherenceLog,
  DoctorNote,
  Medicine,
  PatientProfile,
  SymptomLog,
} from '../types';
import { formatShortDate, formatTime12h } from '../utils/dateFormat';
import { SeveritySparkline } from './SeveritySparkline';

interface PrintableSummaryProps {
  patient: PatientProfile;
  medicines: Medicine[];
  adherenceLogs: AdherenceLog[];
  symptomLogs: SymptomLog[];
  doctorNotes?: DoctorNote[];
  patternCallout: string | null;
  generatedDate: string;
}

export const PrintableSummary = forwardRef<HTMLDivElement, PrintableSummaryProps>(
  function PrintableSummary(
    { patient, medicines, adherenceLogs, symptomLogs, doctorNotes = [], patternCallout, generatedDate },
    ref,
  ) {
    const takenCount = adherenceLogs.filter(
      (l) => l.status === 'taken' || l.status === 'backfilled',
    ).length;
    const missedCount = adherenceLogs.filter(
      (l) => l.status === 'missed' || l.status === 'skipped',
    ).length;
    const totalDoses = takenCount + missedCount;
    const adherencePct =
      totalDoses > 0 ? Math.round((takenCount / totalDoses) * 100) : 100;

    const feelingFineCount = symptomLogs.filter((s) => s.feelingFine).length;
    const discomfortLogs = symptomLogs.filter((s) => !s.feelingFine);

    return (
      <div
        ref={ref}
        className="hidden print:block bg-white text-slate-900 p-6 text-xs leading-snug"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
              Between Visits • Clinical Handoff Sheet
            </p>
            <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
              {patient.name} ({patient.age}y)
            </h1>
            <p className="text-slate-600">
              Conditions: {patient.conditions.join(', ')}
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold">Generated: {generatedDate}</p>
            <p className="text-slate-600">
              Emergency Contact: {patient.emergencyContactName} (
              {patient.emergencyContactPhone})
            </p>
          </div>
        </div>

        {/* Pattern Callout */}
        {patternCallout && (
          <div className="mt-3 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 font-semibold text-amber-950">
            Pattern Noticed: {patternCallout}
          </div>
        )}

        {/* Active Medications & Dose Changes */}
        <div className="mt-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1 mb-2">
            Active Medications &amp; Recent Dose Changes
          </h2>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-600">
                <th className="py-1">Medication</th>
                <th className="py-1">Schedule</th>
                <th className="py-1">Last Dose Change</th>
              </tr>
            </thead>
            <tbody>
              {medicines.map((med) => {
                const latestChange = med.doseChanges[0];
                return (
                  <tr key={med.id} className="border-b border-slate-100">
                    <td className="py-1.5 font-semibold">
                      {med.name} {med.dosage}
                    </td>
                    <td className="py-1.5">
                      {med.slotLabel} ({formatTime12h(med.time)}, {med.mealTiming})
                    </td>
                    <td className="py-1.5">
                      {latestChange
                        ? `${formatShortDate(latestChange.date)}: ${latestChange.previousDosage} → ${latestChange.newDosage}`
                        : 'No recent change'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Adherence Summary */}
        <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-300 px-3 py-2">
          <div>
            <span className="font-bold">Adherence (Logged Window):</span>{' '}
            {adherencePct}% ({takenCount} taken / {totalDoses} scheduled)
          </div>
          <div className="text-slate-600">
            Missed/Skipped: {missedCount} • &ldquo;Feeling Fine&rdquo; Check-Ins: {feelingFineCount}
          </div>
        </div>

        {doctorNotes.length > 0 && (
          <div className="mt-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1 mb-2">
              Clinician Notes &amp; Decisions
            </h2>
            {doctorNotes.slice(0, 3).map((n) => (
              <p key={n.id} className="mb-1">
                <strong>[{n.action}]</strong> {n.messageToPatient}
              </p>
            ))}
          </div>
        )}

        <div className="mt-4">
          <SeveritySparkline logs={symptomLogs} />
        </div>

        {/* Symptom & Discomfort Log */}
        <div className="mt-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-300 pb-1 mb-2">
            Logged Discomforts &amp; Triage Summaries
          </h2>
          {discomfortLogs.length === 0 ? (
            <p className="text-slate-500 italic">
              No discomforts logged in this period.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-600">
                  <th className="py-1 w-24">Date</th>
                  <th className="py-1 w-20">Severity</th>
                  <th className="py-1 w-32">Symptoms</th>
                  <th className="py-1">Clinical Summary</th>
                </tr>
              </thead>
              <tbody>
                {discomfortLogs.slice(0, 10).map((log) => (
                  <tr key={log.id} className="border-b border-slate-100 align-top">
                    <td className="py-1.5">{formatShortDate(log.date)}</td>
                    <td className="py-1.5 font-bold">{log.severity}</td>
                    <td className="py-1.5">
                      {log.symptoms.length > 0 ? log.symptoms.join(', ') : 'Free text'}
                    </td>
                    <td className="py-1.5">{log.doctorSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <p className="mt-5 border-t border-slate-200 pt-2 text-[10px] text-slate-500">
          Note: Between Visits captures patient-reported adherence and symptoms only. It never recommends dose changes.
        </p>
      </div>
    );
  },
);
