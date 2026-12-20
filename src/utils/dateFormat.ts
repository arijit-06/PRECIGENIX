export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const hour = Number.parseInt(hStr ?? '0', 10);
  const minute = mStr ?? '00';
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(hour12).padStart(2, '0')}:${minute} ${period}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysSince(isoDate: string): number {
  const start = new Date(`${isoDate}T00:00:00`).getTime();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.round((now.getTime() - start) / (1000 * 60 * 60 * 24)));
}
