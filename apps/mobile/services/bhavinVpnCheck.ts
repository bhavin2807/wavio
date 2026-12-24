import axios from "axios";
import { getBhavinMaSession } from "@/services/bhavinMa";
import { wrapBhavinVpnStreamUrl } from "@/services/bhavinMediaHub";
import { extractIpFromBody } from "@/services/bhavinNetworkDiagnostics";
import { autoRefreshBhavinPrivadoVpnIfDue } from "@/services/bhavinPrivadoVpn";
import { shouldAutoRefreshAfterFailure } from "@/services/bhavinPrivadoVpnCore";
import { parseBhavinVpnProbe } from "@/services/bhavinVpnProbe";
import { useAuthBase } from "@/stores/auth";
import { useBhavinSettingsBase } from "@/stores/bhavinSettings";

export type BhavinVpnTestStatus =
  | "connected"
  | "not_vpn"
  | "auth"
  | "server_down"
  | "unreachable"
  | "not_signed_in";

export interface BhavinVpnTestResult {
  ok: boolean;
  status: BhavinVpnTestStatus;
  directIp?: string;
  tunnelIp?: string;
  message: string;
}

const IP_TEST_URL = "https://api.ipify.org?format=json";

async function probeBhavinVpnTunnel(): Promise<BhavinVpnTestResult> {
  const auth = useAuthBase.getState();
  let token = "";
  try {
    token = (await getBhavinMaSession())?.token ?? "";
  } catch {
    token = "";
  }
  if (!token && !(auth.username && auth.password)) {
    return {
      ok: false,
      status: "not_signed_in",
      message:
        "Sign in to your Bhavin server first. The VPN test uses your login.",
    };
  }
  const wrapped = wrapBhavinVpnStreamUrl(
    IP_TEST_URL,
    "all_streams",
    false,
    auth.username,
    auth.password,
    token,
  );
  if (wrapped === IP_TEST_URL) {
    return {
      ok: false,
      status: "not_signed_in",
      message: "VPN needs a Bhavin server login. Sign out and sign in again.",
    };
  }
  let directIp: string | undefined;
  try {
    const direct = await axios.get(IP_TEST_URL, { timeout: 8000 });
    directIp = extractIpFromBody(direct.data) ?? undefined;
  } catch {
    directIp = undefined;
  }
  try {
    const rsp = await axios.get(wrapped, {
      timeout: 20000,
      responseType: "text",
      transformResponse: [(data) => data],
      validateStatus: () => true,
    });
    const probe = parseBhavinVpnProbe(rsp.status, rsp.data);
    if (probe.status === "auth") {
      return {
        ok: false,
        status: "auth",
        directIp,
        message: `VPN login was refused (${probe.message}). Sign out and in again.`,
      };
    }
    if (probe.status === "missing") {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message:
          "VPN endpoint not found on ma.bhavin.lat (HTTP 404). The server bridge is missing or old.",
      };
    }
    if (probe.status === "server_error") {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message: `VPN server error (${probe.message}). The PrivadoVPN tunnel on the server may be down.`,
      };
    }
    if (probe.status === "bad_body" || !probe.ip) {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message:
          "The VPN endpoint replied without an IP. The tunnel may be down on the server.",
      };
    }
    if (directIp && probe.ip === directIp) {
      return {
        ok: false,
        status: "not_vpn",
        directIp,
        tunnelIp: probe.ip,
        message: `Server answered from your direct IP (${probe.ip}). The PrivadoVPN tunnel is not active on the server.`,
      };
    }
    return {
      ok: true,
      status: "connected",
      directIp,
      tunnelIp: probe.ip,
      message: `VPN tunnel works. Exit IP: ${probe.ip}${directIp ? ` · your direct IP: ${directIp}` : ""}`,
    };
  } catch (error) {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    if (status === 401 || status === 403) {
      return {
        ok: false,
        status: "auth",
        directIp,
        message: `VPN login was refused (HTTP ${status}). Sign out and in again.`,
      };
    }
    if (status && status >= 500) {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message: `VPN server error (HTTP ${status}). The PrivadoVPN tunnel on the server may be down.`,
      };
    }
    const code = axios.isAxiosError(error) ? error.code : undefined;
    return {
      ok: false,
      status: "unreachable",
      directIp,
      message:
        code === "ECONNABORTED"
          ? "VPN test timed out. The server tunnel may be stuck."
          : "Could not reach the VPN server. Check your internet connection.",
    };
  }
}

/**
 * Tests the PrivadoVPN tunnel. When the tunnel is down and the active VPS has
 * a saved PrivadoVPN login with auto-relogin on, it logs in again on the
 * server (POST /bhavin/vpn/login), waits, and probes the tunnel once more.
 */
export async function testBhavinVpnTunnel(opts?: {
  autoRefresh?: boolean;
}): Promise<BhavinVpnTestResult> {
  const first = await probeBhavinVpnTunnel();
  if (first.ok || opts?.autoRefresh === false) return first;
  if (!shouldAutoRefreshAfterFailure(first.status)) return first;
  const vps = useBhavinSettingsBase.getState().activePrivadoVpnVps ?? "vps1";
  let refreshed: Awaited<ReturnType<typeof autoRefreshBhavinPrivadoVpnIfDue>>;
  try {
    refreshed = await autoRefreshBhavinPrivadoVpnIfDue(vps, { force: true });
  } catch {
    return first;
  }
  if (!refreshed.attempted) return first;
  if (!refreshed.ok) {
    return {
      ...first,
      message: `${first.message} PrivadoVPN auto-login: ${refreshed.message}`,
    };
  }
  const second = await probeBhavinVpnTunnel();
  if (second.ok) {
    return {
      ...second,
      message: `PrivadoVPN login refreshed the tunnel. ${second.message}`,
    };
  }
  return {
    ...second,
    message: `${second.message} PrivadoVPN login ran, but the tunnel is still down.`,
  };
}
