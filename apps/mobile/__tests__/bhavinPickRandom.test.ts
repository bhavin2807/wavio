import {
  flattenPlayableRows,
  pickRandomFromRows,
} from "@/services/bhavinPickRandom";

const rows = [
  {
    items: [
      { id: "m1", name: "One" },
      { id: "m2", name: "Two" },
    ],
  },
  {
    items: [
      { id: "m2", name: "Two again" },
      { id: "m3", name: "Three" },
    ],
  },
];

describe("bhavin pick random cinema card", () => {
  it("flattens rows and drops duplicate ids", () => {
    expect(flattenPlayableRows(rows).map((x) => x.id)).toEqual([
      "m1",
      "m2",
      "m3",
    ]);
    expect(flattenPlayableRows([])).toEqual([]);
  });

  it("picks from the pool using the random value and skips excluded ids", () => {
    expect(pickRandomFromRows(rows, { random: () => 0 })?.id).toBe("m1");
    expect(pickRandomFromRows(rows, { random: () => 0.99 })?.id).toBe("m3");
    expect(
      pickRandomFromRows(rows, { random: () => 0, excludeIds: ["m1", "m3"] })
        ?.id,
    ).toBe("m2");
    expect(pickRandomFromRows(rows, { random: () => Number.NaN })?.id).toBe(
      "m1",
    );
  });

  it("returns null for empty rows and falls back when all are excluded", () => {
    expect(pickRandomFromRows([])).toBeNull();
    expect(
      pickRandomFromRows(rows, {
        random: () => 0,
        excludeIds: ["m1", "m2", "m3"],
      })?.id,
    ).toBe("m1");
  });
});
