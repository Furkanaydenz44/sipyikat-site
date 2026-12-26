// Speed optimizations applied to the built pages only (the source HTML is not changed).
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const key = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);

// Photos embedded in the HTML as base64 made the page 1.4 MB and blocked the first paint.
// Each one becomes its own file, so it loads in parallel and loading="lazy" works.
// img/opt/<hash of original>.webp is a smaller version made by hand; a photo without one
// is served as the original JPEG/PNG/WebP, so new photos need no extra step.
export function extractImages(html, out) {
  mkdirSync(`${out}/img/opt`, { recursive: true });
  return html.replace(/data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]{2000,})/g, (_, type, b64) => {
    const buf = Buffer.from(b64, "base64");
    const name = key(buf);
    if (existsSync(`img/opt/${name}.webp`)) return `img/opt/${name}.webp`;
    const file = `img/opt/${name}.${type === "jpeg" ? "jpg" : type}`;
    writeFileSync(`${out}/${file}`, buf);
    return file;
  });
}

// The logo drawing (2 x 77 KB) sat in front of the header in the HTML, so the header arrived
// late. img/opt/<hash of drawing>.svgpart is the same drawing with fewer digits.
export const smallerLogos = (html) =>
  html.replace(/(<symbol id="logo(?:-white)?"[^>]*>)([\s\S]*?)(<\/symbol>)/g, (all, open, inner, close) => {
    const small = `img/opt/${key(inner.replace(/\r\n/g, "\n"))}.svgpart`;
    return existsSync(small) ? open + readFileSync(small, "utf8") + close : all;
  });

// The phone mockups are SVGs with blur filters that Safari redraws on the CPU. Use a picture of
// the finished phone (shadow included, hence the margins) when there is one for exactly this SVG;
// a changed mockup falls back to the live SVG. Run before extractImages.
export function phonePictures(html) {
  let first = true;
  html = html.replace(/<svg viewBox="0 0 72\.5 150" role="img" aria-label="([^"]*)">[\s\S]*?<\/svg>/g, (svg, label) => {
    const id = key(svg.replace(/\r\n/g, "\n").replace(/aria-label="[^"]*"/, "").replace(/scr\d/g, "scr"));
    if (!existsSync(`img/opt/${id}.webp`)) return svg;
    const load = first ? 'fetchpriority="high"' : 'loading="lazy"';
    first = false;
    return `<span class="phone-pic"><img src="img/opt/${id}.webp" alt="${label}" width="900" height="1541" decoding="async" ${load}></span>`;
  });
  // Drop the frame drawings once nothing uses them.
  for (const id of ["iphone-frame", "iphone-island"]) {
    if (!html.includes(`href="#${id}"`)) html = html.replace(new RegExp(`<symbol id="${id}"[\\s\\S]*?</symbol>\\s*`), "");
  }
  return html;
}

// Blog covers: use the smaller version when there is one for exactly this file.
export function smallerCovers(html) {
  return html.replace(/"(img\/blog\/[^"]+\.(?:webp|jpg|png))"/g, (all, file) => {
    if (!existsSync(file)) return all;
    const small = `img/opt/${key(readFileSync(file))}.webp`;
    return existsSync(small) ? `"${small}"` : all;
  });
}

// Noto Sans from our own domain instead of a render-blocking request to Google Fonts.
const fontFiles = [
  ["noto-sans-latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],
  ["noto-sans-latin-ext", "U+0100-0130,U+0132-0151,U+0154-017F,U+20BA"],
];
export function selfHostFonts(html, out) {
  const google = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\s*<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">/;
  if (!google.test(html)) return html; // font choice changed in the source: keep what it says
  mkdirSync(`${out}/fonts`, { recursive: true });
  let links = "";
  let css = "";
  for (const [name, range] of fontFiles) {
    const src = `fonts/${name}.woff2`;
    const url = `/fonts/${name}.${key(readFileSync(src)).slice(0, 8)}.woff2`;
    copyFileSync(src, `${out}${url}`);
    links += `<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin>\n`;
    css += `@font-face{font-family:"Noto Sans";font-style:normal;font-weight:400 800;font-display:swap;src:url(${url}) format("woff2");unicode-range:${range}}\n`;
  }
  return html.replace(google, `${links}<style>\n${css}</style>`);
}

// Phones: blurring what is behind the sticky menu on every scroll frame is expensive, and
// invisible because the menu is 96% opaque.
const phoneCss = `<style>.phone-pic{display:block;position:relative;aspect-ratio:72.5/150}.phone-pic img{position:absolute;left:-25%;top:-7.25%;width:150%;max-width:none;height:auto;pointer-events:none}@media (max-width:1040px){.top.solid{background:rgba(255,255,255,.98);-webkit-backdrop-filter:none;backdrop-filter:none}}@media (max-width:640px){:root{--shadow:0 6px 14px rgba(0,160,180,.12)}.top.solid{box-shadow:0 1px 0 var(--line),0 4px 10px rgba(0,60,68,.06)}.top.tint{box-shadow:0 1px 0 rgba(255,255,255,.22),0 4px 10px rgba(0,98,108,.1)}.motion [data-reveal]{transform:translateY(12px);transition-duration:.35s}.motion [data-reveal].in{transform:none}}.cloud.rest li{animation-play-state:paused}</style>\n`;
export const addPhoneCss = (html) => html.replace("</head>", () => `${phoneCss}</head>`);

// The floating bubbles animate forever; stop them while they are off screen.
export const restScript = `<script>(function(){var c=document.querySelector('.cloud');if(c&&'IntersectionObserver' in window)new IntersectionObserver(function(e){c.classList.toggle('rest',!e[e.length-1].isIntersecting)},{rootMargin:'100px'}).observe(c)})();</script>\n`;

// Names under these folders contain a content hash, so browsers may keep them for good.
export const cacheHeaders = `/img/opt/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
`;
