#!/usr/bin/env node

/**
 * Builds the site over a temporary corpus and reads the pages it makes.
 *
 * Every published review came from the earlier panel, so nothing in
 * docs/reviews can show how a current review renders. This adds two invented
 * ones, builds the whole site from the copy, and checks that each kind of
 * review names the right decider, carries the right label and shows a score only
 * if it has one. It then follows every internal link and anchor.
 *
 * Nothing under docs/reviews or dist is written.
 */

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
// Importing the fixture runs that script's own checks first.
import { localRecord } from "./check_local_provenance.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Inside the ignored .astro folder, because Astro renames its output into place
// and a rename cannot cross to a temporary directory on another filesystem.
mkdirSync(join(repo, ".astro"), { recursive: true });
const work = mkdtempSync(join(repo, ".astro", "review-pages-"));
const reviews = join(work, "reviews");
const site = join(work, "dist");
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

const LABEL = "Earlier panel, September 2026";
const BY_PERSON = "decided by a person, fixture-editor, after reading the run";
const BY_MODEL = "recommended by a model, not a person";
const SIGNIFICANCE = "Invented significance sentence about a paper that does not exist.";
const STRENGTH = "Invented strength sentence about evidence that does not exist.";
const REASONING = "Invented reasoning that joins the two sentences above.";

/** A current review with invented text, at a route in the temporary corpus. */
function addCurrentReview(route, { version, title, baselineEligible }) {
  const record = localRecord();
  record.generator.advisory_verdict = {
    significance: SIGNIFICANCE,
    strength_of_evidence: STRENGTH,
    reasoning: REASONING,
  };
  record.preprint = { ...record.preprint, title, version: String(version) };
  record.review = {
    ...record.review,
    id: `docs/reviews/${route}`,
    manuscript_version: version,
    baseline_eligible: baselineEligible,
  };
  const folder = join(reviews, route);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "provenance.json"), JSON.stringify(record));
  writeFileSync(join(folder, "summary.md"), "# Review Summary\n\nInvented summary.\n");
  writeFileSync(join(folder, "decision_letter.md"), "# Decision letter\n\nInvented letter.\n");
  writeFileSync(join(folder, "audit_stats.md"), "# Statistics\n\nInvented report.\n");
}

cpSync(join(repo, "docs", "reviews"), reviews, { recursive: true });
const published = readdirSync(reviews, { recursive: true })
  .filter((name) => name.endsWith("/provenance.json"))
  .map((name) => ({
    route: name.slice(0, -"/provenance.json".length),
    record: JSON.parse(readFileSync(join(reviews, name), "utf8")),
  }));
const earlier = published.filter(({ record }) => !record.generator);
assert.ok(earlier.length > 0, "there should be earlier reviews to render");

const currentPaper = "2026/invented-current-paper";
const current = `${currentPaper}/v1/r1`;
addCurrentReview(current, { version: 1, title: "Invented current paper", baselineEligible: true });

// One paper with both kinds, because its history table has to hold them side by
// side without inventing a score for the current one.
const mixedPaper = earlier[0].route.split("/").slice(0, 2).join("/");
const mixed = `${mixedPaper}/v99/r1`;
addCurrentReview(mixed, {
  version: 99,
  title: earlier[0].record.preprint.title,
  baselineEligible: true,
});

process.env.INSILICO_REVIEWS_DIR = reviews;
await build({
  root: repo,
  outDir: site,
  cacheDir: join(work, "cache"),
  logLevel: "error",
});

const html = (route) => readFileSync(join(site, route, "index.html"), "utf8");
/** What a reader sees on a page, with the markup and the scripts taken out. */
const text = (route) =>
  html(route)
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
const has = (page, wanted, why) => assert.ok(page.includes(wanted), `${why}: no "${wanted}"`);
const lacks = (page, unwanted, why) => assert.ok(!page.includes(unwanted), `${why}: "${unwanted}"`);

// --- a current review -------------------------------------------------------
for (const route of [current, `${current}/decision_letter`]) {
  const page = text(join("reviews", route));
  has(page, BY_PERSON, `${route} names the person who decided`);
  lacks(page, BY_MODEL, `${route} credits a model with the decision`);
  lacks(page, "Earlier panel", `${route} is labelled as an earlier review`);
}
const currentPage = text(join("reviews", current));
for (const part of [SIGNIFICANCE, STRENGTH, REASONING]) {
  has(currentPage, part, "a current review shows the panel's judgement");
  assert.equal(currentPage.split(part).length, 2, `the judgement is printed once: ${part}`);
}
assert.ok(
  currentPage.indexOf(SIGNIFICANCE) < currentPage.indexOf("Invented summary")
    || !currentPage.includes("Invented summary"),
  "the judgement comes before the documents",
);
const currentPaperPage = text(join("reviews", currentPaper));
has(currentPaperPage, "a person", "the history says a person chose the decision");
for (const pattern of [/\bscored?\b/i, /\d\/100/, /readiness/i]) {
  assert.doesNotMatch(currentPage, pattern, "a current review has no score to show");
  assert.doesNotMatch(currentPaperPage, pattern, "a paper with only current reviews has no score");
}
// The per-agent table of a review page says N/A about tokens, so a missing score
// is looked for in the score panels there and as text on the paper's page.
for (const panel of ["readout__score", "editorial__score"]) {
  lacks(html(join("reviews", current)).replace(/<style[\s\S]*?<\/style>/g, ""), panel, "a score panel");
}
lacks(currentPaperPage, "N/A", "the history has an empty value to explain");

// --- every earlier review ---------------------------------------------------
for (const { route, record } of earlier) {
  const page = text(join("reviews", route));
  has(page, BY_MODEL, `${route} says a model recommended`);
  has(page, LABEL, `${route} carries the label`);
  lacks(page, "decided by a person", `${route} credits a person`);
  lacks(page, "The panel's judgement", `${route} has no judgement to show`);
  if (typeof record.readiness_score === "number") {
    has(page, "Publication readiness", `${route} keeps its readiness score`);
  } else {
    has(page, "Legacy scaled score", `${route} keeps its score`);
  }
  assert.match(
    html(join("reviews", route)),
    /href="[^"]*\/criteria\/#earlier-reviews"/,
    `${route} links its label to the explanation`,
  );
}

// --- a paper with both ------------------------------------------------------
const table = html(join("reviews", mixedPaper)).match(/<table[\s\S]*?<\/table>/)[0];
const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) =>
  row.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
);
assert.match(rows[0], /Score/, "a paper with an earlier review keeps the score column");
const currentRow = rows.find((row) => row.includes("a person"));
const earlierRow = rows.find((row) => row.includes("a model"));
assert.ok(currentRow && earlierRow, `both deciders are named: ${rows.join(" / ")}`);
assert.doesNotMatch(currentRow, /N\/A|\/100/, "the current row invents no score");
assert.match(earlierRow, /\/100/, "the earlier row keeps its score");

// --- the list and the home page ----------------------------------------------
const list = html("reviews");
const cards = list.split(/<li\b/).slice(1);
const card = (paperRoute) => cards.find((item) => item.includes(`/reviews/${paperRoute}/`));
assert.ok(card(currentPaper), "the list shows the current paper");
lacks(card(currentPaper), "Earlier panel", "the list labels a current review as earlier");
lacks(card(currentPaper), "card__score", "the list shows a score for a current review");
const onlyEarlier = earlier.find(({ route }) => !route.startsWith(`${mixedPaper}/`));
const earlierCard = card(onlyEarlier.route.split("/").slice(0, 2).join("/"));
has(earlierCard, LABEL, "the list labels an earlier review");
has(earlierCard, "card__score", "the list keeps an earlier review's score");

const home = text("");
lacks(home, "No person read these papers", "the home page contradicts its Decision stage");
assert.doesNotMatch(home, /mean (panel )?score|average score/i, "the home page averages scores");

// --- links and anchors --------------------------------------------------------
const pages = readdirSync(site, { recursive: true }).filter((name) => name.endsWith(".html"));
const ids = new Map(
  pages.map((name) => {
    const source = readFileSync(join(site, name), "utf8");
    return [name, new Set([...source.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id))];
  }),
);
const broken = new Set();
let followed = 0;
for (const name of pages) {
  const source = readFileSync(join(site, name), "utf8").replace(/<script\b[\s\S]*?<\/script>/g, " ");
  const here = `/insilico/${name.replace(/index\.html$/, "")}`;
  for (const [, raw] of source.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(raw)) continue;
    // The site's own links start at its base. Any other kind on a review page is
    // in the text a model wrote, which is published as it was filed.
    if (name.startsWith("reviews/") && !raw.startsWith("/")) continue;
    followed += 1;
    const [path, anchor] = raw.replace(/&amp;/g, "&").split("#");
    const target = path ? posix.resolve(here, path) : here;
    const file = `${target}/`.replace(/\/+$/, "/").replace(/^\/insilico\//, "");
    const found = [`${file}index.html`, file.replace(/\/$/, "")].find(
      (candidate) => candidate && existsSync(join(site, candidate)),
    );
    if (!found) broken.add(`${name}: ${raw}`);
    else if (anchor && ids.has(found) && !ids.get(found).has(decodeURIComponent(anchor))) {
      broken.add(`${name}: ${raw} has no such anchor`);
    }
  }
}
assert.ok(followed > 0, "no internal links were found to follow");
assert.deepEqual([...broken].slice(0, 20), [], `${broken.size} broken internal link(s)`);

console.log(
  `ok  ${earlier.length} earlier and 2 current reviews name their decider, and ${followed} internal links resolve`,
);
