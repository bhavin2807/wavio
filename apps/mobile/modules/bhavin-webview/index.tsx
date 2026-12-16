import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { Platform, type ViewProps } from "react-native";

export type BhavinWebViewMessageEvent = {
  nativeEvent: {
    data: string;
  };
};

export type BhavinWebViewProps = ViewProps & {
  url?: string;
  html?: string;
  baseUrl?: string;
  jsCommand?: string;
  navAction?: string;
  pinchZoomEnabled?: boolean;
  defaultStretch?: boolean;
  onMessage?: (event: BhavinWebViewMessageEvent) => void;
};

type BhavinWebViewNativeModule = {
  setImmersiveFullscreen?(enabled: boolean): void;
};

const Native =
  Platform.OS === "android" || Platform.OS === "ios"
    ? requireOptionalNativeModule<BhavinWebViewNativeModule>("BhavinWebView")
    : null;

let NativeWebView: ComponentType<BhavinWebViewProps> | null = null;

export const isBhavinWebViewAvailable = (): boolean => Native != null;

export function setImmersiveFullscreen(enabled: boolean): void {
  try {
    Native?.setImmersiveFullscreen?.(enabled);
  } catch {
    // Ignore when unavailable (web/tests/iOS)
  }
}

export function BhavinWebView(props: BhavinWebViewProps) {
  if (!Native) return null;
  NativeWebView ??= requireNativeView<BhavinWebViewProps>("BhavinWebView");
  return <NativeWebView {...props} />;
}
