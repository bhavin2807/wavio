import {
  formatMdbRatingValue,
  mdblistMediaType,
  parseMdbListRatings,
} from "@/services/mdblist";

describe("bhavin MDBList ratings", () => {
  it("formats rating values per source", () => {
    expect(formatMdbRatingValue("imdb", 8.1)).toBe("8.1");
    expect(formatMdbRatingValue("tomatoes", 72)).toBe("72%");
    expect(formatMdbRatingValue("letterboxd", 4.2)).toBe("4.2/5");
    expect(formatMdbRatingValue("metacritic", 75)).toBe("75%");
    expect(formatMdbRatingValue("imdb", 0)).toBe("");
    expect(formatMdbRatingValue("imdb", Number.NaN)).toBe("");
  });

  it("parses a ratings array and drops bad entries", () => {
    const out = parseMdbListRatings({
      ratings: [
        { source: "imdb", value: 8.1, score: 81 },
        { source: "tomatoes", value: 72 },
        { source: "popcorn", value: 85 },
        { source: "audience", value: 60 },
        { source: "letterboxd", value: null },
        { source: "nonsense", value: 5 },
        "bad",
      ],
    });
    expect(out).toEqual([
      { source: "imdb", label: "IMDb", value: "8.1", score: 81 },
      { source: "tomatoes", label: "RT", value: "72%" },
      { source: "audience", label: "RT Audience", value: "85%" },
    ]);
    expect(parseMdbListRatings({})).toEqual([]);
    expect(parseMdbListRatings(null)).toEqual([]);
  });

  it("maps media types for the API path", () => {
    expect(mdblistMediaType("movie")).toBe("movie");
    expect(mdblistMediaType("series")).toBe("show");
  });
});
