import axios from "axios";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import { getBhavinMaSession } from "@/services/bhavinMa";
import {
  type BhavinPrivadoVpnLoginOutcome,
  type BhavinPrivadoVpnVpsId,
  getPrivadoVpnProfile,
  isPrivadoVpnRefreshDue,
  parsePrivadoVpnLoginResponse,
} from "@/services/bhavinPrivadoVpnCore";
import { useBhavinSettingsBase } from "@/stores/bhavinSettings";

/**
 * Server contract (same auth and host as /bhavin/dvr/*):
 *   POST /subsonic/bhavin/vpn/login
 *   Body: { vps: "vps1" | "vps2" | "vps3", email, password }
 *   Reply: { ok: true, ip?: string, message?: string } | { ok: false, error?: string }
 * The bridge logs in to PrivadoVPN for that VPS profile, refreshes its
 * WireGuard config and restarts the tunnel. A server bridge without this route
 * answers HTTP 404; the app reports that instead of guessing.
 */
export interface BhavinPrivadoVpnRefreshResult
  extends BhavinPrivadoVpnLoginOutcome {
  attempted: boolean;
}

export async function loginBhavinPrivadoVpn(params: {
  vps: BhavinPrivadoVpnVpsId;
  email: string;
  password: string;
}): Promise<BhavinPrivadoVpnLoginOutcome> {
  const email = params.email.trim();
  if (!email || !params.password) {
    return {
      ok: false,
      message: "Enter your PrivadoVPN email and password first.",
    };
  }
  const session = await getBhavinMaSession();
  if (!session?.token) {
    return {
      ok: false,
      message: "Sign in with your Bhavin server account first.",
    };
  }
  try {
    const rsp = await axios.post(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/vpn/login`,
      { vps: params.vps, email, password: params.password },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 25000,
        validateStatus: () => true,
      },
    );
    return parsePrivadoVpnLoginResponse(rsp.status, rsp.data);
  } catch (error) {
    const code = axios.isAxiosError(error) ? error.code : undefined;
    return {
      ok: false,
      message:
        code === "ECONNABORTED"
          ? "VPN login timed out. The PrivadoVPN bridge on the server may be busy."
          : "Could not reach the VPN server. Check your internet connection.",
    };
  }
}

const AUTO_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
let lastAutoAttemptAt = 0;
let refreshInFlight: Promise<BhavinPrivadoVpnRefreshResult> | null = null;

export async function refreshBhavinPrivadoVpn(
  vps: BhavinPrivadoVpnVpsId,
  opts?: { force?: boolean },
): Promise<BhavinPrivadoVpnRefreshResult> {
  const st = useBhavinSettingsBase.getState();
  const profile = getPrivadoVpnProfile(st.privadoVpnProfiles ?? [], vps);
  if (!profile) {
    return {
      attempted: false,
      ok: false,
      message: "Save your PrivadoVPN login for this VPS first.",
    };
  }
  if (!opts?.force && !isPrivadoVpnRefreshDue(profile, Date.now())) {
    return {
      attempted: false,
      ok: false,
      message: "PrivadoVPN login is still fresh.",
    };
  }
  const result = await loginBhavinPrivadoVpn({
    vps,
    email: profile.email,
    password: profile.password,
  });
  st.recordPrivadoVpnLogin(vps, result.ok, result.message);
  return { ...result, attempted: true };
}

export async function autoRefreshBhavinPrivadoVpnIfDue(
  vps?: BhavinPrivadoVpnVpsId,
  opts?: { force?: boolean },
): Promise<BhavinPrivadoVpnRefreshResult> {
  const st = useBhavinSettingsBase.getState();
  const target = vps ?? st.activePrivadoVpnVps ?? "vps1";
  const profile = getPrivadoVpnProfile(st.privadoVpnProfiles ?? [], target);
  if (!profile) {
    return {
      attempted: false,
      ok: false,
      message: "No PrivadoVPN VPS profile is saved.",
    };
  }
  if (!profile.autoRefresh) {
    return {
      attempted: false,
      ok: false,
      message: "PrivadoVPN auto-relogin is off for this VPS.",
    };
  }
  if (!opts?.force && !isPrivadoVpnRefreshDue(profile, Date.now())) {
    return {
      attempted: false,
      ok: false,
      message: "PrivadoVPN login is current.",
    };
  }
  if (Date.now() - lastAutoAttemptAt < AUTO_RETRY_COOLDOWN_MS) {
    return {
      attempted: false,
      ok: false,
      message: "PrivadoVPN auto-login is cooling down.",
    };
  }
  lastAutoAttemptAt = Date.now();
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = refreshBhavinPrivadoVpn(target, { force: true }).finally(
    () => {
      refreshInFlight = null;
    },
  );
  return refreshInFlight;
}
