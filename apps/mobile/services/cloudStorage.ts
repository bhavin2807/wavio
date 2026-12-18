// Cloud storage provider policy (pure logic, no native imports so it is
// unit-testable and safe to import from stores).
//
// Google Drive is the MAIN/default cloud for backup/restore, cloud downloads
// and sync (Bhavin's decision 2026-12-18, despite its ~15 GB free tier).
// TeleDrive (the user's own server, ma.bhavin.lat) remains available as an
// optional secondary, and DVR archives still land on TeleDrive server-side. There is no Google Drive API client in the app —
// "google-drive" means the OS share sheet (export) and the document picker
// (restore), both of which can reach Drive, plus Android's OS backup.
// "device-folder" is the SAF folder the user picked for automatic backups /
// downloads; only the external-storage provider is accepted there, so a
// Google Drive SAF tree could never have been persisted as that choice.

export type CloudStorageProvider =
  | "google-drive"
  | "teledrive"
  | "device-folder";

/** Settings order: Google Drive (Main) first, TeleDrive secondary. */
export const CLOUD_STORAGE_PROVIDERS: readonly CloudStorageProvider[] = [
  "google-drive",
  "teledrive",
  "device-folder",
];

export const DEFAULT_CLOUD_STORAGE_PROVIDER: CloudStorageProvider =
  "google-drive";

export function isCloudStorageProvider(
  value: unknown,
): value is CloudStorageProvider {
  return (
    value === "teledrive" ||
    value === "google-drive" ||
    value === "device-folder"
  );
}

export interface PersistedCloudChoice {
  cloudStorageProvider?: unknown;
  cloudStorageProviderChosen?: unknown;
  autoBackupEnabled?: unknown;
  autoBackupFolderUri?: unknown;
  downloadLocationUri?: unknown;
}

// A SAF tree URI from Google Drive's DocumentsProvider. The folder pickers
// refuse these (see services/offline/downloadDestination.ts), so this is a
// belt-and-braces check for restored/foreign state, not an expected value.
export function isGoogleDriveTreeUri(uri: unknown): boolean {
  return (
    typeof uri === "string" &&
    /^content:\/\/com\.google\.android\.apps\.(docs|drive)/i.test(uri)
  );
}

/**
 * Resolve the provider for a persisted app-store blob.
 *
 * - An explicit choice (the user tapped a provider in Settings) always wins,
 *   including an explicit Google Drive choice.
 * - Otherwise Google Drive is the default — first run and every existing
 *   user who never chose (including anyone briefly defaulted to TeleDrive
 *   without choosing it). The one exception: an existing user who already
 *   turned on automatic backups into a folder they picked, or pointed
 *   downloads at a folder, made an explicit destination choice; keep it as
 *   "device-folder" instead of silently moving their backups. They can
 *   switch to TeleDrive in Settings with one tap.
 * - A persisted Google Drive folder URI (impossible via the pickers, but
 *   possible in a restored backup) counts as an explicit Drive choice.
 */
export function resolveCloudStorageProvider(persisted: PersistedCloudChoice): {
  provider: CloudStorageProvider;
  chosen: boolean;
} {
  if (
    persisted.cloudStorageProviderChosen === true &&
    isCloudStorageProvider(persisted.cloudStorageProvider)
  ) {
    return { provider: persisted.cloudStorageProvider, chosen: true };
  }
  if (
    isGoogleDriveTreeUri(persisted.autoBackupFolderUri) ||
    isGoogleDriveTreeUri(persisted.downloadLocationUri)
  ) {
    return { provider: "google-drive", chosen: true };
  }
  const hasExplicitFolder =
    (persisted.autoBackupEnabled === true &&
      typeof persisted.autoBackupFolderUri === "string" &&
      persisted.autoBackupFolderUri.length > 0) ||
    (typeof persisted.downloadLocationUri === "string" &&
      persisted.downloadLocationUri.length > 0);
  if (hasExplicitFolder) return { provider: "device-folder", chosen: true };
  return { provider: DEFAULT_CLOUD_STORAGE_PROVIDER, chosen: false };
}

export type TeleDriveErrorCode =
  | "not-signed-in"
  | "endpoint-not-deployed"
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "quota-exceeded"
  | "rate-limited"
  | "server-error"
  | "network"
  | "invalid-response"
  | "unknown";

export class TeleDriveError extends Error {
  readonly code: TeleDriveErrorCode;
  readonly status: number | null;
  constructor(
    code: TeleDriveErrorCode,
    message: string,
    status: number | null = null,
  ) {
    super(message);
    this.name = "TeleDriveError";
    this.code = code;
    this.status = status;
  }
}

/** Only transient failures are worth retrying; a 4xx is a verdict. */
export function isRetryableTeleDriveError(error: unknown): boolean {
  if (!(error instanceof TeleDriveError)) return false;
  return (
    error.code === "network" ||
    error.code === "server-error" ||
    error.code === "rate-limited"
  );
}

export function teleDriveErrorForStatus(
  status: number,
  serverMessage?: string,
): TeleDriveError {
  const detail = serverMessage?.trim() ? ` (${serverMessage.trim()})` : "";
  switch (true) {
    case status === 404 || status === 501:
      return new TeleDriveError(
        "endpoint-not-deployed",
        "TeleDrive backup isn't available on ma.bhavin.lat yet (server endpoint not deployed). Nothing was sent to Google Drive.",
        status,
      );
    case status === 401:
      return new TeleDriveError(
        "unauthorized",
        `TeleDrive sign-in expired — sign in to ma.bhavin.lat again and retry.${detail}`,
        status,
      );
    case status === 403:
      return new TeleDriveError(
        "forbidden",
        `This account can't use TeleDrive on ma.bhavin.lat.${detail}`,
        status,
      );
    case status === 413 || status === 507:
      return new TeleDriveError(
        "quota-exceeded",
        `TeleDrive refused the file: storage quota exceeded.${detail}`,
        status,
      );
    case status === 429:
      return new TeleDriveError(
        "rate-limited",
        "TeleDrive is rate-limiting requests — wait a moment and retry.",
        status,
      );
    case status >= 500:
      return new TeleDriveError(
        "server-error",
        `TeleDrive server error (${status}) — retry in a moment.${detail}`,
        status,
      );
    case status === 400 || status === 422:
      return new TeleDriveError(
        "invalid-response",
        `TeleDrive rejected the request (${status}).${detail}`,
        status,
      );
    default:
      return new TeleDriveError(
        "unknown",
        `TeleDrive request failed (${status}).${detail}`,
        status,
      );
  }
}

export interface TeleDriveQuota {
  usedBytes: number | null;
  totalBytes: number | null;
  fileCount: number | null;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "unknown";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i];
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${unit}`;
}

export function formatTeleDriveQuota(quota: TeleDriveQuota): string {
  const used = formatBytes(quota.usedBytes);
  const total =
    quota.totalBytes == null ? "unlimited" : formatBytes(quota.totalBytes);
  const files =
    quota.fileCount == null
      ? ""
      : ` · ${quota.fileCount} file${quota.fileCount === 1 ? "" : "s"}`;
  return `${used} used of ${total}${files}`;
}
