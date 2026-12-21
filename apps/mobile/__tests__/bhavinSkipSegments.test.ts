import { resolveActiveSkipPrompt } from "@/services/bhavinSkipSegments";
import type { IntroDbSegments } from "@/services/introDb";

const prefs = {
  autoSkipIntro: true,
  autoSkipRecap: false,
  autoSkipOutro: true,
};
const seg = (p: Partial<IntroDbSegments>): IntroDbSegments => ({
  intro: null,
  recap: null,
  outro: null,
  postCredits: null,
  ...p,
});

describe("resolveActiveSkipPrompt", () => {
  it("prompts for intro/recap with per-type auto flags", () => {
    const s = seg({
      recap: { startMs: 0, endMs: 30_000 },
      intro: { startMs: 30_000, endMs: 90_000 },
    });
    expect(resolveActiveSkipPrompt(s, 5_000, prefs)).toMatchObject({
      key: "recap",
      auto: false,
      endMs: 30_000,
    });
    expect(resolveActiveSkipPrompt(s, 40_000, prefs)).toMatchObject({
      key: "intro",
      auto: true,
      endMs: 90_000,
    });
  });

  it("skips credits to the post-credits scene, not past it", () => {
    const s = seg({
      outro: { startMs: 3_500_000, endMs: 3_620_000 },
      postCredits: { startMs: 3_560_000, endMs: 3_600_000 },
    });
    expect(resolveActiveSkipPrompt(s, 3_510_000, prefs)).toMatchObject({
      key: "outro",
      label: "Skip to post-credits",
      endMs: 3_560_000,
      targetsPostCredits: true,
    });
    // No prompt while watching the scene itself.
    expect(resolveActiveSkipPrompt(s, 3_570_000, prefs)).toBeNull();
  });

  it("plain outro, window tail, and empty inputs", () => {
    const s = seg({ outro: { startMs: 100_000, endMs: 160_000 } });
    expect(resolveActiveSkipPrompt(s, 110_000, prefs)?.endMs).toBe(160_000);
    expect(resolveActiveSkipPrompt(s, 159_000, prefs)).toBeNull();
    expect(resolveActiveSkipPrompt(null, 0, prefs)).toBeNull();
    expect(resolveActiveSkipPrompt(s, Number.NaN, prefs)).toBeNull();
  });
});
