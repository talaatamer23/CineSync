import type { PlayerOption } from "@/types/watch-party";

/** Resolve the public embeds used by supported browser-rendered watch pages. */
export function resolvePagePlayer(input: string): PlayerOption | null {
  try {
    const page = new URL(input);
    if (!["https:", "http:"].includes(page.protocol) ||
      !["sweetfox.st", "www.sweetfox.st", "shuttletv.pk", "www.shuttletv.pk"].includes(page.hostname)) return null;
    const shuttleId = /^\/watch\/(\d+)\/?$/.exec(page.pathname)?.[1];
    if (shuttleId && ["shuttletv.pk", "www.shuttletv.pk"].includes(page.hostname)) {
      const season = page.searchParams.get("s");
      const episode = page.searchParams.get("e");
      if ((season !== null || episode !== null) &&
        (!season || !episode || !/^[1-9]\d*$/.test(season) || !/^[1-9]\d*$/.test(episode))) return null;
      const player = new URL("https://cinesrc.st/embed/" + (season && episode ? "tv/" : "movie/") + shuttleId);
      if (season && episode) {
        player.searchParams.set("s", season);
        player.searchParams.set("e", episode);
      }
      player.searchParams.set("back", "close");
      player.searchParams.set("subtitles", "auto");
      player.searchParams.set("subtitlelang", "English");
      player.searchParams.set("color", "#a78bfa");
      return { label: "CineSrc", url: player.href };
    }
    if (
      !["sweetfox.st", "www.sweetfox.st"].includes(page.hostname)) return null;
    const match = /^#watch\/tv\/(\d+)\?(.+)$/.exec(page.hash);
    if (!match) return null;
    const params = new URLSearchParams(match[2]);
    const season = params.get("s");
    const episode = params.get("e");
    if (!season || !episode || !/^[1-9]\d*$/.test(season) || !/^[1-9]\d*$/.test(episode)) return null;
    const player = new URL("https://player.vidqueen.st/embed/tv/" + match[1] + "/" + season + "/" + episode);
    // Match the options advertised by the watch page's public iframe.
    player.search = new URLSearchParams({
      autoplay: "true", chromecast: "true", servericon: "true", setting: "true",
      pip: "true", font: "Roboto", fontcolor: "ffffff", fontsize: "20",
      opacity: "0.5", primarycolor: "ffffff", secondarycolor: "0a0b0d",
      iconcolor: "ffffff", skipintro: "true", upnext: "true", autonext: "true",
    }).toString();
    return { label: "VidQueen", url: player.href };
  } catch {
    return null;
  }
}

/** Read the server choices explicitly advertised by a page's player buttons. */
export function extractPlayerOptions(html: string, baseUrl: string): PlayerOption[] {
  const options: PlayerOption[] = [];
  const seen = new Set<string>();
  for (const tag of html.matchAll(/<button\b[^>]*>/gi)) {
    const attr = (name: string) => new RegExp("\\b" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i").exec(tag[0])?.[2];
    const raw = attr("data-embed-url");
    if (!raw) continue;
    try {
      const url = new URL(raw.replace(/&amp;/gi, "&"), baseUrl);
      if (!["https:", "http:"].includes(url.protocol) || seen.has(url.href)) continue;
      seen.add(url.href);
      options.push({ label: "Server " + (attr("data-embed-id") || (options.length + 1)), url: url.href });
    } catch {
      // Ignore invalid player references.
    }
  }
  return options;
}
