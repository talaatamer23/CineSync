import test from "node:test";
import assert from "node:assert/strict";
import { describeHlsFailure, describePageFailure, isRoomReset } from "../src/lib/playback-diagnostics";
import { getFeaturedSource } from "../src/lib/featured-sources";
import { resolvePagePlayer } from "../src/lib/page-players";

test("explains HLS failures without exposing stream URLs", () => {
  assert.match(describeHlsFailure("networkError"), /stream could not be loaded/i);
  assert.match(describeHlsFailure("mediaError"), /media could not be decoded/i);
  assert.match(describeHlsFailure("otherError"), /playback failed/i);
});

test("detects lost room video after reconnect", () => {
  assert.equal(isRoomReset("https://example.com/video.mp4", ""), true);
  assert.equal(isRoomReset("", ""), false);
  assert.equal(isRoomReset("old", "new"), false);
});

test("explains a timed-out webpage request", () => {
  assert.match(describePageFailure(new DOMException("This operation was aborted", "AbortError")), /timed out/i);
  assert.match(describePageFailure(new TypeError("fetch failed")), /could not reach/i);
});

test("only resolves known featured sources", () => {
  assert.match(getFeaturedSource("youtube")?.url ?? "", /^https:\/\/www\.youtube\.com\/watch\?v=/);
  assert.equal(getFeaturedSource("unknown"), null);
});

test("resolves the verified ShuttleTV watch example to its advertised player", () => {
  const featured = getFeaturedSource("shuttletv");
  assert.equal(featured?.url, "https://shuttletv.pk/watch/1003596");
  assert.equal(resolvePagePlayer("https://shuttletv.pk/watch/1003596")?.url, featured?.embedUrl);
  assert.equal(resolvePagePlayer("https://shuttletv.pk/watch/969681")?.url,
    "https://cinesrc.st/embed/movie/969681?back=close&subtitles=auto&subtitlelang=English&color=%23a78bfa");
});

test("resolves ShuttleTV series with season and episode", () => {
  const player = resolvePagePlayer("https://shuttletv.pk/watch/210178?s=1&e=1");
  assert.equal(player?.label, "CineSrc");
  const url = new URL(player!.url);
  assert.equal(url.pathname, "/embed/tv/210178");
  assert.equal(url.searchParams.get("s"), "1");
  assert.equal(url.searchParams.get("e"), "1");
  assert.equal(resolvePagePlayer("https://shuttletv.pk/watch/210178?s=0&e=1"), null);
  assert.equal(resolvePagePlayer("https://example.com/watch/210178"), null);
});
