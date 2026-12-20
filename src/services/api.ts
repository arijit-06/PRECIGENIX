import type {
  DoctorReviewRequest,
  DoctorReviewResponse,
  Severity,
  TriageRequest,
  TriageResponse,
} from '../types';

export const USE_MOCK = true;
export const API_BASE_URL = 'http://localhost:8000';

const CONFIG_STORAGE_KEY = 'bv_api_config';

export interface ApiRuntimeConfig {
  useMock: boolean;
  apiBaseUrl: string;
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
  // Hard Deterministic Red Flags ALWAYS bypass LLM for patient safety
  const matchedRedFlags = detectHardRedFlags(request.symptoms, request.freeText);
  if (matchedRedFlags.length > 0) {
    await delay(300);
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
  }

  const { useMock, apiBaseUrl } = getApiConfig();

  if (!useMock) {
    const response = await fetch(`${apiBaseUrl}/api/triage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Triage API error (${response.status})`);
    }
    return (await response.json()) as TriageResponse;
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
    const response = await fetch(`${apiBaseUrl}/api/doctor-review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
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
        'Dr. Verma (Simulated) has reviewed your urgent alert and requests an earlier clinic visit or immediate call to the clinic. Continue your dose as prescribed unless your doctor advises otherwise.',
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
