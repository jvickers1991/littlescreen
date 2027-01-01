import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { HEAD_TAGS, INSTALL_HTML } from "../src/site-chrome.js";
import { varyByRegion } from "../src/region.js";

const pub = (p) => new URL("../public" + p, import.meta.url);
const manifest = JSON.parse(readFileSync(pub("/manifest.webmanifest"), "utf8"));

test("the manifest has what browsers need to offer an install", () => {
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.name && manifest.short_name && manifest.start_url.startsWith("/"));
  for (const size of [192, 512]) assert.ok(manifest.icons.some((i) => i.sizes === `${size}x${size}` && !i.purpose), `${size}`);
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"));
});

test("every manifest icon exists at the size it claims", () => {
  for (const i of [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons)]) {
    assert.ok(existsSync(pub(i.src)), i.src);
    const png = readFileSync(pub(i.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
});

test("every page links the manifest, and the install button starts hidden", () => {
  assert.ok(HEAD_TAGS.includes('rel="manifest" href="/manifest.webmanifest"'));
  assert.match(INSTALL_HTML, /^<div id="lsInstall" hidden/);
});

test("the service worker never stores anything", () => {
  assert.doesNotMatch(readFileSync(pub("/sw.js"), "utf8"), /\.put\(|\.add\(|addAll|caches\.(open|match)/);
});

test("pages carry no ETag, so a browser can't be told its old scores are current", () => {
  const html = varyByRegion(new Response("<p>", { headers: { "Content-Type": "text/html", ETag: '"a"', "Last-Modified": "x" } }));
  assert.equal(html.headers.get("ETag"), null);
  assert.equal(html.headers.get("Last-Modified"), null);
  const css = varyByRegion(new Response("", { headers: { "Content-Type": "text/css", ETag: '"a"' } }));
  assert.equal(css.headers.get("ETag"), '"a"');
});
