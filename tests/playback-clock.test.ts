import test from "node:test";
import assert from "node:assert/strict";
import { formatPlaybackTime, parsePlaybackTime, getPlaybackTarget } from "../src/lib/playback-clock";

test("room timestamps round trip and reject invalid values", () => {
  assert.equal(formatPlaybackTime(3661.9), "01:01:01");
  assert.equal(formatPlaybackTime(65), "01:05");
  assert.equal(parsePlaybackTime("01:01:01"), 3661);
  assert.equal(parsePlaybackTime("65"), 65);
  assert.equal(parsePlaybackTime("01:60"), null);
  assert.equal(parsePlaybackTime("-5"), null);
  assert.equal(parsePlaybackTime(""), null);
});

test("projects a received playback reference forward at its rate", () => {
  const reference = { currentTime: 10, isPlaying: true, playbackRate: 1.5, updatedAt: 1000 };
  assert.equal(getPlaybackTarget(reference, 5000), 16);
  assert.equal(getPlaybackTarget({ ...reference, isPlaying: false }, 5000), 10);
  assert.equal(getPlaybackTarget(reference, 500), 10);
});
