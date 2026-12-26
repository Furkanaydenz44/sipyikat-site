// Copies the site into public/ for Cloudflare Workers static assets.
// sipyikat-web.html is the home page, so it is also served as index.html.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { buildLegalPages } from "./src/legal-pages.mjs";
import { addPhoneCss, cacheHeaders, extractImages, phonePictures, restScript, selfHostFonts, smallerCovers, smallerLogos } from "./src/optimize.mjs";

const out = "public";
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

// Asset folders the pages link to (images, icons, intro video and its captions).
for (const dir of ["img", "video"]) {
  if (existsSync(dir)) cpSync(dir, `${out}/${dir}`, { recursive: true });
}

// Root-level web files: favicon, apple-touch-icon, web manifest, robots.txt, sitemap.xml...
const rootExts = [".ico", ".png", ".svg", ".webp", ".jpg", ".webmanifest", ".txt", ".xml"];
const rootFiles = readdirSync(".").filter(
  (f) => statSync(f).isFile() && rootExts.some((ext) => f.toLowerCase().endsWith(ext)),
);
for (const f of rootFiles) cpSync(f, `${out}/${f}`);

// Browsers cache favicons for weeks under the same URL (sipyikat.com kept showing the old
// hosting placeholder's icon). Add a content hash (?v=...) to icon links, so any icon
// change gets a new URL and every browser fetches it again.
const iconFiles = [
  "favicon.ico",
  "apple-touch-icon.png",
  "site.webmanifest",
  "img/icons/icon-192.png",
  "img/icons/icon-512.png",
  "img/icons/icon-maskable-512.png",
];
const version = (f) => createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 8);
const versioned = Object.fromEntries(iconFiles.filter(existsSync).map((f) => [f, `${f}?v=${version(f)}`]));

const versionRefs = (text, quote) => {
  for (const [file, url] of Object.entries(versioned)) {
    text = text.split(`${quote}${file}${quote}`).join(`${quote}${url}${quote}`);
  }
  return text;
};

if (existsSync("site.webmanifest")) {
  writeFileSync(`${out}/site.webmanifest`, versionRefs(readFileSync("site.webmanifest", "utf8"), '"'));
}

// Home page only: keep href="#" links (logo, footer placeholders) from adding "#" to the URL.
const noEmptyHash = `<script>\n${readFileSync("src/no-empty-hash.js", "utf8")}</script>\n`;
const injectBeforeBodyEnd = (html, snippet) => {
  const i = html.lastIndexOf("</body>");
  if (i === -1) throw new Error("</body> not found; cannot inject script");
  return html.slice(0, i) + snippet + html.slice(i);
};

const optimize = (html) => addPhoneCss(selfHostFonts(smallerCovers(extractImages(phonePictures(smallerLogos(html)), out)), out));

const pages = [
  ["sipyikat-web.html", "index.html", true],
  ["sipyikat-web.html", "sipyikat-web.html", true],
  ["blog.html", "blog.html", false],
];
for (const [src, dest, home] of pages) {
  let html = versionRefs(readFileSync(src, "utf8"), '"');
  if (home) html = injectBeforeBodyEnd(html, noEmptyHash + restScript);
  html = optimize(html);
  writeFileSync(`${out}/${dest}`, html);
}

// Legal pages (/gizlilik, /kvkk, /kullanim-kosullari, /hesap-silme) from legal.json, in the blog page's shell.
// legal.json comes from the app repo: node scripts/export-legal.mjs <this folder>
const legal = JSON.parse(readFileSync("legal.json", "utf8"));
const legalPages = buildLegalPages(versionRefs(readFileSync("blog.html", "utf8"), '"'), legal);
for (const [dest, html] of legalPages) writeFileSync(`${out}/${dest}`, optimize(html));
writeFileSync(`${out}/_headers`, cacheHeaders);
console.log(`Legal pages: ${legalPages.map(([f]) => f).join(", ")} (text version ${legal.version})`);

console.log(`Built public/ (pages + img/ + video/ + ${rootFiles.join(", ") || "no root files"})`);
console.log(`Icon versions: ${Object.values(versioned).join(", ")}`);
