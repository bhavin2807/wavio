import type { IntroDbSegments } from "@/services/introDb";

export interface BhavinSkipPrompt {
  key: "recap" | "intro" | "outro";
  label: string;
  auto: boolean;
  /** Seek target. For credits before a post-credits scene this is the
   * scene's start, never the credits end, so the scene is not skipped. */
  endMs: number;
  targetsPostCredits: boolean;
}

export interface BhavinSkipPreferences {
  autoSkipIntro: boolean;
  autoSkipRecap: boolean;
  autoSkipOutro: boolean;
}

/** Pure skip-prompt resolution (IntroDB windows), shared/testable. */
export function resolveActiveSkipPrompt(
  segments: IntroDbSegments | null,
  positionMs: number,
  prefs: BhavinSkipPreferences,
): BhavinSkipPrompt | null {
  if (!segments || !Number.isFinite(positionMs) || positionMs < 0) return null;
  // Never prompt inside the post-credits scene itself.
  const scene = segments.postCredits;
  if (scene && positionMs >= scene.startMs && positionMs < scene.endMs) {
    return null;
  }
  const checks: {
    key: BhavinSkipPrompt["key"];
    label: string;
    auto: boolean;
    win: IntroDbSegments["intro"];
  }[] = [
    {
      key: "recap",
      label: "Skip Recap",
      auto: prefs.autoSkipRecap,
      win: segments.recap,
    },
    {
      key: "intro",
      label: "Skip Intro",
      auto: prefs.autoSkipIntro,
      win: segments.intro,
    },
    {
      key: "outro",
      label: "Skip Outro",
      auto: prefs.autoSkipOutro,
      win: segments.outro,
    },
  ];
  for (const c of checks) {
    if (!c.win) continue;
    // Keep the last 1.5s of a window prompt-free (nearly over anyway).
    if (positionMs < c.win.startMs || positionMs >= c.win.endMs - 1500) {
      continue;
    }
    if (c.key === "outro" && scene && scene.startMs >= c.win.startMs) {
      // Credits run into a post-credits scene: land on the scene.
      // If the scene starts before the credits window ends, seeking to
      // outro.endMs would jump straight past it.
      return {
        key: c.key,
        label: "Skip to post-credits",
        auto: c.auto,
        endMs: Math.max(scene.startMs, positionMs),
        targetsPostCredits: true,
      };
    }
    return {
      key: c.key,
      label: c.label,
      auto: c.auto,
      endMs: c.win.endMs,
      targetsPostCredits: false,
    };
  }
  return null;
}
