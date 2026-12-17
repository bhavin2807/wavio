import axios from "axios";
import {
  BHAVIN_NUVIO_ANON_KEY,
  BHAVIN_NUVIO_API_URL,
} from "@/config/bhavinEdition";
import { hydrateCinemaItems } from "@/services/bhavinMediaHub";
import {
  type BhavinContinueWatchItem,
  type BhavinWatchlistItem,
  useBhavinSettingsBase,
} from "@/stores/bhavinSettings";

export interface NuvioCloudProfile {
  profileIndex: number;
  name: string;
  avatarColorHex: string;
}

export interface NuvioSyncResult {
  ok: boolean;
  message: string;
  profiles?: NuvioCloudProfile[];
  pulledProgress?: number;
  pulledWatchlist?: number;
}

function baseHeaders(accessToken?: string): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (BHAVIN_NUVIO_ANON_KEY) {
    h.apikey = BHAVIN_NUVIO_ANON_KEY;
  }
  if (accessToken) {
    h.Authorization = `Bearer ${accessToken}`;
  } else if (BHAVIN_NUVIO_ANON_KEY) {
    h.Authorization = `Bearer ${BHAVIN_NUVIO_ANON_KEY}`;
  }
  return h;
}

/** Sign into an official Nuvio Cloud account (api.nuvio.tv) for cross-device sync. */
export async function nuvioCloudSignIn(
  email: string,
  password: string,
): Promise<NuvioSyncResult> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return { ok: false, message: "Enter your Nuvio email and password." };
  }
  if (!BHAVIN_NUVIO_ANON_KEY) {
    return { ok: false, message: "Nuvio Cloud key unavailable in this build." };
  }
  try {
    const { data } = await axios.post(
      `${BHAVIN_NUVIO_API_URL}/auth/v1/token?grant_type=password`,
      { email: cleanEmail, password },
      { headers: baseHeaders(), timeout: 12000 },
    );
    const accessToken = String(data?.access_token ?? "");
    const refreshToken = String(data?.refresh_token ?? "");
    const userId = String(data?.user?.id ?? "");
    const userEmail = String(data?.user?.email ?? cleanEmail);
    if (!accessToken) {
      return { ok: false, message: "Nuvio login returned no session token." };
    }
    useBhavinSettingsBase.getState().setNuvioAuth({
      email: userEmail,
      userId,
      accessToken,
      refreshToken,
    });
    const synced = await nuvioCloudSyncNow();
    return {
      ok: true,
      message: synced.ok
        ? `Signed in & synced (${synced.pulledProgress ?? 0} watch items)`
        : "Signed in to Nuvio Cloud",
      profiles: synced.profiles,
      pulledProgress: synced.pulledProgress,
      pulledWatchlist: synced.pulledWatchlist,
    };
  } catch (err: unknown) {
    const msg = axios.isAxiosError(err)
      ? (err.response?.data?.error_description ??
        err.response?.data?.msg ??
        err.message)
      : "Nuvio login failed";
    return { ok: false, message: String(msg) };
  }
}

async function ensureFreshToken(): Promise<string | null> {
  const st = useBhavinSettingsBase.getState();
  if (!st.nuvioAccessToken && !st.nuvioRefreshToken) return null;
  if (st.nuvioRefreshToken) {
    try {
      const { data } = await axios.post(
        `${BHAVIN_NUVIO_API_URL}/auth/v1/token?grant_type=refresh_token`,
        { refresh_token: st.nuvioRefreshToken },
        { headers: baseHeaders(), timeout: 10000 },
      );
      if (data?.access_token) {
        st.setNuvioAuth({
          email: st.nuvioEmail,
          userId: String(data?.user?.id ?? st.nuvioUserId),
          accessToken: String(data.access_token),
          refreshToken: String(data.refresh_token ?? st.nuvioRefreshToken),
        });
        return String(data.access_token);
      }
    } catch {
      // Fall back to existing access token if still valid
    }
  }
  return st.nuvioAccessToken || null;
}

async function callNuvioRpc<T = unknown>(
  fnName: string,
  params: Record<string, unknown>,
  token: string,
): Promise<T | null> {
  try {
    const { data } = await axios.post<T>(
      `${BHAVIN_NUVIO_API_URL}/rest/v1/rpc/${fnName}`,
      params,
      { headers: baseHeaders(token), timeout: 12000 },
    );
    return data;
  } catch {
    return null;
  }
}

/**
 * Full 2-way Nuvio Cloud Sync across Android, Android TV, iOS, Windows & Mac:
 * - Profiles (sync_pull_profiles)
 * - Continue Watching (sync_pull_watch_progress <-> sync_push_watch_progress)
 * - Watchlist (sync_pull_library <-> sync_push_library_items)
 * - Bhavin IPTV Folders, Hidden Channels, Multiview & DSP Curve Blob
 *   (sync_pull_profile_settings_blob <-> sync_push_profile_settings_blob, p_platform="bhavin")
 */
export async function nuvioCloudSyncNow(): Promise<NuvioSyncResult> {
  const token = await ensureFreshToken();
  if (!token) {
    return { ok: false, message: "Not signed into Nuvio Cloud." };
  }

  const st = useBhavinSettingsBase.getState();
  const profileId = st.nuvioRemoteProfileId || 1;
  let pulledProgress = 0;
  let pulledWatchlist = 0;
  let profiles: NuvioCloudProfile[] = st.nuvioProfiles;

  // 1. Pull Nuvio profiles
  const remoteProfiles = await callNuvioRpc<
    { profile_index?: number; name?: string; avatar_color_hex?: string }[]
  >("sync_pull_profiles", {}, token);
  if (Array.isArray(remoteProfiles) && remoteProfiles.length > 0) {
    profiles = remoteProfiles.map((p, i) => ({
      profileIndex: p.profile_index ?? i + 1,
      name: p.name || `Profile ${i + 1}`,
      avatarColorHex: p.avatar_color_hex || "#10b981",
    }));
    st.setNuvioProfiles(profiles);
  }

  // 2. Pull Continue Watching from Nuvio Cloud & merge newest timestamps
  const remoteProgress = await callNuvioRpc<
    {
      content_id?: string;
      content_type?: string;
      video_id?: string;
      season?: number | null;
      episode?: number | null;
      position?: number;
      duration?: number;
      last_watched?: number;
    }[]
  >("sync_pull_watch_progress", { p_profile_id: profileId }, token);

  const mergedProgress: Record<string, BhavinContinueWatchItem> = {};
  for (const [k, v] of Object.entries(st.continueWatching)) {
    if (!k.startsWith("pp-live:") && !k.includes("tvlist~")) {
      mergedProgress[k] = v;
    }
  }
  if (Array.isArray(remoteProgress)) {
    for (const row of remoteProgress) {
      const id = row.content_id;
      if (!id || id.startsWith("pp-live:") || id.includes("tvlist~")) continue;
      const existing = mergedProgress[id];
      const remoteTs = Number(row.last_watched ?? 0);
      if (!existing || remoteTs > (existing.updatedAt ?? 0)) {
        mergedProgress[id] = {
          id,
          type: row.content_type === "series" ? "series" : "movie",
          name:
            existing?.name && !/^tt\d+$/.test(existing.name)
              ? existing.name
              : id,
          poster: existing?.poster ?? "",
          streamId: row.video_id || id,
          season: row.season ?? existing?.season,
          episode: row.episode ?? existing?.episode,
          episodeTitle: existing?.episodeTitle,
          positionMs: Number(row.position ?? 0),
          durationMs: Number(row.duration ?? 0),
          updatedAt: remoteTs || Date.now(),
        };
        pulledProgress += 1;
      }
    }
  }

  // Hydrate any raw tt... IDs or missing posters via VPS1 AIOMetadata + ERDB Rated Posters!
  const needsHydrate = Object.values(mergedProgress).filter(
    (item) => !item.poster || /^tt\d+/.test(item.name) || item.name === item.id,
  );
  if (needsHydrate.length > 0) {
    const hydrated = await hydrateCinemaItems(
      needsHydrate.map((x) => ({ id: x.id, type: x.type })),
    );
    for (const [hid, meta] of Object.entries(hydrated)) {
      const existing = mergedProgress[hid];
      if (existing) {
        mergedProgress[hid] = {
          ...existing,
          name: meta.name || existing.name,
          poster: meta.poster || existing.poster,
          type: meta.type === "series" ? "series" : existing.type,
        };
      }
    }
  }
  st.replaceContinueWatching(mergedProgress);

  // Push local watch progress back to Nuvio Cloud
  const entries = Object.values(mergedProgress)
    .filter((item) => item.positionMs > 0 && item.durationMs > 0)
    .slice(0, 60)
    .map((item) => ({
      content_id: item.id,
      content_type: item.type,
      video_id: item.streamId || item.id,
      season: item.season ?? null,
      episode: item.episode ?? null,
      position: Math.round(item.positionMs),
      duration: Math.round(item.durationMs),
      last_watched: item.updatedAt || Date.now(),
      progress_key:
        item.type === "series" && item.season != null && item.episode != null
          ? `${item.id}:${item.season}:${item.episode}`
          : item.id,
    }));
  if (entries.length > 0) {
    await callNuvioRpc(
      "sync_push_watch_progress",
      { p_profile_id: profileId, p_entries: entries },
      token,
    );
  }

  // 3. Pull Watchlist / Library from Nuvio Cloud & merge
  const remoteLib = await callNuvioRpc<
    {
      content_id?: string;
      content_type?: string;
      name?: string;
      poster?: string;
      year?: string;
    }[]
  >("sync_pull_library", { p_profile_id: profileId }, token);

  const byId = new Map<string, BhavinWatchlistItem>();
  for (const w of st.watchlist) byId.set(w.id, w);
  if (Array.isArray(remoteLib)) {
    for (const r of remoteLib) {
      if (!r.content_id) continue;
      if (!byId.has(r.content_id)) {
        byId.set(r.content_id, {
          id: r.content_id,
          type: r.content_type === "series" ? "series" : "movie",
          name: r.name || r.content_id,
          poster: r.poster || "",
          year: r.year,
        });
        pulledWatchlist += 1;
      }
    }
    st.replaceWatchlist(Array.from(byId.values()));
  }

  // 4. Pull & Push Bhavin Cross-Platform Settings Blob (IPTV folders, Multiview, DSP, Hidden)
  const remoteBlob = await callNuvioRpc<
    | { settings_json?: Record<string, unknown>; updated_at?: string }[]
    | { settings_json?: Record<string, unknown>; updated_at?: string }
  >(
    "sync_pull_profile_settings_blob",
    { p_profile_id: profileId, p_platform: "bhavin" },
    token,
  );
  const blobObj = Array.isArray(remoteBlob)
    ? remoteBlob[0]?.settings_json
    : remoteBlob?.settings_json;

  if (blobObj && typeof blobObj === "object") {
    st.mergeCloudSettingsBlob(blobObj);
  }

  const latest = useBhavinSettingsBase.getState();
  const outgoingBlob = {
    version: 6,
    updatedAt: Date.now(),
    iptvFavoriteIds: latest.iptvFavoriteIds,
    iptvFavoriteFolders: latest.iptvFavoriteFolders,
    iptvHiddenChannelNames: latest.iptvHiddenChannelNames,
    iptvHiddenGroups: latest.iptvHiddenGroups,
    iptvCustomM3uUrl: latest.iptvCustomM3uUrl,
    iptvEpgOffsetHours: latest.iptvEpgOffsetHours,
    multiviewLayout: latest.multiviewLayout,
    multiviewSavedChannelIds: latest.multiviewSavedChannelIds,
    savedMultiviewPresets: latest.savedMultiviewPresets,
    preferredLanguages: latest.preferredLanguages,
    cinemaExtraAddons: latest.cinemaExtraAddons,
    dspPresetId: latest.dspPresetId,
    dspPresetByOutput: latest.dspPresetByOutput,
    afrEnabled: latest.afrEnabled,
    autoSkipIntro: latest.autoSkipIntro,
    autoSkipRecap: latest.autoSkipRecap,
    subtitleSize: latest.subtitleSize,
    subtitleColor: latest.subtitleColor,
  };
  await callNuvioRpc(
    "sync_push_profile_settings_blob",
    {
      p_profile_id: profileId,
      p_platform: "bhavin",
      p_settings_json: outgoingBlob,
    },
    token,
  );

  useBhavinSettingsBase.getState().setNuvioLastSyncAt(Date.now());
  return {
    ok: true,
    message: `Synced profile #${profileId} (${pulledProgress} progress, ${pulledWatchlist} watchlist)`,
    profiles,
    pulledProgress,
    pulledWatchlist,
  };
}
