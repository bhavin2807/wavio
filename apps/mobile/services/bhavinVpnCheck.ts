import axios from "axios";
import { getBhavinMaSession } from "@/services/bhavinMa";
import { wrapBhavinVpnStreamUrl } from "@/services/bhavinMediaHub";
import { extractIpFromBody } from "@/services/bhavinNetworkDiagnostics";
import { parseBhavinVpnProbe } from "@/services/bhavinVpnProbe";
import { useAuthBase } from "@/stores/auth";

export type BhavinVpnTestStatus =
  | "connected"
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

/**
 * Tests the HTTPS stream relay on ma.bhavin.lat: the same /bhavin/vpn-stream
 * path used to encrypt IPTV and cinema streams. A reply with an IP proves the
 * relay works; no PrivadoVPN account login is involved.
 */
export async function testBhavinVpnTunnel(): Promise<BhavinVpnTestResult> {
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
        "Sign in to your Bhavin server first. The encrypted relay uses your login.",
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
      message:
        "Encrypted stream relay needs a Bhavin server login. Sign out and sign in again.",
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
        message: `Server login was refused (${probe.message}). Sign out and in again.`,
      };
    }
    if (probe.status === "missing") {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message:
          "The stream relay endpoint is missing on ma.bhavin.lat (HTTP 404). The server bridge is missing or old.",
      };
    }
    if (probe.status === "server_error") {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message: `Stream relay server error (${probe.message}).`,
      };
    }
    if (probe.status === "bad_body" || !probe.ip) {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message: "The stream relay replied without an IP.",
      };
    }
    const exitNote =
      directIp && probe.ip !== directIp ? ` · exit IP: ${probe.ip}` : "";
    return {
      ok: true,
      status: "connected",
      directIp,
      tunnelIp: probe.ip,
      message: `Encrypted stream relay works (HTTPS).${exitNote}`,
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
        message: `Server login was refused (HTTP ${status}). Sign out and in again.`,
      };
    }
    if (status && status >= 500) {
      return {
        ok: false,
        status: "server_down",
        directIp,
        message: `Stream relay server error (HTTP ${status}).`,
      };
    }
    const code = axios.isAxiosError(error) ? error.code : undefined;
    return {
      ok: false,
      status: "unreachable",
      directIp,
      message:
        code === "ECONNABORTED"
          ? "Relay test timed out. The server relay may be busy."
          : "Could not reach the relay server. Check your internet connection.",
    };
  }
}
