import * as Clipboard from "expo-clipboard";
import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Link2 from "lucide-react-native/icons/link-2";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { runBhavinAutoBootstrap } from "@/services/bhavinBootstrap";
import { connectLastFm, disconnectLastFm } from "@/services/lastFm/auth";
import { hasLastFmCredentials } from "@/services/lastFm/config";
import { refreshLastFmServerState } from "@/services/lastFm/serverState";
import { validateToken } from "@/services/listenBrainz/client";
import { refreshServerScrobbleState } from "@/services/listenBrainz/serverState";
import { fetchMdbListRatings } from "@/services/mdblist";
import { nuvioCloudSignIn, nuvioCloudSyncNow } from "@/services/nuvioSync";
import {
  resolveSimklClientId,
  SIMKL_HAS_BUILTIN_APP,
  type SimklDeviceCode,
  simklPollDeviceToken,
  simklStartDeviceAuth,
} from "@/services/simkl";
import {
  TRAKT_HAS_BUILTIN_APP,
  traktFetchProfile,
  traktPollDeviceToken,
  traktStartDeviceAuth,
  traktSyncDashboard,
} from "@/services/trakt";
import useAudiobookshelf from "@/stores/audiobookshelf";
import useAudioMuse from "@/stores/audioMuse";
import useBhavinSettings from "@/stores/bhavinSettings";
import useLastFm from "@/stores/lastFm";
import useLidarr from "@/stores/lidarr";
import useListenBrainz, {
  LISTENBRAINZ_DEFAULT_BASE_URL,
} from "@/stores/listenBrainz";
import useSoulSync from "@/stores/soulsync";

const LISTENBRAINZ_TOKEN_URL = "https://listenbrainz.org/settings/";
const MDBLIST_URL = "https://mdblist.com/";
const LINK_COLOR = "#6ee7b7";

const inputStyle = {
  backgroundColor: "#0e1015",
  color: "#fff",
  borderRadius: 10,
  paddingHorizontal: 12,
  paddingVertical: 8,
  fontSize: 12.5,
  borderWidth: 1,
  borderColor: "#252b3b",
};

const codeBoxStyle = {
  backgroundColor: "#0b1622",
  borderRadius: 12,
  padding: 12,
  borderWidth: 1,
  borderColor: "#38bdf8",
  gap: 8,
  alignItems: "center" as const,
};

function StatusPill({ connected }: { connected: boolean }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: connected ? "#12352c" : "#1c2230",
      }}
    >
      {connected ? <Check size={11} color="#10b981" /> : null}
      <Text
        style={{
          color: connected ? "#10b981" : "#9ca3af",
          fontSize: 10,
          fontWeight: "800",
        }}
      >
        {connected ? "Connected" : "Not connected"}
      </Text>
    </View>
  );
}

function ServiceCard({
  tag,
  title,
  subtitle,
  connected,
  children,
}: {
  tag: string;
  title: string;
  subtitle: string;
  connected?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: "#141a24",
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: connected ? "#1f6f58" : "#232836",
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{
              color: "#10b981",
              fontSize: 10,
              fontWeight: "900",
              letterSpacing: 0.6,
            }}
          >
            {tag}
          </Text>
          <Text style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}>
            {title}
          </Text>
          <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>{subtitle}</Text>
        </View>
        {connected !== undefined ? <StatusPill connected={connected} /> : null}
      </View>
      {children}
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  disabled,
  busy,
  tone = "primary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  tone?: "primary" | "ghost";
}) {
  const bg = tone === "primary" ? "#10b981" : "#1f2937";
  const fg = tone === "primary" ? "#000" : "#e5e7eb";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: bg,
        opacity: disabled || busy ? 0.55 : 1,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={{ color: fg, fontSize: 12.5, fontWeight: "900" }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{ alignSelf: "flex-start" }}
    >
      <Text
        style={{
          color: "#6ee7b7",
          fontSize: 12,
          fontWeight: "700",
          textDecorationLine: "underline",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Msg({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text style={{ color: LINK_COLOR, fontSize: 11.5, fontWeight: "700" }}>
      {text}
    </Text>
  );
}

export default function BhavinConnectModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const traktClientId = useBhavinSettings((s) => s.traktClientId);
  const traktClientSecret = useBhavinSettings((s) => s.traktClientSecret);
  const traktAccessToken = useBhavinSettings((s) => s.traktAccessToken);
  const traktUsername = useBhavinSettings((s) => s.traktUsername);
  const setTraktClient = useBhavinSettings((s) => s.setTraktClient);
  const clearTraktAuth = useBhavinSettings((s) => s.clearTraktAuth);

  const simklClientId = useBhavinSettings((s) => s.simklClientId);
  const simklAccessToken = useBhavinSettings((s) => s.simklAccessToken);
  const setSimklClientId = useBhavinSettings((s) => s.setSimklClientId);
  const setSimklSession = useBhavinSettings((s) => s.setSimklSession);
  const clearSimklAuth = useBhavinSettings((s) => s.clearSimklAuth);

  const mdblistApiKey = useBhavinSettings((s) => s.mdblistApiKey);
  const setMdblistApiKey = useBhavinSettings((s) => s.setMdblistApiKey);

  const nuvioEmail = useBhavinSettings((s) => s.nuvioEmail);
  const nuvioAccessToken = useBhavinSettings((s) => s.nuvioAccessToken);
  const clearNuvioAuth = useBhavinSettings((s) => s.clearNuvioAuth);

  const lastFmUserName = useLastFm((s) => s.userName);
  const lastFmKey = useLastFm((s) => s.sessionKey);
  const setLastFmScrobbling = useLastFm((s) => s.setScrobblingEnabled);

  const listenBrainzUserName = useListenBrainz((s) => s.userName);
  const listenBrainzToken = useListenBrainz((s) => s.token);
  const setListenBrainzConfig = useListenBrainz((s) => s.setConfig);
  const setListenBrainzBaseUrl = useListenBrainz((s) => s.setBaseUrl);
  const setListenBrainzScrobbling = useListenBrainz(
    (s) => s.setScrobblingEnabled,
  );
  const clearListenBrainzConfig = useListenBrainz((s) => s.clearConfig);

  const absConnected = useAudiobookshelf((s) => s.isConnected);
  const audioMuseConnected = useAudioMuse((s) => s.isConnected);
  const lidarrConnected = useLidarr((s) => s.isConnected);
  const soulSyncConnected = useSoulSync((s) => s.isConnected);

  const [traktBusy, setTraktBusy] = useState(false);
  const [traktSyncing, setTraktSyncing] = useState(false);
  const [traktMsg, setTraktMsg] = useState<string | null>(null);
  const [traktDevice, setTraktDevice] = useState<{
    deviceCode: string;
    userCode: string;
    verificationUrl: string;
    expiresAt: number;
  } | null>(null);

  const [simklBusy, setSimklBusy] = useState(false);
  const [simklMsg, setSimklMsg] = useState<string | null>(null);
  const [simklCode, setSimklCode] = useState<SimklDeviceCode | null>(null);

  const [lastFmBusy, setLastFmBusy] = useState(false);
  const [lastFmMsg, setLastFmMsg] = useState<string | null>(null);

  const [listenBrainzDraft, setListenBrainzDraft] = useState("");
  const [listenBrainzBusy, setListenBrainzBusy] = useState(false);
  const [listenBrainzMsg, setListenBrainzMsg] = useState<string | null>(null);

  const [nuvioEmailDraft, setNuvioEmailDraft] = useState(nuvioEmail);
  const [nuvioPassDraft, setNuvioPassDraft] = useState("");
  const [nuvioBusy, setNuvioBusy] = useState(false);
  const [nuvioMsg, setNuvioMsg] = useState<string | null>(null);

  const [mdbDraft, setMdbDraft] = useState(mdblistApiKey);
  const [mdbBusy, setMdbBusy] = useState(false);
  const [mdbMsg, setMdbMsg] = useState<string | null>(null);

  const [autoBusy, setAutoBusy] = useState(false);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setMdbDraft(useBhavinSettings.getState().mdblistApiKey);
    setNuvioEmailDraft(useBhavinSettings.getState().nuvioEmail);
  }, [visible]);

  const startTraktConnect = async () => {
    setTraktMsg(null);
    setTraktBusy(true);
    try {
      const res = await traktStartDeviceAuth();
      if (!res.ok || !res.code) {
        setTraktMsg(res.error ?? "Could not start Trakt sign-in.");
        return;
      }
      setTraktDevice({
        deviceCode: res.code.device_code,
        userCode: res.code.user_code,
        verificationUrl: res.code.verification_url,
        expiresAt: Date.now() + (res.code.expires_in || 600) * 1000,
      });
      try {
        await Clipboard.setStringAsync(res.code.user_code);
      } catch {
        // Clipboard can fail on restricted devices; the code stays on screen.
      }
      if (/^https:\/\//i.test(res.code.verification_url)) {
        void Linking.openURL(res.code.verification_url).catch(() => {});
      }
      setTraktMsg(
        `Code ${res.code.user_code} copied. Approve it on the Trakt page to finish.`,
      );
    } finally {
      setTraktBusy(false);
    }
  };

  useEffect(() => {
    if (!traktDevice) return;
    let cancelled = false;
    let polling = false;
    const id = setInterval(() => {
      if (cancelled || polling) return;
      if (Date.now() > traktDevice.expiresAt) {
        setTraktDevice(null);
        setTraktMsg("Trakt code expired. Tap Connect Trakt again.");
        return;
      }
      polling = true;
      void traktPollDeviceToken(traktDevice.deviceCode)
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === "ok") {
            setTraktDevice(null);
            setTraktMsg("Connected to Trakt. Loading profile...");
            const [username] = await Promise.all([
              traktFetchProfile(),
              traktSyncDashboard(),
            ]);
            if (!cancelled) {
              setTraktMsg(
                username
                  ? `Connected to Trakt as ${username}.`
                  : "Connected to Trakt.",
              );
            }
          } else if (
            res.status === "expired" ||
            res.status === "denied" ||
            res.status === "error"
          ) {
            setTraktDevice(null);
            setTraktMsg(res.message ?? "Trakt sign-in failed.");
          }
        })
        .finally(() => {
          polling = false;
        });
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [traktDevice]);

  const syncTraktNow = async () => {
    setTraktSyncing(true);
    setTraktMsg(null);
    try {
      const res = await traktSyncDashboard();
      setTraktMsg(
        res.ok
          ? "Trakt dashboard synced."
          : (res.error ?? "Trakt sync failed."),
      );
    } finally {
      setTraktSyncing(false);
    }
  };

  const startSimklConnect = async () => {
    setSimklMsg(null);
    setSimklBusy(true);
    try {
      const res = await simklStartDeviceAuth(
        useBhavinSettings.getState().simklClientId,
      );
      if (!res.ok || !res.code) {
        setSimklMsg(res.error ?? "Could not start Simkl login.");
        return;
      }
      setSimklCode(res.code);
      try {
        await Clipboard.setStringAsync(res.code.userCode);
      } catch {
        // Clipboard can fail on restricted devices; the code stays on screen.
      }
      setSimklMsg(
        `Code ${res.code.userCode} copied. Approve it on simkl.com/pin to finish.`,
      );
      void Linking.openURL(res.code.verificationUriComplete).catch(() => {});
    } finally {
      setSimklBusy(false);
    }
  };

  useEffect(() => {
    if (!simklCode) return;
    let cancelled = false;
    const expiresAt = Date.now() + simklCode.expiresInSec * 1000;
    const timer = setInterval(async () => {
      if (cancelled) return;
      if (Date.now() > expiresAt) {
        setSimklCode(null);
        setSimklMsg("Simkl code expired. Tap Connect Simkl again.");
        return;
      }
      const res = await simklPollDeviceToken(
        useBhavinSettings.getState().simklClientId,
        simklCode.deviceCode,
      );
      if (cancelled) return;
      if (res.status === "ok" && res.accessToken) {
        setSimklSession(res.accessToken);
        setSimklCode(null);
        setSimklMsg("Connected to Simkl.");
      } else if (res.status === "error") {
        setSimklCode(null);
        setSimklMsg(res.error ?? "Simkl login failed.");
      }
    }, Math.max(5, simklCode.intervalSec) * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [simklCode, setSimklSession]);

  const lastFmConnected = lastFmKey.length > 0 && lastFmUserName !== null;
  const lastFmCanConnect = hasLastFmCredentials();

  const connectLastFmNow = async () => {
    setLastFmMsg(null);
    setLastFmBusy(true);
    try {
      const res = await connectLastFm();
      if (res.status === "notAuthorized") {
        setLastFmMsg(
          "Last.fm was not approved. Tap Connect Last.fm to try again.",
        );
        return;
      }
      if (!lastFmConnected) {
        const alreadyScrobbling = await refreshLastFmServerState();
        setLastFmScrobbling(alreadyScrobbling !== true);
      } else {
        void refreshLastFmServerState();
      }
      setLastFmMsg(`Connected to Last.fm as ${res.userName}.`);
    } catch {
      setLastFmMsg(
        "Could not connect to Last.fm. Check your connection and try again.",
      );
    } finally {
      setLastFmBusy(false);
    }
  };

  const listenBrainzConnected =
    listenBrainzToken.length > 0 && listenBrainzUserName !== null;

  const connectListenBrainzNow = async () => {
    const token = listenBrainzDraft.trim();
    if (!token) {
      setListenBrainzMsg("Paste your ListenBrainz user token first.");
      return;
    }
    setListenBrainzMsg(null);
    setListenBrainzBusy(true);
    try {
      const result = await validateToken(token, LISTENBRAINZ_DEFAULT_BASE_URL);
      if (!result.valid) {
        setListenBrainzMsg("ListenBrainz rejected this token.");
        return;
      }
      setListenBrainzBaseUrl(LISTENBRAINZ_DEFAULT_BASE_URL);
      setListenBrainzConfig({ token, userName: result.userName });
      if (!listenBrainzConnected) {
        const alreadyScrobbling = await refreshServerScrobbleState();
        setListenBrainzScrobbling(alreadyScrobbling !== true);
      } else {
        void refreshServerScrobbleState();
      }
      setListenBrainzDraft("");
      setListenBrainzMsg(`Connected to ListenBrainz as ${result.userName}.`);
    } catch {
      setListenBrainzMsg(
        "Could not reach ListenBrainz. Check the token and connection.",
      );
    } finally {
      setListenBrainzBusy(false);
    }
  };

  const signInNuvio = async () => {
    if (!nuvioEmailDraft.trim() || !nuvioPassDraft) {
      setNuvioMsg("Enter your Nuvio email and password.");
      return;
    }
    setNuvioMsg(null);
    setNuvioBusy(true);
    try {
      const res = await nuvioCloudSignIn(nuvioEmailDraft, nuvioPassDraft);
      setNuvioMsg(res.message);
      if (res.ok) setNuvioPassDraft("");
    } catch {
      setNuvioMsg("Could not reach Nuvio Cloud.");
    } finally {
      setNuvioBusy(false);
    }
  };

  const syncNuvio = async () => {
    setNuvioMsg("Syncing with Nuvio Cloud...");
    setNuvioBusy(true);
    try {
      const res = await nuvioCloudSyncNow();
      setNuvioMsg(res.message);
    } catch {
      setNuvioMsg("Could not reach Nuvio Cloud.");
    } finally {
      setNuvioBusy(false);
    }
  };

  const saveMdbKey = async () => {
    const key = mdbDraft.trim();
    setMdblistApiKey(key);
    if (!key) {
      setMdbMsg("MDBList key cleared.");
      return;
    }
    setMdbBusy(true);
    setMdbMsg(null);
    try {
      const ratings = await fetchMdbListRatings("tt1375666", "movie", key);
      setMdbMsg(
        ratings.length > 0
          ? `MDBList connected · ${ratings.length} rating sources found.`
          : "Key saved. No ratings came back, check the key or connection.",
      );
    } catch {
      setMdbMsg("Key saved. Could not test it right now.");
    } finally {
      setMdbBusy(false);
    }
  };

  const runAutoConnect = async () => {
    setAutoMsg(null);
    setAutoBusy(true);
    try {
      const res = await runBhavinAutoBootstrap(true);
      if (!res.ok) {
        setAutoMsg(
          "Could not auto-connect. Sign in with your music server account first.",
        );
        return;
      }
      setAutoMsg(
        res.connected.length > 0
          ? `Auto-connected: ${res.connected.join(", ")}.`
          : "Server services are already connected.",
      );
    } catch {
      setAutoMsg("Could not auto-connect server services.");
    } finally {
      setAutoBusy(false);
    }
  };

  const serverServices = [
    { id: "audiobookshelf", label: "Audiobookshelf", ok: absConnected },
    { id: "audiomuse", label: "AudioMuse-AI", ok: audioMuseConnected },
    { id: "lidarr", label: "Lidarr", ok: lidarrConnected },
    { id: "soulsync", label: "SoulSync", ok: soulSyncConnected },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#0a0f18",
          paddingTop: insets.top + 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 16,
            paddingBottom: 10,
          }}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#12352c",
              borderWidth: 1,
              borderColor: "#10b981",
            }}
          >
            <Link2 size={21} color="#10b981" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "900" }}>
              Connect Services
            </Text>
            <Text style={{ color: "#8fa0b8", fontSize: 11.5 }}>
              One tap per service · codes appear here automatically
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: "rgba(255,255,255,0.08)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={19} color="#e2e8f0" />
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 4,
            paddingBottom: insets.bottom + 40,
            gap: 12,
          }}
        >
          <ServiceCard
            tag="TRAKT · SCROBBLE & DASHBOARD"
            title="Trakt"
            subtitle="Sends movie and episode progress to Trakt and shows your Trakt stats and history in the Watch tab."
            connected={Boolean(traktAccessToken)}
          >
            {traktAccessToken ? (
              <>
                <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                  Connected{traktUsername ? ` as ${traktUsername}` : ""}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Sync now"
                    busy={traktSyncing}
                    onPress={() => void syncTraktNow()}
                  />
                  <ActionButton
                    label="Disconnect"
                    tone="ghost"
                    onPress={() => {
                      clearTraktAuth();
                      setTraktMsg("Disconnected from Trakt.");
                    }}
                  />
                </View>
              </>
            ) : traktDevice ? (
              <View style={codeBoxStyle}>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Enter this code on trakt.tv:
                </Text>
                <Text
                  style={{
                    color: "#fff",
                    fontSize: 26,
                    fontWeight: "900",
                    letterSpacing: 3,
                  }}
                >
                  {traktDevice.userCode}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Open Trakt page"
                    onPress={() => {
                      void Linking.openURL(traktDevice.verificationUrl).catch(
                        () => {},
                      );
                    }}
                  />
                </View>
                <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                  Waiting for approval… this panel updates automatically.
                </Text>
              </View>
            ) : (
              <>
                {!TRAKT_HAS_BUILTIN_APP ? (
                  <>
                    <TextInput
                      value={traktClientId}
                      onChangeText={(v) => setTraktClient(v, traktClientSecret)}
                      placeholder="Trakt Client ID"
                      placeholderTextColor="#6b7280"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={inputStyle}
                    />
                    <TextInput
                      value={traktClientSecret}
                      onChangeText={(v) => setTraktClient(traktClientId, v)}
                      placeholder="Trakt Client Secret (optional)"
                      placeholderTextColor="#6b7280"
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry
                      style={inputStyle}
                    />
                    <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                      Free app at trakt.tv/settings/apps. Client Secret is
                      optional.
                    </Text>
                  </>
                ) : null}
                <ActionButton
                  label={
                    TRAKT_HAS_BUILTIN_APP ? "Login with Trakt" : "Connect Trakt"
                  }
                  busy={traktBusy}
                  onPress={() => void startTraktConnect()}
                />
              </>
            )}
            <Msg text={traktMsg} />
          </ServiceCard>

          <ServiceCard
            tag="SIMKL · SCROBBLE & LISTS"
            title="Simkl"
            subtitle="Sends movie and episode progress to Simkl while you watch."
            connected={Boolean(simklAccessToken)}
          >
            {simklAccessToken ? (
              <>
                <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                  Connected to Simkl
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Disconnect"
                    tone="ghost"
                    onPress={() => {
                      clearSimklAuth();
                      setSimklMsg("Disconnected from Simkl.");
                    }}
                  />
                </View>
              </>
            ) : simklCode ? (
              <View style={codeBoxStyle}>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Enter this code on simkl.com/pin:
                </Text>
                <Text
                  style={{
                    color: "#fff",
                    fontSize: 26,
                    fontWeight: "900",
                    letterSpacing: 3,
                  }}
                >
                  {simklCode.userCode}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Open Simkl page"
                    onPress={() => {
                      void Linking.openURL(
                        simklCode.verificationUriComplete,
                      ).catch(() => {});
                    }}
                  />
                </View>
                <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                  Waiting for approval… this panel updates automatically.
                </Text>
              </View>
            ) : (
              <>
                {!SIMKL_HAS_BUILTIN_APP ? (
                  <>
                    <TextInput
                      value={simklClientId}
                      onChangeText={setSimklClientId}
                      placeholder="Simkl Client ID"
                      placeholderTextColor="#6b7280"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={inputStyle}
                    />
                    <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                      Free Simkl API app at simkl.com/settings/developer
                      (device/PIN flow).
                    </Text>
                  </>
                ) : null}
                <ActionButton
                  label={
                    SIMKL_HAS_BUILTIN_APP ? "Login with Simkl" : "Connect Simkl"
                  }
                  disabled={!resolveSimklClientId(simklClientId)}
                  busy={simklBusy}
                  onPress={() => void startSimklConnect()}
                />
              </>
            )}
            <Msg text={simklMsg} />
          </ServiceCard>

          <ServiceCard
            tag="LAST.FM · MUSIC SCROBBLE"
            title="Last.fm"
            subtitle="Scrobbles every play to Last.fm and lets you import your loved tracks."
            connected={lastFmConnected}
          >
            {lastFmConnected ? (
              <>
                <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                  Connected as {lastFmUserName}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Disconnect"
                    tone="ghost"
                    onPress={() => {
                      disconnectLastFm();
                      setLastFmMsg("Disconnected from Last.fm.");
                    }}
                  />
                </View>
              </>
            ) : lastFmCanConnect ? (
              <>
                <ActionButton
                  label="Connect Last.fm"
                  busy={lastFmBusy}
                  onPress={() => void connectLastFmNow()}
                />
                <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                  Approve in the Last.fm browser page, then come back here.
                </Text>
              </>
            ) : (
              <Text style={{ color: "#fca5a5", fontSize: 11.5 }}>
                Last.fm keys are missing in this build. Add the Last.fm build
                secrets and rebuild to turn on Last.fm.
              </Text>
            )}
            <Msg text={lastFmMsg} />
          </ServiceCard>

          <ServiceCard
            tag="LISTENBRAINZ · OPEN STATS"
            title="ListenBrainz"
            subtitle="Sends every play to ListenBrainz for open listening stats and playlists."
            connected={listenBrainzConnected}
          >
            {listenBrainzConnected ? (
              <>
                <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                  Connected as {listenBrainzUserName}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Disconnect"
                    tone="ghost"
                    onPress={() => {
                      clearListenBrainzConfig();
                      setListenBrainzMsg("Disconnected from ListenBrainz.");
                    }}
                  />
                </View>
              </>
            ) : (
              <>
                <TextInput
                  value={listenBrainzDraft}
                  onChangeText={setListenBrainzDraft}
                  placeholder="Paste your ListenBrainz user token"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  style={inputStyle}
                />
                <ActionButton
                  label="Connect ListenBrainz"
                  busy={listenBrainzBusy}
                  onPress={() => void connectListenBrainzNow()}
                />
                <LinkRow
                  label="Get your token on listenbrainz.org"
                  onPress={() => {
                    void Linking.openURL(LISTENBRAINZ_TOKEN_URL).catch(
                      () => {},
                    );
                  }}
                />
              </>
            )}
            <Msg text={listenBrainzMsg} />
          </ServiceCard>

          <ServiceCard
            tag="NUVIO CLOUD · CROSS-DEVICE SYNC"
            title="Nuvio Cloud"
            subtitle="Syncs Cinema continue watching, watchlist and profiles across phone, TV, iOS and PC."
            connected={Boolean(nuvioAccessToken)}
          >
            {nuvioAccessToken ? (
              <>
                <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                  Signed in{nuvioEmail ? ` as ${nuvioEmail}` : ""}
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionButton
                    label="Sync now"
                    busy={nuvioBusy}
                    onPress={() => void syncNuvio()}
                  />
                  <ActionButton
                    label="Sign out"
                    tone="ghost"
                    onPress={() => {
                      clearNuvioAuth();
                      setNuvioMsg("Signed out of Nuvio Cloud.");
                    }}
                  />
                </View>
              </>
            ) : (
              <>
                <TextInput
                  value={nuvioEmailDraft}
                  onChangeText={setNuvioEmailDraft}
                  placeholder="Nuvio account email"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  style={inputStyle}
                />
                <TextInput
                  value={nuvioPassDraft}
                  onChangeText={setNuvioPassDraft}
                  placeholder="Nuvio password"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  style={inputStyle}
                />
                <ActionButton
                  label="Sign in to Nuvio Cloud"
                  busy={nuvioBusy}
                  onPress={() => void signInNuvio()}
                />
              </>
            )}
            <Msg text={nuvioMsg} />
          </ServiceCard>

          <ServiceCard
            tag="MDBLIST · RATINGS"
            title="MDBList"
            subtitle="Shows IMDb, Rotten Tomatoes, Metacritic, Trakt and Letterboxd ratings on cinema pages."
            connected={Boolean(mdblistApiKey.trim())}
          >
            <TextInput
              value={mdbDraft}
              onChangeText={setMdbDraft}
              placeholder="MDBList API key"
              placeholderTextColor="#6b7280"
              autoCapitalize="none"
              autoCorrect={false}
              style={inputStyle}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <ActionButton
                label="Save & test key"
                busy={mdbBusy}
                onPress={() => void saveMdbKey()}
              />
              {mdblistApiKey.trim() ? (
                <ActionButton
                  label="Clear"
                  tone="ghost"
                  onPress={() => {
                    setMdblistApiKey("");
                    setMdbDraft("");
                    setMdbMsg("MDBList key cleared.");
                  }}
                />
              ) : null}
            </View>
            <LinkRow
              label="Get a free MDBList API key"
              onPress={() => {
                void Linking.openURL(MDBLIST_URL).catch(() => {});
              }}
            />
            <Msg text={mdbMsg} />
          </ServiceCard>

          <ServiceCard
            tag="SERVER SERVICES · AUTO-CONNECT"
            title="Server services"
            subtitle="Audiobookshelf, AudioMuse-AI, Lidarr and SoulSync connect automatically with your music server login."
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {serverServices.map((svc) => (
                <View
                  key={svc.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: svc.ok ? "#12352c" : "#1c2230",
                  }}
                >
                  {svc.ok ? <Check size={10} color="#10b981" /> : null}
                  <Text
                    style={{
                      color: svc.ok ? "#10b981" : "#9ca3af",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {svc.label}
                  </Text>
                </View>
              ))}
            </View>
            <ActionButton
              label="Auto-connect server services"
              busy={autoBusy}
              onPress={() => void runAutoConnect()}
            />
            <Msg text={autoMsg} />
          </ServiceCard>

          <Pressable
            onPress={() => {
              onClose();
              router.push("/(app)/(tabs)/(home)/settings/integrations" as Href);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              paddingHorizontal: 14,
              paddingVertical: 12,
              borderRadius: 14,
              backgroundColor: "#141a24",
              borderWidth: 1,
              borderColor: "#232836",
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{ color: "#e5e7eb", fontSize: 13, fontWeight: "700" }}
              >
                All integration settings
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                MusicBrainz · AudioMuse-AI · gPodder · audiobooks · stats
              </Text>
            </View>
            <ChevronRight size={18} color="#9ca3af" />
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
