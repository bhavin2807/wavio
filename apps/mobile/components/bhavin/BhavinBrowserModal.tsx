import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ExternalLink from "lucide-react-native/icons/external-link";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import X from "lucide-react-native/icons/x";
import { useCallback, useRef, useState } from "react";
import { Linking, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BHAVIN_VPS_INFO,
  type BhavinServiceEntry,
} from "@/config/bhavinAllServers";
import {
  BhavinWebView,
  type BhavinWebViewMessageEvent,
} from "@/modules/bhavin-webview";

interface BhavinBrowserModalProps {
  service: BhavinServiceEntry | null;
  onClose: () => void;
}

export default function BhavinBrowserModal({
  service,
  onClose,
}: BhavinBrowserModalProps) {
  const insets = useSafeAreaInsets();
  const [navAction, setNavAction] = useState("");
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const seqRef = useRef(0);

  const sendNav = useCallback((verb: "back" | "forward" | "reload") => {
    seqRef.current += 1;
    setNavAction(`${seqRef.current}:${verb}`);
  }, []);

  const handleMessage = useCallback((ev: BhavinWebViewMessageEvent) => {
    try {
      const msg = JSON.parse(ev.nativeEvent.data) as {
        type?: string;
        url?: string;
        title?: string;
        canGoBack?: boolean;
        canGoForward?: boolean;
      };
      if (msg.type === "nav") {
        if (typeof msg.url === "string") setCurrentUrl(msg.url);
        if (typeof msg.title === "string") setPageTitle(msg.title);
        setCanGoBack(!!msg.canGoBack);
        setCanGoForward(!!msg.canGoForward);
      }
    } catch {
      // ignore
    }
  }, []);

  const activeUrl = currentUrl || service?.url || "";
  const vpsInfo = service ? BHAVIN_VPS_INFO[service.vps] : null;

  return (
    <Modal
      visible={service != null}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={() => {
        if (canGoBack) {
          sendNav("back");
        } else {
          setCurrentUrl("");
          setPageTitle("");
          setCanGoBack(false);
          setCanGoForward(false);
          onClose();
        }
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#0b0d12",
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        }}
      >
        {/* Top Browser Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 10,
            paddingVertical: 8,
            gap: 6,
            borderBottomWidth: 1,
            borderBottomColor: "#1f2430",
            backgroundColor: "#11141c",
          }}
        >
          <Pressable
            onPress={() => sendNav("back")}
            disabled={!canGoBack}
            style={{
              padding: 8,
              borderRadius: 8,
              opacity: canGoBack ? 1 : 0.35,
            }}
          >
            <ArrowLeft size={19} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => sendNav("forward")}
            disabled={!canGoForward}
            style={{
              padding: 8,
              borderRadius: 8,
              opacity: canGoForward ? 1 : 0.35,
            }}
          >
            <ArrowRight size={19} color="#fff" />
          </Pressable>
          <View style={{ flex: 1, paddingHorizontal: 4 }}>
            <Text
              numberOfLines={1}
              style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}
            >
              {pageTitle || service?.name || ""}
            </Text>
            <Text numberOfLines={1} style={{ color: "#9ca3af", fontSize: 11 }}>
              {vpsInfo ? `${vpsInfo.label} · ` : ""}
              {activeUrl.replace(/^https?:\/\//, "")}
            </Text>
          </View>
          <Pressable
            onPress={() => sendNav("reload")}
            style={{ padding: 8, borderRadius: 8 }}
          >
            <RotateCw size={18} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => {
              if (activeUrl) void Linking.openURL(activeUrl);
            }}
            style={{ padding: 8, borderRadius: 8 }}
          >
            <ExternalLink size={18} color="#10b981" />
          </Pressable>
          <Pressable
            onPress={() => {
              setCurrentUrl("");
              setPageTitle("");
              setCanGoBack(false);
              setCanGoForward(false);
              onClose();
            }}
            style={{
              padding: 8,
              borderRadius: 8,
              backgroundColor: "#1f2430",
            }}
          >
            <X size={19} color="#fff" />
          </Pressable>
        </View>

        {service && (
          <BhavinWebView
            style={{ flex: 1, width: "100%", height: "100%" }}
            url={service.url}
            navAction={navAction}
            onMessage={handleMessage}
          />
        )}
      </View>
    </Modal>
  );
}
