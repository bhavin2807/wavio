import axios from "axios";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import type { BhavinAiMix } from "@/services/bhavinAi";
import { getBhavinMaSession } from "@/services/bhavinMa";
import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";

export interface BhavinSportsMatchedChannel {
  id: string;
  name: string;
  group: string;
  quality: string;
  backupCount: number;
  matchTag: string;
  nowTitle: string;
  streamUrl: string;
}

export interface BhavinHighlightVideo {
  ytId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  official: boolean;
  thumbnail: string;
}

export interface BhavinSmartTubeSegment {
  category: string;
  start: number;
  end: number;
}

export interface BhavinSmartTubeInfo {
  ok: boolean;
  videoId: string;
  segments: BhavinSmartTubeSegment[];
  ryd: {
    likes?: number;
    dislikes?: number;
    rating?: number;
    viewCount?: number;
  };
  dearrowTitle: string;
}

export interface BhavinSportsEvent {
  id: string;
  leagueId: string;
  leagueName: string;
  sport: string;
  name: string;
  status: "in" | "pre" | "post";
  statusText: string;
  startTime: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: string;
  awayScore: string;
  homeLogo: string;
  awayLogo: string;
  broadcasts: string[];
  channels: BhavinSportsMatchedChannel[];
  highlightQuery: string;
}

export interface BhavinSportsTableRow {
  group: string;
  rank: string;
  team: string;
  logo: string;
  played: string;
  wins: string;
  draws: string;
  losses: string;
  gd: string;
  points: string;
}

export interface BhavinSongDnaData {
  ok: boolean;
  title: string;
  artist: string;
  album: string;
  releaseDate: string;
  label: string;
  isrc: string;
  songwriters: string[];
  producers: string[];
  performers: string[];
  genres: string[];
  linerNotes: string;
  artistBio: string;
  xrayFacts: string[];
}

export interface BhavinJamTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  url?: string;
  addedBy?: string;
}

export interface BhavinJamRoomState {
  ok: boolean;
  code: string;
  host: string;
  track: BhavinJamTrack | null;
  positionMs: number;
  isPlaying: boolean;
  queue: BhavinJamTrack[];
  listeners: string[];
  updatedAt: number;
}

export interface BhavinAiDjResponse {
  ok: boolean;
  djIntro: string;
  vibe: string;
  mix: BhavinAiMix;
}

export const BHAVIN_SPORTS_LEAGUES: {
  id: string;
  label: string;
  sport: string;
  espn?: string;
  hasTable: boolean;
  keywords: string[];
}[] = [
  {
    id: "all",
    label: "All Sports",
    sport: "all",
    hasTable: false,
    keywords: [],
  },
  {
    id: "cricket",
    label: "Cricket",
    sport: "cricket",
    hasTable: false,
    keywords: [
      "cricket",
      "star sports",
      "willow",
      "sky sports cricket",
      "sony ten",
      "sony sports",
      "ptv sports",
      "a sports",
    ],
  },
  {
    id: "soccer/eng.1",
    label: "Premier League",
    sport: "football",
    espn: "soccer/eng.1",
    hasTable: true,
    keywords: [
      "sky sports premier",
      "sky sports main",
      "tnt sports",
      "usa network",
      "peacock",
      "bein",
      "star sports select",
      "supersport premier",
    ],
  },
  {
    id: "soccer/uefa.champions",
    label: "UCL",
    sport: "football",
    espn: "soccer/uefa.champions",
    hasTable: true,
    keywords: [
      "tnt sports",
      "cbs sports",
      "paramount",
      "sony ten",
      "sony sports",
      "bein",
      "dazn",
    ],
  },
  {
    id: "soccer/esp.1",
    label: "LaLiga",
    sport: "football",
    espn: "soccer/esp.1",
    hasTable: true,
    keywords: ["laliga", "premier sports", "espn", "bein", "dazn"],
  },
  {
    id: "soccer/ita.1",
    label: "Serie A",
    sport: "football",
    espn: "soccer/ita.1",
    hasTable: true,
    keywords: ["tnt sports", "paramount", "bein", "dazn"],
  },
  {
    id: "basketball/nba",
    label: "NBA",
    sport: "basketball",
    espn: "basketball/nba",
    hasTable: true,
    keywords: [
      "nba",
      "tnt",
      "espn",
      "abc",
      "sky sports arena",
      "sky sports mix",
    ],
  },
  {
    id: "football/nfl",
    label: "NFL",
    sport: "american_football",
    espn: "football/nfl",
    hasTable: true,
    keywords: ["nfl", "sky sports nfl", "espn", "fox", "cbs", "nbc", "redzone"],
  },
  {
    id: "hockey/nhl",
    label: "NHL",
    sport: "hockey",
    espn: "hockey/nhl",
    hasTable: true,
    keywords: ["nhl", "espn", "tnt", "sportsnet", "tsn", "viaplay"],
  },
  {
    id: "racing/f1",
    label: "F1",
    sport: "racing",
    espn: "racing/f1",
    hasTable: false,
    keywords: ["sky sports f1", "f1", "espn", "bein"],
  },
  {
    id: "mma/ufc",
    label: "UFC",
    sport: "mma",
    espn: "mma/ufc",
    hasTable: false,
    keywords: ["ufc", "tnt sports", "espn", "sony ten", "sony sports", "ppv"],
  },
];

const BROADCAST_ALIASES: Record<string, string[]> = {
  sky: ["sky sports"],
  tnt: ["tnt sports", "bt sport"],
  espn: ["espn"],
  nbc: ["nbc", "usa network", "peacock"],
  fox: ["fox", "fs1", "fs2"],
  cbs: ["cbs", "paramount"],
  abc: ["abc"],
  bein: ["bein"],
  dazn: ["dazn"],
  star: ["star sports"],
  sony: ["sony ten", "sony sports"],
  willow: ["willow"],
  premier: ["premier sports", "viaplay"],
  supersport: ["supersport"],
};

const NON_SPORTS_BLACKLIST = [
  "aapka colors",
  "colors",
  "india today",
  "india tv",
  "dd national",
  "aaj tak",
  "abp ",
  "ndtv",
  "zee ",
  "star plus",
  "star gold",
  "star bharat",
  "sony max",
  "sony sab",
  "sony pal",
  "sony pix",
  "sony set",
  "sony yay",
  "sky cinema",
  "sky news",
  "sky arts",
  "sky witness",
  "sky atlantic",
  "sky comedy",
  "fox news",
  "fox business",
  "cbs news",
  "nbc news",
  "abc news",
  "cnn",
  "bbc news",
  "msnbc",
  "cnbc",
  "al jazeera",
  "gb news",
  "newsnation",
  "news nation",
  "paramount",
  "cinema",
  "movie",
  "movies",
  "film",
  "drama",
  "comedy",
  "kids",
  "cartoon",
  "music",
  "mtv",
  "vh1",
  "discovery",
  "history",
  "nat geo",
  "tlc",
  "food",
  "travel",
  "crime",
  "documentar",
  "bhajan",
  "sanskar",
  "aastha",
  "bhojpuri",
  "kannada",
  "gujarati",
  "hindi - ",
  "news 24",
  "news18",
  "republic ",
  "times now",
];

const SPORTS_NAME_SIGNALS = [
  "sky sports",
  "tnt sport",
  "bt sport",
  "star sports",
  "sony sports",
  "sony ten",
  "sports18",
  "willow",
  "astro cricket",
  "espn",
  "bein",
  "dazn",
  "supersport",
  "premier sports",
  "eurosport",
  "ufc",
  "f1 tv",
  "formula 1",
  "apple f1",
  "epl -",
  "nba",
  "nfl",
  "nhl",
  "mlb",
  "mutv",
  "lfctv",
  "fancode",
  "a sports",
  "ptv sports",
  "fox sports",
  "fs1",
  "fs2",
  "cbs sports",
  "nbc sports",
  "tsn",
  "sportsnet",
  "optus sport",
  "hub premier",
  "viaplay sport",
  "ten sports",
  "fight pass",
  "ppv - ufc",
];

const TEAM_STOPWORDS = new Set([
  "india",
  "south",
  "north",
  "east",
  "west",
  "united",
  "city",
  "women",
  "mens",
  "club",
  "team",
  "real",
  "inter",
  "state",
  "national",
  "athletic",
  "sporting",
  "royal",
  "super",
  "kings",
  "stars",
  "lions",
  "tigers",
  "eagles",
  "wolves",
  "county",
  "town",
]);

const SPORT_STRICT_ALLOW: Record<string, string[]> = {
  cricket: [
    "cricket",
    "willow",
    "star sports",
    "astro cricket",
    "sony sports",
    "sony ten",
    "sports18",
    "tnt sport",
    "sky sports main",
    "supersport",
    "ptv sports",
    "a sports",
    "fancode",
  ],
  football: [
    "sky sports premier",
    "sky sports football",
    "sky sports main",
    "sky sports+",
    "tnt sport",
    "epl -",
    "premier sports",
    "supersport",
    "bein",
    "dazn",
    "star sports select",
    "sony sports",
    "sony ten",
    "mutv",
    "lfctv",
    "eurosport",
    "espn",
    "hub premier",
  ],
  racing: [
    "sky sports f1",
    "formula 1",
    "f1 tv",
    "f1 -",
    "apple f1",
    "sky sports main",
    "espn",
  ],
  mma: [
    "ufc",
    "ppv - ufc",
    "fight pass",
    "tnt sport",
    "espn",
    "sony ten",
    "sony sports",
  ],
  basketball: [
    "nba",
    "espn",
    "tnt sport",
    "sky sports arena",
    "sky sports mix",
    "sky sports main",
    "sky sports+",
  ],
  american_football: [
    "nfl",
    "redzone",
    "sky sports nfl",
    "sky sports main",
    "espn",
    "fox sports",
    "fs1",
    "cbs sports",
  ],
  hockey: ["nhl", "espn", "tnt sport", "premier sports", "sportsnet", "tsn"],
  baseball: ["mlb", "espn", "tnt sport", "fox sports", "fs1"],
};

const WRONG_SPORT_TOKENS: Record<string, string[]> = {
  cricket: [
    "ufc",
    "f1",
    "formula 1",
    "nfl",
    "nba",
    "nhl",
    "mlb",
    "mutv",
    "epl -",
    "racing",
    "football",
    "golf",
    "tennis",
    "acc network",
    "sec network",
    "deportes",
  ],
  football: [
    "cricket",
    "willow",
    "ufc",
    "f1",
    "formula 1",
    "nfl",
    "nba",
    "nhl",
    "mlb",
    "racing",
    "golf",
    "acc network",
    "sec network",
  ],
  racing: [
    "cricket",
    "willow",
    "ufc",
    "football",
    "epl -",
    "mutv",
    "nfl",
    "nba",
    "nhl",
    "mlb",
    "tennis",
    "golf",
  ],
  mma: [
    "cricket",
    "willow",
    "f1",
    "formula 1",
    "football",
    "epl -",
    "mutv",
    "racing",
    "golf",
    "tennis",
  ],
  basketball: [
    "cricket",
    "willow",
    "ufc",
    "f1",
    "formula 1",
    "epl -",
    "mutv",
    "racing",
    "golf",
  ],
  american_football: [
    "cricket",
    "willow",
    "ufc",
    "f1",
    "formula 1",
    "epl -",
    "mutv",
    "racing",
  ],
};

function isTrueSportsChannel(ch: BhavinIptvChannel): boolean {
  const cnameL = ch.name.toLowerCase();
  const cgroupL = (ch.group || "").toLowerCase();
  const isSportNews =
    cnameL.includes("espn news") || cnameL.includes("sky sports news");
  if (!isSportNews) {
    if (NON_SPORTS_BLACKLIST.some((bad) => cnameL.includes(bad))) return false;
    if (
      /news|movie|entertainment|documentar|music|kids|hindi|gujarati|kannada|bhojpuri|bihari/i.test(
        cgroupL,
      ) &&
      !SPORTS_NAME_SIGNALS.some((sig) => cnameL.includes(sig))
    ) {
      return false;
    }
  }
  if (/sport|cricket|acestream/i.test(cgroupL)) return true;
  return SPORTS_NAME_SIGNALS.some((sig) => cnameL.includes(sig));
}

export function matchIptvChannelsForGame(
  channels: BhavinIptvChannel[],
  home: string,
  away: string,
  broadcasts: string[],
  leagueKeywords: string[],
  sport = "",
): BhavinSportsMatchedChannel[] {
  const homeL = home.toLowerCase().trim();
  const awayL = away.toLowerCase().trim();
  const homeToks = homeL
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !TEAM_STOPWORDS.has(t));
  const awayToks = awayL
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !TEAM_STOPWORDS.has(t));

  const strictAllow = SPORT_STRICT_ALLOW[sport.toLowerCase()] ?? [];
  const wrongToks = WRONG_SPORT_TOKENS[sport.toLowerCase()] ?? [];

  const bcastTerms: string[] = [];
  for (const b of broadcasts) {
    const bl = b.toLowerCase().trim();
    if (!bl) continue;
    if (bl === "fox" || bl === "cbs" || bl === "nbc" || bl === "abc") {
      bcastTerms.push(`${bl} sports`);
    } else {
      bcastTerms.push(bl);
      for (const [k, vals] of Object.entries(BROADCAST_ALIASES)) {
        if (bl.includes(k) && !["fox", "cbs", "nbc", "abc"].includes(k)) {
          bcastTerms.push(...vals);
        }
      }
    }
  }

  const scored: { score: number; tag: string; ch: BhavinIptvChannel }[] = [];
  for (const ch of channels) {
    if (!isTrueSportsChannel(ch)) continue;
    const cnameL = ch.name.toLowerCase();
    if (wrongToks.some((wt) => cnameL.includes(wt))) continue;
    const epgText =
      `${ch.now?.title ?? ""} ${ch.next?.title ?? ""}`.toLowerCase();
    let score = 0;
    let tag = "";

    const hHit =
      (homeL.length >= 4 && epgText.includes(homeL)) ||
      homeToks.some((t) => epgText.includes(t));
    const aHit =
      (awayL.length >= 4 && epgText.includes(awayL)) ||
      awayToks.some((t) => epgText.includes(t));

    if (hHit && aHit) {
      score += 140;
      tag = "LIVE EPG MATCH";
    } else if (
      (homeL.length >= 5 && cnameL.includes(homeL)) ||
      (awayL.length >= 5 && cnameL.includes(awayL))
    ) {
      score += 120;
      tag = "TEAM CHANNEL";
    } else if (
      (hHit || aHit) &&
      (!sport ||
        epgText.includes(sport.toLowerCase()) ||
        strictAllow.some((k) => cnameL.includes(k)))
    ) {
      score += 75;
      tag = "SHOWING IT";
    }

    if (bcastTerms.some((bt) => cnameL.includes(bt))) {
      score += 50;
      if (!tag) tag = "OFFICIAL CHANNEL";
    }

    if (strictAllow.some((kw) => cnameL.includes(kw))) {
      score += 32;
      if (!tag) tag = "SPORTS FEED";
    } else if (leagueKeywords.some((kw) => cnameL.includes(kw))) {
      score += 20;
      if (!tag) tag = "SPORTS FEED";
    }

    if (score > 0 && tag) {
      if (/4K|UHD/i.test(ch.quality)) score += 8;
      else if (/FHD|1080/i.test(ch.quality)) score += 5;
      score += Math.min(4, ch.backupCount ?? 0);
      scored.push({ score, tag, ch });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: BhavinSportsMatchedChannel[] = [];
  for (const item of scored) {
    const nk = item.ch.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (seen.has(nk)) continue;
    seen.add(nk);
    out.push({
      id: item.ch.id,
      name: item.ch.name,
      group: item.ch.group,
      quality: item.ch.quality || "HD",
      backupCount: item.ch.backupCount || 0,
      matchTag: item.tag,
      nowTitle: item.ch.now?.title ?? "",
      streamUrl: item.ch.streams[0]?.url ?? "",
    });
    if (out.length >= 6) break;
  }
  return out;
}

function formatEspnDateParam(dayOffset: number): string {
  const dt = new Date(Date.now() + dayOffset * 86400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

async function fetchEspnLeagueClient(
  leagueCfg: (typeof BHAVIN_SPORTS_LEAGUES)[number],
  dayOffset: number,
  channels: BhavinIptvChannel[],
): Promise<BhavinSportsEvent[]> {
  if (!leagueCfg.espn) return [];
  const dateSuffix =
    dayOffset !== 0 ? `?dates=${formatEspnDateParam(dayOffset)}` : "";
  const url = `https://site.api.espn.com/apis/site/v2/sports/${leagueCfg.espn}/scoreboard${dateSuffix}`;
  try {
    const rsp = await axios.get<{ events?: Record<string, unknown>[] }>(url, {
      timeout: 8000,
    });
    const rawEvents = rsp.data?.events ?? [];
    return rawEvents.slice(0, 20).map((ev) => {
      const comps =
        (ev.competitions as Record<string, unknown>[] | undefined) ?? [];
      const comp = comps[0] ?? {};
      const competitors =
        (comp.competitors as Record<string, unknown>[] | undefined) ?? [];
      const home =
        competitors.find((c) => c.homeAway === "home") ?? competitors[0] ?? {};
      const away =
        competitors.find((c) => c.homeAway === "away") ?? competitors[1] ?? {};
      const homeTeam =
        ((home.team ?? home.athlete) as Record<string, unknown> | undefined) ??
        {};
      const awayTeam =
        ((away.team ?? away.athlete) as Record<string, unknown> | undefined) ??
        {};

      const hName = String(
        homeTeam.shortDisplayName ||
          homeTeam.displayName ||
          ev.shortName ||
          ev.name ||
          "",
      );
      const aName = String(
        awayTeam.shortDisplayName || awayTeam.displayName || "",
      );
      const stObj = (ev.status as Record<string, unknown> | undefined) ?? {};
      const stType = (stObj.type as Record<string, unknown> | undefined) ?? {};
      const rawState = String(stType.state || "pre");
      const status: "in" | "pre" | "post" =
        rawState === "in" || rawState === "post" ? rawState : "pre";
      const statusText = String(stType.shortDetail || stType.detail || "");

      const broadcasts: string[] = [];
      const geoB =
        (comp.geoBroadcasts as Record<string, unknown>[] | undefined) ?? [];
      for (const gb of geoB) {
        const media = (gb.media as Record<string, unknown> | undefined) ?? {};
        const nm = String(media.shortName || "");
        if (nm && !broadcasts.includes(nm)) broadcasts.push(nm);
      }
      const bList =
        (comp.broadcasts as Record<string, unknown>[] | undefined) ?? [];
      for (const b of bList) {
        const names = (b.names as string[] | undefined) ?? [];
        for (const nm of names) {
          if (nm && !broadcasts.includes(nm)) broadcasts.push(nm);
        }
      }

      const evName = String(ev.name || `${hName} vs ${aName}`);
      const hFlag =
        (homeTeam.flag as Record<string, unknown> | undefined) ?? {};
      const aFlag =
        (awayTeam.flag as Record<string, unknown> | undefined) ?? {};
      return {
        id: String(ev.id || `${leagueCfg.id}_${hName}_${aName}`),
        leagueId: leagueCfg.id,
        leagueName: leagueCfg.label,
        sport: leagueCfg.sport,
        name: evName,
        status,
        statusText,
        startTime: String(ev.date || ""),
        homeTeam: hName,
        awayTeam: aName,
        homeScore: String(home.score ?? ""),
        awayScore: String(away.score ?? ""),
        homeLogo: String(homeTeam.logo || hFlag.href || ""),
        awayLogo: String(awayTeam.logo || aFlag.href || ""),
        broadcasts: broadcasts.slice(0, 4),
        channels: matchIptvChannelsForGame(
          channels,
          hName,
          aName,
          broadcasts,
          leagueCfg.keywords,
          leagueCfg.sport,
        ),
        highlightQuery: `${evName} ${leagueCfg.label} highlights`,
      };
    });
  } catch {
    return [];
  }
}

export async function fetchBhavinSportsHub(
  leagueId: string,
  dayOffset: number,
  channels: BhavinIptvChannel[],
): Promise<BhavinSportsEvent[]> {
  const tasks: Promise<BhavinSportsEvent[]>[] = [];

  // 1. Live Cricket from VPS 1 Cricinfo RSS bridge (instant & pre-matched!)
  if ((leagueId === "all" || leagueId === "cricket") && dayOffset === 0) {
    tasks.push(
      (async () => {
        try {
          const session = await getBhavinMaSession();
          if (!session?.token) return [];
          const rsp = await axios.get<{ events?: BhavinSportsEvent[] }>(
            `${BHAVIN_MA_SUBSONIC_URL}/bhavin/sports`,
            {
              headers: { Authorization: `Bearer ${session.token}` },
              params: { league: "cricket", day: 0 },
              timeout: 8000,
            },
          );
          return rsp.data?.events ?? [];
        } catch {
          return [];
        }
      })(),
    );
  }

  // 2. Live Football, NBA, NFL, NHL, F1, UFC directly from ESPN public API (residential IP = 0 blocking!)
  const espnTargets =
    leagueId === "all"
      ? BHAVIN_SPORTS_LEAGUES.filter((l) => Boolean(l.espn))
      : BHAVIN_SPORTS_LEAGUES.filter(
          (l) => l.id === leagueId && Boolean(l.espn),
        );

  for (const lg of espnTargets) {
    tasks.push(fetchEspnLeagueClient(lg, dayOffset, channels));
  }

  const batches = await Promise.all(tasks);
  const all = batches.flat();
  const rank: Record<string, number> = { in: 0, pre: 1, post: 2 };
  all.sort((a, b) => {
    const r = (rank[a.status] ?? 1) - (rank[b.status] ?? 1);
    if (r !== 0) return r;
    return a.startTime.localeCompare(b.startTime);
  });
  return all;
}

export async function fetchBhavinSportsTable(
  leagueId: string,
): Promise<{ title: string; rows: BhavinSportsTableRow[] }> {
  try {
    const rsp = await axios.get<Record<string, unknown>>(
      `https://site.api.espn.com/apis/v2/sports/${leagueId}/standings`,
      { timeout: 8000 },
    );
    const data = rsp.data ?? {};
    const title = String(data.name || leagueId);
    const groups = (data.children as Record<string, unknown>[] | undefined) ?? [
      data,
    ];
    const rows: BhavinSportsTableRow[] = [];

    for (const grp of groups) {
      const gname = String(grp.name || "");
      const standings =
        (grp.standings as Record<string, unknown> | undefined) ?? {};
      const entries =
        (standings.entries as Record<string, unknown>[] | undefined) ?? [];

      const parsed = entries.map((ent, idx) => {
        const tm = (ent.team as Record<string, unknown> | undefined) ?? {};
        const logos = (tm.logos as Record<string, unknown>[] | undefined) ?? [];
        const statsArr =
          (ent.stats as Record<string, unknown>[] | undefined) ?? [];
        const stats: Record<string, string> = {};
        const statNums: Record<string, number> = {};
        for (const s of statsArr) {
          const nm = String(s.name || "");
          if (nm) {
            stats[nm] = String(s.displayValue ?? s.value ?? "");
            statNums[nm] = Number(s.value ?? 0);
          }
        }
        return {
          sortRank: statNums.rank ?? 0,
          sortWinPct: statNums.winPercent ?? 0,
          row: {
            group: gname,
            rank: stats.rank || String(idx + 1),
            team: String(tm.shortDisplayName || tm.displayName || ""),
            logo: String(logos[0]?.href || ""),
            played: stats.gamesPlayed || stats.games || "",
            wins: stats.wins || "",
            draws: stats.ties || stats.draws || "",
            losses: stats.losses || "",
            gd: stats.pointDifferential || stats.differential || "",
            points: stats.points || stats.winPercent || "",
          },
        };
      });

      // Sort by explicit rank if present, otherwise by winPercent descending (NBA/NFL/NHL)
      if (parsed.some((p) => p.sortRank > 0)) {
        parsed.sort((a, b) => a.sortRank - b.sortRank);
      } else if (parsed.some((p) => p.sortWinPct > 0)) {
        parsed.sort((a, b) => b.sortWinPct - a.sortWinPct);
        parsed.forEach((p, idx) => {
          p.row.rank = String(idx + 1);
        });
      }

      for (const p of parsed.slice(0, 24)) rows.push(p.row);
    }
    return { title, rows };
  } catch {
    return { title: leagueId, rows: [] };
  }
}

export async function fetchBhavinSongDna(params: {
  title: string;
  artist?: string;
  album?: string;
}): Promise<BhavinSongDnaData | null> {
  const session = await getBhavinMaSession();
  if (!session?.token || !params.title.trim()) return null;
  try {
    const rsp = await axios.get<BhavinSongDnaData>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/songdna`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
        params: {
          title: params.title,
          artist: params.artist ?? "",
          album: params.album ?? "",
        },
        timeout: 12000,
      },
    );
    return rsp.data?.ok ? rsp.data : null;
  } catch {
    return null;
  }
}

export async function createBhavinJam(
  track: BhavinJamTrack | null,
  positionMs = 0,
  isPlaying = true,
): Promise<{ code: string; host: string; shareUrl: string } | null> {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  try {
    const rsp = await axios.post<{
      ok: boolean;
      code: string;
      host: string;
      shareUrl: string;
    }>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/jam/create`,
      { track, positionMs, isPlaying },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 10000,
      },
    );
    return rsp.data?.ok ? rsp.data : null;
  } catch {
    return null;
  }
}

export async function fetchBhavinJam(
  code: string,
): Promise<BhavinJamRoomState | null> {
  const session = await getBhavinMaSession();
  if (!session?.token || !code.trim()) return null;
  try {
    const rsp = await axios.get<BhavinJamRoomState>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/jam/${encodeURIComponent(code.trim().toUpperCase())}`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 8000,
      },
    );
    return rsp.data?.ok ? rsp.data : null;
  } catch {
    return null;
  }
}

export async function syncBhavinJam(
  code: string,
  track: BhavinJamTrack | null,
  positionMs: number,
  isPlaying: boolean,
): Promise<boolean> {
  const session = await getBhavinMaSession();
  if (!session?.token || !code.trim()) return false;
  try {
    const rsp = await axios.post<{ ok: boolean }>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/jam/${encodeURIComponent(code.trim().toUpperCase())}/sync`,
      { track, positionMs, isPlaying },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 8000,
      },
    );
    return Boolean(rsp.data?.ok);
  } catch {
    return false;
  }
}

export async function addTrackToBhavinJam(
  code: string,
  track: BhavinJamTrack,
): Promise<BhavinJamTrack[] | null> {
  const session = await getBhavinMaSession();
  if (!session?.token || !code.trim()) return null;
  try {
    const rsp = await axios.post<{ ok: boolean; queue: BhavinJamTrack[] }>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/jam/${encodeURIComponent(code.trim().toUpperCase())}/queue`,
      { track },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 8000,
      },
    );
    return rsp.data?.ok ? rsp.data.queue : null;
  } catch {
    return null;
  }
}

const _highlightCache = new Map<
  string,
  { at: number; videos: BhavinHighlightVideo[] }
>();
const HIGHLIGHT_CACHE_TTL_MS = 10 * 60 * 1000;

export async function fetchBhavinSportsHighlight(
  query: string,
): Promise<BhavinHighlightVideo[]> {
  const q = query.trim();
  if (!q) return [];
  const cached = _highlightCache.get(q);
  if (cached && Date.now() - cached.at < HIGHLIGHT_CACHE_TTL_MS) {
    return cached.videos;
  }
  const session = await getBhavinMaSession();
  if (!session?.token) return [];
  try {
    const rsp = await axios.get<{
      ok: boolean;
      videos?: BhavinHighlightVideo[];
    }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/sports/highlight`, {
      headers: { Authorization: `Bearer ${session.token}` },
      params: { q },
      timeout: 8000,
    });
    const videos = rsp.data?.videos ?? [];
    if (videos.length > 0) {
      _highlightCache.set(q, { at: Date.now(), videos });
      if (_highlightCache.size > 40) {
        const first = _highlightCache.keys().next().value;
        if (first) _highlightCache.delete(first);
      }
    }
    return videos;
  } catch {
    return [];
  }
}

const _smartTubeInfoCache = new Map<
  string,
  { at: number; info: BhavinSmartTubeInfo }
>();
const SMARTTUBE_INFO_CACHE_TTL_MS = 10 * 60 * 1000;

export async function fetchBhavinSmartTubeInfo(
  videoId: string,
): Promise<BhavinSmartTubeInfo | null> {
  const id = videoId.trim();
  if (!id) return null;
  const cached = _smartTubeInfoCache.get(id);
  if (cached && Date.now() - cached.at < SMARTTUBE_INFO_CACHE_TTL_MS) {
    return cached.info;
  }
  try {
    const rsp = await axios.get<BhavinSmartTubeInfo>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/smarttube/info`,
      {
        params: { v: id },
        timeout: 6000,
      },
    );
    const info = rsp.data?.ok ? rsp.data : null;
    if (info) {
      _smartTubeInfoCache.set(id, { at: Date.now(), info });
      if (_smartTubeInfoCache.size > 60) {
        const first = _smartTubeInfoCache.keys().next().value;
        if (first) _smartTubeInfoCache.delete(first);
      }
    }
    return info;
  } catch {
    return null;
  }
}

export async function fetchBhavinAiDj(params: {
  vibe?: string;
  excludeIds?: string[];
  excludeArtists?: string[];
  langs?: string[];
}): Promise<BhavinAiDjResponse | null> {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  try {
    const rsp = await axios.post<BhavinAiDjResponse>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/ai-dj`,
      {
        vibe: params.vibe || "auto",
        excludeIds: params.excludeIds ?? [],
        excludeArtists: params.excludeArtists ?? [],
        langs: params.langs,
      },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 35000,
      },
    );
    return rsp.data?.ok ? rsp.data : null;
  } catch {
    return null;
  }
}
