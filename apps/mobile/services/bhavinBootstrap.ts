import axios from "axios";
import { isBhavinAdminUser } from "@/config/bhavinEdition";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import {
  bookLibraries,
  getLibraries as getAbsLibraries,
  signIn as signInAudiobookshelf,
} from "@/services/audiobookshelf/auth";
import { connect as connectAudioMuse } from "@/services/audioMuse/system";
import { getBhavinMaSession } from "@/services/bhavinMa";
import { autoRefreshBhavinPrivadoVpnIfDue } from "@/services/bhavinPrivadoVpn";
import { testConnection as testLidarr } from "@/services/lidarr/auth";
import { nuvioCloudSyncNow } from "@/services/nuvioSync";
import { testConnection as testSoulSync } from "@/services/soulsync/auth";
import { useAudiobookshelfBase } from "@/stores/audiobookshelf";
import { useAudioMuseBase } from "@/stores/audioMuse";
import { useAuthBase } from "@/stores/auth";
import { useBhavinSettingsBase } from "@/stores/bhavinSettings";
import { useLidarrBase } from "@/stores/lidarr";
import { useSoulSyncBase } from "@/stores/soulsync";

export interface BhavinBootstrapSummary {
  ok: boolean;
  connected: string[];
  ready: string[];
}

interface BootstrapResponse {
  ok: boolean;
  integrations?: {
    audioMuse?: { serverUrl: string; apiToken: string; autoConnect?: boolean };
    audiobookshelf?: { serverUrl: string };
    lidarr?: { serverUrl: string; apiKey: string; autoConnect?: boolean };
    soulsync?: { serverUrl: string; apiKey?: string };
  };
}

let lastBootstrappedUser = "";

/**
 * Zero-config auto-bootstrap:
 * - Re-applies persisted Symfonium hardware DSP curve on launch
 * - Fetches server-supplied integration configs from ma.bhavin.lat/subsonic/bhavin/bootstrap
 * - Auto-connects Lidarr, AudioMuse-AI, SoulSync, AND attempts SSO-style auto-login
 *   to Audiobookshelf using the user's active ma.bhavin.lat credentials!
 */
export async function runBhavinAutoBootstrap(
  force = false,
): Promise<BhavinBootstrapSummary> {
  // Re-apply Symfonium Per-Output Hardware DSP immediately on startup
  const dsp = useBhavinSettingsBase.getState();
  dsp.syncDspForCurrentOutput();

  // Trigger background Nuvio Cloud Sync if user is signed in
  if (dsp.nuvioAccessToken || dsp.nuvioRefreshToken) {
    void nuvioCloudSyncNow().catch(() => {});
  }

  const session = await getBhavinMaSession();
  if (!session?.token) {
    return { ok: false, connected: [], ready: [] };
  }
  const key = session.token.slice(0, 24);
  if (!force && lastBootstrappedUser === key) {
    return { ok: true, connected: [], ready: [] };
  }
  lastBootstrappedUser = key;

  // Re-login to PrivadoVPN on the saved VPS profile when the daily refresh is
  // due, so the server tunnel stays alive. Best-effort, never blocks bootstrap.
  void autoRefreshBhavinPrivadoVpnIfDue().catch(() => {});

  const connected: string[] = ["Music Assistant", "Live IPTV", "4K Cinema"];
  const ready: string[] = [];

  try {
    const rsp = await axios.get<BootstrapResponse>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/bootstrap`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 10000,
      },
    );
    const integ = rsp.data?.integrations;
    if (!integ) return { ok: false, connected, ready };
    const isAdmin = isBhavinAdminUser(useAuthBase.getState().username);

    // 1. AudioMuse-AI (available for BOTH Bhavin & Friends — sonic discovery only!)
    if (integ.audioMuse?.serverUrl) {
      const am = useAudioMuseBase.getState();
      if (!am.isConnected || force) {
        try {
          const token = integ.audioMuse.apiToken || am.apiToken || "";
          const features = await connectAudioMuse({
            serverUrl: integ.audioMuse.serverUrl,
            apiToken: token,
          });
          am.setConfig({
            serverUrl: integ.audioMuse.serverUrl,
            apiToken: token,
          });
          am.setFeatures(features);
          am.setConnected(true);
          connected.push("AudioMuse-AI");
        } catch {
          ready.push("AudioMuse-AI");
        }
      } else {
        connected.push("AudioMuse-AI");
      }
    }

    // 2. Lidarr (auto-wired via authenticated server bootstrap for admin)
    if (isAdmin && integ.lidarr?.serverUrl) {
      const lid = useLidarrBase.getState();
      if (integ.lidarr.apiKey && (!lid.isConnected || force)) {
        try {
          await testLidarr({
            serverUrl: integ.lidarr.serverUrl,
            apiKey: integ.lidarr.apiKey,
          });
          lid.setConfig({
            serverUrl: integ.lidarr.serverUrl,
            apiKey: integ.lidarr.apiKey,
          });
          lid.setConnected(true);
          connected.push("Lidarr");
        } catch {
          ready.push("Lidarr");
        }
      } else if (lid.isConnected) {
        connected.push("Lidarr");
      } else {
        ready.push("Lidarr");
      }
    }

    // 3. Audiobookshelf: auto sign-in using active ma.bhavin.lat username & password!
    if (integ.audiobookshelf?.serverUrl) {
      const abs = useAudiobookshelfBase.getState();
      if (!abs.isConnected || force) {
        const { username, password } = useAuthBase.getState();
        if (username && password) {
          let signedIn = false;
          for (const candidateUser of Array.from(
            new Set([username.trim(), username.trim().toLowerCase()]),
          )) {
            try {
              const res = await signInAudiobookshelf({
                serverUrl: integ.audiobookshelf.serverUrl,
                username: candidateUser,
                password,
              });
              const libs = await getAbsLibraries({
                serverUrl: res.serverUrl,
                accessToken: res.user.accessToken ?? "",
              });
              const books = bookLibraries(libs);
              abs.setSession({
                serverUrl: res.serverUrl,
                username: res.user.username,
                userId: res.user.id,
                accessToken: res.user.accessToken ?? "",
                refreshToken: res.user.refreshToken ?? "",
                serverVersion: res.serverVersion,
                canDownload: Boolean(res.user.permissions?.download),
                canDelete: Boolean(res.user.permissions?.delete),
              });
              abs.setLibraries(books);
              abs.setLibraryId(res.defaultLibraryId ?? books[0]?.id ?? null);
              abs.setConnected(true);
              connected.push("Audiobookshelf");
              signedIn = true;
              break;
            } catch {
              // try next username casing
            }
          }
          if (!signedIn) ready.push("Audiobookshelf");
        } else {
          ready.push("Audiobookshelf");
        }
      } else {
        connected.push("Audiobookshelf");
      }
    }

    // 4. SoulSync (admin only)
    if (isAdmin && integ.soulsync?.serverUrl) {
      const ss = useSoulSyncBase.getState();
      const apiKey = integ.soulsync.apiKey || ss.apiKey || "";
      if (apiKey && (!ss.isConnected || force)) {
        try {
          await testSoulSync({
            serverUrl: integ.soulsync.serverUrl,
            apiKey,
          });
          ss.setConfig({ serverUrl: integ.soulsync.serverUrl, apiKey });
          ss.setConnected(true);
          connected.push("SoulSync");
        } catch {
          ready.push("SoulSync");
        }
      } else if (ss.isConnected) {
        connected.push("SoulSync");
      } else {
        ready.push("SoulSync");
      }
    }

    return { ok: true, connected, ready };
  } catch {
    return { ok: false, connected, ready };
  }
}
