import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AdherenceLog,
  DoctorNote,
  MealTiming,
  Medicine,
  PatientProfile,
  Severity,
  StaticMockPatient,
  SymptomLog,
} from '../types';

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isoTimestampDaysAgo(daysAgo: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const STATIC_MOCK_PATIENTS: StaticMockPatient[] = [
  {
    id: 'patient-meera',
    name: 'Meera Nair',
    age: 58,
    conditions: ['Type 2 Diabetes', 'Hypothyroidism'],
    highestSeverity: 'Low',
    activeMedicines: [
      { name: 'Glimepiride', dosage: '2mg' },
      { name: 'Thyronorm', dosage: '50mcg' },
    ],
    flaggedSummary: 'All check-ins feeling fine over the past 5 days.',
    lastLogDate: isoDateDaysAgo(1),
  },
  {
    id: 'patient-rajesh',
    name: 'Rajesh Kulkarni',
    age: 46,
    conditions: ['Hypertension'],
    highestSeverity: 'Low',
    activeMedicines: [{ name: 'Amlodipine', dosage: '5mg' }],
    flaggedSummary: '1 mild tiredness log 3 days ago; stable since.',
    lastLogDate: isoDateDaysAgo(2),
  },
];

function createInitialSeed() {
  const doseChangeDate = isoDateDaysAgo(7);

  const patient: PatientProfile = {
    id: 'patient-arun',
    name: 'Arun Sarkar',
    age: 50,
    conditions: ['Hypertension (BP)', 'Type 2 Diabetes'],
    emergencyContactName: 'Sunita Sarkar',
    emergencyContactRelation: 'Spouse',
    emergencyContactPhone: '+91 98765 43210',
  };

  const medicines: Medicine[] = [
    {
      id: 'med-telma',
      name: 'Telma',
      dosage: '40mg',
      time: '08:00',
      slotLabel: 'Morning',
      mealTiming: 'After Breakfast',
      lastDoseChangeDate: doseChangeDate,
      doseChanges: [
        {
          id: 'dc-telma-1',
          date: doseChangeDate,
          previousDosage: '20mg',
          newDosage: '40mg',
          note: 'Increased from 20mg to 40mg at clinic follow-up',
        },
      ],
    },
    {
      id: 'med-metformin',
      name: 'Metformin',
      dosage: '500mg',
      time: '21:00',
      slotLabel: 'Night',
      mealTiming: 'After Dinner',
      doseChanges: [],
    },
  ];

  const adherenceLogs: AdherenceLog[] = [
    {
      id: 'adh-6-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(6),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(6, 8, 12),
    },
    {
      id: 'adh-6-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(6),
      scheduledTime: '21:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(6, 21, 10),
    },
    {
      id: 'adh-5-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(5),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(5, 8, 5),
    },
    {
      id: 'adh-5-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(5),
      scheduledTime: '21:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(5, 21, 12),
    },
    {
      id: 'adh-4-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(4),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(4, 8, 18),
    },
    {
      id: 'adh-4-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(4),
      scheduledTime: '21:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(4, 21, 8),
    },
    {
      id: 'adh-3-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(3),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(3, 8, 7),
    },
    {
      id: 'adh-3-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(3),
      scheduledTime: '21:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(3, 21, 15),
    },
    {
      id: 'adh-2-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(2),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(2, 8, 15),
    },
    {
      id: 'adh-2-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(2),
      scheduledTime: '21:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(2, 21, 4),
    },
    {
      id: 'adh-1-m',
      medicineId: 'med-telma',
      medicineName: 'Telma',
      dosage: '40mg',
      date: isoDateDaysAgo(1),
      scheduledTime: '08:00',
      status: 'taken',
      loggedAt: isoTimestampDaysAgo(1, 8, 9),
    },
    {
      id: 'adh-1-n',
      medicineId: 'med-metformin',
      medicineName: 'Metformin',
      dosage: '500mg',
      date: isoDateDaysAgo(1),
      scheduledTime: '21:00',
      status: 'missed',
      loggedAt: isoTimestampDaysAgo(1, 23, 59),
    },
  ];

  // Days 2, 4, 5 after Telma dose increase (7 days ago) => daysAgo(5), daysAgo(3), daysAgo(2)
  const symptomLogs: SymptomLog[] = [
    {
      id: 'sym-day2',
      date: isoDateDaysAgo(5),
      loggedAt: isoTimestampDaysAgo(5, 9, 30),
      feelingFine: false,
      symptoms: ['Headache'],
      freeText: 'Mild dull headache about an hour after morning tablet.',
      userSeverity: 'Mild',
      severity: 'Low',
      isHardRedFlag: false,
      isRepeatedPattern: false,
      patternSummary: null,
      doctorSummary: 'Mild discomfort logged: Headache (post morning dose).',
      patientMessage:
        'Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.',
    },
    {
      id: 'sym-day4',
      date: isoDateDaysAgo(3),
      loggedAt: isoTimestampDaysAgo(3, 10, 15),
      feelingFine: false,
      symptoms: ['Headache', 'Tiredness'],
      freeText: 'Light headache and felt a bit sluggish before lunch.',
      userSeverity: 'Mild',
      severity: 'Low',
      isHardRedFlag: false,
      isRepeatedPattern: false,
      patternSummary: null,
      doctorSummary: 'Mild discomfort logged: Headache, Tiredness.',
      patientMessage:
        'Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.',
    },
    {
      id: 'sym-day5',
      date: isoDateDaysAgo(2),
      loggedAt: isoTimestampDaysAgo(2, 9, 45),
      feelingFine: false,
      symptoms: ['Headache'],
      freeText: 'Same mild headache again in the morning.',
      userSeverity: 'Mild',
      severity: 'Medium',
      isHardRedFlag: false,
      isRepeatedPattern: true,
      patternSummary:
        'Headache reported 3 times in 6 days since Telma 40mg dose change',
      doctorSummary:
        'Repeated pattern: Headache reported 3 times in 6 days since Telma 40mg dose change.',
      patientMessage:
        'This discomfort has been flagged for your doctor. Consider contacting the clinic; continue your dose as prescribed and never change your dose without asking your doctor.',
    },
  ];

  const doctorNotes: DoctorNote[] = [];

  return {
    patient,
    medicines,
    adherenceLogs,
    symptomLogs,
    doctorNotes,
  };
}

interface AppState {
  patient: PatientProfile;
  medicines: Medicine[];
  adherenceLogs: AdherenceLog[];
  symptomLogs: SymptomLog[];
  doctorNotes: DoctorNote[];
  // Actions
  markDoseTaken: (medicineId: string) => AdherenceLog | null;
  backfillMissedDose: (
    logId: string,
    status: 'backfilled' | 'skipped',
    consumedAt?: string,
  ) => void;
  addSymptomLog: (log: Omit<SymptomLog, 'id' | 'date' | 'loggedAt'> & { date?: string; loggedAt?: string }) => SymptomLog;
  markEmergencyContactAlerted: (symptomLogId: string) => void;
  addMedicine: (med: {
    name: string;
    dosage: string;
    time: string;
    mealTiming: MealTiming;
  }) => void;
  updateMedicine: (
    id: string,
    updates: Partial<Pick<Medicine, 'name' | 'dosage' | 'time' | 'mealTiming' | 'slotLabel'>>,
  ) => void;
  removeMedicine: (id: string) => void;
  logDoseChange: (medicineId: string, newDosage: string, date: string, note?: string) => void;
  addDoctorNote: (note: Omit<DoctorNote, 'id' | 'createdAt'>) => void;
  acknowledgeAllFlags: () => void;
  markNoteRead: (noteId: string) => void;
  resetDemoData: () => void;
}

function deriveSlotLabel(time: string): Medicine['slotLabel'] {
  const hour = Number.parseInt(time.split(':')[0] ?? '8', 10);
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  if (hour < 20) return 'Evening';
  return 'Night';
}

export function getTodayIsoDate(): string {
  return isoDateDaysAgo(0);
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...createInitialSeed(),

      markDoseTaken: (medicineId) => {
        const med = get().medicines.find((m) => m.id === medicineId);
        if (!med) return null;
        const today = getTodayIsoDate();
        const existing = get().adherenceLogs.find(
          (l) => l.medicineId === medicineId && l.date === today && l.status === 'taken',
        );
        if (existing) return existing;

        const newLog: AdherenceLog = {
          id: `adh-${Date.now()}`,
          medicineId: med.id,
          medicineName: med.name,
          dosage: med.dosage,
          date: today,
          scheduledTime: med.time,
          status: 'taken',
          loggedAt: new Date().toISOString(),
        };

        set((state) => ({
          adherenceLogs: [newLog, ...state.adherenceLogs],
        }));
        return newLog;
      },

      backfillMissedDose: (logId, status, consumedAt) => {
        set((state) => ({
          adherenceLogs: state.adherenceLogs.map((log) =>
            log.id === logId
              ? {
                  ...log,
                  status,
                  loggedAt: consumedAt ?? new Date().toISOString(),
                }
              : log,
          ),
        }));
      },

      addSymptomLog: (logInput) => {
        const newLog: SymptomLog = {
          ...logInput,
          id: `sym-${Date.now()}`,
          date: logInput.date ?? getTodayIsoDate(),
          loggedAt: logInput.loggedAt ?? new Date().toISOString(),
        };
        set((state) => ({
          symptomLogs: [newLog, ...state.symptomLogs],
        }));
        return newLog;
      },

      markEmergencyContactAlerted: (symptomLogId) => {
        set((state) => ({
          symptomLogs: state.symptomLogs.map((s) =>
            s.id === symptomLogId ? { ...s, emergencyContactAlerted: true } : s,
          ),
        }));
      },

      addMedicine: (medInput) => {
        const newMed: Medicine = {
          id: `med-${Date.now()}`,
          name: medInput.name.trim(),
          dosage: medInput.dosage.trim(),
          time: medInput.time,
          slotLabel: deriveSlotLabel(medInput.time),
          mealTiming: medInput.mealTiming,
          doseChanges: [],
        };
        set((state) => ({
          medicines: [...state.medicines, newMed],
        }));
      },

      updateMedicine: (id, updates) => {
        set((state) => ({
          medicines: state.medicines.map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...updates,
                  slotLabel: updates.time ? deriveSlotLabel(updates.time) : m.slotLabel,
                }
              : m,
          ),
        }));
      },

      removeMedicine: (id) => {
        set((state) => ({
          medicines: state.medicines.filter((m) => m.id !== id),
        }));
      },

      logDoseChange: (medicineId, newDosage, date, note) => {
        set((state) => ({
          medicines: state.medicines.map((m) => {
            if (m.id !== medicineId) return m;
            const record = {
              id: `dc-${Date.now()}`,
              date,
              previousDosage: m.dosage,
              newDosage: newDosage.trim(),
              note: note?.trim() || `Dose changed from ${m.dosage} to ${newDosage.trim()}`,
            };
            return {
              ...m,
              dosage: newDosage.trim(),
              lastDoseChangeDate: date,
              doseChanges: [record, ...m.doseChanges],
            };
          }),
        }));
      },

      addDoctorNote: (noteInput) => {
        const newNote: DoctorNote = {
          ...noteInput,
          id: `dn-${Date.now()}`,
          createdAt: new Date().toISOString(),
          read: false,
        };
        set((state) => ({
          doctorNotes: [newNote, ...state.doctorNotes],
        }));
      },

      acknowledgeAllFlags: () => {
        set((state) => ({
          symptomLogs: state.symptomLogs.map((s) =>
            s.severity !== 'Low' ? { ...s, acknowledgedByDoctor: true } : s,
          ),
        }));
      },

      markNoteRead: (noteId) => {
        set((state) => ({
          doctorNotes: state.doctorNotes.map((n) =>
            n.id === noteId ? { ...n, read: true } : n,
          ),
        }));
      },

      resetDemoData: () => {
        set(createInitialSeed());
      },
    }),
    {
      name: 'between-visits-store-v1',
    },
  ),
);

export function getHighestActiveSeverity(symptomLogs: SymptomLog[]): Severity {
  const unack = symptomLogs.filter((s) => !s.feelingFine && !s.acknowledgedByDoctor);
  if (unack.some((s) => s.severity === 'High')) return 'High';
  if (unack.some((s) => s.severity === 'Medium')) return 'Medium';
  return 'Low';
}
