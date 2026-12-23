import axios from "axios";
import type {
  BhavinIptvChannel,
  BhavinIptvGroup,
} from "@/services/bhavinMediaHub";

const STALKER_UA =
  "Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) Qt/4.7.0 Safari/533.3";

export function normaliseStalkerMac(raw: string): string | null {
  const hex = (raw ?? "").replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{2}/g)?.join(":") ?? null;
}

export function normaliseStalkerPortalUrl(raw: string): string | null {
  let s = (raw ?? "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname || /\s/.test(s)) return null;
    let path = u.pathname.replace(/\/+$/, "");
    path = path.replace(/\/(?:portal\.php|c|stalker_portal)$/i, "");
    return `${u.protocol}//${u.host}${path}`;
  } catch {
    return null;
  }
}

export function buildStalkerHeaders(mac: string): Record<string, string> {
  return {
    "User-Agent": STALKER_UA,
    Cookie: `mac=${mac}; stb_lang=en; timezone=Europe/London`,
  };
}

export function parseStalkerToken(data: unknown): string | null {
  const js = (data as { js?: unknown })?.js;
  const token =
    typeof js === "string"
      ? null
      : ((js as { token?: unknown } | undefined)?.token ??
        (data as { token?: unknown })?.token);
  return typeof token === "string" && token.trim() ? token.trim() : null;
}

export function parseStalkerGenres(data: unknown): Record<string, string> {
  const js = (data as { js?: unknown })?.js;
  const list = Array.isArray(js) ? js : Array.isArray(data) ? data : [];
  const out: Record<string, string> = {};
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { id?: unknown; title?: unknown; name?: unknown };
    const id = rec.id != null ? String(rec.id) : "";
    const title = String(rec.title ?? rec.name ?? "").trim();
    if (id && title) out[id] = title;
  }
  return out;
}

export function parseStalkerCreateLink(data: unknown): string | null {
  const js = (data as { js?: unknown })?.js;
  const cmd =
    js && typeof js === "object"
      ? (js as { cmd?: unknown }).cmd
      : (data as { cmd?: unknown })?.cmd;
  if (typeof cmd !== "string") return null;
  const match = cmd.match(/https?:\/\/[^\s"']+/i);
  return match ? match[0] : null;
}

export function buildStalkerPseudoUrl(portalUrl: string, cmd: string): string {
  const params = new URLSearchParams({ portal: portalUrl, cmd });
  return `stalker://play?${params.toString()}`;
}

export function parseStalkerPseudoUrl(
  url: string,
): { portal: string; cmd: string } | null {
  if (!url.startsWith("stalker://play?")) return null;
  try {
    const params = new URL(url).searchParams;
    const portal = params.get("portal") ?? "";
    const cmd = params.get("cmd") ?? "";
    if (!portal || !cmd) return null;
    return { portal, cmd };
  } catch {
    return null;
  }
}

function resolveLogo(portalUrl: string, logo: string): string {
  const raw = (logo ?? "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${portalUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export function parseStalkerChannelList(
  data: unknown,
  opts: { portalUrl: string; genres?: Record<string, string> },
): { channels: BhavinIptvChannel[]; groups: BhavinIptvGroup[] } {
  const js = (data as { js?: unknown })?.js;
  const rawList = Array.isArray((js as { data?: unknown })?.data)
    ? ((js as { data: unknown[] }).data as unknown[])
    : Array.isArray(js)
      ? (js as unknown[])
      : Array.isArray(data)
        ? (data as unknown[])
        : [];
  const genres = opts.genres ?? {};
  const byId = new Map<string, BhavinIptvChannel>();
  let fallbackNum = 0;
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawId = rec.id != null ? String(rec.id) : "";
    const name = String(rec.name ?? "").trim();
    const cmd = String(rec.cmd ?? "").trim();
    if (!rawId || !name || !cmd) continue;
    const genreId = rec.tv_genre_id != null ? String(rec.tv_genre_id) : "";
    const group = genres[genreId] || "Stalker";
    const num = Number(rec.number);
    fallbackNum += 1;
    const id = `stalker_${rawId}`;
    if (byId.has(id)) continue;
    byId.set(id, {
      id,
      num: Number.isFinite(num) && num > 0 ? num : fallbackNum,
      name,
      group,
      logo: resolveLogo(opts.portalUrl, String(rec.logo ?? "")),
      tvgId: String(rec.xmltv_id ?? ""),
      quality: "",
      streams: [
        {
          url: buildStalkerPseudoUrl(opts.portalUrl, cmd),
          label: "Stalker Portal",
          quality: "",
          isPrimary: true,
        },
      ],
      backupCount: 0,
    });
  }
  const channels = [...byId.values()];
  const counts = new Map<string, number>();
  for (const c of channels) {
    counts.set(c.group, (counts.get(c.group) ?? 0) + 1);
  }
  const groups = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { channels, groups };
}

interface StalkerSession {
  token: string;
  mac: string;
  at: number;
}

const sessions = new Map<string, StalkerSession>();

async function stalkerHandshake(
  portal: string,
  mac: string,
): Promise<string | null> {
  try {
    const { data } = await axios.get(`${portal}/portal.php`, {
      params: {
        type: "stb",
        action: "handshake",
        token: "",
        JsHttpRequest: "1-xml",
      },
      headers: buildStalkerHeaders(mac),
      timeout: 10000,
    });
    return parseStalkerToken(data);
  } catch {
    return null;
  }
}

export async function fetchStalkerPortal(
  portalUrlInput: string,
  macInput: string,
): Promise<{
  ok: boolean;
  channels?: BhavinIptvChannel[];
  groups?: BhavinIptvGroup[];
  error?: string;
}> {
  const portal = normaliseStalkerPortalUrl(portalUrlInput);
  const mac = normaliseStalkerMac(macInput);
  if (!portal) return { ok: false, error: "Enter a valid portal URL." };
  if (!mac) return { ok: false, error: "Enter a valid MAC address." };
  const token = await stalkerHandshake(portal, mac);
  if (!token) return { ok: false, error: "Portal handshake failed." };
  const headers = {
    ...buildStalkerHeaders(mac),
    Authorization: `Bearer ${token}`,
  };
  await axios
    .get(`${portal}/portal.php`, {
      params: {
        type: "stb",
        action: "get_profile",
        hd: "1",
        JsHttpRequest: "1-xml",
      },
      headers,
      timeout: 10000,
    })
    .catch(() => null);
  const genresRsp = await axios
    .get(`${portal}/portal.php`, {
      params: { type: "itv", action: "get_genres", JsHttpRequest: "1-xml" },
      headers,
      timeout: 10000,
    })
    .catch(() => null);
  try {
    const { data } = await axios.get(`${portal}/portal.php`, {
      params: {
        type: "itv",
        action: "get_all_channels",
        JsHttpRequest: "1-xml",
      },
      headers,
      timeout: 20000,
    });
    const parsed = parseStalkerChannelList(data, {
      portalUrl: portal,
      genres: parseStalkerGenres(genresRsp?.data),
    });
    if (parsed.channels.length === 0) {
      return { ok: false, error: "Portal returned no channels." };
    }
    sessions.set(portal, { token, mac, at: Date.now() });
    return { ok: true, channels: parsed.channels, groups: parsed.groups };
  } catch {
    return { ok: false, error: "Could not load channels from the portal." };
  }
}

export async function resolveStalkerStreamUrl(
  pseudoUrl: string,
  macInput: string,
): Promise<string | null> {
  const parsed = parseStalkerPseudoUrl(pseudoUrl);
  const mac = normaliseStalkerMac(macInput);
  if (!parsed || !mac) return null;
  let token = sessions.get(parsed.portal)?.token ?? null;
  if (!token) {
    token = await stalkerHandshake(parsed.portal, mac);
    if (!token) return null;
    sessions.set(parsed.portal, { token, mac, at: Date.now() });
  }
  try {
    const { data } = await axios.get(`${parsed.portal}/portal.php`, {
      params: {
        type: "itv",
        action: "create_link",
        cmd: parsed.cmd,
        series: "",
        forced_storage: "",
        disable_ad: "0",
        download: "0",
        JsHttpRequest: "1-xml",
      },
      headers: {
        ...buildStalkerHeaders(mac),
        Authorization: `Bearer ${token}`,
      },
      timeout: 10000,
    });
    return parseStalkerCreateLink(data);
  } catch {
    return null;
  }
}
