import {
  classifyBhavinPlaybackError,
  extractIpFromBody,
} from "@/services/bhavinNetworkDiagnostics";
import { parseBhavinVpnProbe } from "@/services/bhavinVpnProbe";

describe("bhavin network diagnostics", () => {
  it("classifies provider and network errors", () => {
    expect(classifyBhavinPlaybackError({ httpStatus: 403 }).kind).toBe(
      "provider_auth",
    );
    expect(classifyBhavinPlaybackError({ httpStatus: 404 }).kind).toBe(
      "provider_link",
    );
    expect(classifyBhavinPlaybackError({ httpStatus: 502 }).kind).toBe(
      "provider_server",
    );
    expect(
      classifyBhavinPlaybackError({ message: "Unable to resolve host tv.test" })
        .kind,
    ).toBe("network_dns");
    expect(
      classifyBhavinPlaybackError({
        code: "ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT",
      }).kind,
    ).toBe("network_timeout");
    expect(
      classifyBhavinPlaybackError({ message: "Connection reset by peer" }).kind,
    ).toBe("network_down");
    expect(
      classifyBhavinPlaybackError({
        code: "ERROR_CODE_DECODING_FAILED",
        httpStatus: 500,
      }).kind,
    ).toBe("decoder");
  });

  it("extracts IPs from JSON and plain text bodies", () => {
    expect(extractIpFromBody('{"ip":"203.0.113.9"}')).toBe("203.0.113.9");
    expect(extractIpFromBody({ ip: " 198.51.100.4 " })).toBe("198.51.100.4");
    expect(extractIpFromBody("Your IP is 192.0.2.10 today")).toBe("192.0.2.10");
    expect(extractIpFromBody("<html>error</html>")).toBeNull();
  });

  it("parses VPN probe responses into clear outcomes", () => {
    expect(parseBhavinVpnProbe(200, '{"ip":"203.0.113.9"}')).toEqual({
      status: "ok",
      ip: "203.0.113.9",
    });
    expect(parseBhavinVpnProbe(401, '{"error":"Unauthorized"}')).toEqual({
      status: "auth",
      message: "Unauthorized",
    });
    expect(parseBhavinVpnProbe(502, "Bad Gateway")).toEqual({
      status: "server_error",
      message: "HTTP 502",
    });
    expect(parseBhavinVpnProbe(404, "not found")).toEqual({
      status: "missing",
      message: "HTTP 404",
    });
    expect(parseBhavinVpnProbe(200, '{"error":"tunnel down"}')).toEqual({
      status: "server_error",
      message: "tunnel down",
    });
    expect(parseBhavinVpnProbe(200, "no ip here")).toMatchObject({
      status: "bad_body",
    });
  });
});
