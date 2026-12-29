export const DISPLAY_NAME_STORAGE_KEY = "watchparty:displayName";

const ROOM_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateRoomId(): string {
  const part = (len: number) =>
    Array.from({ length: len }, () =>
      ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]
    ).join("");
  return `${part(3)}-${part(3)}-${part(3)}`;
}

export function extractRoomId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const roomMatch = trimmed.match(/\/room\/([a-zA-Z0-9_-]+)/);
  if (roomMatch?.[1]) {
    return roomMatch[1];
  }

  const sanitized = trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
  return sanitized.length >= 3 ? sanitized : null;
}

export const EMBED_URL_PREFIX = "embed:";

/** Convert common YouTube video links to the form accepted by the player. */
export function normalizeYouTubeUrl(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const parts = url.pathname.split("/").filter(Boolean);
    let id: string | null = null;
    if (host === "youtu.be") id = parts[0] || null;
    else if (host === "youtube.com" || host === "m.youtube.com") {
      id = url.searchParams.get("v");
      if (!id && ["shorts", "live", "embed"].includes(parts[0])) id = parts[1] || null;
    } else return null;
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
    const normalized = new URL("https://www.youtube.com/watch");
    normalized.searchParams.set("v", id);
    const list = url.searchParams.get("list");
    if (list) normalized.searchParams.set("list", list);
    return normalized.href;
  } catch {
    return null;
  }
}

export function detectVideoSourceType(
  url: string
): "youtube" | "hls" | "direct" | "embed" | "webpage" | "unknown" {
  const lower = url.toLowerCase();
  if (!lower) return "unknown";
  if (lower.startsWith(EMBED_URL_PREFIX)) return "embed";
  if (normalizeYouTubeUrl(url)) return "youtube";
  if (lower.includes(".m3u8")) return "hls";
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(lower)) {
    return "direct";
  }
  if (/\.(php|html|htm|aspx|jsp)(\?|$)/i.test(lower)) {
    return "webpage";
  }
  return "direct";
}

export function shouldExtractFromWebpage(url: string): boolean {
  const type = detectVideoSourceType(url);
  if (type === "youtube" || type === "hls" || type === "embed" || type === "unknown") {
    return false;
  }
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url)) {
    return false;
  }
  return true;
}

export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
