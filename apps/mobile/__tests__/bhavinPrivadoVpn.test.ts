import {
  buildPrivadoVpnProfile,
  getPrivadoVpnProfile,
  isPrivadoVpnRefreshDue,
  PRIVADO_VPN_REFRESH_INTERVAL_MS,
  parsePrivadoVpnLoginResponse,
  recordPrivadoVpnLoginResult,
  removePrivadoVpnProfile,
  setPrivadoVpnAutoRefresh,
  shouldAutoRefreshAfterFailure,
} from "@/services/bhavinPrivadoVpnCore";

describe("bhavin PrivadoVPN VPS profiles", () => {
  it("saves a login profile per VPS and validates the fields", () => {
    const noLogin = buildPrivadoVpnProfile([], {
      vps: "vps1",
      email: "   ",
      password: "secret",
      autoRefresh: true,
    });
    expect(noLogin.profile).toBeUndefined();
    expect(noLogin.error).toMatch(/username or email/i);

    const badPass = buildPrivadoVpnProfile([], {
      vps: "vps1",
      email: "bhavin@example.com",
      password: "",
      autoRefresh: true,
    });
    expect(badPass.profile).toBeUndefined();
    expect(badPass.error).toMatch(/password/i);

    const vps1 = buildPrivadoVpnProfile([], {
      vps: "vps1",
      email: " bhavin@example.com ",
      password: "pw1",
      autoRefresh: true,
    });
    expect(vps1.profile).toMatchObject({
      vps: "vps1",
      email: "bhavin@example.com",
      password: "pw1",
      autoRefresh: true,
      lastLoginAt: 0,
    });

    const both = buildPrivadoVpnProfile(vps1.profiles ?? [], {
      vps: "vps2",
      email: "other@example.com",
      password: "pw2",
      autoRefresh: false,
    });
    expect(both.profiles?.map((p) => p.vps)).toEqual(["vps1", "vps2"]);
    expect(getPrivadoVpnProfile(both.profiles ?? [], "vps2")?.autoRefresh).toBe(
      false,
    );

    const username = buildPrivadoVpnProfile(both.profiles ?? [], {
      vps: "vps3",
      email: "generated_username",
      password: "pw3",
      autoRefresh: true,
    });
    expect(username.profile?.email).toBe("generated_username");
    expect(username.profiles?.map((p) => p.vps)).toEqual([
      "vps1",
      "vps2",
      "vps3",
    ]);
  });

  it("keeps the last login time when the same login is saved again", () => {
    const first = buildPrivadoVpnProfile([], {
      vps: "vps1",
      email: "bhavin@example.com",
      password: "pw1",
      autoRefresh: true,
    });
    const logged = recordPrivadoVpnLoginResult(
      first.profiles ?? [],
      "vps1",
      true,
      "ok",
      5000,
    );
    const same = buildPrivadoVpnProfile(logged, {
      vps: "vps1",
      email: "bhavin@example.com",
      password: "pw1",
      autoRefresh: false,
    });
    expect(same.profile?.lastLoginAt).toBe(5000);
    expect(same.profile?.lastMessage).toBe("ok");
    expect(same.profile?.autoRefresh).toBe(false);

    const changed = buildPrivadoVpnProfile(logged, {
      vps: "vps1",
      email: "bhavin@example.com",
      password: "pw2",
      autoRefresh: true,
    });
    expect(changed.profile?.lastLoginAt).toBe(0);
    expect(changed.profile?.lastMessage).toBe("");
  });

  it("removes and toggles a profile", () => {
    const saved = buildPrivadoVpnProfile([], {
      vps: "vps3",
      email: "bhavin@example.com",
      password: "pw3",
      autoRefresh: true,
    }).profiles;
    const off = setPrivadoVpnAutoRefresh(saved ?? [], "vps3", false);
    expect(off[0]?.autoRefresh).toBe(false);
    expect(removePrivadoVpnProfile(off, "vps3")).toEqual([]);
  });

  it("is due only when auto-refresh is on and the last login is old", () => {
    const base = {
      vps: "vps1" as const,
      email: "bhavin@example.com",
      password: "pw1",
      autoRefresh: true,
      lastLoginAt: 0,
      lastMessage: "",
    };
    expect(isPrivadoVpnRefreshDue(null)).toBe(false);
    expect(isPrivadoVpnRefreshDue(base, 1000)).toBe(true);
    expect(isPrivadoVpnRefreshDue({ ...base, autoRefresh: false }, 1000)).toBe(
      false,
    );
    expect(isPrivadoVpnRefreshDue({ ...base, password: "" }, 1000)).toBe(false);
    expect(
      isPrivadoVpnRefreshDue({ ...base, lastLoginAt: 10_000 }, 10_000),
    ).toBe(false);
    expect(
      isPrivadoVpnRefreshDue(
        { ...base, lastLoginAt: 10_000 },
        10_000 + PRIVADO_VPN_REFRESH_INTERVAL_MS,
      ),
    ).toBe(true);
  });

  it("auto-refreshes only when the tunnel test says it is down", () => {
    expect(shouldAutoRefreshAfterFailure("not_vpn")).toBe(true);
    expect(shouldAutoRefreshAfterFailure("server_down")).toBe(true);
    expect(shouldAutoRefreshAfterFailure("unreachable")).toBe(true);
    expect(shouldAutoRefreshAfterFailure("connected")).toBe(false);
    expect(shouldAutoRefreshAfterFailure("auth")).toBe(false);
    expect(shouldAutoRefreshAfterFailure("not_signed_in")).toBe(false);
  });

  it("parses the VPN login reply into clear outcomes", () => {
    expect(
      parsePrivadoVpnLoginResponse(200, { ok: true, ip: "5.6.7.8" }),
    ).toEqual({
      ok: true,
      ip: "5.6.7.8",
      message: "PrivadoVPN login works. Tunnel exit IP: 5.6.7.8",
    });
    expect(parsePrivadoVpnLoginResponse(200, { ok: true })).toEqual({
      ok: true,
      message: "PrivadoVPN login refreshed the tunnel.",
    });
    expect(
      parsePrivadoVpnLoginResponse(200, { ok: false, error: "Bad login" }),
    ).toEqual({ ok: false, message: "Bad login" });
    expect(parsePrivadoVpnLoginResponse(200, { ok: false }).message).toMatch(
      /failed/i,
    );
    expect(parsePrivadoVpnLoginResponse(401, "Unauthorized").message).toMatch(
      /refused/i,
    );
    expect(parsePrivadoVpnLoginResponse(404, "not found").message).toMatch(
      /missing/i,
    );
    expect(parsePrivadoVpnLoginResponse(502, "Bad Gateway").message).toMatch(
      /server error/i,
    );
  });
});
