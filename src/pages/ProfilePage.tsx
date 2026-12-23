import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Phone,
  Stethoscope,
  Unlink,
  User,
} from 'lucide-react';
import {
  fetchPatientDoctorsApi,
  fetchPatientProfileApi,
  getApiConfig,
  getAuthToken,
  getAuthUser,
  revokeDoctorByIdApi,
  setAuthSession,
  updatePatientProfileApi,
  type PatientLinkedDoctor,
} from '../services/api';
import { useAppStore } from '../store/useAppStore';

export function ProfilePage() {
  const { useMock } = getApiConfig();
  const mockPatient = useAppStore((s) => s.patient);

  const [fullName, setFullName] = useState(
    useMock ? mockPatient.name : (getAuthUser()?.full_name ?? ''),
  );
  const [phone, setPhone] = useState(
    useMock
      ? mockPatient.emergencyContactPhone
      : (getAuthUser()?.emergency_contact_phone ?? ''),
  );
  const [patientHash, setPatientHash] = useState<string | null>(
    useMock ? 'pt_mock_demo_only' : (getAuthUser()?.patient_hash ?? null),
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [doctors, setDoctors] = useState<PatientLinkedDoctor[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; error?: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (useMock) return;
    let active = true;
    Promise.all([fetchPatientProfileApi(), fetchPatientDoctorsApi()])
      .then(([prof, docs]) => {
        if (!active) return;
        setFullName(prof.full_name);
        setPhone(prof.emergency_contact_phone ?? '');
        setPatientHash(prof.patient_hash);
        setDoctors(docs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [useMock]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (useMock) {
      setFeedback({
        msg: 'Profile editing saves to PostgreSQL when USE_MOCK is off.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updatePatientProfileApi({
        full_name: fullName.trim(),
        emergency_contact_phone: phone.trim(),
        ...(newPassword ? { current_password: currentPassword, new_password: newPassword } : {}),
      });
      const token = getAuthToken();
      const user = getAuthUser();
      if (token && user) {
        setAuthSession(token, {
          ...user,
          full_name: updated.full_name,
          emergency_contact_phone: updated.emergency_contact_phone,
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ msg: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({
        msg: err instanceof Error ? err.message : 'Failed to update profile.',
        error: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (doc: PatientLinkedDoctor) => {
    if (!window.confirm(`Revoke access for ${doc.full_name}?`)) return;
    try {
      await revokeDoctorByIdApi(doc.doctor_id);
      setDoctors((prev) => prev.filter((d) => d.doctor_id !== doc.doctor_id));
      setFeedback({ msg: `Revoked ${doc.full_name}.` });
    } catch (err) {
      setFeedback({
        msg: err instanceof Error ? err.message : 'Failed to revoke doctor.',
        error: true,
      });
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Profile &amp; Access</h1>
        <p className="text-xs text-slate-500">
          Pseudonymized tag:{' '}
          <span className="font-mono font-semibold text-teal-800">
            {patientHash ?? '—'}
          </span>
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.error
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback.msg}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <User className="h-4 w-4 text-teal-700" />
          Personal Details
        </h2>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Full Name
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
            <Phone className="h-3.5 w-3.5" />
            Emergency Contact Phone
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>

        {!useMock && (
          <div className="border-t border-slate-100 pt-3 space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <KeyRound className="h-3.5 w-3.5 text-teal-700" />
              Change Password (Optional)
            </h3>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            <input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            'Save Profile'
          )}
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Stethoscope className="h-4 w-4 text-teal-700" />
          Linked Doctors ({doctors.length})
        </h2>
        {useMock ? (
          <p className="text-xs text-slate-500">
            Doctor links are managed in PostgreSQL when <code>USE_MOCK</code> is off.
          </p>
        ) : doctors.length === 0 ? (
          <p className="text-xs text-slate-500">
            No doctors are currently linked. Share your QR code from Home to connect with a doctor.
          </p>
        ) : (
          <div className="space-y-2">
            {doctors.map((doc) => (
              <div
                key={doc.doctor_id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{doc.full_name}</p>
                  <p className="text-slate-500">
                    @{doc.username} • Linked {new Date(doc.linked_at).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevoke(doc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
