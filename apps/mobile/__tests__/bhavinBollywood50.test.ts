import {
  BHAVIN_BOLLYWOOD50_SIZE,
  bollywood50Title,
  bollywoodPlaylistScore,
  pickBollywood50Playlist,
  sliceBollywood50,
} from "@/services/bhavinBollywood50";
import type { Child, Playlist } from "@/services/openSubsonic/types";

const pl = (id: string, name: string) =>
  ({ id, name, songCount: 50 }) as unknown as Playlist;

describe("bhavinBollywood50", () => {
  it("scores an explicit Latest/Top 50 playlist above era playlists", () => {
    const latest = bollywoodPlaylistScore("Latest Bollywood 50");
    const era = bollywoodPlaylistScore("90s Bollywood Gold");
    expect(latest).toBeGreaterThan(era);
    expect(era).toBeGreaterThan(0);
    expect(bollywoodPlaylistScore("Gujarati Garba")).toBe(0);
  });

  it("picks the Bollywood Top 50 playlist and returns null when none exists", () => {
    expect(pickBollywood50Playlist([])).toBeNull();
    expect(
      pickBollywood50Playlist([pl("1", "Gujarati Garba"), pl("2", "Rock")]),
    ).toBeNull();
    const picked = pickBollywood50Playlist([
      pl("1", "90s Bollywood Gold"),
      pl("2", "Bollywood_Weekly_Top_50"),
    ]);
    expect(picked?.id).toBe("2");
  });

  it("slices at most 50 unique tracks", () => {
    const entries = Array.from(
      { length: 70 },
      (_, i) => ({ id: `t${i}` }) as unknown as Child,
    );
    const dupes = [{ id: "t0" } as unknown as Child, ...entries];
    const out = sliceBollywood50(dupes);
    expect(out).toHaveLength(BHAVIN_BOLLYWOOD50_SIZE);
    expect(new Set(out.map((e) => e.id)).size).toBe(50);
  });

  it("titles the row from the track count", () => {
    expect(bollywood50Title(0)).toBe("Latest Bollywood 50");
    expect(bollywood50Title(50)).toBe("Latest Bollywood 50");
    expect(bollywood50Title(12)).toBe("Latest Bollywood 12");
  });
});
