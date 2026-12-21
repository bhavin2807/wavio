import type { IntroDbSegments, IntroDbWindow } from "@/services/introDb";

export type BhavinSkipKind = "recap" | "intro" | "outro";

export interface BhavinSkipPrompt {
  /** Stable id of the window being offered, e.g. "intro". */
  key: BhavinSkipKind;
  /** Button label shown on the floating skip pill. */
  label: string;
  /** Where the skip lands, in milliseconds. */
  endMs: number;
  /** True when the matching auto-skip setting is on. */
  auto: boolean;
}

export interface BhavinSkipSettings {
  autoSkipIntro: boolean;
  autoSkipRecap: boolean;
  autoSkipOutro: boolean;
}

const SKIP_LABELS: Record<BhavinSkipKind, string> = {
  recap: "Skip Recap",
  intro: "Skip Intro",
  outro: "Skip Outro",
};

function isInsideWindow(window: IntroDbWindow | null | undefined, posMs: number) {
  if (!window) return false;
  if (!Number.isFinite(posMs)) return false;
  return posMs >= window.startMs && posMs <= window.endMs;
}

/**
 * Which IntroDB skip window (recap / intro / outro) the playhead is inside right
 * now, plus whether auto-skip is enabled for it. Returns null when the position
 * is in none of the known windows (or no segments were fetched).
 *
 * Recap is checked before intro because some episodes have a cold-open recap
 * that ends where the intro starts; checking recap first keeps the earlier
 * window from being shadowed on the boundary frame.
 */
export function resolveActiveSkipPrompt(
  segments: IntroDbSegments | null | undefined,
  positionMs: number,
  settings: BhavinSkipSettings,
): BhavinSkipPrompt | null {
  if (!segments) return null;

  const order: BhavinSkipKind[] = ["recap", "intro", "outro"];
  for (const key of order) {
    const window = segments[key];
    if (!isInsideWindow(window, positionMs) || !window) continue;
    const auto =
      key === "recap"
        ? settings.autoSkipRecap
        : key === "intro"
          ? settings.autoSkipIntro
          : settings.autoSkipOutro;
    return {
      key,
      label: SKIP_LABELS[key],
      endMs: window.endMs,
      auto,
    };
  }
  return null;
}
