#!/usr/bin/env node
/**
 * Generates static, crawlable SEO assets directly from public/pharmacy/registry.js:
 *  1. Populates <!-- tool-index:start --> ... <!-- tool-index:end --> in public/index.html
 *     with real <a href="/tools/<id>"> links for every tool.
 *  2. Syncs public/pharmacy.html from public/index.html (preserving canonical="/").
 *  3. Generates 40 individual static HTML pages in public/tools/<id>.html so crawlers
 *     can index each calculator & clinical tool directly at /tools/<id>.
 *  4. Regenerates public/sitemap.xml with /, /dockflow, and all 40 /tools/<id> URLs.
 *
 * Usage: bun scripts/seo_tool_index.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { TOOLS, CATEGORIES } from "../public/pharmacy/registry.js";

const PUBLIC = resolve(import.meta.dirname, "..", "public");
const INDEX_FILE = resolve(PUBLIC, "index.html");
const PHARMACY_FILE = resolve(PUBLIC, "pharmacy.html");
const TOOLS_DIR = resolve(PUBLIC, "tools");
const SITEMAP_FILE = resolve(PUBLIC, "sitemap.xml");
const BASE_URL = "https://pharmacy-interactive.pages.dev";
const LASTMOD = "2026-12-02";
const START = "<!-- tool-index:start -->";
const END = "<!-- tool-index:end -->";

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const byCat = new Map(CATEGORIES.map((c) => [c.id, []]));
for (const tool of TOOLS) {
  if (!byCat.has(tool.cat)) byCat.set(tool.cat, []);
  byCat.get(tool.cat).push(tool);
}

const catById = new Map(CATEGORIES.map((c) => [c.id, c]));

const groups = [...byCat.entries()]
  .filter(([, tools]) => tools.length)
  .map(([catId, tools]) => {
    const cat = catById.get(catId);
    const label = cat ? cat.name : catId;
    const items = tools
      .map(
        (t) =>
          `        <li style="margin:0 0 6px"><a href="/tools/${esc(t.id)}" style="font-weight:700">${esc(t.title)}</a> — ${esc(t.blurb)}</li>`
      )
      .join("\n");
    return `    <h3 style="font-size:15px;margin:18px 0 8px">${esc(label)} (${tools.length})</h3>\n    <ul style="margin:0;padding-left:20px">\n${items}\n    </ul>`;
  })
  .join("\n");

const block = `${START}
  <section id="tool-index" aria-labelledby="tool-index-title" style="border-top:1px solid rgba(128,128,128,.25);padding:28px 20px 10px;max-width:920px;margin:0 auto;font-size:14px;line-height:1.7">
    <h2 id="tool-index-title" style="font-size:19px;margin:0 0 8px">All ${TOOLS.length} tools in Pharmacy Interactive</h2>
    <p style="margin:0 0 10px;opacity:.9">Every tool below runs entirely on-device in the browser — no upload, no account, no telemetry. Grouped by clinical domain.</p>
${groups}
  </section>
  ${END}`;

const html = readFileSync(INDEX_FILE, "utf8");
const start = html.indexOf(START);
const end = html.indexOf(END);
if (start === -1 || end === -1 || end < start) {
  console.error("tool-index markers not found in public/index.html");
  process.exit(1);
}

const updatedIndex = html.slice(0, start) + block + html.slice(end + END.length);
writeFileSync(INDEX_FILE, updatedIndex);
writeFileSync(PHARMACY_FILE, updatedIndex);

mkdirSync(TOOLS_DIR, { recursive: true });

for (const tool of TOOLS) {
  const cat = catById.get(tool.cat);
  const catName = cat ? cat.name : tool.cat;
  const pageUrl = `${BASE_URL}/tools/${tool.id}`;
  const titleText = `${tool.title} — Pharmacy Interactive`;
  const rawDesc = `${tool.blurb} Free, 100% on-device ${catName.toLowerCase()} calculator in Pharmacy Interactive.`;
  const descText = rawDesc.length > 158 ? `${rawDesc.slice(0, 155).replace(/\s+\S*$/, "")}…` : rawDesc;
  const siblings = (byCat.get(tool.cat) || []).filter((s) => s.id !== tool.id);
  const siblingList = siblings.length
    ? siblings
        .map(
          (s) =>
            `<li><a href="/tools/${esc(s.id)}">${esc(s.title)}</a> — ${esc(s.blurb)}</li>`
        )
        .join("\n        ")
    : `<li><a href="/">Browse all ${TOOLS.length} Pharmacy Interactive calculators</a></li>`;

  const ldJson = JSON.stringify(
    {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "@id": `${pageUrl}#tool`,
          name: tool.title,
          url: pageUrl,
          image: `${BASE_URL}/og-image.png`,
          description: descText,
          applicationCategory: "HealthApplication",
          operatingSystem: "All modern browsers",
          browserRequirements: "Requires JavaScript. Requires HTML5.",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          isPartOf: { "@id": `${BASE_URL}/#app` },
          author: {
            "@type": "Person",
            name: "Bhavik Sakarkar",
            url: "https://bhavik-sakarkar-portfolio.pages.dev",
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Pharmacy Interactive", item: `${BASE_URL}/` },
            { "@type": "ListItem", position: 2, name: catName, item: `${BASE_URL}/#cat-${tool.cat}` },
            { "@type": "ListItem", position: 3, name: tool.title, item: pageUrl },
          ],
        },
        {
          "@type": "FAQPage",
          "@id": `${pageUrl}#faq`,
          mainEntity: [
            {
              "@type": "Question",
              name: `What does ${tool.title} calculate?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: `${tool.title} is part of Pharmacy Interactive (${catName}): ${tool.blurb}`,
              },
            },
            {
              "@type": "Question",
              name: `Does ${tool.title} upload patient data?`,
              acceptedAnswer: {
                "@type": "Answer",
                text: "No. Every calculation runs deterministically on-device inside your browser with zero uploads, zero account sign-up, and zero telemetry.",
              },
            },
          ],
        },
      ],
    },
    null,
    2
  ).replace(/</g, "\\u003c");

  const toolHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#121212" />
  <meta name="color-scheme" content="dark" />
  <title>${esc(titleText)}</title>
  <meta name="description" content="${esc(descText)}" />
  <meta name="author" content="Bhavik Sakarkar" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  <meta name="google-site-verification" content="aSH94K901T9yxSxHWnoP88D_exEuAlXMi2A6PLlMqo0" />
  <meta name="google-site-verification" content="K2iOdhhxbD46DTYmcah63XfYKlZEsbhFY-d0JGiNsdU" />
  <meta name="google-site-verification" content="y3AhwapDh_X-M0__tnlQNungG0NIlCqY4Yb3Hijxhqk" />
  <meta name="msvalidate.01" content="298B68D4FEB19B871DB381DC1884545B" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" href="/icon.png" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Pharmacy Interactive" />
  <meta property="og:title" content="${esc(titleText)}" />
  <meta property="og:description" content="${esc(descText)}" />
  <meta property="og:url" content="${esc(pageUrl)}" />
  <meta property="og:image" content="${BASE_URL}/og-image.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${esc(tool.title)} — Pharmacy Interactive" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(titleText)}" />
  <meta name="twitter:description" content="${esc(descText)}" />
  <meta name="twitter:image" content="${BASE_URL}/og-image.png" />
  <meta name="twitter:creator" content="@whosh289" />
  <link rel="stylesheet" href="/pharmacy.css?v=3.5.1" />
  <script type="application/ld+json">
${ldJson}
  </script>
  <script type="module" src="/pharmacy/app.js"></script>
</head>
<body>
  <header class="topbar">
    <div class="top-disclaimer-ribbon">
      <span class="ribbon-badge">⚠️ EDUCATIONAL SIMULATION ONLY</span>
      <span class="ribbon-text">Verify every calculation independently. Clinical decisions remain yours.</span>
    </div>
    <div class="topbar-main">
      <a class="brand" href="/" style="text-decoration:none;color:inherit">
        <div class="brand-mark"><img src="/icon.png" alt="Pharmacy Interactive Mark" width="38" height="38" /></div>
        <div>
          <div class="brand-title">Pharmacy Interactive</div>
          <div class="brand-sub">Simulations · Calculators · Decisions</div>
        </div>
      </a>
      <a class="hub-btn" href="/" aria-label="Browse all tools">☰ All tools</a>
      <div class="edu-tag-top" id="topEduTag" title="Educational simulation only: Any calculation you perform or use here is solely your responsibility to independently calculate and verify.">
        <span class="edu-tag-dot" aria-hidden="true"></span>
        <span class="edu-main-text">EDU ONLY</span>
        <span class="edu-sub-text">· VERIFY EVERYTHING · YOUR RESPONSIBILITY</span>
      </div>
      <div class="search-wrap">
        <span class="search-icon">⌕</span>
        <input id="toolSearch" type="text" placeholder="Search ${TOOLS.length} tools…" autocomplete="off" spellcheck="false" aria-label="Search tools" />
      </div>
    </div>
  </header>

  <div class="shell">
    <aside class="sidebar" id="sidebar" aria-label="Tool navigation"></aside>
    <main class="content" id="main">
      <div class="tool-head">
        <div class="crumbs"><a href="/">Pharmacy Interactive</a> / ${esc(catName)}</div>
        <h1>${esc(tool.title)}</h1>
        <p>${esc(tool.blurb)}</p>
      </div>
      <section class="panel" style="padding:18px 20px;margin-bottom:20px">
        <h2 style="font-size:16px;margin:0 0 8px">About ${esc(tool.title)}</h2>
        <p style="margin:0 0 10px;opacity:.9">${esc(tool.blurb)} Free, 100% on-device ${esc(catName.toLowerCase())} tool in Pharmacy Interactive. All computations run locally in your browser tab with zero patient data upload and zero telemetry.</p>
        <p style="margin:0;opacity:.85">Category: <strong>${esc(catName)}</strong> · <a href="/">All ${TOOLS.length} Pharmacy Interactive tools</a> · <a href="/dockflow">DockFlow 3D Docking</a></p>
      </section>
      <section class="panel" style="padding:18px 20px;margin-bottom:20px">
        <h2 style="font-size:15px;margin:0 0 8px">Frequently asked questions</h2>
        <dl style="margin:0;display:grid;gap:10px;font-size:13.5px">
          <div>
            <dt style="font-weight:700">What does ${esc(tool.title)} calculate?</dt>
            <dd style="margin:3px 0 0;opacity:.9">${esc(tool.title)} is part of Pharmacy Interactive (${esc(catName)}): ${esc(tool.blurb)}</dd>
          </div>
          <div>
            <dt style="font-weight:700">Does ${esc(tool.title)} upload patient data?</dt>
            <dd style="margin:3px 0 0;opacity:.9">No. Every calculation runs deterministically on-device inside your browser with zero uploads, zero account sign-up, and zero telemetry.</dd>
          </div>
        </dl>
      </section>
      <section class="panel" style="padding:18px 20px">
        <h2 style="font-size:15px;margin:0 0 10px">More tools in ${esc(catName)}</h2>
        <ul style="margin:0;padding-left:20px;line-height:1.8">
        ${siblingList}
        </ul>
      </section>
    </main>
  </div>

  <footer class="made-by-footer" style="border-top:1px solid rgba(128,128,128,.25);background:rgba(128,128,128,.06);padding:18px 16px;text-align:center;font-size:12.5px;line-height:1.9">
    <div>Made by <a href="https://bhavik-sakarkar-portfolio.pages.dev" style="font-weight:600;text-decoration:underline">Bhavik Sakarkar</a></div>
    <div style="opacity:.85">
      <a href="/" style="text-decoration:none">Pharmacy Interactive Home</a> ·
      <a href="/dockflow" style="text-decoration:none">DockFlow</a> ·
      <a href="https://bhavik-sakarkar-portfolio.pages.dev" style="text-decoration:none">Portfolio</a>
    </div>
  </footer>
</body>
</html>
`;

  writeFileSync(resolve(TOOLS_DIR, `${tool.id}.html`), toolHtml);
}

const sitemapUrls = [
  { loc: `${BASE_URL}/`, changefreq: "weekly", priority: "1.0" },
  { loc: `${BASE_URL}/dockflow`, changefreq: "monthly", priority: "0.9" },
  ...TOOLS.map((t) => ({
    loc: `${BASE_URL}/tools/${t.id}`,
    changefreq: "monthly",
    priority: "0.8",
  })),
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
writeFileSync(SITEMAP_FILE, sitemapXml);

const words = updatedIndex
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .split(/\s+/)
  .filter(Boolean).length;
console.log(
  `Injected ${TOOLS.length} tools in ${groups.split("<h3").length - 1} groups, generated ${TOOLS.length} /tools/<id>.html pages, and wrote ${sitemapUrls.length} URLs to sitemap.xml. Static HTML words: ${words}`
);
