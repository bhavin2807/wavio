export type BhavinPlaybackErrorKind =
  | "decoder"
  | "provider_auth"
  | "provider_blocked"
  | "provider_link"
  | "provider_server"
  | "network_dns"
  | "network_timeout"
  | "network_down"
  | "unknown";

export interface BhavinPlaybackErrorInfo {
  kind: BhavinPlaybackErrorKind;
  label: string;
  hint: string;
}

export function classifyBhavinPlaybackError(input: {
  httpStatus?: number;
  code?: string;
  message?: string;
}): BhavinPlaybackErrorInfo {
  const http = input.httpStatus && input.httpStatus > 0 ? input.httpStatus : 0;
  const hay = `${input.code ?? ""} ${input.message ?? ""}`.toLowerCase();

  if (
    /decoder|decoding_failed|mediacodec|codec_init|unsupported format|tunneled playback|no decoder/.test(
      hay,
    )
  ) {
    return {
      kind: "decoder",
      label: "Device decoder problem",
      hint: "This phone cannot decode the stream. Try a backup or lower quality.",
    };
  }
  if (http === 401 || http === 403) {
    return {
      kind: "provider_auth",
      label: `Provider refused the link (HTTP ${http})`,
      hint: "The channel link or provider login expired.",
    };
  }
  if (http === 404 || http === 410) {
    return {
      kind: "provider_link",
      label: `Provider link expired (HTTP ${http})`,
      hint: "This link is dead. Try a backup source.",
    };
  }
  if (http === 451 || http === 423) {
    return {
      kind: "provider_blocked",
      label: `Provider blocked this stream (HTTP ${http})`,
      hint: "Try a backup source or the VPN.",
    };
  }
  if (http >= 500) {
    return {
      kind: "provider_server",
      label: `Provider server error (HTTP ${http})`,
      hint: "The provider server is down. Try a backup source.",
    };
  }
  if (
    /unknownhost|unable to resolve|no address associated|nxdomain|\bdns\b/.test(
      hay,
    )
  ) {
    return {
      kind: "network_dns",
      label: "Internet / DNS problem",
      hint: "The stream host name did not resolve. Check Wi-Fi or mobile data.",
    };
  }
  if (/timeout|timed out|etimedout/.test(hay)) {
    return {
      kind: "network_timeout",
      label: "Connection timed out",
      hint: "The network or provider is slow. Try again or a backup source.",
    };
  }
  if (
    /connectexception|connection refused|econnrefused|unreachable|no route|broken pipe|reset by peer|connection reset|failed to connect|socket/.test(
      hay,
    )
  ) {
    return {
      kind: "network_down",
      label: "Network connection problem",
      hint: "Check Wi-Fi or mobile data, then try again.",
    };
  }
  if (http >= 400) {
    return {
      kind: "provider_server",
      label: `Provider rejected the request (HTTP ${http})`,
      hint: "Try a backup source.",
    };
  }
  return {
    kind: "unknown",
    label: "Stream error",
    hint: "Trying another route or source.",
  };
}

export function extractIpFromBody(body: unknown): string | null {
  if (body && typeof body === "object") {
    const ip = (body as { ip?: unknown }).ip;
    if (typeof ip === "string" && ip.trim()) return ip.trim();
  }
  let text = "";
  if (typeof body === "string") {
    text = body.trim();
  } else if (body && typeof body === "object") {
    try {
      text = JSON.stringify(body);
    } catch {
      return null;
    }
  }
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      const ip = (parsed as { ip?: unknown }).ip;
      if (typeof ip === "string" && ip.trim()) return ip.trim();
    }
  } catch {
    // Plain text body: fall through to regex.
  }
  const v4 = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
  if (v4) return v4[0];
  const v6 = text.match(/\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/i);
  return v6 ? v6[0] : null;
}
