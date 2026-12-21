import { useEffect, useRef, useState } from 'react';
import type { Medicine } from '../types';

export function useDoseReminders(medicines: Medicine[], takenIds: Set<string>) {
  const notifiedRef = useRef<Set<string>>(new Set());
  const [notifEnabled, setNotifEnabled] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted',
  );

  const requestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    const perm = await Notification.requestPermission();
    const granted = perm === 'granted';
    setNotifEnabled(granted);
    return granted;
  };

  useEffect(() => {
    if (!notifEnabled || typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }

    const checkDue = () => {
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const dayKey = now.toISOString().slice(0, 10);

      for (const med of medicines) {
        if (takenIds.has(med.id)) continue;
        const [h, m] = med.time.split(':').map((v) => Number.parseInt(v, 10));
        const medMins = (h ?? 0) * 60 + (m ?? 0);
        const diff = medMins - nowMins;

        if (diff === 30 || diff === 5) {
          const key = `${dayKey}-${med.id}-${diff}`;
          if (!notifiedRef.current.has(key)) {
            notifiedRef.current.add(key);
            try {
              new Notification(`Between Visits: ${diff}-min reminder`, {
                body: `${med.name} ${med.dosage} (${med.mealTiming})`,
              });
            } catch {
              // ignore browser notification restrictions
            }
          }
        }
      }
    };

    checkDue();
    const id = window.setInterval(checkDue, 60_000);
    return () => window.clearInterval(id);
  }, [medicines, takenIds, notifEnabled]);

  const supported = typeof window !== 'undefined' && 'Notification' in window;
  return { supported, notifEnabled, requestPermission };
}
