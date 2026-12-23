import axios from "axios";

export type BhavinHaEventType =
  | "playback_started"
  | "playback_stopped"
  | "test";

export interface BhavinHaEventData {
  title?: string;
  is_live?: boolean;
}

export const BHAVIN_HA_EVENT_NAMES: Record<BhavinHaEventType, string> = {
  playback_started: "bhavin_playback_started",
  playback_stopped: "bhavin_playback_stopped",
  test: "bhavin_test",
};

/** Home Assistant webhook URLs are usually LAN addresses, so http is allowed. */
export function isValidBhavinHaWebhookUrl(url: string): boolean {
  const raw = (url ?? "").trim();
  if (!raw || /\s/.test(raw)) return false;
  if (!/^https?:\/\//i.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function buildBhavinHaPayload(
  event: BhavinHaEventType,
  data: BhavinHaEventData = {},
  nowMs: number = Date.now(),
): Record<string, unknown> {
  return {
    event: BHAVIN_HA_EVENT_NAMES[event],
    source: "bhavin",
    timestamp: new Date(nowMs).toISOString(),
    ...(data.title ? { title: data.title } : {}),
    ...(typeof data.is_live === "boolean" ? { is_live: data.is_live } : {}),
  };
}

export interface BhavinHaSendResult {
  ok: boolean;
  error?: string;
}

export async function sendBhavinHaWebhook(
  url: string,
  event: BhavinHaEventType,
  data: BhavinHaEventData = {},
): Promise<BhavinHaSendResult> {
  const trimmed = (url ?? "").trim();
  if (!isValidBhavinHaWebhookUrl(trimmed)) {
    return { ok: false, error: "Enter a valid http(s) webhook URL." };
  }
  try {
    await axios.post(trimmed, buildBhavinHaPayload(event, data), {
      timeout: 5000,
      headers: { "Content-Type": "application/json" },
    });
    return { ok: true };
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response
      ?.status;
    return {
      ok: false,
      error: status
        ? `Webhook returned HTTP ${status}.`
        : "Could not reach Home Assistant.",
    };
  }
}
