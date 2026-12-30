import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SOCIAL_LINKS } from "../src/site-chrome.js";

test("the shared footer links to each social account once, with a label", () => {
  for (const [name, href] of [
    ["Instagram", "https://www.instagram.com/littlescreenai/"],
    ["Facebook", "https://www.facebook.com/share/18G9vfnpK5/"],
    ["TikTok", "https://www.tiktok.com/@little.screen.clip"],
    ["LinkedIn", "https://www.linkedin.com/company/little-screen/"],
  ]) {
    assert.equal(SOCIAL_LINKS.split(`href="${href}"`).length, 2, name);
    assert.ok(SOCIAL_LINKS.includes(`aria-label="Little Screen on ${name}"`), name);
  }
});

test("the homepage has no second set of footer icons", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.ok(!html.includes("utm_campaign=footer"));
});
