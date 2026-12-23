import type {
  DoctorReviewRequest,
  DoctorReviewResponse,
  Severity,
  TriageRequest,
  TriageResponse,
} from '../types';

const ENV_USE_MOCK = import.meta.env.VITE_USE_MOCK;
export const USE_MOCK =
  typeof ENV_USE_MOCK === 'string'
    ? ENV_USE_MOCK.toLowerCase() !== 'false'
    : true;
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

const CONFIG_STORAGE_KEY = 'bv_api_config';
const AUTH_TOKEN_KEY = 'bv_auth_token';
const AUTH_USER_KEY = 'bv_auth_user';

export interface ApiRuntimeConfig {
  useMock: boolean;
  apiBaseUrl: string;
}

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  role: 'admin' | 'patient' | 'doctor';
  patient_hash: string | null;
  emergency_contact_phone?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface LinkGenerateResponse {
  signed_token: string;
  exchange_code: string;
  patient_hash: string;
  expires_at: string;
}

export interface LinkClaimResponse {
  status: string;
  patient_hash: string;
  patient_name: string;
  linked_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  target_patient_hash: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: AuthUser): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export const AUTH_EXPIRED_EVENT = 'bv:auth-expired';

async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status === 401 && !getApiConfig().useMock) {
    clearAuthSession();
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
  }
  return response;
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function getApiConfig(): ApiRuntimeConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ApiRuntimeConfig>;
      return {
        useMock: typeof parsed.useMock === 'boolean' ? parsed.useMock : USE_MOCK,
        apiBaseUrl:
          typeof parsed.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()
            ? parsed.apiBaseUrl.trim().replace(/\/+$/, '')
            : API_BASE_URL,
      };
    }
  } catch {
    // Fallback to defaults if localStorage is unavailable or malformed
  }
  return { useMock: USE_MOCK, apiBaseUrl: API_BASE_URL };
}

export function setApiConfig(config: ApiRuntimeConfig): void {
  localStorage.setItem(
    CONFIG_STORAGE_KEY,
    JSON.stringify({
      useMock: config.useMock,
      apiBaseUrl: config.apiBaseUrl.trim().replace(/\/+$/, ''),
    }),
  );
}

const HARD_RED_FLAG_KEYWORDS = [
  'chest pain',
  'trouble breathing',
  'shortness of breath',
  'fainting',
  'passed out',
  'severe swelling',
];

export function detectHardRedFlags(symptoms: string[], freeText: string): string[] {
  const haystack = `${symptoms.join(' ')} ${freeText}`.toLowerCase();
  return HARD_RED_FLAG_KEYWORDS.filter((kw) => haystack.includes(kw));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function daysBetween(startIsoDate: string, endIsoDate: string): number {
  const start = new Date(`${startIsoDate}T00:00:00`).getTime();
  const end = new Date(`${endIsoDate}T00:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 1;
  return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);
}

export async function triageCheckIn(request: TriageRequest): Promise<TriageResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();
  const matchedRedFlags = detectHardRedFlags(request.symptoms, request.freeText);

  const buildLocalRedFlagResponse = (): TriageResponse => {
    const flagLabel = matchedRedFlags.join(', ');
    return {
      severity: 'High',
      isHardRedFlag: true,
      isRepeatedPattern: false,
      patternSummary: null,
      doctorSummary: `URGENT RED FLAG (${flagLabel}): Patient reported ${[
        ...request.symptoms,
        request.freeText.trim(),
      ]
        .filter(Boolean)
        .join('; ')}.`,
      patientMessage:
        'Please seek immediate medical attention. Continue your dose as prescribed unless a doctor tells you otherwise—never change your dose on your own.',
    };
  };

  if (!useMock) {
    try {
      const response = await apiFetch(`${apiBaseUrl}/api/triage`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        if (matchedRedFlags.length > 0) return buildLocalRedFlagResponse();
        throw new Error(`Triage API error (${response.status})`);
      }
      return (await response.json()) as TriageResponse;
    } catch (err) {
      // Never block an emergency modal if the network is unreachable
      if (matchedRedFlags.length > 0) return buildLocalRedFlagResponse();
      throw err;
    }
  }

  // Hard Deterministic Red Flags ALWAYS bypass mock LLM in v1
  if (matchedRedFlags.length > 0) {
    await delay(300);
    return buildLocalRedFlagResponse();
  }

  // Simulated async backend (~600ms)
  await delay(600);

  const todayStr = new Date().toISOString().slice(0, 10);
  const changedMeds = request.activeMedicines
    .filter((m) => Boolean(m.lastDoseChangeDate))
    .sort((a, b) =>
      (b.lastDoseChangeDate ?? '').localeCompare(a.lastDoseChangeDate ?? ''),
    );
  const latestChangedMed = changedMeds[0];
  const anchorDate = latestChangedMed?.lastDoseChangeDate;

  // Count how many days/times each current symptom appeared since the last dose change
  const relevantLogs = anchorDate
    ? request.recentLogs.filter((log) => log.date >= anchorDate)
    : request.recentLogs;

  let repeatedSymptom: string | null = null;
  let repeatedCount = 0;

  for (const symptom of request.symptoms) {
    const priorCount = relevantLogs.filter((log) =>
      log.symptoms.some((s) => s.toLowerCase() === symptom.toLowerCase()),
    ).length;
    const totalWithCurrent = priorCount + 1;
    if (totalWithCurrent >= 3 && totalWithCurrent > repeatedCount) {
      repeatedSymptom = symptom;
      repeatedCount = totalWithCurrent;
    }
  }

  const isRepeatedPattern = repeatedCount >= 3;
  let severity: Severity = 'Low';
  if (request.userSeverity === 'Severe') {
    severity = 'High';
  } else if (isRepeatedPattern || request.userSeverity === 'Moderate') {
    severity = 'Medium';
  }

  let patternSummary: string | null = null;
  if (isRepeatedPattern && repeatedSymptom) {
    const totalDays = anchorDate ? daysBetween(anchorDate, todayStr) : 7;
    patternSummary = latestChangedMed
      ? `${repeatedSymptom} reported ${repeatedCount} times in ${totalDays} days since ${latestChangedMed.name} ${latestChangedMed.dosage} dose change`
      : `${repeatedSymptom} reported ${repeatedCount} times in recent check-ins`;
  }

  const symptomText =
    [...request.symptoms, request.freeText.trim()].filter(Boolean).join(', ') ||
    'General discomfort';

  const doctorSummary =
    severity === 'High'
      ? `Severe discomfort reported (${symptomText}); requires prompt clinician review.`
      : isRepeatedPattern && patternSummary
        ? `Repeated pattern: ${patternSummary}. Latest report: ${symptomText}.`
        : `${request.userSeverity ?? 'Mild'} discomfort logged: ${symptomText}.`;

  let patientMessage =
    'Logged for your doctor. Continue your dose as prescribed. Never change your dose without asking your doctor.';
  if (severity === 'Medium') {
    patientMessage =
      'This discomfort has been flagged for your doctor. Consider contacting the clinic; continue your dose as prescribed and never change your dose without asking your doctor.';
  } else if (severity === 'High') {
    patientMessage =
      'Severe symptoms detected and flagged urgently for your doctor. Please seek prompt medical care. Continue your dose as prescribed unless instructed by your doctor.';
  }

  return {
    severity,
    isHardRedFlag: false,
    isRepeatedPattern,
    patternSummary,
    doctorSummary,
    patientMessage,
  };
}

export async function requestDoctorReview(
  request: DoctorReviewRequest,
): Promise<DoctorReviewResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();

  if (!useMock) {
    const response = await apiFetch(`${apiBaseUrl}/api/doctor-review`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Doctor Review API error (${response.status})`);
    }
    return (await response.json()) as DoctorReviewResponse;
  }

  // Simulated async backend (~600ms)
  await delay(650);

  const hasHigh = request.flaggedLogs.some((l) => l.severity === 'High');
  const hasMedium = request.flaggedLogs.some((l) => l.severity === 'Medium');
  const latestMedWithChange = request.activeMedicines.find(
    (m) => m.lastDoseChangeDate,
  );

  if (hasHigh) {
    return {
      action: 'Request Earlier Visit',
      clinicalNote: `High-severity symptom flag for ${request.patientName}. Recommend immediate phone triage / urgent clinic evaluation.`,
      messageToPatient:
        'Dr. Meera Sen (Simulated) has reviewed your urgent alert and requests an earlier clinic visit or immediate call to the clinic. Continue your dose as prescribed unless your doctor advises otherwise.',
      isSimulatedDoctor: true,
    };
  }

  if (hasMedium) {
    const medContext = latestMedWithChange
      ? ` following the ${latestMedWithChange.name} ${latestMedWithChange.dosage} dose change`
      : '';
    return {
      action: 'Request Earlier Visit',
      clinicalNote: `Recurring moderate/repeated symptoms${medContext}. Reviewing tolerability and scheduling an earlier follow-up.`,
      messageToPatient: `I noticed your repeated symptom logs${medContext}. Let's schedule an earlier visit this week to review how you are feeling. Continue your dose as prescribed—never change your dose without asking your doctor.`,
      isSimulatedDoctor: true,
    };
  }

  return {
    action: 'Acknowledge',
    clinicalNote: `Reviewed ${request.flaggedLogs.length} recent log(s) for ${request.patientName}. No acute red flags; continue routine monitoring.`,
    messageToPatient:
      'Thank you for logging your daily updates. Everything looks stable for now—please continue your dose as prescribed and never change your dose without asking your doctor.',
    isSimulatedDoctor: true,
  };
}

// --- v2 Auth, Admin, QR Linking & Health Check ---

export async function checkBackendHealth(): Promise<{
  status: string;
  db: string;
  detail?: string;
}> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) {
    await delay(250);
    return { status: 'mock', db: 'localStorage' };
  }
  const res = await fetch(`${apiBaseUrl}/api/health`, {
    headers: { 'ngrok-skip-browser-warning': 'true' },
  });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return (await res.json()) as { status: string; db: string; detail?: string };
}

export async function loginApi(
  username: string,
  password: string,
): Promise<LoginResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (!useMock) {
    const res = await fetch(`${apiBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(err.detail || `Login failed (${res.status})`);
    }
    const data = (await res.json()) as LoginResponse;
    setAuthSession(data.access_token, data.user);
    return data;
  }

  await delay(350);
  const now = new Date().toISOString();
  const mockUsers: Record<string, AuthUser> = {
    admin: {
      id: 'mock-admin-id',
      username: 'admin',
      full_name: 'System Administrator',
      role: 'admin',
      patient_hash: null,
      is_active: true,
      created_at: now,
    },
    patient: {
      id: 'mock-patient-id',
      username: 'patient',
      full_name: 'Arun Sarkar',
      role: 'patient',
      patient_hash: 'pt_8f3a2c1b9e4d7012',
      emergency_contact_phone: '+91 98765 43210',
      is_active: true,
      created_at: now,
    },
    doctor: {
      id: 'mock-doctor-id',
      username: 'doctor',
      full_name: 'Dr. Meera Sen',
      role: 'doctor',
      patient_hash: null,
      is_active: true,
      created_at: now,
    },
  };
  const user = mockUsers[username.trim()];
  if (!user || password !== username.trim()) {
    throw new Error('Invalid username or password (try patient/patient, doctor/doctor, admin/admin).');
  }
  const token = `mock-jwt-${user.role}-${Date.now()}`;
  setAuthSession(token, user);
  return { access_token: token, token_type: 'bearer', user };
}

export async function generateLinkQr(): Promise<LinkGenerateResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (!useMock) {
    const res = await fetch(`${apiBaseUrl}/api/links/generate`, {
      method: 'POST',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(err.detail || `Failed to generate link QR (${res.status})`);
    }
    return (await res.json()) as LinkGenerateResponse;
  }

  await delay(300);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  return {
    signed_token: `bv-mock-qr.${btoa(JSON.stringify({ patient_hash: 'pt_8f3a2c1b9e4d7012', code, exp: expiresAt }))}`,
    exchange_code: code,
    patient_hash: 'pt_8f3a2c1b9e4d7012',
    expires_at: expiresAt,
  };
}

export async function claimLinkQr(
  signedToken: string,
  exchangeCode: string,
): Promise<LinkClaimResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (!useMock) {
    const res = await fetch(`${apiBaseUrl}/api/links/claim`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify({
        signed_token: signedToken,
        exchange_code: exchangeCode,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(err.detail || `Failed to link patient (${res.status})`);
    }
    return (await res.json()) as LinkClaimResponse;
  }

  await delay(400);
  if (exchangeCode.trim().length !== 6) {
    throw new Error('Exchange code must be 6 digits.');
  }
  return {
    status: 'linked',
    patient_hash: 'pt_8f3a2c1b9e4d7012',
    patient_name: 'Arun Sarkar',
    linked_at: new Date().toISOString(),
  };
}

export async function fetchAdminUsers(): Promise<AuthUser[]> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (!useMock) {
    const res = await fetch(`${apiBaseUrl}/api/admin/users`, {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch users (${res.status})`);
    }
    return (await res.json()) as AuthUser[];
  }

  await delay(250);
  const now = new Date().toISOString();
  return [
    {
      id: 'mock-admin-id',
      username: 'admin',
      full_name: 'System Administrator',
      role: 'admin',
      patient_hash: null,
      is_active: true,
      created_at: now,
    },
    {
      id: 'mock-patient-id',
      username: 'patient',
      full_name: 'Arun Sarkar',
      role: 'patient',
      patient_hash: 'pt_8f3a2c1b9e4d7012',
      emergency_contact_phone: '+91 98765 43210',
      is_active: true,
      created_at: now,
    },
    {
      id: 'mock-doctor-id',
      username: 'doctor',
      full_name: 'Dr. Meera Sen',
      role: 'doctor',
      patient_hash: null,
      is_active: true,
      created_at: now,
    },
  ];
}

export async function fetchAdminAuditLogs(
  limit = 100,
  offset = 0,
): Promise<AuditLogEntry[]> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (!useMock) {
    const res = await apiFetch(
      `${apiBaseUrl}/api/admin/audit-logs?limit=${limit}&offset=${offset}`,
      { headers: buildAuthHeaders() },
    );
    if (!res.ok) {
      throw new Error(`Failed to fetch audit logs (${res.status})`);
    }
    return (await res.json()) as AuditLogEntry[];
  }

  await delay(250);
  const now = new Date().toISOString();
  return [
    {
      id: 'aud-1',
      actor_id: 'mock-patient-id',
      actor_role: 'patient',
      action: 'triage.completed',
      target_patient_hash: 'pt_8f3a2c1b9e4d7012',
      metadata: { severity: 'Medium', is_repeated_pattern: true, mode: 'mock' },
      created_at: now,
    },
    {
      id: 'aud-2',
      actor_id: 'mock-doctor-id',
      actor_role: 'doctor',
      action: 'auth.login_success',
      target_patient_hash: null,
      metadata: { username: 'doctor', mode: 'mock' },
      created_at: now,
    },
  ];
}

// --- Additional v2 Sync Helpers ---

export interface LinkedPatientItem {
  patient_hash: string;
  full_name: string;
  emergency_contact_phone: string | null;
  linked_at: string;
  highest_severity: Severity;
  active_medicines: { name: string; dosage: string; lastDoseChangeDate: string | null }[];
  flagged_logs_count: number;
}

export interface LinkedPatientSummary {
  patient_hash: string;
  full_name: string;
  medicines: {
    id: string;
    name: string;
    dosage: string;
    schedule_time: string;
    meal_timing: string;
    last_dose_change_date: string | null;
  }[];
  symptom_logs: {
    id: string;
    symptoms: string[];
    free_text: string;
    user_severity: string | null;
    triage_severity: Severity;
    is_hard_red_flag: boolean;
    is_repeated_pattern: boolean;
    pattern_summary: string | null;
    doctor_summary: string;
    log_type: string;
    created_at: string;
  }[];
  reviews: {
    id: string;
    action: DoctorReviewResponse['action'];
    clinical_note: string;
    message_to_patient: string;
    is_simulated_doctor: boolean;
    created_at: string;
  }[];
}

export async function fetchLinkedPatients(): Promise<LinkedPatientItem[]> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return [];
  const res = await apiFetch(`${apiBaseUrl}/api/links/patients`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load linked patients (${res.status})`);
  return (await res.json()) as LinkedPatientItem[];
}

export async function fetchLinkedPatientSummary(
  patientHash: string,
): Promise<LinkedPatientSummary> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(
    `${apiBaseUrl}/api/doctor/patients/${encodeURIComponent(patientHash)}/summary`,
    { headers: buildAuthHeaders() },
  );
  if (!res.ok) throw new Error(`Failed to load patient summary (${res.status})`);
  return (await res.json()) as LinkedPatientSummary;
}

export async function sendDoctorNoteApi(payload: {
  patient_hash: string;
  action: DoctorReviewResponse['action'];
  message_to_patient: string;
  clinical_note?: string;
}): Promise<void> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return;
  const res = await apiFetch(`${apiBaseUrl}/api/doctor/notes`, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to send doctor note (${res.status})`);
}

export async function fetchPatientNotesApi(): Promise<
  {
    id: string;
    action: DoctorReviewResponse['action'];
    messageToPatient: string;
    clinicalNote?: string;
    isSimulatedDoctor?: boolean;
    createdAt: string;
  }[]
> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return [];
  const res = await apiFetch(`${apiBaseUrl}/api/patient/notes`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) return [];
  return (await res.json()) as {
    id: string;
    action: DoctorReviewResponse['action'];
    messageToPatient: string;
    clinicalNote?: string;
    isSimulatedDoctor?: boolean;
    createdAt: string;
  }[];
}

export async function recordFeelingFineApi(): Promise<void> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return;
  await apiFetch(`${apiBaseUrl}/api/checkins/fine`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
}

export async function logEmergencyAlertApi(
  summary: string,
  contactPhone?: string,
): Promise<void> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return;
  try {
    await apiFetch(`${apiBaseUrl}/api/patient/emergency-alert`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify({ summary, contact_phone: contactPhone }),
    });
  } catch {
    // Do not interrupt emergency UX if offline
  }
}

export async function recordAdherenceApi(payload: {
  medicine_name: string;
  dosage: string;
  status: 'taken' | 'missed' | 'backfilled';
  consumed_at?: string;
}): Promise<void> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return;
  try {
    await apiFetch(`${apiBaseUrl}/api/adherence`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify(payload),
    });
  } catch {
    // Keep local optimistic update
  }
}

export async function registerApi(payload: {
  username: string;
  password: string;
  full_name: string;
  role: 'patient' | 'doctor';
  emergency_contact_phone?: string;
}): Promise<LoginResponse> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) {
    throw new Error('Registration requires v2 backend (turn USE_MOCK off in Dev Settings).');
  }
  const res = await fetch(`${apiBaseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || `Registration failed (${res.status})`);
  }
  const data = (await res.json()) as LoginResponse;
  setAuthSession(data.access_token, data.user);
  return data;
}

// --- Medicine CRUD, Dose Changes, Patient Summary & Link Revoke (v2) ---

export interface BackendMedicine {
  id: string;
  name: string;
  dosage: string;
  schedule_time: string;
  meal_timing: string;
  last_dose_change_date: string | null;
}

export interface PatientSummaryResponse {
  patient_hash: string;
  full_name: string;
  medicines: BackendMedicine[];
  dose_changes: {
    id: string;
    medicine_id: string;
    old_dosage: string;
    new_dosage: string;
    changed_at: string;
  }[];
  symptom_logs: LinkedPatientSummary['symptom_logs'];
  reviews: LinkedPatientSummary['reviews'];
}

export async function fetchMedicinesApi(): Promise<BackendMedicine[]> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/medicines`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to fetch medicines (${res.status})`);
  return (await res.json()) as BackendMedicine[];
}

export async function createMedicineApi(payload: {
  name: string;
  dosage: string;
  schedule_time: string;
  meal_timing: string;
}): Promise<BackendMedicine> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/medicines`, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to add medicine (${res.status})`);
  return (await res.json()) as BackendMedicine;
}

export async function updateMedicineApi(
  id: string,
  payload: Partial<{
    name: string;
    dosage: string;
    schedule_time: string;
    meal_timing: string;
  }>,
): Promise<BackendMedicine> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/medicines/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to update medicine (${res.status})`);
  return (await res.json()) as BackendMedicine;
}

export async function deleteMedicineApi(id: string): Promise<void> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/medicines/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to remove medicine (${res.status})`);
}

export async function logDoseChangeApi(
  medicineId: string,
  newDosage: string,
  changedAt: string,
): Promise<void> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(
    `${apiBaseUrl}/api/medicines/${encodeURIComponent(medicineId)}/dose-changes`,
    {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: JSON.stringify({ new_dosage: newDosage, changed_at: changedAt }),
    },
  );
  if (!res.ok) throw new Error(`Failed to log dose change (${res.status})`);
}

export async function fetchPatientSummaryApi(): Promise<PatientSummaryResponse> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/patient/summary`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load summary (${res.status})`);
  return (await res.json()) as PatientSummaryResponse;
}

export async function revokeLinkApi(patientHash: string): Promise<{ removed: number }> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) return { removed: 1 };
  const res = await apiFetch(
    `${apiBaseUrl}/api/links/${encodeURIComponent(patientHash)}`,
    {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || `Failed to revoke link (${res.status})`);
  }
  return (await res.json()) as { removed: number };
}

export async function toggleAdminUserStatusApi(
  userId: string,
  isActive: boolean,
): Promise<AuthUser> {
  const { useMock, apiBaseUrl } = getApiConfig();
  if (useMock) {
    throw new Error('User management requires v2 backend (USE_MOCK=false).');
  }
  const res = await apiFetch(
    `${apiBaseUrl}/api/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      headers: buildAuthHeaders(),
      body: JSON.stringify({ is_active: isActive }),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || `Failed to update user (${res.status})`);
  }
  return (await res.json()) as AuthUser;
}

export interface PatientProfileData {
  id: string;
  username: string;
  full_name: string;
  patient_hash: string | null;
  emergency_contact_phone: string | null;
}

export interface PatientLinkedDoctor {
  doctor_id: string;
  full_name: string;
  username: string;
  linked_at: string;
}

export async function fetchPatientProfileApi(): Promise<PatientProfileData> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/patient/profile`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load profile (${res.status})`);
  return (await res.json()) as PatientProfileData;
}

export async function updatePatientProfileApi(payload: {
  full_name?: string;
  emergency_contact_phone?: string;
  current_password?: string;
  new_password?: string;
}): Promise<PatientProfileData> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/patient/profile`, {
    method: 'PATCH',
    headers: buildAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || `Failed to update profile (${res.status})`);
  }
  return (await res.json()) as PatientProfileData;
}

export async function fetchPatientDoctorsApi(): Promise<PatientLinkedDoctor[]> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(`${apiBaseUrl}/api/patient/doctors`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load linked doctors (${res.status})`);
  return (await res.json()) as PatientLinkedDoctor[];
}

export async function revokeDoctorByIdApi(doctorId: string): Promise<void> {
  const { apiBaseUrl } = getApiConfig();
  const res = await apiFetch(
    `${apiBaseUrl}/api/links/doctor/${encodeURIComponent(doctorId)}`,
    { method: 'DELETE', headers: buildAuthHeaders() },
  );
  if (!res.ok) throw new Error(`Failed to revoke doctor (${res.status})`);
}
