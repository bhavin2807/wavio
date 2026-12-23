export interface BhavinProfile {
  id: string;
  name: string;
  kids: boolean;
  color: string;
}

export const MAIN_PROFILE_ID = "main";
export const MAX_BHAVIN_PROFILES = 6;

const PROFILE_COLORS = [
  "#10b981",
  "#38bdf8",
  "#f59e0b",
  "#a78bfa",
  "#f472b6",
  "#fb7185",
];

export function defaultBhavinProfiles(): BhavinProfile[] {
  return [{ id: MAIN_PROFILE_ID, name: "Main", kids: false, color: "#10b981" }];
}

export function isKidsProfile(
  profiles: BhavinProfile[],
  activeId: string,
): boolean {
  return !!profiles.find((p) => p.id === activeId)?.kids;
}

export function createBhavinProfile(
  name: string,
  kids: boolean,
  existing: BhavinProfile[],
): { profile?: BhavinProfile; error?: string } {
  const clean = (name ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  if (!clean) return { error: "Enter a profile name." };
  if (clean.toLowerCase() === "main" && existing.some((p) => p.id === "main")) {
    return { error: "The Main profile already exists." };
  }
  if (existing.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    return { error: "A profile with this name already exists." };
  }
  if (existing.length >= MAX_BHAVIN_PROFILES) {
    return { error: `You can keep up to ${MAX_BHAVIN_PROFILES} profiles.` };
  }
  return {
    profile: {
      id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      kids: !!kids,
      color: PROFILE_COLORS[existing.length % PROFILE_COLORS.length],
    },
  };
}

export function renameBhavinProfile(
  profiles: BhavinProfile[],
  id: string,
  name: string,
): { profiles?: BhavinProfile[]; error?: string } {
  const clean = (name ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  if (!clean) return { error: "Enter a profile name." };
  const target = profiles.find((p) => p.id === id);
  if (!target) return { error: "Profile not found." };
  if (clean === target.name) return { profiles };
  if (
    profiles.some(
      (p) => p.id !== id && p.name.toLowerCase() === clean.toLowerCase(),
    )
  ) {
    return { error: "A profile with this name already exists." };
  }
  return {
    profiles: profiles.map((p) => (p.id === id ? { ...p, name: clean } : p)),
  };
}

export function removeBhavinProfile(
  profiles: BhavinProfile[],
  activeId: string,
  id: string,
): { profiles: BhavinProfile[]; activeId: string } {
  if (id === MAIN_PROFILE_ID) return { profiles, activeId };
  const next = profiles.filter((p) => p.id !== id);
  return {
    profiles: next.length ? next : defaultBhavinProfiles(),
    activeId: activeId === id ? MAIN_PROFILE_ID : activeId,
  };
}
