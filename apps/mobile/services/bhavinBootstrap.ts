import axios from "axios";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import { connect as connectAudioMuse } from "@/services/audioMuse/system";
import { getBhavinMaSession } from "@/services/bhavinMa";
import { testConnection as testLidarr } from "@/services/lidarr/auth";
import { useAudioMuseBase } from "@/stores/audioMuse";
import { useAudiobookshelfBase } from "@/stores/audiobookshelf";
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
    soulsync?: { serverUrl: string };
  };
}

let lastBootstrappedUser = "";

/**
 * Fetches pre-wired Bhavin integration configs from the authenticated
 * ma.bhavin.lat/subsonic/bhavin/bootstrap endpoint and auto-connects
 * AudioMuse-AI & Lidarr with zero manual typing.
 */
export async function runBhavinAutoBootstrap(
  force = false,
): Promise<BhavinBootstrapSummary> {
  const session = await getBhavinMaSession();
  if (!session?.token) {
    return { ok: false, connected: [], ready: [] };
  }
  const key = session.token.slice(0, 24);
  if (!force && lastBootstrappedUser === key) {
    return { ok: true, connected: [], ready: [] };
  }
  lastBootstrappedUser = key;

  const connected: string[] = [];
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

    // 1. AudioMuse-AI (auto-connects with zero password)
    if (integ.audioMuse?.serverUrl) {
      const am = useAudioMuseBase.getState();
      if (!am.isConnected || force) {
        try {
          const features = await connectAudioMuse({
            serverUrl: integ.audioMuse.serverUrl,
            apiToken: integ.audioMuse.apiToken || "",
          });
          am.setConfig({
            serverUrl: integ.audioMuse.serverUrl,
            apiToken: integ.audioMuse.apiToken || "",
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

    // 2. Lidarr (auto-connects for admin account via server-supplied API key)
    if (integ.lidarr?.serverUrl) {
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

    // 3. Audiobookshelf & SoulSync URLs ready
    if (integ.audiobookshelf?.serverUrl) {
      if (useAudiobookshelfBase.getState().isConnected) {
        connected.push("Audiobookshelf");
      } else {
        ready.push("Audiobookshelf");
      }
    }
    if (integ.soulsync?.serverUrl) {
      if (useSoulSyncBase.getState().isConnected) {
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
