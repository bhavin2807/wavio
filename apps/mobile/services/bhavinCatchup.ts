export interface BhavinCatchupChannel {
  id?: string;
  name?: string;
  tvgId?: string;
  streams?: { url: string }[];
  catchup?: string;
  catchupDays?: number;
  catchupSource?: string;
}

export interface BhavinCatchupProgramme {
  start: number;
  stop: number;
  title?: string;
}

export interface BhavinCatchupOptions {
  enabled?: boolean;
  maxDays?: number;
  nowSec?: number;
  xtreamHost?: string;
  xtreamUser?: string;
  xtreamPass?: string;
  template?: string;
}

export interface BhavinXtreamLive {
  origin: string;
  user: string;
  pass: string;
  streamId: string;
}

/** Extract host/user/pass/stream id from an Xtream `/live/user/pass/id.ts` URL. */
export function parseXtreamLiveUrl(rawUrl: string): BhavinXtreamLive | null {
  if (!rawUrl) return null;
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length < 4 || parts[0]?.toLowerCase() !== "live") return null;
  const user = decodeURIComponent(parts[1] ?? "");
  const pass = decodeURIComponent(parts[2] ?? "");
  const idPart = decodeURIComponent(parts[3] ?? "");
  if (!user || !pass || !idPart) return null;
  const streamId = idPart.replace(/\.(?:ts|m3u8|mp4)$/i, "");
  if (!streamId) return null;
  return { origin: u.origin, user, pass, streamId };
}

/** Xtream expects UTC `YYYY-MM-DD:HH-mm`. */
export function formatXtreamStart(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}:${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}`;
}

export function buildXtreamCatchupUrl(
  live: BhavinXtreamLive,
  startSec: number,
  stopSec: number,
): string {
  const minutes = Math.max(1, Math.ceil((stopSec - startSec) / 60));
  const origin = live.origin.replace(/\/+$/, "");
  return `${origin}/timeshift/${encodeURIComponent(live.user)}/${encodeURIComponent(live.pass)}/${minutes}/${formatXtreamStart(startSec)}/${encodeURIComponent(live.streamId)}.ts`;
}

export interface BhavinCatchupTemplateVars {
  origin?: string;
  user?: string;
  pass?: string;
  streamId?: string;
  start: number;
  end: number;
  durationMin: number;
  lutc?: number;
}

/**
 * M3U catch-up templates. Supported placeholders: {start} / {utc} (epoch
 * seconds), {end}, {lutc} (now), {startUtc} / {endUtc} (Xtream format),
 * {duration} (minutes), {streamId} / {id}, {user}, {pass}, {host}.
 */
export function expandBhavinCatchupTemplate(
  template: string,
  vars: BhavinCatchupTemplateVars,
): string {
  const startUtc = formatXtreamStart(vars.start);
  const endUtc = formatXtreamStart(vars.end);
  return template
    .replace(/\{(?:streamId|stream_id|id)\}/gi, (m) =>
      vars.streamId ? encodeURIComponent(vars.streamId) : m,
    )
    .replace(/\{(?:user|username)\}/gi, (m) =>
      vars.user ? encodeURIComponent(vars.user) : m,
    )
    .replace(/\{(?:pass|password)\}/gi, (m) =>
      vars.pass ? encodeURIComponent(vars.pass) : m,
    )
    .replace(/\{host\}/gi, vars.origin ?? "")
    .replace(/\{startUtc\}/gi, encodeURIComponent(startUtc))
    .replace(/\{endUtc\}/gi, encodeURIComponent(endUtc))
    .replace(/\{(?:start|utc)\}/gi, String(vars.start))
    .replace(/\{end\}/gi, String(vars.end))
    .replace(/\{lutc\}/gi, String(vars.lutc ?? Math.floor(Date.now() / 1000)))
    .replace(/\{duration\}/gi, String(vars.durationMin));
}

/**
 * Resolve a playable catch-up URL for a finished programme, or null when the
 * channel/programme has no usable catch-up path.
 */
export function resolveBhavinCatchupUrl(
  channel: BhavinCatchupChannel,
  programme: BhavinCatchupProgramme,
  opts: BhavinCatchupOptions = {},
): string | null {
  if (opts.enabled === false) return null;
  if (
    !programme ||
    !Number.isFinite(programme.start) ||
    !Number.isFinite(programme.stop) ||
    programme.stop <= programme.start
  ) {
    return null;
  }
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  if (programme.stop > nowSec + 60) return null;
  const maxDays = opts.maxDays && opts.maxDays > 0 ? opts.maxDays : 7;
  if ((nowSec - programme.stop) / 86400 > maxDays) return null;

  const catchupMode = (channel.catchup ?? "").trim().toLowerCase();
  if (catchupMode === "none" || catchupMode === "false") return null;
  if (channel.catchupDays === 0) return null;

  const streamUrls = (channel.streams ?? []).map((s) => s.url).filter(Boolean);
  let live: BhavinXtreamLive | null = null;
  for (const url of streamUrls) {
    live = parseXtreamLiveUrl(url);
    if (live) break;
  }
  const xtreamHost = (opts.xtreamHost ?? "").trim().replace(/\/+$/, "");
  const xtreamUser = (opts.xtreamUser ?? "").trim();
  const xtreamPass = (opts.xtreamPass ?? "").trim();
  const xtream: BhavinXtreamLive | null =
    live ??
    (xtreamHost && xtreamUser && xtreamPass
      ? {
          origin: xtreamHost,
          user: xtreamUser,
          pass: xtreamPass,
          streamId: "",
        }
      : null);

  const streamId = live?.streamId ?? "";
  const template =
    (channel.catchupSource ?? "").trim() || (opts.template ?? "").trim();
  if (template) {
    if (/\{(?:streamId|stream_id|id)\}/i.test(template) && !streamId) {
      return null;
    }
    const url = expandBhavinCatchupTemplate(template, {
      origin: xtream?.origin ?? live?.origin ?? "",
      user: xtream?.user ?? live?.user,
      pass: xtream?.pass ?? live?.pass,
      streamId: streamId || undefined,
      start: programme.start,
      end: programme.stop,
      durationMin: Math.max(
        1,
        Math.ceil((programme.stop - programme.start) / 60),
      ),
      lutc: nowSec,
    });
    return /^https?:\/\//i.test(url) ? url : null;
  }

  if (!xtream?.streamId) return null;
  return buildXtreamCatchupUrl(xtream, programme.start, programme.stop);
}
