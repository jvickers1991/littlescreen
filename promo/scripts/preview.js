// Render next Monday's digest locally, without sending: npm run preview
// Writes digest-preview.html and digest-preview.txt (cinema section omitted).
import { writeFileSync } from "node:fs";
import { FIXED_SCORES } from "../../src/fixed-scores.js";
import { buildDigest } from "../src/digest.js";

const now = new Date();
now.setUTCDate(now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7));
const d = buildDigest({ fixedScores: FIXED_SCORES, cinema: [], now, site: "https://littlescreen.app" });
writeFileSync("digest-preview.html", d.html);
writeFileSync("digest-preview.txt", `Subject: ${d.subject}\n\n${d.text}`);
console.log(d.subject, d.meta);
