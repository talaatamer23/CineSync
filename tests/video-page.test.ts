import assert from "node:assert/strict";
import test from "node:test";
import { findVideoSources } from "../src/lib/video-page";

test("finds relative video sources and prefers HLS", () => {
  const html = '<video data-src="/movie.mp4"><source src="/live/master.m3u8?x=1&amp;y=2"></video>';
  assert.deepEqual(findVideoSources(html, "https://example.com/watch"), [
    "https://example.com/live/master.m3u8?x=1&y=2",
    "https://example.com/movie.mp4",
  ]);
});

test("reads escaped player configuration URLs", () => {
  const html = String.raw`{"contentUrl":"https:\/\/example.com\/video.webm"}`;
  assert.deepEqual(findVideoSources(html, "https://example.com/"), [
    "https://example.com/video.webm",
  ]);
});

test("ignores malformed video references", () => {
  assert.deepEqual(findVideoSources('<video src="http://["></video>', "https://example.com/"), []);
});
