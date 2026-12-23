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
