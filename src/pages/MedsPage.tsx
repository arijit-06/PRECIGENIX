import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  Edit3,
  History,
  Loader2,
  Pill,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createMedicineApi,
  deleteMedicineApi,
  fetchMedicinesApi,
  getApiConfig,
  logDoseChangeApi,
  updateMedicineApi,
} from '../services/api';
import { getTodayIsoDate, useAppStore } from '../store/useAppStore';
import type { MealTiming, Medicine } from '../types';
import { formatShortDate, formatTime12h } from '../utils/dateFormat';

const MEAL_TIMINGS: MealTiming[] = [
  'Before Breakfast',
  'After Breakfast',
  'Before Lunch',
  'After Lunch',
  'Before Dinner',
  'After Dinner',
  'Bedtime',
];

function deriveSlot(time: string): Medicine['slotLabel'] {
  const hour = Number.parseInt(time.split(':')[0] ?? '8', 10);
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  if (hour < 20) return 'Evening';
  return 'Night';
}

export function MedsPage() {
  const { useMock } = getApiConfig();
  const storeMedicines = useAppStore((s) => s.medicines);
  const addMedicine = useAppStore((s) => s.addMedicine);
  const updateMedicine = useAppStore((s) => s.updateMedicine);
  const removeMedicine = useAppStore((s) => s.removeMedicine);
  const logDoseChange = useAppStore((s) => s.logDoseChange);

  const [serverMedicines, setServerMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [time, setTime] = useState('08:00');
  const [mealTiming, setMealTiming] = useState<MealTiming>('After Breakfast');
  const [saving, setSaving] = useState(false);

  const [doseChangeMed, setDoseChangeMed] = useState<Medicine | null>(null);
  const [newDosage, setNewDosage] = useState('');
  const [changeDate, setChangeDate] = useState(getTodayIsoDate());
  const [changeNote, setChangeNote] = useState('');

  const mapServerMeds = (
    rows: Awaited<ReturnType<typeof fetchMedicinesApi>>,
  ): Medicine[] =>
    rows.map((m) => ({
      id: m.id,
      name: m.name,
      dosage: m.dosage,
      time: m.schedule_time,
      slotLabel: deriveSlot(m.schedule_time),
      mealTiming: m.meal_timing as MealTiming,
      lastDoseChangeDate: m.last_dose_change_date ?? undefined,
      doseChanges: [],
    }));

  const refreshServerMeds = async () => {
    if (useMock) return;
    setLoading(true);
    setApiError(null);
    try {
      const rows = await fetchMedicinesApi();
      setServerMedicines(mapServerMeds(rows));
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load medicines.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (useMock) return;
    let active = true;
    fetchMedicinesApi()
      .then((rows) => {
        if (active) setServerMedicines(mapServerMeds(rows));
      })
      .catch((err) => {
        if (active) {
          setApiError(err instanceof Error ? err.message : 'Failed to load medicines.');
        }
      });
    return () => {
      active = false;
    };
  }, [useMock]);

  const medicines = useMock ? storeMedicines : serverMedicines;

  const openAddForm = () => {
    setEditingMed(null);
    setName('');
    setDosage('');
    setTime('08:00');
    setMealTiming('After Breakfast');
    setFormOpen(true);
  };

  const openEditForm = (med: Medicine) => {
    setEditingMed(med);
    setName(med.name);
    setDosage(med.dosage);
    setTime(med.time);
    setMealTiming(med.mealTiming);
    setFormOpen(true);
  };

  const handleSaveMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dosage.trim()) return;
    setSaving(true);
    setApiError(null);
    try {
      if (useMock) {
        if (editingMed) {
          updateMedicine(editingMed.id, {
            name: name.trim(),
            dosage: dosage.trim(),
            time,
            mealTiming,
          });
        } else {
          addMedicine({ name, dosage, time, mealTiming });
        }
      } else {
        if (editingMed) {
          await updateMedicineApi(editingMed.id, {
            name: name.trim(),
            dosage: dosage.trim(),
            schedule_time: time,
            meal_timing: mealTiming,
          });
        } else {
          await createMedicineApi({
            name: name.trim(),
            dosage: dosage.trim(),
            schedule_time: time,
            meal_timing: mealTiming,
          });
        }
        await refreshServerMeds();
      }
      setFormOpen(false);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to save medicine.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMedicine = async (med: Medicine) => {
    if (!window.confirm(`Remove ${med.name} ${med.dosage} from your schedule?`)) return;
    setApiError(null);
    try {
      if (useMock) {
        removeMedicine(med.id);
      } else {
        await deleteMedicineApi(med.id);
        await refreshServerMeds();
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to remove medicine.');
    }
  };

  const openDoseChangeModal = (med: Medicine) => {
    setDoseChangeMed(med);
    setNewDosage(med.dosage);
    setChangeDate(getTodayIsoDate());
    setChangeNote('');
  };

  const handleSaveDoseChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doseChangeMed || !newDosage.trim()) return;
    setSaving(true);
    setApiError(null);
    try {
      if (useMock) {
        logDoseChange(doseChangeMed.id, newDosage, changeDate, changeNote);
      } else {
        await logDoseChangeApi(doseChangeMed.id, newDosage.trim(), changeDate);
        await refreshServerMeds();
      }
      setDoseChangeMed(null);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to log dose change.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Your Medicines</h1>
          <p className="text-xs text-slate-500">
            {useMock
              ? 'Manage your daily schedule (local v1 mode).'
              : 'Synced live with PostgreSQL (v2 mode).'}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          Add Medicine
        </button>
      </div>

      {apiError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {apiError}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-6 text-xs text-slate-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Syncing medicines...
        </div>
      )}

      <div className="space-y-3">
        {medicines.map((med) => (
          <div
            key={med.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Pill className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {med.name} {med.dosage}
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {med.slotLabel} • {formatTime12h(med.time)} • {med.mealTiming}
                    </span>
                  </div>
                  {med.lastDoseChangeDate && (
                    <p className="mt-1 text-[11px] font-semibold text-teal-700">
                      Last dose change: {formatShortDate(med.lastDoseChangeDate)}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditForm(med)}
                  aria-label={`Edit ${med.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteMedicine(med)}
                  aria-label={`Remove ${med.name}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {med.doseChanges.length > 0 && (
              <div className="mt-3 rounded-xl bg-slate-50 p-2.5 border border-slate-100 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <History className="h-3.5 w-3.5 text-teal-700" />
                  Dose Change History
                </div>
                {med.doseChanges.map((dc) => (
                  <p key={dc.id} className="text-xs text-slate-700">
                    <span className="font-semibold">
                      {formatShortDate(dc.date)}:
                    </span>{' '}
                    {dc.previousDosage} → <strong>{dc.newDosage}</strong>
                    {dc.note ? ` (${dc.note})` : ''}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => openDoseChangeModal(med)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Log Dose Change
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Medicine Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSaveMedicine(e)}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingMed ? 'Edit Medicine' : 'Add Medicine'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Medicine Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Telma"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Dosage
                  </label>
                  <input
                    type="text"
                    required
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder="e.g., 40mg"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Reminder Time
                  </label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Meal Timing
                </label>
                <select
                  value={mealTiming}
                  onChange={(e) => setMealTiming(e.target.value as MealTiming)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
                >
                  {MEAL_TIMINGS.map((mt) => (
                    <option key={mt} value={mt}>
                      {mt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Log Dose Change Modal */}
      {doseChangeMed && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleSaveDoseChange(e)}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold text-teal-700">
                  Doctor-Prescribed Update
                </p>
                <h2 className="text-lg font-bold text-slate-900">
                  Log Dose Change: {doseChangeMed.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDoseChangeMed(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Current recorded dose: <strong>{doseChangeMed.dosage}</strong>.
                Your timeline will anchor symptom patterns to this change date.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    New Dosage
                  </label>
                  <input
                    type="text"
                    required
                    value={newDosage}
                    onChange={(e) => setNewDosage(e.target.value)}
                    placeholder="e.g., 40mg"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Change Date
                  </label>
                  <input
                    type="date"
                    required
                    value={changeDate}
                    onChange={(e) => setChangeDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              {useMock && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="e.g., Doctor adjusted at follow-up"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDoseChangeMed(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? 'Recording...' : 'Record Dose Change'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
