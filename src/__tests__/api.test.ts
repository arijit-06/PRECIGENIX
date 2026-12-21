import { describe, expect, it } from 'vitest';
import { detectHardRedFlags, triageCheckIn } from '../services/api';

describe('Between Visits safety & mock triage', () => {
  it('detects deterministic emergency red-flag keywords', () => {
    expect(detectHardRedFlags(['Pain'], 'Severe chest pain right now')).toContain(
      'chest pain',
    );
    expect(detectHardRedFlags([], 'feeling shortness of breath')).toContain(
      'shortness of breath',
    );
    expect(detectHardRedFlags(['Headache'], 'mild dull headache')).toEqual([]);
  });

  it('immediately returns High + isHardRedFlag for red-flag inputs', async () => {
    const res = await triageCheckIn({
      patientId: 'patient-arun',
      symptoms: ['Pain'],
      freeText: 'I passed out briefly',
      userSeverity: 'Mild',
      activeMedicines: [{ name: 'Telma', dosage: '40mg' }],
      recentLogs: [],
    });
    expect(res.severity).toBe('High');
    expect(res.isHardRedFlag).toBe(true);
    expect(res.patientMessage.toLowerCase()).toContain('never change your dose');
  });

  it('flags 3+ occurrences of the same symptom as a repeated pattern', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await triageCheckIn({
      patientId: 'patient-arun',
      symptoms: ['Headache'],
      freeText: 'Again today',
      userSeverity: 'Mild',
      activeMedicines: [
        { name: 'Telma', dosage: '40mg', lastDoseChangeDate: today },
      ],
      recentLogs: [
        { date: today, symptoms: ['Headache'], severity: 'Low' },
        { date: today, symptoms: ['Headache'], severity: 'Low' },
      ],
    });
    expect(res.isRepeatedPattern).toBe(true);
    expect(res.severity).toBe('Medium');
    expect(res.patternSummary).toContain('Telma 40mg');
    expect(res.patientMessage.toLowerCase()).toContain('never change your dose');
  });
});
