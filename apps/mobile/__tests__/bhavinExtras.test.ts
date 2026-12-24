import {
  continueProgressPct,
  countDuplicates,
  dedupeTracks,
  filterChannelsOnNow,
  filterDvrItems,
  filterWatchlistItems,
  finishedContinueIds,
  formatChannelLines,
  formatDvrLibraryText,
  formatLrcText,
  formatLrcTimestamp,
  formatTraktStatsSummary,
  formatWatchlistCsv,
  formatWatchlistNames,
  parseRatingValue,
  prepareCinemaSearch,
  reverseTracks,
  sortChannelList,
  sortCinemaCards,
  sortContinueItems,
  sortDvrItems,
  sortUpcomingTracks,
  sortWatchlistItems,
  summarizeWatchlist,
} from "@/services/bhavinExtras";

const wl = [
  { id: "a", type: "movie" as const, name: "Zeta", imdbRating: "7.1" },
  { id: "b", type: "series" as const, name: "Alpha", imdbRating: "9.2" },
  { id: "c", type: "movie" as const, name: "Beta", imdbRating: "8.4" },
];

describe("bhavinExtras", () => {
  it("parses ratings", () => {
    expect(parseRatingValue("8.4")).toBe(8.4);
    expect(parseRatingValue("N/A")).toBe(0);
    expect(parseRatingValue(undefined)).toBe(0);
  });

  it("sorts and filters the watchlist", () => {
    expect(sortWatchlistItems(wl, "az").map((i) => i.name)).toEqual([
      "Alpha",
      "Beta",
      "Zeta",
    ]);
    expect(sortWatchlistItems(wl, "rating").map((i) => i.name)).toEqual([
      "Alpha",
      "Beta",
      "Zeta",
    ]);
    expect(sortWatchlistItems(wl, "recent").map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(filterWatchlistItems(wl, "series").map((i) => i.id)).toEqual(["b"]);
  });

  it("sorts the watchlist by year, exports CSV and names", () => {
    const items = [
      { id: "a", type: "movie" as const, name: "Old", year: "1999" },
      { id: "b", type: "series" as const, name: "New", year: "2024" },
      { id: "c", type: "movie" as const, name: "Mid", year: "2015" },
    ];
    expect(sortWatchlistItems(items, "year").map((i) => i.name)).toEqual([
      "New",
      "Mid",
      "Old",
    ]);
    expect(formatWatchlistCsv(items)).toBe(
      "title,year,type,imdbRating\nOld,1999,movie,\nNew,2024,series,\nMid,2015,movie,",
    );
    expect(formatWatchlistCsv([{ ...items[0], name: 'A, "B"' }])).toContain(
      '"A, ""B"""',
    );
    expect(formatWatchlistNames(items)).toBe("Old\nNew\nMid");
  });

  it("sorts upcoming tracks and reverses", () => {
    const tracks = [
      { id: "a", title: "Zed", artist: "Beta", duration: 300 },
      { id: "b", title: "Alpha", artist: "Gamma", duration: 100 },
      { id: "c", title: "Mid", artist: "Alpha", duration: 200 },
    ];
    expect(sortUpcomingTracks(tracks, "title").map((t) => t.title)).toEqual([
      "Alpha",
      "Mid",
      "Zed",
    ]);
    expect(sortUpcomingTracks(tracks, "artist").map((t) => t.title)).toEqual([
      "Mid",
      "Zed",
      "Alpha",
    ]);
    expect(
      sortUpcomingTracks(tracks, "duration").map((t) => t.duration),
    ).toEqual([100, 200, 300]);
    expect(reverseTracks(tracks).map((t) => t.id)).toEqual(["c", "b", "a"]);
  });

  it("summarizes the watchlist", () => {
    const summary = summarizeWatchlist(wl);
    expect(summary.movies).toBe(2);
    expect(summary.series).toBe(1);
    expect(summary.text).toBe("2 movies · 1 series");
  });

  it("sorts and finds finished continue watching items", () => {
    const cw = [
      { id: "a", positionMs: 1000, durationMs: 10000, updatedAt: 1 },
      { id: "b", positionMs: 9900, durationMs: 10000, updatedAt: 2 },
      { id: "c", positionMs: 0, durationMs: 0, updatedAt: 3 },
    ];
    expect(continueProgressPct(cw[1])).toBe(99);
    expect(continueProgressPct(cw[2])).toBe(0);
    expect(sortContinueItems(cw, "recent").map((i) => i.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(sortContinueItems(cw, "progress").map((i) => i.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(finishedContinueIds(cw)).toEqual(["b"]);
  });

  it("prepares cinema search results", () => {
    const cards = [
      { name: "Old Hit", year: "2001", imdbRating: "8.1" },
      { name: "New Hit", year: "2024", imdbRating: "6.0" },
      { name: "Top Hit", year: "2019", imdbRating: "9.3" },
    ];
    expect(sortCinemaCards(cards, "rating").map((c) => c.name)).toEqual([
      "Top Hit",
      "Old Hit",
      "New Hit",
    ]);
    expect(sortCinemaCards(cards, "year").map((c) => c.name)).toEqual([
      "New Hit",
      "Top Hit",
      "Old Hit",
    ]);
    expect(sortCinemaCards(cards, "name").map((c) => c.name)).toEqual([
      "New Hit",
      "Old Hit",
      "Top Hit",
    ]);
    const result = prepareCinemaSearch(
      {
        movies: cards,
        series: [{ name: "Show", year: "2022", imdbRating: "" }],
      },
      "movie",
      "name",
    );
    expect(result.movies.length).toBe(3);
    expect(result.series.length).toBe(0);
  });

  it("sorts channels and filters live now channels", () => {
    const channels = [
      { id: "1", name: "Star", now: { title: "Match" } },
      { id: "2", name: "Colors", now: undefined },
      { id: "3", name: "News", now: { title: "Bulletin" } },
    ];
    expect(sortChannelList(channels, "az", []).map((c) => c.name)).toEqual([
      "Colors",
      "News",
      "Star",
    ]);
    expect(
      sortChannelList(channels, "fav", ["3", "2"]).map((c) => c.id),
    ).toEqual(["3", "2", "1"]);
    expect(filterChannelsOnNow(channels).map((c) => c.id)).toEqual(["1", "3"]);
    const numbered = [
      { id: "a", name: "A", num: 120 },
      { id: "b", name: "B", num: 5 },
      { id: "c", name: "C", num: 42 },
    ];
    expect(sortChannelList(numbered, "num", []).map((c) => c.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("dedupes queue tracks", () => {
    const tracks = [
      { id: "a", title: "A" },
      { id: "b", title: "B" },
      { id: "a", title: "A again" },
    ];
    expect(dedupeTracks(tracks).map((t) => t.title)).toEqual(["A", "B"]);
    expect(countDuplicates(tracks)).toBe(1);
  });

  it("formats LRC lyrics", () => {
    expect(formatLrcTimestamp(65000)).toBe("01:05.00");
    expect(formatLrcTimestamp(61234)).toBe("01:01.23");
    const text = formatLrcText([
      { value: "Hello", start: 1000 },
      { value: "  " },
      { value: "World", start: null },
    ]);
    expect(text).toBe("[00:01.00] Hello\nWorld");
  });

  it("formats dashboard and DVR text", () => {
    const summary = formatTraktStatsSummary({
      movies: { watched: 4, minutes: 480 },
      episodes: { watched: 10, minutes: 300 },
      shows: { watched: 2 },
    });
    expect(summary).toContain("Movies watched: 4 (8 h)");
    expect(summary).toContain("Episodes watched: 10 (5 h)");
    expect(summary).toContain("Shows watched: 2");

    const dvr = [
      { title: "Final", channel_name: "Star Sports", status: "completed" },
      { title: "News", channel_name: "NDTV", status: "scheduled" },
    ];
    expect(filterDvrItems(dvr, "star").map((r) => r.title)).toEqual(["Final"]);
    expect(sortDvrItems(dvr, "name").map((r) => r.title)).toEqual([
      "Final",
      "News",
    ]);
    expect(formatDvrLibraryText(dvr)).toBe(
      "Final — Star Sports [completed]\nNews — NDTV [scheduled]",
    );
    expect(formatChannelLines([{ name: "Star", group: "Sports" }])).toBe(
      "Star (Sports)",
    );
  });
});
