import { similarity } from "@/services/musicbrainz/match";
import type { Child } from "@/services/openSubsonic/types";
import type { QueueTrack } from "@/stores/queue";
import { resolveProviderBadge } from "@/utils/bhavinProvider";

const TITLE_MIN = 0.78;
const ARTIST_MIN = 0.4;
const DURATION_TOLERANCE_SEC = 25;

const PROVIDER_ORDER = ["QOBUZ", "TIDAL", "SPOTIFY", "APPLE", "DEEZER"];

function primaryArtist(value?: string | null): string {
  return (value ?? "").split(/,|&|feat\.|ft\.|\bfeaturing\b/i)[0]?.trim() ?? "";
}

function artistScore(current: QueueTrack, candidate: Child): number {
  const a = current.artist ?? "";
  const b = candidate.artist ?? "";
  if (!a.trim() || !b.trim()) return 0.6;
  return Math.max(
    similarity(a, b),
    similarity(primaryArtist(a), primaryArtist(b)),
  );
}

export function isSameSongSource(
  current: QueueTrack,
  candidate: Child,
): boolean {
  if (!candidate.id || candidate.id === current.id) return false;
  if (!candidate.title) return false;
  if (similarity(current.title ?? "", candidate.title) < TITLE_MIN) {
    return false;
  }
  if (artistScore(current, candidate) < ARTIST_MIN) return false;
  const d1 = current.duration ?? 0;
  const d2 = candidate.duration ?? 0;
  if (d1 > 0 && d2 > 0 && Math.abs(d1 - d2) > DURATION_TOLERANCE_SEC) {
    return false;
  }
  return true;
}

function qualityScore(child: Child): number {
  return (
    (child.bitDepth ?? 0) * 1_000_000 +
    (child.samplingRate ?? 0) * 100 +
    (child.bitRate ?? 0)
  );
}

function providerRank(label: string): number {
  const idx = PROVIDER_ORDER.indexOf(label);
  return idx === -1 ? PROVIDER_ORDER.length : idx;
}

export function rankOtherSources(
  current: QueueTrack,
  candidates: Child[],
): Child[] {
  const currentProvider = resolveProviderBadge(current)?.label ?? "";
  const bestByProvider = new Map<string, Child>();
  for (const candidate of candidates) {
    if (!isSameSongSource(current, candidate)) continue;
    const badge = resolveProviderBadge(candidate);
    if (!badge || badge.label === currentProvider) continue;
    const existing = bestByProvider.get(badge.label);
    if (!existing || qualityScore(candidate) > qualityScore(existing)) {
      bestByProvider.set(badge.label, candidate);
    }
  }
  return [...bestByProvider.entries()]
    .sort(([a], [b]) => providerRank(a) - providerRank(b))
    .map(([, child]) => child);
}
