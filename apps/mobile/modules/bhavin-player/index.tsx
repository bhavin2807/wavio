import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform, type ViewProps } from "react-native";

export type BhavinPlayerAspectMode = "stretch" | "zoom" | "fit";

export type BhavinPlayerEvent = {
  nativeEvent: {
    data: string;
  };
};

export type BhavinPlayerTrackItem = {
  groupIndex: number;
  trackIndex: number;
  language?: string;
  label: string;
  width?: number;
  height?: number;
  bitrate?: number;
  selected: boolean;
};

export type BhavinPlayerViewProps = ViewProps & {
  url?: string;
  headersJson?: string;
  isLive?: boolean;
  liteMode?: boolean;
  muted?: boolean;
  startPositionMs?: number;
  subtitleUrl?: string;
  aspectMode?: BhavinPlayerAspectMode;
  pinchZoomEnabled?: boolean;
  cutoutFullscreen?: boolean;
  command?: string;
  onPlayerEvent?: (event: BhavinPlayerEvent) => void;
};

const Native =
  Platform.OS === "android"
    ? requireOptionalNativeModule("BhavinPlayer")
    : null;

let NativePlayerView: ComponentType<BhavinPlayerViewProps> | null = null;

export const isBhavinPlayerAvailable = (): boolean => Native != null;

export function BhavinPlayerView(props: BhavinPlayerViewProps) {
  if (!Native) return null;
  NativePlayerView ??= requireNativeView<BhavinPlayerViewProps>("BhavinPlayer");
  return <NativePlayerView {...props} />;
}
