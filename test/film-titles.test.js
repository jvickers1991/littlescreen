import test from "node:test";
import assert from "node:assert/strict";
import { filmPageTitle, filmSeoMeta, suggestedMinAge } from "../src/seo.js";
import { FIXED_SCORES } from "../src/fixed-scores.js";

test("film page titles lead with age and shorten for long names", () => {
  assert.equal(filmPageTitle("Frozen", 3), "What age is Frozen suitable for? Age 3+, scary bits & stimulation");
  assert.equal(filmPageTitle("Arthur Christmas", 3), "What age is Arthur Christmas suitable for? Age 3+ and scary bits");
  assert.equal(filmPageTitle("The Secret Life of Pets 2", 4), "What age is The Secret Life of Pets 2 suitable for? Age 4+");
  assert.equal(filmPageTitle("The Many Adventures of Winnie the Pooh", 2), "What age is The Many Adventures of Winnie the Pooh for? Age 2+");
});

test("every checked film's title asks about age, gives our age and is unique", () => {
  const titles = Object.entries(FIXED_SCORES).map(([slug, f]) => {
    const { title } = filmSeoMeta({ ...f, slug });
    assert.ok(title.startsWith(`What age is ${f.title} `), title);
    assert.ok(title.includes(`? Age ${suggestedMinAge(f)}+`), title);
    return title;
  });
  assert.equal(new Set(titles).size, titles.length);
});
