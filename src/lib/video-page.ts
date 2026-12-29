function decodeMediaText(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&#(?:38|x26);/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/\\\//g, "/")
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\u0026/g, "&");
}

/** Find media URLs in ordinary video tags and player configuration strings. */
export function findVideoSources(content: string, baseUrl: string): string[] {
  const html = decodeMediaText(content);
  const candidates: string[] = [];
  const tags = /<(?:video|source)\b[^>]*>/gi;
  for (const tag of html.matchAll(tags)) {
    const attributes = /\b(?:src|data-src|data-video-src|data-url)\s*=\s*["']([^"']+)["']/gi;
    for (const match of tag[0].matchAll(attributes)) candidates.push(match[1]);
  }
  const urls = /https?:\/\/[^\s"'<>\\]+?\.(?:m3u8|mp4|webm)(?:\?[^\s"'<>\\]*)?/gi;
  for (const match of html.matchAll(urls)) candidates.push(match[0]);
  const config = /["']?(?:file|src|source|contentUrl|hls|videoUrl)["']?\s*:\s*["']([^"']+\.(?:m3u8|mp4|webm)(?:\?[^"']*)?)["']/gi;
  for (const match of html.matchAll(config)) candidates.push(match[1]);

  const sources = new Set<string>();
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.trim(), baseUrl);
      if (url.protocol === "https:" || url.protocol === "http:") sources.add(url.href);
    } catch {
      // Ignore malformed media references.
    }
  }
  return [...sources].sort((a, b) => Number(!/\.m3u8(?:[?#]|$)/i.test(a)) - Number(!/\.m3u8(?:[?#]|$)/i.test(b)));
}
