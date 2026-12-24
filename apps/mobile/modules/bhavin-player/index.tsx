import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ViewProps } from "react-native";
import { Platform, View } from "react-native";

export type BhavinPlayerAspectMode = "stretch" | "zoom" | "fit";

export interface BhavinPlayerTrackItem {
  groupIndex: number;
  trackIndex: number;
  language?: string;
  label: string;
  selected: boolean;
  width?: number;
  height?: number;
  bitrate?: number;
}

export type BhavinPlayerEvent = {
  nativeEvent: {
    data: string;
  };
};

export type BhavinPlayerViewProps = ViewProps & {
  url?: string;
  audioTrackUrl?: string;
  headersJson?: string;
  preferHardwareVideo?: boolean;
  videoHeightCap?: number;
  isLive?: boolean;
  liteMode?: boolean;
  ultraLite?: boolean;
  afrEnabled?: boolean;
  muted?: boolean;
  manageAudioFocus?: boolean;
  startPositionMs?: number;
  subtitleUrl?: string;
  subtitleSize?: "small" | "medium" | "large" | "xlarge";
  subtitleColor?: "white" | "yellow" | "cyan";
  subtitleBgOpacity?: number;
  aspectMode?: BhavinPlayerAspectMode;
  preferHindiAudio?: boolean;
  preferredAudioLangs?: string;
  pinchZoomEnabled?: boolean;
  cutoutFullscreen?: boolean;
  command?: string;
  onPlayerEvent?: (event: BhavinPlayerEvent) => void;
};

export type BhavinVideoCodecFamily = "avc" | "hevc" | "vp9" | "av1";

export interface BhavinVideoCodecCapability {
  hardware: boolean;
  maxHeight: number;
  maxHeight60: number;
  bundled?: boolean;
}

export type BhavinVideoCapabilities = Partial<
  Record<BhavinVideoCodecFamily, BhavinVideoCodecCapability>
>;

type BhavinPlayerNativeMod = {
  enterPipMode?(aspectW: number, aspectH: number): boolean;
  getVideoCapabilities?(): string;
  startVoiceSearchAsync?(prompt?: string): Promise<string>;
  startRecording?(
    url: string,
    headersJson: string | null,
    fileName: string,
  ): boolean;
  stopRecording?(): {
    active?: boolean;
    bytes?: number;
    durationSec?: number;
    path?: string;
  };
  getRecordingStatus?(): {
    active?: boolean;
    bytes?: number;
    durationSec?: number;
    path?: string;
  };
  listRecordings?(): string;
  deleteRecording?(path: string): boolean;
};

export interface BhavinLocalRecording {
  name: string;
  path: string;
  uri: string;
  bytes: number;
  modifiedMs: number;
}

const NativePlayerModule =
  Platform.OS === "android" || Platform.OS === "ios"
    ? requireOptionalNativeModule<BhavinPlayerNativeMod>("BhavinPlayer")
    : null;

export function enterBhavinPipMode(aspectW = 16, aspectH = 9): boolean {
  try {
    return NativePlayerModule?.enterPipMode?.(aspectW, aspectH) ?? false;
  } catch {
    return false;
  }
}

let cachedVideoCapabilities: BhavinVideoCapabilities | null | undefined;

export function getBhavinVideoCapabilities(): BhavinVideoCapabilities | null {
  if (cachedVideoCapabilities !== undefined) return cachedVideoCapabilities;
  try {
    const raw = NativePlayerModule?.getVideoCapabilities?.();
    cachedVideoCapabilities = raw
      ? (JSON.parse(raw) as BhavinVideoCapabilities)
      : null;
  } catch {
    cachedVideoCapabilities = null;
  }
  return cachedVideoCapabilities;
}

export async function startBhavinVoiceSearch(
  prompt = "Speak song, artist, podcast, audiobook, TV or movie...",
): Promise<string> {
  try {
    const res = await NativePlayerModule?.startVoiceSearchAsync?.(prompt);
    return typeof res === "string" ? res.trim() : "";
  } catch {
    return "";
  }
}

export function startBhavinPvrRecording(
  url: string,
  headersJson: string | null,
  fileName: string,
): boolean {
  try {
    return (
      NativePlayerModule?.startRecording?.(url, headersJson, fileName) ?? false
    );
  } catch {
    return false;
  }
}

export function stopBhavinPvrRecording(): {
  active: boolean;
  bytes: number;
  durationSec: number;
  path: string;
} {
  try {
    const r = NativePlayerModule?.stopRecording?.();
    return {
      active: Boolean(r?.active),
      bytes: Number(r?.bytes ?? 0),
      durationSec: Number(r?.durationSec ?? 0),
      path: String(r?.path ?? ""),
    };
  } catch {
    return { active: false, bytes: 0, durationSec: 0, path: "" };
  }
}

export function getBhavinPvrStatus(): {
  active: boolean;
  bytes: number;
  durationSec: number;
  path: string;
} {
  try {
    const r = NativePlayerModule?.getRecordingStatus?.();
    return {
      active: Boolean(r?.active),
      bytes: Number(r?.bytes ?? 0),
      durationSec: Number(r?.durationSec ?? 0),
      path: String(r?.path ?? ""),
    };
  } catch {
    return { active: false, bytes: 0, durationSec: 0, path: "" };
  }
}

export function listBhavinPvrRecordings(): BhavinLocalRecording[] {
  try {
    const raw = NativePlayerModule?.listRecordings?.();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BhavinLocalRecording[]) : [];
  } catch {
    return [];
  }
}

export function deleteBhavinPvrRecording(path: string): boolean {
  try {
    return Boolean(NativePlayerModule?.deleteRecording?.(path));
  } catch {
    return false;
  }
}

const NativeBhavinPlayerView =
  Platform.OS === "android" || Platform.OS === "ios"
    ? requireNativeView<BhavinPlayerViewProps>("BhavinPlayer")
    : null;

export function BhavinPlayerView(props: BhavinPlayerViewProps) {
  if (!NativeBhavinPlayerView) {
    return <View style={props.style} />;
  }
  return <NativeBhavinPlayerView {...props} />;
}
