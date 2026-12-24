/**
 * Reads the built site for two failures that a build reports as success.
 *
 * Astro will happily build a site with zero review pages if the corpus reader
 * stops matching the layout the pipeline writes, so every bundle in
 * `docs/reviews/` has to have a page in `dist/`.
 *
 * The editorial pages link to each other as `policy.md#anchor` so they read
 * correctly on GitHub, and a remark plugin rewrites those into site URLs at
 * build time. When that plugin stops matching a link, the page still builds and
 * the link 404s for every reader, so no internal `.md` link may be in `dist/`.
 *
 * Run it after `npm run build`.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const reviewsDir = join(root, "docs", "reviews");
const distDir = join(root, "dist");

if (!existsSync(distDir)) {
  console.error("no dist/ directory. Run npm run build first.");
  process.exit(1);
}

/** Every file under a directory, as a path relative to it. */
const filesUnder = (directory) =>
  existsSync(directory)
    ? readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(directory.length + 1))
    : [];

const failures = [];

const routes = filesUnder(reviewsDir)
  .filter((name) => name.endsWith("/provenance.json"))
  .map((name) => name.slice(0, -"/provenance.json".length));
for (const route of routes) {
  if (!existsSync(join(distDir, "reviews", route, "index.html"))) {
    failures.push(`no review page was built for ${route}`);
  }
}

const links = new Set();
for (const name of filesUnder(distDir)) {
  // latin1 reads any file at all, and a link is ASCII in every one of them.
  const text = readFileSync(join(distDir, name), "latin1");
  for (const [link] of text.matchAll(/href="[^"\n]*\.md[^"\n]*"/g)) {
    if (!/^href="https?:\/\//.test(link)) links.add(link);
  }
}
for (const link of [...links].sort()) {
  failures.push(`${link} points at a .md file and will 404`);
}

if (failures.length) {
  console.error("the built site does not match the reviews and links it was built from:");
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

if (!routes.length) console.warn("warning  no review bundles found, so no page was checked");
console.log(`ok  ${routes.length} review pages built, no internal .md links`);
