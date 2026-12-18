import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import * as z from "zod";
import AutoBackupSettings from "@/components/settings/AutoBackupSettings";
import ConfirmActionDialog from "@/components/settings/ConfirmActionDialog";
import {
  SettingsActionRow,
  SettingsSectionTitle,
  SettingsSelectRow,
} from "@/components/settings/SettingsRows";
import SettingsScreenScaffold from "@/components/settings/SettingsScreenScaffold";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { useSettingsToast } from "@/hooks/useSettingsToast";
import { exportBackup, pickBackupFile, restoreBackup } from "@/services/backup";
import {
  CLOUD_STORAGE_PROVIDERS,
  type CloudStorageProvider,
  formatTeleDriveQuota,
  TeleDriveError,
} from "@/services/cloudStorage";
import {
  deleteTeleDriveFile,
  downloadLatestTeleDriveBackup,
  fetchTeleDriveQuota,
  listTeleDriveBackups,
  type TeleDriveFileEntry,
  uploadBackupToTeleDrive,
} from "@/services/teleDrive";
import useApp, { useAppBase } from "@/stores/app";
import { useAuthBase } from "@/stores/auth";
import { useServersBase } from "@/stores/servers";
import { logError } from "@/utils/log";

// TeleDrive (ma.bhavin.lat) is the MAIN cloud and is always listed first;
// Google Drive is an optional secondary reached through the OS share sheet /
// document picker (there is no Drive API client, and nothing falls back to
// Drive silently — its free tier is ~15 GB). A picked device folder remains
// available for automatic backups. Existing Drive/file restores keep working
// exactly as before, below the TeleDrive actions.
const PROVIDER_LABEL_KEYS: Record<CloudStorageProvider, string> = {
  teledrive: "app.settings.backupSettings.providerTeleDriveLabel",
  "google-drive": "app.settings.backupSettings.providerGoogleDriveLabel",
  "device-folder": "app.settings.backupSettings.providerDeviceFolderLabel",
};
const PROVIDER_DESC_KEYS: Record<CloudStorageProvider, string> = {
  teledrive: "app.settings.backupSettings.providerTeleDriveDescription",
  "google-drive": "app.settings.backupSettings.providerGoogleDriveDescription",
  "device-folder":
    "app.settings.backupSettings.providerDeviceFolderDescription",
};

export default function BackupRestoreSection() {
  const { t } = useTranslation();
  const router = useRouter();
  const { showSuccessToast, showErrorToast } = useSettingsToast();
  const provider = useApp((s) => s.cloudStorageProvider);
  const [showRestoreConfirmAlertDialog, setShowRestoreConfirmAlertDialog] =
    useState(false);
  const [showTeleDriveRestoreConfirm, setShowTeleDriveRestoreConfirm] =
    useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showRestartRequiredAlertDialog, setShowRestartRequiredAlertDialog] =
    useState(false);
  const [restoreTarget, setRestoreTarget] = useState<{
    serverId: string | null;
    username: string | null;
  } | null>(null);
  const [quotaText, setQuotaText] = useState<string | null>(null);
  const [latestBackup, setLatestBackup] = useState<TeleDriveFileEntry | null>(
    null,
  );
  const [teleDriveBusy, setTeleDriveBusy] = useState(false);

  const showTeleDriveError = useCallback(
    (error: unknown) => {
      logError(error);
      showErrorToast(
        error instanceof TeleDriveError
          ? error.message
          : t("app.settings.backupSettings.teleDriveErrorMessage"),
      );
    },
    [showErrorToast, t],
  );

  const refreshTeleDrive = useCallback(async () => {
    try {
      const [quota, backups] = await Promise.all([
        fetchTeleDriveQuota(),
        listTeleDriveBackups(),
      ]);
      setQuotaText(formatTeleDriveQuota(quota));
      setLatestBackup(backups[0] ?? null);
    } catch (error) {
      // Quota is informational: show why it's missing instead of a toast on
      // every visit (e.g. endpoint not deployed yet, or not signed in).
      setQuotaText(error instanceof TeleDriveError ? error.message : null);
      setLatestBackup(null);
    }
  }, []);

  useEffect(() => {
    void refreshTeleDrive();
  }, [refreshTeleDrive]);

  const handleTeleDriveBackupPress = async () => {
    setTeleDriveBusy(true);
    try {
      const uploaded = await uploadBackupToTeleDrive();
      setLatestBackup(uploaded);
      showSuccessToast(
        t("app.settings.backupSettings.teleDriveBackupSuccessMessage"),
      );
      void refreshTeleDrive();
    } catch (error) {
      showTeleDriveError(error);
    } finally {
      setTeleDriveBusy(false);
    }
  };

  const handleTeleDriveRestorePress = async () => {
    setShowTeleDriveRestoreConfirm(false);
    setTeleDriveBusy(true);
    try {
      const backup = await downloadLatestTeleDriveBackup();
      const outcome = await restoreBackup(backup);
      setRestoreTarget(outcome);
      setShowRestartRequiredAlertDialog(true);
    } catch (error) {
      if (error instanceof TeleDriveError) {
        showTeleDriveError(error);
      } else {
        logError(error);
        showErrorToast(
          t(
            error instanceof z.ZodError
              ? "app.settings.backupSettings.restoreInvalidFileMessage"
              : "app.settings.backupSettings.restoreErrorMessage",
          ),
        );
      }
    } finally {
      setTeleDriveBusy(false);
    }
  };

  const handleDeleteLatestPress = async () => {
    setShowDeleteConfirm(false);
    if (!latestBackup) return;
    setTeleDriveBusy(true);
    try {
      await deleteTeleDriveFile(latestBackup.id);
      setLatestBackup(null);
      showSuccessToast(
        t("app.settings.backupSettings.teleDriveDeleteSuccessMessage"),
      );
      void refreshTeleDrive();
    } catch (error) {
      showTeleDriveError(error);
    } finally {
      setTeleDriveBusy(false);
    }
  };

  const handleExportBackupPress = async () => {
    try {
      await exportBackup();
      showSuccessToast(t("app.settings.backupSettings.exportSuccessMessage"));
    } catch (error) {
      logError(error);
      showErrorToast(t("app.settings.backupSettings.exportErrorMessage"));
    }
  };

  // Finishing a restore always ends on the login form, never the silent
  // switch: a backup carries no password or token, and whoever restores one
  // has to prove they can sign in to its server. Going through logout also
  // rebuilds React Query and the per-account stores cleanly for the restored
  // server instead of hot-swapping them in place (which mixes content).
  const handleFinishRestore = () => {
    setShowRestartRequiredAlertDialog(false);
    const target = restoreTarget;
    setRestoreTarget(null);
    useAuthBase.getState().logout();
    if (target?.serverId) {
      useServersBase.getState().setCurrentServer(target.serverId);
      const params = new URLSearchParams({
        serverId: target.serverId,
        ...(target.username ? { username: target.username } : {}),
      });
      router.replace(`/(auth)/login?${params.toString()}` as never);
    } else {
      router.replace("/(auth)/login");
    }
  };

  const handleConfirmRestoreBackupPress = async () => {
    setShowRestoreConfirmAlertDialog(false);
    try {
      const backup = await pickBackupFile();
      if (!backup) return;
      const outcome = await restoreBackup(backup);
      setRestoreTarget(outcome);
      setShowRestartRequiredAlertDialog(true);
    } catch (error) {
      logError(error);
      const isValidationError = error instanceof z.ZodError;
      showErrorToast(
        t(
          isValidationError
            ? "app.settings.backupSettings.restoreInvalidFileMessage"
            : "app.settings.backupSettings.restoreErrorMessage",
        ),
      );
    }
  };

  return (
    <SettingsScreenScaffold
      title={t("app.settings.menu.backup.title")}
      overlays={
        <>
          <ConfirmActionDialog
            isOpen={showRestoreConfirmAlertDialog}
            onClose={() => setShowRestoreConfirmAlertDialog(false)}
            title={t("app.settings.backupSettings.restoreConfirmTitle")}
            description={t(
              "app.settings.backupSettings.restoreConfirmDescription",
            )}
            cancelLabel={t("app.shared.cancel")}
            confirmLabel={t("app.settings.backupSettings.restoreAction")}
            confirmVariant="danger"
            onConfirm={handleConfirmRestoreBackupPress}
          />
          <ConfirmActionDialog
            isOpen={showTeleDriveRestoreConfirm}
            onClose={() => setShowTeleDriveRestoreConfirm(false)}
            title={t("app.settings.backupSettings.restoreConfirmTitle")}
            description={t(
              "app.settings.backupSettings.teleDriveRestoreConfirmDescription",
            )}
            cancelLabel={t("app.shared.cancel")}
            confirmLabel={t("app.settings.backupSettings.restoreAction")}
            confirmVariant="danger"
            onConfirm={handleTeleDriveRestorePress}
          />
          <ConfirmActionDialog
            isOpen={showDeleteConfirm}
            onClose={() => setShowDeleteConfirm(false)}
            title={t("app.settings.backupSettings.teleDriveDeleteTitle")}
            description={t(
              "app.settings.backupSettings.teleDriveDeleteDescription",
              { name: latestBackup?.name ?? "" },
            )}
            cancelLabel={t("app.shared.cancel")}
            confirmLabel={t(
              "app.settings.backupSettings.teleDriveDeleteAction",
            )}
            confirmVariant="danger"
            onConfirm={handleDeleteLatestPress}
          />
          <ConfirmActionDialog
            isOpen={showRestartRequiredAlertDialog}
            onClose={() => setShowRestartRequiredAlertDialog(false)}
            title={t("app.settings.backupSettings.restartRequiredTitle")}
            description={t(
              "app.settings.backupSettings.restartRequiredDescription",
            )}
            confirmLabel={t(
              "app.settings.backupSettings.restartRequiredAction",
            )}
            onConfirm={handleFinishRestore}
          />
        </>
      }
    >
      <VStack className="gap-y-4">
        <SettingsSectionTitle
          title={t("app.settings.backupSettings.cloudProviderTitle")}
        />
        {CLOUD_STORAGE_PROVIDERS.map((candidate) => (
          <SettingsSelectRow
            key={candidate}
            label={t(PROVIDER_LABEL_KEYS[candidate])}
            description={t(PROVIDER_DESC_KEYS[candidate])}
            badgeText={
              provider === candidate
                ? t("app.settings.backupSettings.providerSelectedBadge")
                : t("app.settings.backupSettings.providerSelectBadge")
            }
            onPress={() =>
              useAppBase.getState().setCloudStorageProvider(candidate)
            }
          />
        ))}

        <SettingsSectionTitle
          title={t("app.settings.backupSettings.providerTeleDriveLabel")}
        />
        {quotaText && (
          <Text className="text-primary-100 text-sm">
            {t("app.settings.backupSettings.teleDriveQuotaLabel", {
              quota: quotaText,
            })}
          </Text>
        )}
        {latestBackup && (
          <Text className="text-primary-100 text-sm">
            {t("app.settings.backupSettings.teleDriveLatestLabel", {
              name: latestBackup.name,
            })}
          </Text>
        )}
        <SettingsActionRow
          label={t("app.settings.backupSettings.teleDriveBackupLabel")}
          description={t(
            "app.settings.backupSettings.teleDriveBackupDescription",
          )}
          actionLabel={t("app.settings.backupSettings.teleDriveBackupAction")}
          onPress={handleTeleDriveBackupPress}
          disabled={teleDriveBusy}
        />
        <SettingsActionRow
          variant="danger"
          label={t("app.settings.backupSettings.teleDriveRestoreLabel")}
          description={t(
            "app.settings.backupSettings.teleDriveRestoreDescription",
          )}
          actionLabel={t("app.settings.backupSettings.restoreAction")}
          onPress={() => setShowTeleDriveRestoreConfirm(true)}
          disabled={teleDriveBusy}
        />
        {latestBackup && (
          <SettingsActionRow
            variant="danger"
            label={t("app.settings.backupSettings.teleDriveDeleteLabel")}
            description={t(
              "app.settings.backupSettings.teleDriveDeleteRowDescription",
            )}
            actionLabel={t("app.settings.backupSettings.teleDriveDeleteAction")}
            onPress={() => setShowDeleteConfirm(true)}
            disabled={teleDriveBusy}
          />
        )}

        <SettingsSectionTitle
          title={t("app.settings.backupSettings.providerGoogleDriveLabel")}
        />
        <SettingsActionRow
          label={t("app.settings.backupSettings.exportLabel")}
          description={t("app.settings.backupSettings.exportDescription")}
          actionLabel={t("app.settings.backupSettings.exportAction")}
          onPress={handleExportBackupPress}
        />
        <SettingsActionRow
          variant="danger"
          label={t("app.settings.backupSettings.restoreLabel")}
          description={t("app.settings.backupSettings.restoreDescription")}
          actionLabel={t("app.settings.backupSettings.restoreAction")}
          onPress={() => setShowRestoreConfirmAlertDialog(true)}
        />
        <AutoBackupSettings />
      </VStack>
    </SettingsScreenScaffold>
  );
}
