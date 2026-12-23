import axios from "axios";
import {
  buildSimklScrobbleBody,
  buildSimklScrobbleHeaders,
  buildSimklScrobbleUrl,
  resolveSimklClientId,
  type SimklPlaybackItem,
} from "@/services/simklCore";
import { useBhavinSettingsBase } from "@/stores/bhavinSettings";

export * from "@/services/simklCore";

let lastSimklScrobble: {
  key: string;
  atMs: number;
  posMs: number;
  action: string;
} | null = null;

export function resetSimklScrobbleThrottle(): void {
  lastSimklScrobble = null;
}

export async function simklScrobbleProgress(
  item: SimklPlaybackItem,
  positionMs: number,
  durationMs: number,
  opts?: { forceStop?: boolean },
): Promise<boolean> {
  const st = useBhavinSettingsBase.getState();
  const token = st.simklAccessToken;
  const clientId = resolveSimklClientId(st.simklClientId);
  if (!token || !clientId) return false;
  if (
    !Number.isFinite(positionMs) ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    positionMs <= 1000
  ) {
    return false;
  }
  const pct = Math.max(0.1, Math.min(100, (positionMs / durationMs) * 100));
  const action =
    opts?.forceStop || pct >= 80 ? "stop" : pct < 2 ? "start" : "pause";
  const key = `${item.imdbId ?? item.fallbackId}:${item.type}:${item.season ?? ""}:${item.episode ?? ""}`;
  const now = Date.now();
  if (
    !opts?.forceStop &&
    lastSimklScrobble &&
    lastSimklScrobble.key === key &&
    lastSimklScrobble.action === action &&
    now - lastSimklScrobble.atMs < 12000 &&
    Math.abs(positionMs - lastSimklScrobble.posMs) < 12000
  ) {
    return false;
  }
  const body = buildSimklScrobbleBody(item, pct);
  if (!body) return false;
  try {
    await axios.post(buildSimklScrobbleUrl(clientId, action), body, {
      headers: buildSimklScrobbleHeaders(token),
      timeout: 10000,
    });
    lastSimklScrobble = { key, atMs: now, posMs: positionMs, action };
    return true;
  } catch {
    return false;
  }
}

export function simklScrobbleStop(
  item: SimklPlaybackItem,
  positionMs: number,
  durationMs: number,
): Promise<boolean> {
  return simklScrobbleProgress(item, positionMs, durationMs, {
    forceStop: true,
  });
}
