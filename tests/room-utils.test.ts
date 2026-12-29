import assert from "node:assert/strict";
import test from "node:test";
import { detectVideoSourceType, normalizeYouTubeUrl, shouldExtractFromWebpage } from "../src/lib/room-utils";

test("normalizes common YouTube video URLs", () => {
  const expected = "https://www.youtube.com/watch?v=4zYfO0Zlg_I";
  for (const url of [
    expected,
    "https://youtu.be/4zYfO0Zlg_I",
    "https://www.youtube.com/shorts/4zYfO0Zlg_I",
    "https://m.youtube.com/live/4zYfO0Zlg_I",
    "https://www.youtube.com/embed/4zYfO0Zlg_I",
  ]) {
    assert.equal(normalizeYouTubeUrl(url), expected);
    assert.equal(shouldExtractFromWebpage(url), false);
  }
});

test("preserves playlist context for a video", () => {
  assert.equal(normalizeYouTubeUrl("https://youtu.be/4zYfO0Zlg_I?list=PL123"),
    "https://www.youtube.com/watch?v=4zYfO0Zlg_I&list=PL123");
});

test("classifies streams and pages independently", () => {
  assert.equal(detectVideoSourceType("https://example.com/master.m3u8?token=abc"), "hls");
  assert.equal(shouldExtractFromWebpage("https://example.com/watch/1#player"), true);
  assert.equal(normalizeYouTubeUrl("https://example.com/youtube.com"), null);
});
