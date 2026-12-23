export const MAX_DVR_LEAD_MIN = 7 * 24 * 60;
export const MAX_DVR_DURATION_MIN = 12 * 60;

export interface CustomDvrWindow {
  startTs: number;
  stopTs: number;
}

export function buildCustomDvrWindow(opts: {
  nowSec: number;
  startInMin: number;
  durationMin: number;
}): CustomDvrWindow | null {
  if (!Number.isFinite(opts.nowSec)) return null;
  const startInMin = Math.round(opts.startInMin);
  const durationMin = Math.round(opts.durationMin);
  if (!Number.isFinite(startInMin) || !Number.isFinite(durationMin))
    return null;
  if (startInMin < 0 || startInMin > MAX_DVR_LEAD_MIN) return null;
  if (durationMin < 1 || durationMin > MAX_DVR_DURATION_MIN) return null;
  const startTs = Math.floor(opts.nowSec) + startInMin * 60;
  return { startTs, stopTs: startTs + durationMin * 60 };
}

export function describeCustomDvrWindow(window: CustomDvrWindow): string {
  const start = new Date(window.startTs * 1000);
  const end = new Date(window.stopTs * 1000);
  const fmt = (d: Date) =>
    d.toLocaleString(undefined, {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return `${fmt(start)} – ${fmt(end)}`;
}
