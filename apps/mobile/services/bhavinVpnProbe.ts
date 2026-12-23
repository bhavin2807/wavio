import { extractIpFromBody } from "@/services/bhavinNetworkDiagnostics";

export interface BhavinVpnProbeResult {
  status: "ok" | "auth" | "missing" | "server_error" | "bad_body";
  ip?: string;
  message?: string;
}

export function parseBhavinVpnProbe(
  httpStatus: number,
  body: unknown,
): BhavinVpnProbeResult {
  let serverError = "";
  let text = "";
  if (typeof body === "string") {
    text = body;
  } else if (body && typeof body === "object") {
    const err = (body as { error?: unknown }).error;
    if (typeof err === "string") serverError = err;
  }
  if (!serverError && text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") {
        const err = (parsed as { error?: unknown }).error;
        if (typeof err === "string") serverError = err;
      }
    } catch {
      // Not JSON; handled by the IP parser below.
    }
  }
  if (httpStatus === 401 || httpStatus === 403) {
    return { status: "auth", message: serverError || `HTTP ${httpStatus}` };
  }
  if (httpStatus === 404) {
    return { status: "missing", message: "HTTP 404" };
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      status: "server_error",
      message: serverError || `HTTP ${httpStatus}`,
    };
  }
  if (serverError) {
    return { status: "server_error", message: serverError };
  }
  const ip = extractIpFromBody(body);
  if (!ip) {
    return { status: "bad_body", message: text.slice(0, 120) };
  }
  return { status: "ok", ip };
}
