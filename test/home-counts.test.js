import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIXED_SCORES } from "../src/fixed-scores.js";
import { TV_SHOWS } from "../src/tv-shows.js";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const numbers = (key) => [...html.matchAll(new RegExp(`data-count="${key}">(\\d+)<`, "g"))].map((m) => Number(m[1]));

// The Worker replaces these numbers on every request; this keeps the fallback true too.
test("the homepage's checked counts match the checked scores", () => {
  const films = numbers("films"), shows = numbers("tv");
  assert.ok(films.length && shows.length);
  for (const n of films) assert.equal(n, Object.keys(FIXED_SCORES).length);
  for (const n of shows) assert.equal(n, Object.keys(TV_SHOWS).length);
});
