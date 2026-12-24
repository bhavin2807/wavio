export type BhavinEdition = "personal" | "friends";

export const BHAVIN_EDITION: BhavinEdition =
  process.env.EXPO_PUBLIC_BHAVIN_EDITION === "friends" ? "friends" : "personal";

export const IS_PERSONAL_EDITION = BHAVIN_EDITION === "personal";

/**
 * Encrypted build-time auto-login credentials injected via GitHub Actions Secrets:
 * - Personal APK receives Bhavin's admin login (unlocks all 3 VPS 55 apps + Lidarr/SoulSync + Amp IR).
 * - Friends APK receives a clean non-admin friend login (zero admin/VPS/downloader access).
 */
export const BHAVIN_PERSONAL_AUTO_LOGIN = {
  username: (process.env.EXPO_PUBLIC_BHAVIN_AUTO_USER ?? "").trim(),
  password: process.env.EXPO_PUBLIC_BHAVIN_AUTO_PASS ?? "",
};

/**
 * PrivadoVPN account injected via GitHub Actions Secrets for the personal
 * build only. PrivadoVPN usenet-partner accounts log in with a username
 * (not an email), and the same username works in the admin panel.
 */
export const BHAVIN_PRIVADO_VPN_AUTO_LOGIN = {
  username: (process.env.EXPO_PUBLIC_PRIVADO_VPN_USER ?? "").trim(),
  password: process.env.EXPO_PUBLIC_PRIVADO_VPN_PASS ?? "",
};

/** Official Nuvio Cloud Sync backend (shared across Android, TV, iOS, PC, Mac) */
export const BHAVIN_NUVIO_API_URL = "https://api.nuvio.tv";
export const BHAVIN_NUVIO_ANON_KEY = (
  process.env.EXPO_PUBLIC_NUVIO_ANON_KEY ?? ""
).trim();

/**
 * Double-locked admin gate:
 * - Friends edition NEVER unlocks admin tabs/servers/IR even if username matches.
 * - Personal edition unlocks admin tools only for the bhavin2807 account.
 */
export function isBhavinAdminUser(username?: string | null): boolean {
  if (!IS_PERSONAL_EDITION) return false;
  return (username ?? "").trim().toLowerCase() === "bhavin2807";
}
