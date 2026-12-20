export type Severity = 'Low' | 'Medium' | 'High';

export interface TriageRequest {
  patientId: string;
  symptoms: string[];
  freeText: string;
  userSeverity?: 'Mild' | 'Moderate' | 'Severe';
  activeMedicines: { name: string; dosage: string; lastDoseChangeDate?: string }[];
  recentLogs: { date: string; symptoms: string[]; severity: Severity }[];
}

export interface TriageResponse {
  severity: Severity;
  isHardRedFlag: boolean;
  isRepeatedPattern: boolean;
  patternSummary: string | null; // e.g., "Headache on 4 of 7 days after dose increase"
  doctorSummary: string;         // 1-line factual clinical summary
  patientMessage: string;        // Reassuring, NEVER contains dosing advice
}

export interface DoctorReviewRequest {
  patientName: string;
  activeMedicines: { name: string; dosage: string; lastDoseChangeDate?: string }[];
  flaggedLogs: { date: string; symptoms: string[]; severity: Severity; doctorSummary: string }[];
}

export interface DoctorReviewResponse {
  action: 'Acknowledge' | 'Send Note' | 'Request Earlier Visit';
  clinicalNote: string;
  messageToPatient: string;
  isSimulatedDoctor: true;
}

export type MealTiming = 'Before Breakfast' | 'After Breakfast' | 'Before Lunch' | 'After Lunch' | 'Before Dinner' | 'After Dinner' | 'Bedtime';

export interface DoseChangeRecord {
  id: string;
  date: string; // YYYY-MM-DD
  previousDosage: string;
  newDosage: string;
  note?: string;
}

export interface Medicine {
  id: string;
  name: string;
  dosage: string;
  time: string; // HH:mm (24h, e.g. "08:00", "21:00")
  slotLabel: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  mealTiming: MealTiming;
  lastDoseChangeDate?: string; // YYYY-MM-DD
  doseChanges: DoseChangeRecord[];
}

export type AdherenceStatus = 'taken' | 'missed' | 'skipped' | 'backfilled';

export interface AdherenceLog {
  id: string;
  medicineId: string;
  medicineName: string;
  dosage: string;
  date: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  status: AdherenceStatus;
  loggedAt: string; // ISO timestamp
}

export interface SymptomLog {
  id: string;
  date: string; // YYYY-MM-DD
  loggedAt: string; // ISO timestamp
  feelingFine: boolean;
  symptoms: string[];
  freeText: string;
  userSeverity?: 'Mild' | 'Moderate' | 'Severe';
  severity: Severity;
  isHardRedFlag: boolean;
  isRepeatedPattern: boolean;
  patternSummary: string | null;
  doctorSummary: string;
  patientMessage: string;
  acknowledgedByDoctor?: boolean;
  emergencyContactAlerted?: boolean;
}

export interface DoctorNote {
  id: string;
  createdAt: string;
  action: 'Acknowledge' | 'Send Note' | 'Request Earlier Visit';
  messageToPatient: string;
  clinicalNote?: string;
  isSimulatedDoctor?: boolean;
  read?: boolean;
}

export interface PatientProfile {
  id: string;
  name: string;
  age: number;
  conditions: string[];
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
}

export interface StaticMockPatient {
  id: string;
  name: string;
  age: number;
  conditions: string[];
  highestSeverity: Severity;
  activeMedicines: { name: string; dosage: string; lastDoseChangeDate?: string }[];
  flaggedSummary: string;
  lastLogDate: string;
}
