import axios from "axios";
import {
  buildSimklApiUrl,
  buildSimklListBody,
  buildSimklMovieWatchedBody,
  buildSimklScrobbleBody,
  buildSimklScrobbleHeaders,
  buildSimklScrobbleUrl,
  resolveSimklClientId,
  type SimklListStatus,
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

export async function simklAddToList(
  item: SimklPlaybackItem,
  status: SimklListStatus,
): Promise<{ ok: boolean; error?: string }> {
  const st = useBhavinSettingsBase.getState();
  const token = st.simklAccessToken;
  const clientId = resolveSimklClientId(st.simklClientId);
  if (!token || !clientId) {
    return { ok: false, error: "Connect Simkl first in Servers & Settings." };
  }
  const body = buildSimklListBody(item, status);
  if (!body) {
    return { ok: false, error: "This title has no IMDb ID to send to Simkl." };
  }
  try {
    await axios.post(buildSimklApiUrl(clientId, "sync/add-to-list"), body, {
      headers: buildSimklScrobbleHeaders(token),
      timeout: 10000,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update Simkl. Try again." };
  }
}

export async function simklMarkMovieWatched(
  item: SimklPlaybackItem,
): Promise<{ ok: boolean; error?: string }> {
  const st = useBhavinSettingsBase.getState();
  const token = st.simklAccessToken;
  const clientId = resolveSimklClientId(st.simklClientId);
  if (!token || !clientId) {
    return { ok: false, error: "Connect Simkl first in Servers & Settings." };
  }
  const body = buildSimklMovieWatchedBody(item);
  if (!body) {
    return {
      ok: false,
      error: "Only movies with an IMDb ID can be marked watched here.",
    };
  }
  try {
    await axios.post(buildSimklApiUrl(clientId, "sync/history"), body, {
      headers: buildSimklScrobbleHeaders(token),
      timeout: 10000,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update Simkl. Try again." };
  }
}
