export type HubCategory =
  | "Cinema"
  | "Live TV"
  | "EPG"
  | "DVR"
  | "Music"
  | "Settings"
  | "Data";

export const HUB_CATEGORIES: HubCategory[] = [
  "Cinema",
  "Live TV",
  "EPG",
  "DVR",
  "Music",
  "Settings",
  "Data",
];

export interface HubDataset {
  id: string;
  title: string;
  category: HubCategory;
  columns: string[];
  rows: (string | number)[][];
}

export const HUB_EXPORT_FORMATS = [
  { id: "plain", label: "Plain text" },
  { id: "numbered", label: "Numbered list" },
  { id: "bullets", label: "Bullet list" },
  { id: "csv", label: "CSV" },
  { id: "tsv", label: "TSV" },
  { id: "json", label: "JSON" },
  { id: "md-list", label: "Markdown list" },
  { id: "md-table", label: "Markdown table" },
  { id: "pipes", label: "Pipe-separated" },
  { id: "semicolons", label: "Semicolon-separated" },
] as const;

export type HubExportFormat = (typeof HUB_EXPORT_FORMATS)[number]["id"];

export const HUB_SHARE_FORMATS: HubExportFormat[] = [
  "plain",
  "md-list",
  "csv",
  "json",
];

export function hubFormatLabel(id: HubExportFormat): string {
  return HUB_EXPORT_FORMATS.find((f) => f.id === id)?.label ?? id;
}

export type HubRunResult = string | undefined | Promise<string | undefined>;

export interface BhavinHubAction {
  id: string;
  category: HubCategory;
  title: string;
  subtitle: string;
  badge?: string;
  run: () => HubRunResult;
}

export interface HubPickAction {
  id: string;
  title: string;
  subtitle?: string;
  category: HubCategory;
  run: () => HubRunResult;
}

export interface HubToggleAction {
  id: string;
  title: string;
  category?: HubCategory;
  value: boolean;
  onToggle: () => void;
}

export interface HubPresetAction {
  id: string;
  title: string;
  subtitle: string;
  category?: HubCategory;
  active?: boolean;
  run: () => HubRunResult;
}

export interface BhavinHubInput {
  copy: (text: string, label: string) => HubRunResult;
  share: (text: string, label: string) => HubRunResult;
  datasets: HubDataset[];
  shareDatasetIds: string[];
  picks: HubPickAction[];
  toggles: HubToggleAction[];
  presets: HubPresetAction[];
  clears: HubPickAction[];
}

const cellText = (value: string | number | undefined): string =>
  value === undefined || value === null ? "" : String(value);

const csvCell = (value: string): string =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export function formatHubRows(
  columns: string[],
  rows: (string | number)[][],
  format: HubExportFormat,
): string {
  if (format === "json") {
    const list = rows.map((row) => {
      const record: Record<string, string> = {};
      columns.forEach((col, index) => {
        record[col] = cellText(row[index]);
      });
      return record;
    });
    return JSON.stringify(list, null, 2);
  }
  if (rows.length === 0) return "";
  const line = (row: (string | number)[]) => row.map(cellText).join(" · ");
  switch (format) {
    case "plain":
      return rows.map(line).join("\n");
    case "numbered":
      return rows.map((row, index) => `${index + 1}. ${line(row)}`).join("\n");
    case "bullets":
      return rows.map((row) => `• ${line(row)}`).join("\n");
    case "csv":
      return [
        columns.map(csvCell).join(","),
        ...rows.map((row) =>
          columns.map((_, index) => csvCell(cellText(row[index]))).join(","),
        ),
      ].join("\n");
    case "tsv":
      return [
        columns.join("\t"),
        ...rows.map((row) =>
          columns
            .map((_, index) => cellText(row[index]).replace(/[\t\n]/g, " "))
            .join("\t"),
        ),
      ].join("\n");
    case "md-list":
      return rows.map((row) => `- ${line(row)}`).join("\n");
    case "md-table":
      return [
        `| ${columns.join(" | ")} |`,
        `| ${columns.map(() => "---").join(" | ")} |`,
        ...rows.map(
          (row) =>
            `| ${columns
              .map((_, index) =>
                cellText(row[index]).replace(/\|/g, "\\|").replace(/\n/g, " "),
              )
              .join(" | ")} |`,
        ),
      ].join("\n");
    case "pipes":
      return rows.map((row) => row.map(cellText).join(" | ")).join("\n");
    case "semicolons":
      return rows.map((row) => row.map(cellText).join("; ")).join("\n");
  }
}

export function buildBhavinHubActions(
  input: BhavinHubInput,
): BhavinHubAction[] {
  const out: BhavinHubAction[] = [];

  for (const ds of input.datasets) {
    for (const fmt of HUB_EXPORT_FORMATS) {
      const rowsLabel =
        ds.rows.length === 0
          ? "No rows yet"
          : `${ds.rows.length} row${ds.rows.length === 1 ? "" : "s"}`;
      out.push({
        id: `copy-${ds.id}-${fmt.id}`,
        category: ds.category,
        title: `Copy ${ds.title} · ${fmt.label}`,
        subtitle: `${rowsLabel} · ${fmt.label}`,
        run: () =>
          input.copy(
            formatHubRows(ds.columns, ds.rows, fmt.id),
            `${ds.title} (${fmt.label})`,
          ),
      });
    }
  }

  const shareSet = new Set(input.shareDatasetIds);
  for (const ds of input.datasets) {
    if (!shareSet.has(ds.id)) continue;
    for (const fmtId of HUB_SHARE_FORMATS) {
      const label = hubFormatLabel(fmtId);
      out.push({
        id: `share-${ds.id}-${fmtId}`,
        category: ds.category,
        title: `Share ${ds.title} · ${label}`,
        subtitle: `Send ${ds.rows.length} row${ds.rows.length === 1 ? "" : "s"} as ${label}`,
        run: () =>
          input.share(
            formatHubRows(ds.columns, ds.rows, fmtId),
            `${ds.title} (${label})`,
          ),
      });
    }
  }

  for (const pick of input.picks) {
    out.push({
      id: `pick-${pick.id}`,
      category: pick.category,
      title: pick.title,
      subtitle: pick.subtitle ?? "Opens or plays now",
      run: pick.run,
    });
  }

  for (const toggle of input.toggles) {
    out.push({
      id: `toggle-${toggle.id}`,
      category: toggle.category ?? "Settings",
      title: toggle.title,
      subtitle: `Tap to switch ${toggle.value ? "off" : "on"}`,
      badge: toggle.value ? "ON" : "OFF",
      run: () => {
        toggle.onToggle();
        return `Switched: ${toggle.title}`;
      },
    });
  }

  for (const preset of input.presets) {
    out.push({
      id: `preset-${preset.id}`,
      category: preset.category ?? "Settings",
      title: preset.title,
      subtitle: preset.subtitle,
      badge: preset.active ? "ACTIVE" : undefined,
      run: preset.run,
    });
  }

  for (const clear of input.clears) {
    out.push({
      id: `clear-${clear.id}`,
      category: clear.category,
      title: clear.title,
      subtitle: clear.subtitle ?? "Removes saved data",
      run: clear.run,
    });
  }

  return out;
}
