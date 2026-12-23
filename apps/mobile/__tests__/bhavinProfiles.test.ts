import {
  createBhavinProfile,
  defaultBhavinProfiles,
  isKidsProfile,
  MAIN_PROFILE_ID,
  MAX_BHAVIN_PROFILES,
  removeBhavinProfile,
  renameBhavinProfile,
} from "@/services/bhavinProfiles";

describe("bhavin profiles", () => {
  it("starts with a Main profile", () => {
    const profiles = defaultBhavinProfiles();
    expect(profiles).toHaveLength(1);
    expect(profiles[0].id).toBe(MAIN_PROFILE_ID);
    expect(isKidsProfile(profiles, MAIN_PROFILE_ID)).toBe(false);
  });

  it("creates valid profiles and rejects bad or duplicate names", () => {
    const existing = defaultBhavinProfiles();
    expect(createBhavinProfile("", false, existing).error).toBeTruthy();
    expect(createBhavinProfile("Main", false, existing).error).toBeTruthy();
    const kids = createBhavinProfile("  Kids  ", true, existing);
    expect(kids.profile?.name).toBe("Kids");
    expect(kids.profile?.kids).toBe(true);
    const kidProfile = kids.profile;
    if (!kidProfile) throw new Error("profile not created");
    expect(
      createBhavinProfile("kids", false, [...existing, kidProfile]).error,
    ).toBeTruthy();
    expect(
      createBhavinProfile("A", false, existing).profile?.id.startsWith("p_"),
    ).toBe(true);
  });

  it("limits the number of profiles", () => {
    const many = Array.from({ length: MAX_BHAVIN_PROFILES }, (_, i) => ({
      id: i === 0 ? MAIN_PROFILE_ID : `p${i}`,
      name: i === 0 ? "Main" : `User ${i}`,
      kids: false,
      color: "#10b981",
    }));
    expect(createBhavinProfile("Extra", false, many).error).toBeTruthy();
  });

  it("detects kids profiles and falls back to Main on delete", () => {
    const kid = createBhavinProfile(
      "Kids",
      true,
      defaultBhavinProfiles(),
    ).profile;
    if (!kid) throw new Error("profile not created");
    const profiles = [...defaultBhavinProfiles(), kid];
    expect(isKidsProfile(profiles, kid.id)).toBe(true);
    expect(isKidsProfile(profiles, "missing")).toBe(false);
    expect(removeBhavinProfile(profiles, kid.id, kid.id)).toEqual({
      profiles: defaultBhavinProfiles(),
      activeId: MAIN_PROFILE_ID,
    });
    expect(
      removeBhavinProfile(profiles, MAIN_PROFILE_ID, MAIN_PROFILE_ID),
    ).toEqual({
      profiles,
      activeId: MAIN_PROFILE_ID,
    });
  });

  it("renames a profile with validation", () => {
    const base = defaultBhavinProfiles();
    const kid = createBhavinProfile("Kids", true, base).profile;
    if (!kid) throw new Error("profile not created");
    const profiles = [...base, kid];
    const ok = renameBhavinProfile(profiles, kid.id, "  Little  One ");
    expect(ok.error).toBeUndefined();
    expect(ok.profiles?.find((p) => p.id === kid.id)?.name).toBe("Little One");
    expect(renameBhavinProfile(profiles, kid.id, "   ").error).toBeTruthy();
    expect(renameBhavinProfile(profiles, kid.id, "main").error).toBeTruthy();
    expect(renameBhavinProfile(profiles, "missing", "X").error).toBeTruthy();
    expect(renameBhavinProfile(profiles, kid.id, "Kids").profiles).toBe(
      profiles,
    );
  });
});
