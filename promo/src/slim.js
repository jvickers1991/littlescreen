const firstSentence = (s) => String(s || "").split(/(?<=[.;])\s/)[0];

// Only the fields buildDigest reads.
export function slimScores(fixed) {
  const out = {};
  for (const [slug, f] of Object.entries(fixed)) {
    out[slug] = {
      title: f.title, year: f.year, min_age: f.min_age,
      toddler_safe_score: f.toddler_safe_score, stimulation_score: f.stimulation_score,
      stim_reason: firstSentence(f.stim_reason), safe_reason: firstSentence(f.safe_reason),
    };
  }
  return out;
}
