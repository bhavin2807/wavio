import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";

// Display-name cleanup for IPTV playlists. Keeps meaningful words such as
// "Gold", "Plus", "UK" and only removes quality/backup tags and the leading
// channel number that providers put in front of the real name.
const QUALITY_TAGS =
  /\b(?:4k|8k|uhd|fhd|hd|sd|hq|lq|hevc|h\.?26[45]|x26[45]|raw|1080p?|720p?|576p?|480p?|60fps|50fps|backup|bkp)\b/gi;
const BRACKET_TAG =
  /[[(]\s*(?:4k|8k|uhd|fhd|hd|sd|hq|lq|hevc|h\.?26[45]|x26[45]|raw|backup|bkp|1080p?|720p?|576p?|480p?|60fps|50fps)\s*[\])]/gi;

export function stripChannelTags(name: string): string {
  const original = (name ?? "").trim();
  if (!original) return "";
  const cleaned = original
    .replace(/^\s*\d{1,5}\s*[|.:\-–]\s*/, "")
    .replace(BRACKET_TAG, " ")
    .replace(QUALITY_TAGS, " ")
    .replace(/\s*\|\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || original;
}

export function cleanChannelList(
  channels: BhavinIptvChannel[],
): BhavinIptvChannel[] {
  return channels.map((c) => {
    const name = stripChannelTags(c.name);
    return name === c.name ? c : { ...c, name };
  });
}

export interface BhavinChannelOverride {
  name?: string;
  num?: number;
  logo?: string;
}

export type BhavinChannelOverrideMap = Record<string, BhavinChannelOverride>;

export function normaliseChannelOverride(
  patch: BhavinChannelOverride,
): BhavinChannelOverride {
  const out: BhavinChannelOverride = {};
  const name = (patch.name ?? "").trim();
  if (name) out.name = name.slice(0, 48);
  const logo = (patch.logo ?? "").trim();
  if (logo && /^https?:\/\//i.test(logo)) out.logo = logo;
  const num = Number(patch.num);
  if (Number.isFinite(num) && num > 0) out.num = Math.round(num);
  return out;
}

export function setChannelOverride(
  map: BhavinChannelOverrideMap,
  id: string,
  patch: BhavinChannelOverride,
): BhavinChannelOverrideMap {
  if (!id) return map;
  const next = normaliseChannelOverride(patch);
  if (Object.keys(next).length === 0) {
    if (!(id in map)) return map;
    const copy = { ...map };
    delete copy[id];
    return copy;
  }
  return { ...map, [id]: next };
}

export function applyChannelOverrides(
  channels: BhavinIptvChannel[],
  overrides: BhavinChannelOverrideMap,
): BhavinIptvChannel[] {
  if (!overrides || Object.keys(overrides).length === 0) return channels;
  return channels.map((c) => {
    const o = overrides[c.id];
    if (!o) return c;
    return {
      ...c,
      ...(o.name ? { name: o.name } : {}),
      ...(o.num ? { num: o.num } : {}),
      ...(o.logo ? { logo: o.logo } : {}),
    };
  });
}
