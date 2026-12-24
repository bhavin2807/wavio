export type BhavinPrivadoVpnVpsId = "vps1" | "vps2" | "vps3";

export const PRIVADO_VPN_VPS_IDS: BhavinPrivadoVpnVpsId[] = [
  "vps1",
  "vps2",
  "vps3",
];

export const PRIVADO_VPN_VPS_LABELS: Record<BhavinPrivadoVpnVpsId, string> = {
  vps1: "VPS 1 · Media",
  vps2: "VPS 2 · bhavin-2",
  vps3: "VPS 3 · Kalpana",
};

export const PRIVADO_VPN_ADMIN_URL =
  "https://app.privadovpn.com/en/admin-panel";
export const PRIVADO_VPN_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface BhavinPrivadoVpnProfile {
  vps: BhavinPrivadoVpnVpsId;
  email: string;
  password: string;
  autoRefresh: boolean;
  lastLoginAt: number;
  lastMessage: string;
}

export interface BhavinPrivadoVpnLoginOutcome {
  ok: boolean;
  ip?: string;
  message: string;
}

export function getPrivadoVpnProfile(
  profiles: BhavinPrivadoVpnProfile[],
  vps: BhavinPrivadoVpnVpsId,
): BhavinPrivadoVpnProfile | null {
  return profiles.find((p) => p.vps === vps) ?? null;
}

export function buildPrivadoVpnProfile(
  profiles: BhavinPrivadoVpnProfile[],
  input: {
    vps: BhavinPrivadoVpnVpsId;
    email: string;
    password: string;
    autoRefresh: boolean;
  },
): {
  profiles?: BhavinPrivadoVpnProfile[];
  profile?: BhavinPrivadoVpnProfile;
  error?: string;
} {
  const email = input.email.trim();
  const password = input.password;
  if (!email?.includes("@")) {
    return { error: "Enter your PrivadoVPN email address." };
  }
  if (!password) {
    return { error: "Enter your PrivadoVPN password." };
  }
  const existing = getPrivadoVpnProfile(profiles, input.vps);
  const sameLogin =
    existing !== null &&
    existing.email === email &&
    existing.password === password;
  const profile: BhavinPrivadoVpnProfile = {
    vps: input.vps,
    email,
    password,
    autoRefresh: input.autoRefresh,
    lastLoginAt: sameLogin ? existing.lastLoginAt : 0,
    lastMessage: sameLogin ? existing.lastMessage : "",
  };
  const next = [...profiles.filter((p) => p.vps !== input.vps), profile].sort(
    (a, b) =>
      PRIVADO_VPN_VPS_IDS.indexOf(a.vps) - PRIVADO_VPN_VPS_IDS.indexOf(b.vps),
  );
  return { profiles: next, profile };
}

export function removePrivadoVpnProfile(
  profiles: BhavinPrivadoVpnProfile[],
  vps: BhavinPrivadoVpnVpsId,
): BhavinPrivadoVpnProfile[] {
  return profiles.filter((p) => p.vps !== vps);
}

export function setPrivadoVpnAutoRefresh(
  profiles: BhavinPrivadoVpnProfile[],
  vps: BhavinPrivadoVpnVpsId,
  enabled: boolean,
): BhavinPrivadoVpnProfile[] {
  return profiles.map((p) =>
    p.vps === vps ? { ...p, autoRefresh: enabled } : p,
  );
}

export function recordPrivadoVpnLoginResult(
  profiles: BhavinPrivadoVpnProfile[],
  vps: BhavinPrivadoVpnVpsId,
  ok: boolean,
  message: string,
  now = Date.now(),
): BhavinPrivadoVpnProfile[] {
  return profiles.map((p) =>
    p.vps === vps
      ? { ...p, lastLoginAt: ok ? now : p.lastLoginAt, lastMessage: message }
      : p,
  );
}

export function isPrivadoVpnRefreshDue(
  profile: BhavinPrivadoVpnProfile | null | undefined,
  now = Date.now(),
): boolean {
  if (!profile) return false;
  if (!profile.autoRefresh) return false;
  if (!profile.email.trim() || !profile.password) return false;
  if (!profile.lastLoginAt || profile.lastLoginAt <= 0) return true;
  return now - profile.lastLoginAt >= PRIVADO_VPN_REFRESH_INTERVAL_MS;
}

export function shouldAutoRefreshAfterFailure(status: string): boolean {
  return (
    status === "not_vpn" || status === "server_down" || status === "unreachable"
  );
}

export function parsePrivadoVpnLoginResponse(
  httpStatus: number,
  body: unknown,
): BhavinPrivadoVpnLoginOutcome {
  const data =
    body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const serverMessage =
    typeof data?.message === "string" ? data.message.trim() : "";
  const serverError = typeof data?.error === "string" ? data.error.trim() : "";
  if (httpStatus === 401 || httpStatus === 403) {
    return {
      ok: false,
      message: `VPN login was refused (HTTP ${httpStatus}). Sign out and in again.`,
    };
  }
  if (httpStatus === 404) {
    return {
      ok: false,
      message:
        "The VPN login endpoint is missing on ma.bhavin.lat (HTTP 404). Update the server bridge on VPS 1.",
    };
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      ok: false,
      message: `VPN server error (HTTP ${httpStatus}). The PrivadoVPN login could not run.`,
    };
  }
  if (data?.ok !== true) {
    return {
      ok: false,
      message:
        serverError ||
        serverMessage ||
        "PrivadoVPN login failed. Check the email and password.",
    };
  }
  const ip = typeof data.ip === "string" ? data.ip.trim() : "";
  if (ip) {
    return {
      ok: true,
      ip,
      message: `PrivadoVPN login works. Tunnel exit IP: ${ip}`,
    };
  }
  return {
    ok: true,
    message: serverMessage || "PrivadoVPN login refreshed the tunnel.",
  };
}
