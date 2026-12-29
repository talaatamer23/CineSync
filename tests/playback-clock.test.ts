import test from "node:test";
import assert from "node:assert/strict";
import { formatPlaybackTime, parsePlaybackTime } from "../src/lib/playback-clock";

test("room timestamps round trip and reject invalid values", () => {
  assert.equal(formatPlaybackTime(3661.9), "01:01:01");
  assert.equal(formatPlaybackTime(65), "01:05");
  assert.equal(parsePlaybackTime("01:01:01"), 3661);
  assert.equal(parsePlaybackTime("65"), 65);
  assert.equal(parsePlaybackTime("01:60"), null);
  assert.equal(parsePlaybackTime("-5"), null);
  assert.equal(parsePlaybackTime(""), null);
});
