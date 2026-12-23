import axios from "axios";

export interface MdbRating {
  source: string;
  label: string;
  value: string;
  score?: number;
}

const SOURCE_LABELS: Record<string, string> = {
  imdb: "IMDb",
  tmdb: "TMDB",
  trakt: "Trakt",
  letterboxd: "Letterboxd",
  tomatoes: "RT",
  popcorn: "RT Audience",
  audience: "RT Audience",
  toast: "RT",
  metacritic: "Metacritic",
  mal: "MAL",
  rogerebert: "RogerEbert",
};

const TEN_POINT_SOURCES = new Set(["imdb", "tmdb", "mal", "trakt"]);
const PERCENT_SOURCES = new Set([
  "tomatoes",
  "popcorn",
  "audience",
  "metacritic",
]);

export function formatMdbRatingValue(source: string, value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  const src = source.toLowerCase();
  if (src === "letterboxd" || src === "rogerebert") {
    return value <= 5 ? `${value.toFixed(1)}/5` : `${Math.round(value)}%`;
  }
  if (PERCENT_SOURCES.has(src)) {
    return `${Math.round(value)}%`;
  }
  if (TEN_POINT_SOURCES.has(src)) {
    return value <= 10 ? value.toFixed(1) : `${Math.round(value)}%`;
  }
  return value <= 10 ? value.toFixed(1) : `${Math.round(value)}%`;
}

function normaliseSource(source: string): string {
  const src = source.toLowerCase();
  if (src === "popcorn" || src === "tomatoesaudience") return "audience";
  if (src === "myanimelist") return "mal";
  return src;
}

export function parseMdbListRatings(payload: unknown): MdbRating[] {
  const raw = (payload as { ratings?: unknown })?.ratings;
  if (!Array.isArray(raw)) return [];
  const out: MdbRating[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { source?: unknown; value?: unknown; score?: unknown };
    const source = normaliseSource(String(rec.source ?? ""));
    if (!source || !(source in SOURCE_LABELS) || seen.has(source)) continue;
    if (typeof rec.value !== "number") continue;
    const value = formatMdbRatingValue(source, rec.value);
    if (!value) continue;
    seen.add(source);
    out.push({
      source,
      label: SOURCE_LABELS[source] ?? source,
      value,
      ...(typeof rec.score === "number" && Number.isFinite(rec.score)
        ? { score: rec.score }
        : {}),
    });
  }
  return out;
}

export function mdblistMediaType(type: "movie" | "series"): "movie" | "show" {
  return type === "series" ? "show" : "movie";
}

export async function fetchMdbListRatings(
  imdbId: string,
  type: "movie" | "series",
  apiKey: string,
): Promise<MdbRating[]> {
  const key = (apiKey ?? "").trim();
  const id = (imdbId ?? "").trim();
  if (!key || !/^tt\d+$/i.test(id)) return [];
  try {
    const { data } = await axios.get(
      `https://api.mdblist.com/imdb/${mdblistMediaType(type)}/${id.toLowerCase()}/`,
      { params: { apikey: key }, timeout: 8000 },
    );
    return parseMdbListRatings(data);
  } catch {
    return [];
  }
}
