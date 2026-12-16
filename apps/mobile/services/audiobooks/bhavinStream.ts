import axios from "axios";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import type {
  BookDetail,
  BookSummary,
  BookWindow,
  SearchResults,
  Shelf,
} from "@/services/audiobooks/types";
import type { AudiobookSnapshot } from "@/stores/audiobookProgress";

interface BhavinStreamBookRow {
  id: string;
  title: string;
  author: string;
  coverUrl?: string;
  duration?: number;
  publishedYear?: number | null;
  language?: string | null;
  description?: string | null;
  source?: string;
}

interface BhavinStreamBookDetail extends BhavinStreamBookRow {
  narrator?: string;
  genres?: string[];
  chapters?: Array<{ id: number; start: number; end: number; title: string }>;
  files?: Array<{
    index: number;
    ino: string;
    title: string;
    duration: number;
    startOffset: number;
    mimeType: string;
    streamUrl: string;
  }>;
}

const coverMap = new Map<string, string>();
const fileUrlMap = new Map<string, string>();

function rememberCover(id: string, url?: string | null) {
  if (id && url) coverMap.set(id, url);
}

export function bhavinAudiobookCoverUri(id: string): string | undefined {
  const hit = coverMap.get(id);
  if (hit) return hit;
  if (id.startsWith("bhv:ia:")) {
    return `https://archive.org/services/img/${encodeURIComponent(id.slice("bhv:ia:".length))}`;
  }
  return undefined;
}

export function resolveBhavinAudiobookFileUrl(
  itemId: string,
  ino: string,
): string | null {
  if (ino.startsWith("http://") || ino.startsWith("https://")) {
    return ino;
  }
  return fileUrlMap.get(`${itemId}|${ino}`) ?? null;
}

function toSummary(row: BhavinStreamBookRow): BookSummary {
  rememberCover(row.id, row.coverUrl);
  return {
    id: row.id,
    source: "bhavin",
    title: row.title,
    author: row.author || "Streaming Audiobook",
    hasCover: Boolean(row.coverUrl || row.id.startsWith("bhv:ia:")),
    duration: row.duration,
    publishedYear: row.publishedYear ?? undefined,
  };
}

export async function bhavinAudiobookSearch(
  term: string,
): Promise<SearchResults> {
  try {
    const rsp = await axios.get<{
      ok?: boolean;
      books?: BhavinStreamBookRow[];
    }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/audiobooks/search`, {
      params: { q: term },
      timeout: 12000,
    });
    const books = (rsp.data?.books ?? []).map(toSummary);
    return { books, series: [], authors: [] };
  } catch {
    return { books: [], series: [], authors: [] };
  }
}

export async function bhavinAudiobookShelves(): Promise<Shelf[]> {
  try {
    const rsp = await axios.get<{
      ok?: boolean;
      shelves?: Array<{
        id: string;
        label: string;
        books: BhavinStreamBookRow[];
      }>;
    }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/audiobooks/shelves`, {
      timeout: 12000,
    });
    return (rsp.data?.shelves ?? []).map((sh) => ({
      id: sh.id,
      label: sh.label,
      type: "book" as const,
      entities: (sh.books ?? []).map(toSummary),
    }));
  } catch {
    return [];
  }
}

export async function bhavinAudiobookReadBooks(
  offset: number,
  count: number,
): Promise<BookWindow> {
  if (offset > 0) return { books: [], indexes: [], next: offset, done: true };
  const res = await bhavinAudiobookSearch("Bhagavad Gita Hindi Gujarati");
  const slice = res.books.slice(0, count);
  return {
    books: slice,
    indexes: slice.map((_, idx) => idx),
    next: slice.length,
    done: true,
  };
}

export async function bhavinAudiobookGetBook(id: string): Promise<BookDetail> {
  const rsp = await axios.get<{
    ok?: boolean;
    book?: BhavinStreamBookDetail;
  }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/audiobooks/book`, {
    params: { id },
    timeout: 15000,
  });
  const b = rsp.data?.book;
  if (!b) throw new Error("Streaming audiobook not found");
  rememberCover(b.id, b.coverUrl);

  const files = (b.files ?? []).map((f) => {
    const key = `${b.id}|${f.ino}`;
    if (f.streamUrl) fileUrlMap.set(key, f.streamUrl);
    return {
      index: f.index,
      // Encode direct URL in ino as well so resume survives app restarts seamlessly!
      ino: f.streamUrl || f.ino,
      startOffset: f.startOffset,
      duration: f.duration,
      mimeType: f.mimeType || "audio/mpeg",
      ext: f.mimeType?.includes("mp4") ? "m4b" : "mp3",
      size: 0,
    };
  });

  const chapters = (b.chapters ?? []).map((c) => ({
    start: c.start,
    end: c.end,
    title: c.title,
  }));

  const duration =
    b.duration ||
    (files.length
      ? files[files.length - 1].startOffset + files[files.length - 1].duration
      : 0);

  const snapshot: AudiobookSnapshot | null = files.length
    ? {
        itemId: b.id,
        libraryId: "bhavin-stream",
        title: b.title,
        author: b.author || "Streaming Audiobook",
        narrator: b.narrator || undefined,
        hasCover: Boolean(b.coverUrl || b.id.startsWith("bhv:ia:")),
        duration,
        chapters,
        files,
        savedAt: Date.now(),
      }
    : null;

  return {
    id: b.id,
    source: "bhavin",
    title: b.title,
    author: b.author || "Streaming Audiobook",
    hasCover: Boolean(b.coverUrl || b.id.startsWith("bhv:ia:")),
    duration,
    publishedYear: b.publishedYear ?? undefined,
    authors: b.author ? [{ id: `bhv:auth:${b.author}`, name: b.author }] : [],
    narrator: b.narrator || "Cloud / Archive Stream",
    series: [],
    genres: b.genres ?? ["Streaming Audiobook"],
    publisher: "Zero-Disk Stream",
    language: b.language ?? null,
    description: b.description ?? null,
    chapters,
    hasAudio: files.length > 0,
    canDelete: false,
    deleteRemovesFiles: false,
    snapshot,
  };
}
