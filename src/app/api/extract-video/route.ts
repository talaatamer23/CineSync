import { findVideoSources } from "@/lib/video-page";
import { extractPlayerOptions, resolvePagePlayer } from "@/lib/page-players";
import { describePageFailure } from "@/lib/playback-diagnostics";
import { NextRequest, NextResponse } from "next/server";

const FETCH_TIMEOUT_MS = 8000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local")
  ) {
    return true;
  }

  // Block private IPv4 ranges
  const ipv4 = lower.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Safely unpacks Dean Edwards `eval(function(p,a,c,k,e,d){...})` blocks
 * using pure string token substitution (never executes arbitrary JS).
 */
function unpackPackerBlocks(html: string): string {
  const packerRegex =
    /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/g;

  let unpacked = html;
  let match: RegExpExecArray | null;

  while ((match = packerRegex.exec(html)) !== null) {
    const payload = match[1];
    const radix = Number(match[2]);
    const count = Number(match[3]);
    const dict = match[4].split("|");

    if (!Number.isFinite(radix) || radix < 2 || radix > 36 || count <= 0) {
      continue;
    }

    const decodeToken = (index: number): string => {
      const prefix = index < radix ? "" : decodeToken(Math.floor(index / radix));
      const rem = index % radix;
      const char =
        rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
      return prefix + char;
    };

    const lookup = new Map<string, string>();
    for (let i = 0; i < count; i++) {
      if (dict[i]) {
        lookup.set(decodeToken(i), dict[i]);
      }
    }

    const decoded = payload.replace(/\b[0-9a-zA-Z]+\b/g, (word) => {
      return lookup.get(word) ?? word;
    });
    unpacked += "\n" + decoded;
  }

  return unpacked;
}

function extractIframeUrls(html: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const iframeRegex = /<iframe[^>]+src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;

  while ((m = iframeRegex.exec(html)) !== null) {
    const raw = m[1].trim().replace(/&amp;/gi, "&").replace(/&#(?:38|x26);/gi, "&");
    if (!raw || raw.startsWith("about:") || raw.startsWith("javascript:")) continue;
    try {
      const resolved = new URL(raw, baseUrl).toString();
      if (resolved.startsWith("http://") || resolved.startsWith("https://")) {
        urls.push(resolved);
      }
    } catch {
      // Ignore invalid iframe URLs
    }
  }

  return urls;
}

function isEmbeddable(headers: Headers): boolean {
  const xfo = headers.get("x-frame-options")?.toLowerCase() || "";
  if (xfo.includes("deny") || xfo.includes("sameorigin")) {
    return false;
  }
  const csp = headers.get("content-security-policy")?.toLowerCase() || "";
  if (
    csp.includes("frame-ancestors 'none'") ||
    csp.includes("frame-ancestors 'self'")
  ) {
    return false;
  }
  return true;
}

async function fetchPage(url: string, referer?: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        ...(referer ? { Referer: referer } : {}),
      },
      redirect: "follow",
    });
    const text = await res.text();
    return { res, text };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const targetUrl = req.nextUrl.searchParams.get("url")?.trim() || "";
  if (!targetUrl) {
    return NextResponse.json(
      { ok: false, error: "Missing url parameter." },
      { status: 400 }
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid URL format." },
      { status: 400 }
    );
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    isDisallowedHost(parsed.hostname)
  ) {
    return NextResponse.json(
      { ok: false, error: "Unsupported or disallowed host." },
      { status: 400 }
    );
  }

  const publicPlayer = resolvePagePlayer(targetUrl);
  if (publicPlayer) {
    return NextResponse.json({ ok: true, kind: "embed", url: publicPlayer.url, playerOptions: [publicPlayer] });
  }

  if (/^#(?:watch\/|\/)/i.test(parsed.hash)) {
    return NextResponse.json(
      { ok: false, error: "This page uses a browser-rendered player. Open the original page or paste a direct video URL." },
      { status: 422 }
    );
  }

  try {
    const { res, text } = await fetchPage(targetUrl);
    const contentType = res.headers.get("content-type")?.toLowerCase() || "";

    // If the URL itself is already a direct video/HLS stream
    if (
      contentType.startsWith("video/") ||
      contentType.includes("mpegurl") ||
      contentType.includes("application/x-mpegurl")
    ) {
      return NextResponse.json({
        ok: true,
        kind: "stream",
        url: res.url || targetUrl,
      });
    }

    const unpackedMain = unpackPackerBlocks(text);
    const playerOptions = extractPlayerOptions(text, res.url || targetUrl);
    const directStreams = findVideoSources(unpackedMain, res.url || targetUrl);
    const iframeUrls = extractIframeUrls(text, targetUrl);

    if (directStreams.length > 0) {
      return NextResponse.json({
        ok: true,
        kind: "stream",
        url: directStreams[0],
        embedUrl: iframeUrls[0],
        playerOptions,
      });
    }

    // Prefer a stream across all inspected frames before falling back to a frame.
    let embedFallback: string | undefined;
    for (const iframeUrl of iframeUrls.slice(0, 2)) {
      try {
        const inner = await fetchPage(iframeUrl, targetUrl);
        const unpackedInner = unpackPackerBlocks(inner.text);
        const innerStreams = findVideoSources(unpackedInner, inner.res.url || iframeUrl);
        const embedAllowed = isEmbeddable(inner.res.headers);

        if (innerStreams.length > 0) {
          return NextResponse.json({
            ok: true,
            kind: "stream",
            url: innerStreams[0],
            embedUrl: embedAllowed ? iframeUrl : undefined,
            playerOptions,
          });
        }

        if (embedAllowed && !embedFallback) embedFallback = iframeUrl;
      } catch {
        // Try next iframe
      }
    }

    if (embedFallback) {
      return NextResponse.json({
        ok: true,
        kind: "embed",
        url: embedFallback,
        playerOptions,
      });
    }

    if (playerOptions.length) {
      return NextResponse.json({ ok: true, kind: "embed", url: playerOptions[0].url, playerOptions });
    }

    return NextResponse.json(
      {
        ok: false,
        error:
          "No playable video was found in the page HTML. Open the original page or paste a direct video URL.",
      },
      { status: 422 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: describePageFailure(err) },
      { status: 502 }
    );
  }
}
