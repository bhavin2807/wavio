import axios from "axios";
import type {
  BhavinEpgProgramme,
  BhavinIptvChannel,
} from "@/services/bhavinMediaHub";

export interface BhavinXmltvChannel {
  id: string;
  names: string[];
  icon?: string;
}

export interface BhavinXmltvProgramme {
  channel: string;
  start: number;
  stop: number;
  title: string;
  desc?: string;
}

export interface BhavinXmltvGuide {
  channels: BhavinXmltvChannel[];
  programmes: BhavinXmltvProgramme[];
}

export interface BhavinEpgIndex {
  byTvgId: Map<string, BhavinXmltvProgramme[]>;
  byName: Map<string, BhavinXmltvProgramme[]>;
}

const EPG_CACHE_TTL_MS = 30 * 60 * 1000;
const EPG_PAST_WINDOW_SEC = 3 * 24 * 3600;
const EPG_FUTURE_WINDOW_SEC = 7 * 24 * 3600;

let customEpgCache: {
  key: string;
  at: number;
  guide: BhavinXmltvGuide | null;
} | null = null;

function epgUrlsKey(urls: string[]): string {
  return urls
    .map((u) => u.trim())
    .filter(Boolean)
    .join("\n");
}

function safeFromCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      safeFromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      safeFromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => {
      if (name === "amp") return "&";
      if (name === "lt") return "<";
      if (name === "gt") return ">";
      if (name === "quot") return '"';
      return "'";
    })
    .trim();
}

/** XMLTV timestamps are UTC unless a `+HHMM` / `-HHMM` offset is given. */
export function parseXmltvTime(raw: string): number | null {
  const m =
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{2}:?\d{2}|Z)?/.exec(
      (raw ?? "").trim(),
    );
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? "0");
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  let ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const tz = m[7];
  if (tz && tz !== "Z") {
    const sign = tz.startsWith("-") ? -1 : 1;
    const digits = tz.slice(1).replace(":", "");
    const offMin =
      Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4) || "0");
    ms -= sign * offMin * 60 * 1000;
  }
  return Math.floor(ms / 1000);
}

function readXmlAttr(attrs: string, name: string): string {
  const m = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`,
    "i",
  ).exec(attrs);
  if (!m) return "";
  return decodeXmlEntities(m[2] ?? m[3] ?? "");
}

export function parseXmltv(xml: string): BhavinXmltvGuide {
  const channels: BhavinXmltvChannel[] = [];
  const programmes: BhavinXmltvProgramme[] = [];
  if (!xml) return { channels, programmes };

  const channelRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
  let cm: RegExpExecArray | null = channelRe.exec(xml);
  while (cm) {
    const attrs = cm[1] ?? "";
    const body = cm[2] ?? "";
    const id = readXmlAttr(attrs, "id");
    if (id) {
      const names: string[] = [];
      const nameRe = /<display-name\b[^>]*>([\s\S]*?)<\/display-name>/gi;
      let nm: RegExpExecArray | null = nameRe.exec(body);
      while (nm) {
        const label = decodeXmlEntities(nm[1] ?? "");
        if (label) names.push(label);
        nm = nameRe.exec(body);
      }
      const icon = readXmlAttr(attrs, "src");
      channels.push({ id, names, ...(icon ? { icon } : {}) });
    }
    cm = channelRe.exec(xml);
  }

  const progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  let pm: RegExpExecArray | null = progRe.exec(xml);
  while (pm) {
    const attrs = pm[1] ?? "";
    const body = pm[2] ?? "";
    const channel = readXmlAttr(attrs, "channel");
    const start = parseXmltvTime(readXmlAttr(attrs, "start"));
    const stop = parseXmltvTime(readXmlAttr(attrs, "stop"));
    if (channel && start != null && stop != null && stop > start) {
      const titleM = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body);
      const descM = /<desc\b[^>]*>([\s\S]*?)<\/desc>/i.exec(body);
      const title = titleM ? decodeXmlEntities(titleM[1] ?? "") : "";
      if (title) {
        const desc = descM ? decodeXmlEntities(descM[1] ?? "") : "";
        programmes.push({
          channel,
          start,
          stop,
          title,
          ...(desc ? { desc } : {}),
        });
      }
    }
    pm = progRe.exec(xml);
  }

  programmes.sort((a, b) => a.start - b.start);
  return { channels, programmes };
}

/** Lowercase, drop quality suffixes (HD/FHD/4K…), keep letters and digits. */
export function normaliseEpgName(value: string): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/\b(?:hd|fhd|uhd|4k|8k|sd|hq|hevc|raw)\b/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

export function normaliseEpgTvgId(value: string): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

function pushUnique(
  map: Map<string, BhavinXmltvProgramme[]>,
  key: string,
  list: BhavinXmltvProgramme[],
) {
  if (!key || map.has(key)) return;
  map.set(key, list);
}

export function buildEpgIndex(guide: BhavinXmltvGuide): BhavinEpgIndex {
  const byChannel = new Map<string, BhavinXmltvProgramme[]>();
  for (const p of guide.programmes) {
    const key = p.channel.trim().toLowerCase();
    if (!key) continue;
    const arr = byChannel.get(key);
    if (arr) arr.push(p);
    else byChannel.set(key, [p]);
  }
  const byTvgId = new Map<string, BhavinXmltvProgramme[]>();
  const byName = new Map<string, BhavinXmltvProgramme[]>();
  for (const ch of guide.channels) {
    const list = byChannel.get(ch.id.trim().toLowerCase());
    if (!list?.length) continue;
    pushUnique(byTvgId, normaliseEpgTvgId(ch.id), list);
    for (const name of [ch.id, ...ch.names]) {
      pushUnique(byName, normaliseEpgName(name), list);
    }
  }
  for (const [id, list] of byChannel) {
    pushUnique(byTvgId, normaliseEpgTvgId(id), list);
    pushUnique(byName, normaliseEpgName(id), list);
  }
  return { byTvgId, byName };
}

export function getProgrammesForChannel(
  index: BhavinEpgIndex,
  channel: Pick<BhavinIptvChannel, "name" | "tvgId"> & { id?: string },
): BhavinXmltvProgramme[] {
  const tvg = normaliseEpgTvgId(channel.tvgId ?? "");
  if (tvg) {
    const hit = index.byTvgId.get(tvg);
    if (hit?.length) return hit;
  }
  for (const candidate of [channel.name, channel.tvgId ?? ""]) {
    const key = normaliseEpgName(candidate);
    if (!key) continue;
    const hit = index.byName.get(key);
    if (hit?.length) return hit;
  }
  return [];
}

export function toEpgProgramme(
  p: BhavinXmltvProgramme,
  nowSec: number,
): BhavinEpgProgramme {
  const span = p.stop - p.start;
  const raw = span > 0 ? (nowSec - p.start) / span : 0;
  const isLive = p.start <= nowSec && nowSec < p.stop;
  return {
    title: p.title,
    start: p.start,
    stop: p.stop,
    ...(p.desc ? { desc: p.desc } : {}),
    ...(isLive
      ? { isLive: true, progress: Math.max(0, Math.min(1, raw)) }
      : {}),
  };
}

export function currentAndNextFromProgrammes(
  programmes: BhavinXmltvProgramme[],
  nowSec: number,
): { now: BhavinEpgProgramme | null; next: BhavinEpgProgramme | null } {
  let live: BhavinXmltvProgramme | null = null;
  let upcoming: BhavinXmltvProgramme | null = null;
  for (const p of programmes) {
    if (p.start <= nowSec && nowSec < p.stop) {
      if (!live || p.start > live.start) live = p;
    } else if (p.start > nowSec) {
      if (!upcoming || p.start < upcoming.start) upcoming = p;
    }
  }
  return {
    now: live ? toEpgProgramme(live, nowSec) : null,
    next: upcoming ? toEpgProgramme(upcoming, nowSec) : null,
  };
}

export function enrichChannelsWithCustomEpg(
  channels: BhavinIptvChannel[],
  guide: BhavinXmltvGuide,
  nowSec: number,
): { channels: BhavinIptvChannel[]; matched: number } {
  if (!guide.programmes.length) return { channels, matched: 0 };
  const index = buildEpgIndex(guide);
  let matched = 0;
  let changed = false;
  const next = channels.map((ch) => {
    const progs = getProgrammesForChannel(index, ch);
    if (!progs.length) return ch;
    matched += 1;
    const { now, next: upNext } = currentAndNextFromProgrammes(progs, nowSec);
    if (!now && !upNext) return ch;
    changed = true;
    return {
      ...ch,
      now: now ?? ch.now ?? null,
      next: upNext ?? ch.next ?? null,
    };
  });
  return { channels: changed ? next : channels, matched };
}

export function getChannelSchedule(
  index: BhavinEpgIndex,
  channel: Pick<BhavinIptvChannel, "name" | "tvgId"> & { id?: string },
  fromSec: number,
  toSec: number,
  nowSec: number,
): BhavinEpgProgramme[] {
  const progs = getProgrammesForChannel(index, channel);
  return progs
    .filter((p) => p.stop > fromSec && p.start < toSec)
    .map((p) => toEpgProgramme(p, nowSec));
}

export function getChannelProgrammesForModal(
  guide: BhavinXmltvGuide,
  channel: Pick<BhavinIptvChannel, "name" | "tvgId"> & { id?: string },
  nowSec: number,
  pastSec = 24 * 3600,
): BhavinEpgProgramme[] {
  const index = buildEpgIndex(guide);
  const progs = getProgrammesForChannel(index, channel);
  return progs
    .filter((p) => p.stop >= nowSec - pastSec)
    .map((p) => toEpgProgramme(p, nowSec));
}

export function getCachedCustomEpg(urls: string[]): BhavinXmltvGuide | null {
  const key = epgUrlsKey(urls);
  if (!key) return null;
  if (
    customEpgCache &&
    customEpgCache.key === key &&
    Date.now() - customEpgCache.at < EPG_CACHE_TTL_MS
  ) {
    return customEpgCache.guide;
  }
  return null;
}

/** Fetch and merge one or more XMLTV files. Fails soft: returns null. */
export async function fetchCustomEpg(
  urls: string[],
  force = false,
): Promise<BhavinXmltvGuide | null> {
  const clean = Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
  if (!clean.length) return null;
  const key = epgUrlsKey(clean);
  const cached = getCachedCustomEpg(clean);
  if (cached && !force) return cached;
  const results = await Promise.allSettled(
    clean.map(async (url) => {
      const rsp = await axios.get<string>(url, {
        responseType: "text",
        timeout: 25000,
        transformResponse: [(d) => d],
        headers: { Accept: "application/xml,text/xml,text/plain,*/*" },
      });
      return typeof rsp.data === "string" ? parseXmltv(rsp.data) : null;
    }),
  );
  const channels: BhavinXmltvChannel[] = [];
  const programmes: BhavinXmltvProgramme[] = [];
  for (const r of results) {
    if (r.status !== "fulfilled" || !r.value) continue;
    channels.push(...r.value.channels);
    programmes.push(...r.value.programmes);
  }
  const now = Math.floor(Date.now() / 1000);
  const kept = programmes
    .filter(
      (p) =>
        p.stop >= now - EPG_PAST_WINDOW_SEC &&
        p.start <= now + EPG_FUTURE_WINDOW_SEC,
    )
    .sort((a, b) => a.start - b.start);
  if (!channels.length && !kept.length) return null;
  const guide: BhavinXmltvGuide = { channels, programmes: kept };
  customEpgCache = { key, at: Date.now(), guide };
  return guide;
}
