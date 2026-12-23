import { pickTraktCredentials } from "@/services/traktCredentials";

describe("Trakt app credentials", () => {
  it("prefers the app's built-in Trakt app keys", () => {
    expect(
      pickTraktCredentials(
        { clientId: " builtin-id ", clientSecret: " builtin-secret " },
        { clientId: "saved-id", clientSecret: "saved-secret" },
      ),
    ).toEqual({ clientId: "builtin-id", clientSecret: "builtin-secret" });
  });

  it("accepts a Client ID only (new Trakt apps issue no secret)", () => {
    expect(
      pickTraktCredentials(
        { clientId: " builtin-id ", clientSecret: "" },
        { clientId: "saved-id", clientSecret: "saved-secret" },
      ),
    ).toEqual({ clientId: "builtin-id", clientSecret: "" });
    expect(
      pickTraktCredentials(
        { clientId: "", clientSecret: "" },
        { clientId: " saved-id ", clientSecret: "" },
      ),
    ).toEqual({ clientId: "saved-id", clientSecret: "" });
  });

  it("falls back to saved keys when built-in keys are missing", () => {
    expect(
      pickTraktCredentials(
        { clientId: "", clientSecret: "" },
        { clientId: " saved-id ", clientSecret: " saved-secret " },
      ),
    ).toEqual({ clientId: "saved-id", clientSecret: "saved-secret" });
  });
});
