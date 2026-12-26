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
const phoneCss = `<style>@media (max-width:1040px){.top.solid{background:rgba(255,255,255,.98);-webkit-backdrop-filter:none;backdrop-filter:none}}.cloud.rest li{animation-play-state:paused}</style>\n`;
export const addPhoneCss = (html) => html.replace("</head>", () => `${phoneCss}</head>`);

// The floating bubbles animate forever; stop them while they are off screen.
export const restScript = `<script>(function(){var c=document.querySelector('.cloud');if(c&&'IntersectionObserver' in window)new IntersectionObserver(function(e){c.classList.toggle('rest',!e[e.length-1].isIntersecting)},{rootMargin:'100px'}).observe(c)})();</script>\n`;

// Names under these folders contain a content hash, so browsers may keep them for good.
export const cacheHeaders = `/img/opt/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
`;
