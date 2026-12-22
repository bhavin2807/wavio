import type { LibraryFilter } from "@/stores/app";

export type GatedLibraryBucket = "podcasts" | "radioStations";

export function visibleLibraryFilters<T extends LibraryFilter>(
  filters: readonly T[],
  visible: Record<GatedLibraryBucket, boolean>,
): T[] {
  return filters.filter((f) => {
    if (f === "podcasts") return visible.podcasts;
    if (f === "radioStations") return visible.radioStations;
    return true;
  });
}
