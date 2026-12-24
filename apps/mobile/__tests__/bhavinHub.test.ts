import {
  buildBhavinHubActions,
  formatHubRows,
  HUB_EXPORT_FORMATS,
  HUB_SHARE_FORMATS,
} from "../services/bhavinHub";

describe("bhavinHub", () => {
  const columns = ["Name", "Type"];
  const rows: (string | number)[][] = [
    ["Alpha", "Movie"],
    ['Beta, "2"', "Series"],
  ];

  it("formats plain, numbered and bullet lists", () => {
    expect(formatHubRows(columns, rows, "plain")).toBe(
      'Alpha · Movie\nBeta, "2" · Series',
    );
    expect(formatHubRows(columns, rows, "numbered")).toBe(
      '1. Alpha · Movie\n2. Beta, "2" · Series',
    );
    expect(formatHubRows(columns, rows, "bullets")).toBe(
      '• Alpha · Movie\n• Beta, "2" · Series',
    );
  });

  it("formats CSV and TSV with safe cells", () => {
    expect(formatHubRows(columns, rows, "csv")).toBe(
      'Name,Type\nAlpha,Movie\n"Beta, ""2""",Series',
    );
    expect(formatHubRows(columns, rows, "tsv")).toBe(
      'Name\tType\nAlpha\tMovie\nBeta, "2"\tSeries',
    );
  });

  it("formats JSON, markdown, pipes and semicolons", () => {
    const json = JSON.parse(formatHubRows(columns, rows, "json"));
    expect(json).toEqual([
      { Name: "Alpha", Type: "Movie" },
      { Name: 'Beta, "2"', Type: "Series" },
    ]);
    expect(formatHubRows(columns, rows, "md-list")).toBe(
      '- Alpha · Movie\n- Beta, "2" · Series',
    );
    expect(formatHubRows(columns, rows, "md-table")).toBe(
      '| Name | Type |\n| --- | --- |\n| Alpha | Movie |\n| Beta, "2" | Series |',
    );
    expect(formatHubRows(columns, rows, "pipes")).toBe(
      'Alpha | Movie\nBeta, "2" | Series',
    );
    expect(formatHubRows(columns, rows, "semicolons")).toBe(
      'Alpha; Movie\nBeta, "2"; Series',
    );
  });

  it("handles empty rows", () => {
    expect(formatHubRows(columns, [], "csv")).toBe("");
    expect(formatHubRows(columns, [], "md-table")).toBe("");
    expect(formatHubRows(columns, [], "json")).toBe("[]");
  });

  it("builds every action type with unique ids", async () => {
    const copied: string[] = [];
    let flag = true;
    const actions = buildBhavinHubActions({
      copy: (text) => {
        copied.push(text);
        return "copied";
      },
      share: () => "shared",
      datasets: [
        {
          id: "a",
          title: "Alpha list",
          category: "Cinema",
          columns,
          rows,
        },
        {
          id: "b",
          title: "Beta list",
          category: "Music",
          columns,
          rows: [],
        },
      ],
      shareDatasetIds: ["a"],
      picks: [
        {
          id: "p",
          title: "Pick one",
          category: "Cinema",
          run: () => "picked",
        },
      ],
      toggles: [
        {
          id: "t",
          title: "Toggle me",
          value: true,
          onToggle: () => {
            flag = !flag;
          },
        },
      ],
      presets: [
        {
          id: "s",
          title: "Preset one",
          subtitle: "sub",
          active: true,
          run: () => "set",
        },
      ],
      clears: [
        {
          id: "c",
          title: "Clear all",
          category: "Data",
          run: () => "cleared",
        },
      ],
    });

    expect(actions).toHaveLength(
      2 * HUB_EXPORT_FORMATS.length + HUB_SHARE_FORMATS.length + 4,
    );
    expect(new Set(actions.map((action) => action.id)).size).toBe(
      actions.length,
    );

    const copyCsv = actions.find((action) => action.id === "copy-a-csv");
    expect(copyCsv?.title).toBe("Copy Alpha list · CSV");
    expect(await Promise.resolve(copyCsv?.run())).toBe("copied");
    expect(copied[0]).toContain("Name,Type");

    const emptyCopy = actions.find((action) => action.id === "copy-b-plain");
    expect(emptyCopy?.subtitle).toContain("No rows yet");

    const shareJson = actions.find((action) => action.id === "share-a-json");
    expect(shareJson?.title).toBe("Share Alpha list · JSON");
    expect(await Promise.resolve(shareJson?.run())).toBe("shared");
    expect(actions.some((action) => action.id.startsWith("share-b-"))).toBe(
      false,
    );

    const toggle = actions.find((action) => action.id === "toggle-t");
    expect(toggle?.badge).toBe("ON");
    expect(await Promise.resolve(toggle?.run())).toBe("Switched: Toggle me");
    expect(flag).toBe(false);

    const preset = actions.find((action) => action.id === "preset-s");
    expect(preset?.badge).toBe("ACTIVE");
    expect(await Promise.resolve(preset?.run())).toBe("set");

    const clear = actions.find((action) => action.id === "clear-c");
    expect(clear?.subtitle).toBe("Removes saved data");
    expect(await Promise.resolve(clear?.run())).toBe("cleared");
  });
});
