import {
  CLOUD_STORAGE_PROVIDERS,
  formatBytes,
  formatTeleDriveQuota,
  isGoogleDriveTreeUri,
  isRetryableTeleDriveError,
  resolveCloudStorageProvider,
  teleDriveErrorForStatus,
} from "@/services/cloudStorage";

describe("cloud storage provider policy", () => {
  it("lists Google Drive (Main) first", () => {
    expect(CLOUD_STORAGE_PROVIDERS[0]).toBe("google-drive");
  });

  it("defaults first-run and never-chose existing users to Google Drive", () => {
    expect(resolveCloudStorageProvider({})).toEqual({
      provider: "google-drive",
      chosen: false,
    });
    expect(
      resolveCloudStorageProvider({
        autoBackupEnabled: false,
        autoBackupFolderUri: null,
        downloadLocationUri: null,
      }),
    ).toEqual({ provider: "google-drive", chosen: false });
  });

  it("keeps an explicit Google Drive choice", () => {
    expect(
      resolveCloudStorageProvider({
        cloudStorageProvider: "google-drive",
        cloudStorageProviderChosen: true,
      }),
    ).toEqual({ provider: "google-drive", chosen: true });
  });

  it("treats a persisted Drive folder URI as an explicit Drive choice", () => {
    const uri = "content://com.google.android.apps.docs.storage/document/root";
    expect(isGoogleDriveTreeUri(uri)).toBe(true);
    expect(resolveCloudStorageProvider({ autoBackupFolderUri: uri })).toEqual({
      provider: "google-drive",
      chosen: true,
    });
  });

  it("keeps an existing picked-folder destination instead of moving it", () => {
    const folder =
      "content://com.android.externalstorage.documents/tree/primary%3ABackups";
    expect(
      resolveCloudStorageProvider({
        autoBackupEnabled: true,
        autoBackupFolderUri: folder,
      }),
    ).toEqual({ provider: "device-folder", chosen: true });
    expect(
      resolveCloudStorageProvider({ downloadLocationUri: folder }),
    ).toEqual({ provider: "device-folder", chosen: true });
  });

  it("ignores an unchosen persisted provider value", () => {
    expect(
      resolveCloudStorageProvider({
        cloudStorageProvider: "google-drive",
        cloudStorageProviderChosen: false,
      }),
    ).toEqual({ provider: "google-drive", chosen: false });
  });
});

describe("TeleDrive error policy", () => {
  it("maps 404/501 to endpoint-not-deployed and never retries it", () => {
    for (const status of [404, 501]) {
      const error = teleDriveErrorForStatus(status);
      expect(error.code).toBe("endpoint-not-deployed");
      expect(error.message).toMatch(/Nothing was sent to Google Drive/);
      expect(isRetryableTeleDriveError(error)).toBe(false);
    }
  });

  it("retries only transient failures", () => {
    expect(isRetryableTeleDriveError(teleDriveErrorForStatus(500))).toBe(true);
    expect(isRetryableTeleDriveError(teleDriveErrorForStatus(429))).toBe(true);
    expect(isRetryableTeleDriveError(teleDriveErrorForStatus(401))).toBe(false);
    expect(isRetryableTeleDriveError(teleDriveErrorForStatus(403))).toBe(false);
    expect(isRetryableTeleDriveError(teleDriveErrorForStatus(413))).toBe(false);
    expect(teleDriveErrorForStatus(413).code).toBe("quota-exceeded");
  });

  it("formats quota, including unlimited", () => {
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(null)).toBe("unknown");
    expect(
      formatTeleDriveQuota({
        usedBytes: 2 * 1024 * 1024 * 1024,
        totalBytes: null,
        fileCount: 3,
      }),
    ).toBe("2.0 GB used of unlimited · 3 files");
  });
});
