export const taskTotalSeconds = (hours: number, minutes: number) =>
  Math.max(0, Math.floor(hours) * 3600 + Math.floor(minutes) * 60);

// Live countdown for the running task — MM:SS, or H:MM:SS once over an hour.
export const formatCountdown = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
};

export const formatHHMM = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  return `${pad(h)}:${pad(m)}`;
};

// "4 hrs 26 mins" / "1 hr" / "26 mins" — for session time summaries.
export const formatHoursMinutes = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const hPart = `${h} hr${h === 1 ? '' : 's'}`;
  const mPart = `${m} min${m === 1 ? '' : 's'}`;
  if (h && m) return `${hPart} ${mPart}`;
  if (h) return hPart;
  return mPart;
};

export const formatDuration = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h && m) return `${h}h ${m} min${m === 1 ? '' : 's'}`;
  if (h) return `${h}h`;
  return `${m} min${m === 1 ? '' : 's'}`;
};

export const formatClockTime = (epochMs: number) => {
  const d = new Date(epochMs);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${pad(m)}${ampm}`;
};

const pad = (n: number) => n.toString().padStart(2, '0');
