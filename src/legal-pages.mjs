// Builds the legal pages (/gizlilik, /kvkk, /kullanim-kosullari, /hesap-silme) from legal.json.
// legal.json is generated in the app repo (scripts/export-legal.mjs from src/features/auth/legalTexts.json), so the
// app and the site always show the same text. Do not edit legal.json by hand.
// The pages reuse blog.html as the shell: same head, styles, logo, top menu, closing band and footer.
// TODO(hukuk): draft texts; final wording after the lawyer's review, company details once the company is founded.

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Escapes text, then links e-mail addresses and sipyikat.com page addresses */
function inline(text) {
  return esc(text)
    .replace(/[a-z0-9._-]+@sipyikat\.com/g, (m) => `<a href="mailto:${m}">${m}</a>`)
    .replace(/sipyikat\.com\/([a-z-]+)/g, (m, slug) => `<a href="${slug}">${m}</a>`);
}

function body(blocks) {
  let html = "";
  let list = false;
  for (const b of blocks) {
    if (b.startsWith("- ")) {
      if (!list) html += "<ul>";
      list = true;
      html += `<li>${inline(b.slice(2))}</li>`;
      continue;
    }
    if (list) html += "</ul>";
    list = false;
    html += b.startsWith("## ") ? `<h2>${inline(b.slice(3))}</h2>` : `<p>${inline(b)}</p>`;
  }
  if (list) html += "</ul>";
  return html;
}

/** "06.12.2026" → "6 Aralık 2026" */
function dateTr(t) {
  const [d, m, y] = String(t).split(".").map(Number);
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  if (!d || !m || !y || m > 12) throw new Error(`legal.json: invalid date ${t}`);
  return { iso, text: `${d} ${months[m - 1]} ${y}` };
}

const CSS = `
/* Yasal sayfalar (src/legal-pages.mjs) */
.lhero{padding:132px 0 64px}
.lhero h1{max-width:900px;font-size:clamp(2.1rem,4.6vw,3.3rem)}
.lhero .meta{margin-top:18px;color:#fff}
.lbody{margin-top:56px;margin-bottom:24px}
.lbody a{color:var(--primary-ink);font-weight:700}
.lbody h2:first-child{margin-top:0}
.lother{max-width:720px;margin:48px auto 104px;padding:24px 26px;border:1px solid var(--line);border-radius:24px;background:var(--bg)}
.lother h2{margin:0 0 12px;font-size:1.1rem}
.lother ul{display:flex;flex-wrap:wrap;gap:8px}
.lother a{display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:20px;background:#fff;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:.94rem;font-weight:700}
.lother a:hover{border-color:var(--primary);color:var(--primary-ink)}
@media (max-width:640px){.lhero{padding:104px 0 44px}.lbody{margin-top:36px}.lother{margin:36px var(--gutter) 72px}}
`;

const ORDER = ["privacy", "kvkk", "terms", "deletion"];

function main(legal, key) {
  const d = legal.docs[key];
  const date = dateTr(legal.updated);
  const others = ORDER.filter((k) => k !== key)
    .map((k) => `<li><a href="${legal.docs[k].slug}">${esc(legal.docs[k].title)}</a></li>`)
    .join("");
  return `<article>
      <header class="band lhero">
        <div class="deco-rings" aria-hidden="true">
          <span class="ring" style="width:560px;height:560px;border-width:76px;right:-200px;top:-240px"></span>
          <span class="ring" style="width:240px;height:240px;border-width:38px;left:-110px;bottom:-120px"></span>
          <span class="bub o" style="width:22px;height:22px;right:30%;top:120px"></span>
          <span class="bub f" style="width:9px;height:9px;right:27%;top:100px"></span>
        </div>
        <div class="wrap">
          <span class="kicker">Yasal</span>
          <h1>${esc(d.title)}</h1>
          <p class="lede">${inline(d.summary)}</p>
          <div class="meta"><span>Son güncelleme: <time datetime="${date.iso}">${date.text}</time></span><span class="dot" aria-hidden="true"></span><span>Sürüm ${esc(legal.version)}</span></div>
        </div>
      </header>
      <div class="wrap"><div class="abody lbody">${body(d.blocks)}</div></div>
      <nav class="lother" aria-label="Diğer yasal metinler"><h2>Diğer metinler</h2><ul>${others}</ul></nav>
    </article>`;
}

/** Replaces exactly one occurrence; fails the build if the shell changed and the marker is gone */
function replaceOnce(html, find, replacement, what) {
  const i = typeof find === "string" ? html.indexOf(find) : html.search(find);
  if (i === -1) throw new Error(`legal pages: ${what} not found in blog.html`);
  return html.replace(find, () => replacement);
}

/** Returns [[fileName, html], ...] for every legal page */
export function buildLegalPages(blogHtml, legal) {
  for (const k of ORDER) if (!legal.docs?.[k]) throw new Error(`legal.json: missing document ${k}`);
  return ORDER.map((key) => {
    const d = legal.docs[key];
    const title = `${d.title} – Şıpyıkat`;
    let html = blogHtml;
    html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`, "<title>");
    html = replaceOnce(html, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(d.summary)}">`, "meta description");
    html = replaceOnce(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`, "og:title");
    html = replaceOnce(html, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(d.summary)}">`, "og:description");
    html = replaceOnce(html, "</style>", `${CSS}</style>`, "</style>");
    // The blog list/article renderer is not needed on legal pages
    html = replaceOnce(html, /<script>\s*\/\* =+\s*BLOG YAZILARI[\s\S]*?<\/script>\s*/, "", "blog script");
    html = html.replaceAll(' aria-current="page"', "");
    html = replaceOnce(html, '<main id="app"></main>', `<main id="app">${main(legal, key)}</main>`, '<main id="app">');
    // Mark the current page in the footer's legal links
    html = html.replace(`<a href="${d.slug}">`, `<a href="${d.slug}" aria-current="page">`);
    return [`${d.slug}.html`, html];
  });
}
