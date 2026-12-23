import axios from "axios";
import {
  buildBhavinHaPayload,
  isValidBhavinHaWebhookUrl,
  sendBhavinHaWebhook,
} from "@/services/bhavinHomeAssistant";

jest.mock("axios", () => ({ post: jest.fn() }));

const postMock = axios.post as jest.Mock;

describe("bhavin Home Assistant webhooks", () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  it("accepts http(s) webhook URLs and rejects the rest", () => {
    expect(
      isValidBhavinHaWebhookUrl(
        "http://homeassistant.local:8123/api/webhook/abc123",
      ),
    ).toBe(true);
    expect(
      isValidBhavinHaWebhookUrl("https://ha.example.com/api/webhook/x"),
    ).toBe(true);
    expect(isValidBhavinHaWebhookUrl("")).toBe(false);
    expect(isValidBhavinHaWebhookUrl("ftp://ha.example.com/hook")).toBe(false);
    expect(isValidBhavinHaWebhookUrl("http://ha example.com/hook")).toBe(false);
    expect(isValidBhavinHaWebhookUrl("not a url")).toBe(false);
  });

  it("builds a stable event payload", () => {
    expect(
      buildBhavinHaPayload(
        "playback_started",
        { title: "News", is_live: true },
        1_700_000_000_000,
      ),
    ).toEqual({
      event: "bhavin_playback_started",
      source: "bhavin",
      timestamp: "2023-11-14T22:13:20.000Z",
      title: "News",
      is_live: true,
    });
    expect(buildBhavinHaPayload("test")).toEqual({
      event: "bhavin_test",
      source: "bhavin",
      timestamp: expect.any(String),
    });
  });

  it("does not call axios for an invalid URL", async () => {
    const res = await sendBhavinHaWebhook("nope", "test");
    expect(res.ok).toBe(false);
    expect(postMock).not.toHaveBeenCalled();
  });

  it("posts the payload and reports HTTP failures", async () => {
    postMock.mockResolvedValueOnce({ status: 200 });
    const ok = await sendBhavinHaWebhook(
      "http://ha.local:8123/api/webhook/abc",
      "playback_stopped",
      { title: "Movie", is_live: false },
    );
    expect(ok).toEqual({ ok: true });
    expect(postMock).toHaveBeenCalledWith(
      "http://ha.local:8123/api/webhook/abc",
      expect.objectContaining({
        event: "bhavin_playback_stopped",
        title: "Movie",
        is_live: false,
      }),
      expect.objectContaining({ timeout: 5000 }),
    );

    postMock.mockRejectedValueOnce({ response: { status: 404 } });
    const failed = await sendBhavinHaWebhook(
      "http://ha.local:8123/api/webhook/abc",
      "test",
    );
    expect(failed).toEqual({ ok: false, error: "Webhook returned HTTP 404." });
  });
});
