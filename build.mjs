// Copies the site into public/ for Cloudflare Workers static assets.
// sipyikat-web.html is the home page, so it is also served as index.html.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";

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

const pages = [
  ["sipyikat-web.html", "index.html"],
  ["sipyikat-web.html", "sipyikat-web.html"],
  ["blog.html", "blog.html"],
];
for (const [src, dest] of pages) {
  writeFileSync(`${out}/${dest}`, versionRefs(readFileSync(src, "utf8"), '"'));
}

console.log(`Built public/ (pages + img/ + video/ + ${rootFiles.join(", ") || "no root files"})`);
console.log(`Icon versions: ${Object.values(versioned).join(", ")}`);
