import axios from "axios";
import { File, Paths } from "expo-file-system";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import {
  type BackupFile,
  parseBackupJson,
  timestampSlug,
  writeBackupFile,
} from "@/services/backup";
import { getBhavinMaSession } from "@/services/bhavinMa";
import {
  isRetryableTeleDriveError,
  TeleDriveError,
  type TeleDriveQuota,
  teleDriveErrorForStatus,
} from "@/services/cloudStorage";

// TeleDrive client — optional secondary cloud (see services/cloudStorage.ts).
//
// Auth is the signed-in user's own ma.bhavin.lat session token, exactly like
// the DVR/IPTV calls in services/bhavinMediaHub.ts. No credential is embedded
// in either edition: Personal signs in as Bhavin, Friends sign in with their
// own non-admin account, and the server must scope every file to that user.
//
// Server contract (to deploy on ma.bhavin.lat, mirroring /bhavin/dvr/*):
//   GET    /bhavin/teledrive/quota          -> { ok, usedBytes, totalBytes|null, fileCount }
//   GET    /bhavin/teledrive/files?kind=backup
//                                           -> { ok, files: [{ id, name, bytes, createdAt }] }
//   POST   /bhavin/teledrive/backup         multipart `file` (+ `kind=backup`)
//                                           -> { ok, id, name, bytes }
//   GET    /bhavin/teledrive/backup/latest  -> the backup JSON itself
//                                              (404 { error: "no backup" } when none)
//   DELETE /bhavin/teledrive/files/:id      -> { ok }
// Until those exist the server answers 404/501 and every call fails with a
// clear "endpoint not deployed" error. Nothing ever falls back to Google
// Drive silently, and a failed call never deletes anything.

const BASE = `${BHAVIN_MA_SUBSONIC_URL}/bhavin/teledrive`;

export interface TeleDriveFileEntry {
  id: string;
  name: string;
  bytes: number | null;
  createdAt: string | null;
}

async function authHeaders(extra?: Record<string, string>) {
  const session = await getBhavinMaSession();
  if (!session?.token) {
    throw new TeleDriveError(
      "not-signed-in",
      "Sign in to ma.bhavin.lat first — TeleDrive uses your own account, no separate password.",
    );
  }
  return { Authorization: `Bearer ${session.token}`, ...(extra ?? {}) };
}

function toTeleDriveError(error: unknown): TeleDriveError {
  if (error instanceof TeleDriveError) return error;
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status) {
      const data = error.response?.data as
        | { error?: string; message?: string }
        | string
        | undefined;
      const message =
        typeof data === "string" ? undefined : (data?.error ?? data?.message);
      if (status === 404 && message && /no backup/i.test(message)) {
        return new TeleDriveError(
          "not-found",
          "No TeleDrive backup found for this account yet — back up to TeleDrive first.",
          status,
        );
      }
      return teleDriveErrorForStatus(status, message);
    }
    return new TeleDriveError(
      "network",
      "Couldn't reach TeleDrive on ma.bhavin.lat — check your connection and retry. Nothing was sent to Google Drive.",
    );
  }
  return new TeleDriveError(
    "unknown",
    error instanceof Error ? error.message : "TeleDrive request failed.",
  );
}

// Transient failures (network, 5xx, 429) get two retries with backoff; a 4xx
// verdict is returned at once. Uploads retry too: the file name is
// timestamped, so a retry after a lost response can at worst leave a second
// copy server-side — the server should dedupe by name.
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  const delaysMs = [800, 2000];
  let lastError: TeleDriveError | null = null;
  for (let attempt = 0; attempt <= delaysMs.length; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = toTeleDriveError(error);
      if (
        !isRetryableTeleDriveError(lastError) ||
        attempt === delaysMs.length
      ) {
        throw lastError;
      }
      await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt]));
    }
  }
  throw lastError ?? new TeleDriveError("unknown", "TeleDrive request failed.");
}

const numOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export async function fetchTeleDriveQuota(): Promise<TeleDriveQuota> {
  return withRetry(async () => {
    const headers = await authHeaders();
    const rsp = await axios.get<Record<string, unknown>>(`${BASE}/quota`, {
      headers,
      timeout: 15000,
    });
    if (rsp.data?.ok === false) {
      throw new TeleDriveError(
        "invalid-response",
        "TeleDrive quota check failed on the server.",
      );
    }
    return {
      usedBytes: numOrNull(rsp.data?.usedBytes ?? rsp.data?.used_bytes),
      totalBytes: numOrNull(rsp.data?.totalBytes ?? rsp.data?.total_bytes),
      fileCount: numOrNull(rsp.data?.fileCount ?? rsp.data?.file_count),
    };
  });
}

export async function listTeleDriveBackups(): Promise<TeleDriveFileEntry[]> {
  return withRetry(async () => {
    const headers = await authHeaders();
    const rsp = await axios.get<{ ok?: boolean; files?: unknown[] }>(
      `${BASE}/files`,
      { headers, timeout: 15000, params: { kind: "backup" } },
    );
    const files = Array.isArray(rsp.data?.files) ? rsp.data.files : [];
    return files.flatMap((raw) => {
      const file = raw as Record<string, unknown>;
      if (typeof file?.id !== "string" || typeof file?.name !== "string") {
        return [];
      }
      return [
        {
          id: file.id,
          name: file.name,
          bytes: numOrNull(file.bytes ?? file.size),
          createdAt:
            typeof file.createdAt === "string"
              ? file.createdAt
              : typeof file.created_at === "string"
                ? file.created_at
                : null,
        },
      ];
    });
  });
}

/**
 * Write the current backup (streamed to a cache file, never held as one big
 * JSON string) and upload it to TeleDrive. The backup itself never contains
 * passwords/tokens — see sanitizeForBackup in services/backup.ts.
 */
export async function uploadBackupToTeleDrive(): Promise<TeleDriveFileEntry> {
  const fileName = `wavio-backup-${timestampSlug()}.json`;
  const staged = new File(Paths.cache, fileName);
  try {
    await writeBackupFile(staged);
    return await withRetry(async () => {
      const headers = await authHeaders();
      const form = new FormData();
      form.append("kind", "backup");
      // React Native FormData file part; axios sets the multipart boundary.
      form.append("file", {
        uri: staged.uri,
        name: fileName,
        type: "application/json",
      } as unknown as Blob);
      const rsp = await axios.post<{
        ok?: boolean;
        id?: string;
        name?: string;
        bytes?: number;
      }>(`${BASE}/backup`, form, { headers, timeout: 120000 });
      if (rsp.data?.ok === false || !rsp.data?.id) {
        throw new TeleDriveError(
          "invalid-response",
          "TeleDrive didn't confirm the backup upload — check TeleDrive before retrying so you don't duplicate it.",
        );
      }
      return {
        id: rsp.data.id,
        name: rsp.data.name ?? fileName,
        bytes: numOrNull(rsp.data.bytes),
        createdAt: new Date().toISOString(),
      };
    });
  } finally {
    try {
      if (staged.exists) staged.delete();
    } catch {}
  }
}

/** Download the newest TeleDrive backup, validated like a picked file. */
export async function downloadLatestTeleDriveBackup(): Promise<BackupFile> {
  return withRetry(async () => {
    const headers = await authHeaders();
    const rsp = await axios.get<string>(`${BASE}/backup/latest`, {
      headers,
      timeout: 60000,
      responseType: "text",
      transformResponse: [(data: unknown) => data],
    });
    const text = typeof rsp.data === "string" ? rsp.data : "";
    try {
      return parseBackupJson(text);
    } catch {
      // Tolerate an envelope: { ok: true, backup: { ... } }.
      try {
        const envelope = JSON.parse(text) as { backup?: unknown };
        if (envelope?.backup) {
          return parseBackupJson(JSON.stringify(envelope.backup));
        }
      } catch {}
      throw new TeleDriveError(
        "invalid-response",
        "The newest TeleDrive file isn't a valid Wavio backup — nothing was restored.",
      );
    }
  });
}

export async function deleteTeleDriveFile(id: string): Promise<void> {
  await withRetry(async () => {
    const headers = await authHeaders();
    const rsp = await axios.delete<{ ok?: boolean }>(
      `${BASE}/files/${encodeURIComponent(id)}`,
      { headers, timeout: 15000 },
    );
    if (rsp.data?.ok === false) {
      throw new TeleDriveError(
        "invalid-response",
        "TeleDrive didn't confirm the delete — the file may still be there.",
      );
    }
  });
}
