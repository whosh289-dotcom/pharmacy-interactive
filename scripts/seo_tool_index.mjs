#!/usr/bin/env bun
/**
 * Builds crawlable, Answer-Engine-Optimized (AEO) & Semantic SEO static assets:
 *  1. Synchronizes public/schema.jsonld + inline JSON-LD on public/index.html & public/pharmacy.html.
 *  2. Injects complete 10-domain tool catalog (<!-- tool-index:start -->..end), #faq-static, and
 *     #about-static INSIDE <main id="main"> of public/index.html (copied to public/pharmacy.html
 *     and root index.html).
 *  3. Generates /tools/index.html + 40 rich standalone pages under public/tools/<id>.html with
 *     domain study context, sibling internal links, and matching WebPage/WebApplication/BreadcrumbList/FAQPage JSON-LD.
 *  4. Regenerates public/sitemap.xml with /, /dockflow, /pharmacy, /tools, and all 40 /tools/<id> URLs.
 *
 * Usage: bun scripts/seo_tool_index.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLS, CATEGORIES } from "../public/pharmacy/registry.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const INDEX_FILE = resolve(ROOT, "public", "index.html");
const PHARMACY_FILE = resolve(ROOT, "public", "pharmacy.html");
const ROOT_INDEX_FILE = resolve(ROOT, "index.html");
const SCHEMA_FILE = resolve(ROOT, "public", "schema.jsonld");
const SITEMAP_FILE = resolve(ROOT, "public", "sitemap.xml");
const TOOLS_DIR = resolve(ROOT, "public", "tools");
const BASE_URL = "https://pharmacy-interactive.pages.dev";
const AUTHOR_URL = "https://bhavik-sakarkar-portfolio.pages.dev";
const GITHUB_PROFILE = "https://github.com/whosh289-dotcom";
const GITHUB_REPO = "https://github.com/whosh289-dotcom/pharmacy-interactive";
const LASTMOD = new Date().toISOString().slice(0, 10);

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const DOMAIN_CONTEXT = {
  pk: {
    audience: "Pharmacokinetics researchers, PharmD students, clinical pharmacologists, and medicinal chemists",
    highlights: "Crippen LogP / Ertl TPSA SMILES ADME descriptors, Lipinski/Ghose/Veber/Egan/Muegge rules, BOILED-Egg GI/BBB models, 80-monograph first-order half-life decay, hepatic/gut first-pass extraction, CYP450 induction/inhibition curves, and two-compartment ODE distribution.",
  },
  moa: {
    audience: "Pharmacology educators, pharmacy students, and preclinical drug discovery teams",
    highlights: "GPCR receptor occupancy & Schild antagonism, multi-step intracellular cascade amplification (10^6-fold), and SAR substituent trade-offs on lipophilicity, potency, and CNS penetration.",
  },
  clinical: {
    audience: "Hospital pharmacists, ICU/ID clinical specialists, and pharmacy trainees",
    highlights: "120-drug DDI network, 16-drug IV Y-site compatibility grid, Cockcroft-Gault & 2021 race-free CKD-EPI renal dosing, Sawchuk-Zaske vancomycin & Hartford aminoglycoside TDM, Adrogue-Madias electrolyte correction, Davenport ABG & Winter's compensation, local antibiograms, and CDC opioid MME tapering.",
  },
  pgx: {
    audience: "Clinical pharmacogenomics practitioners, genetics educators, and pharmacy learners",
    highlights: "CPIC-style diplotype-to-phenotype prescribing rules for CYP2C19, CYP2C9/VKORC1, CYP2D6, TPMT, HLA-B*57:01, and SLCO1B1 plus chromosomal pharmacogene mapping.",
  },
  tox: {
    audience: "Emergency medicine clinicians, poison control trainees, and toxicology students",
    highlights: "22 curated antidote protocols with clinical traps, Rumack-Matthew acetaminophen toxicity nomogram, and 110 kg weight-capped Prescott 3-bag IV N-acetylcysteine resuscitation math.",
  },
  bio: {
    audience: "Biologics formulation scientists, immunology students, and biosimilar reviewers",
    highlights: "Monoclonal antibody, ADC, Fab, and bispecific construct engineering alongside Fc glycan comparability scoring (afucosylation, galactosylation, sialylation, methionine oxidation, aggregates).",
  },
  pharm: {
    audience: "Compounding pharmacists, formulation R&D engineers, and regulatory scientists",
    highlights: "Alligation alternate squares, capsule powder displacement, Heckel tablet compaction, Arrhenius stability & ICH photostability, 33-excipient incompatibility screening, Schuirmann TOST 90% CI bioequivalence, Van Slyke buffer/isotonicity compounding, ternary SMEDDS phase diagrams, and USP <711> dissolution f1/f2 biowaivers.",
  },
  comm: {
    audience: "Community pharmacists, ambulatory care educators, and pharmacy interns",
    highlights: "Commercial 4-tier insurance copay modeling, 18 solid-state pill imprint teaching records, 40 openFDA NDC products with live openFDA lookup, MDI/DPI/insulin pen device technique coaching, and 80% PDC weekly adherence planning.",
  },
  dock: {
    audience: "Computational chemists, structural biology students, and structure-based drug design teams",
    highlights: "Discovery Studio crystallographic water/heteroatom preparation, SMILES/PubChem ligand parsing, PyRx binding pocket grid configuration, 9-mode Vina-protocol affinity scoring via /api/dock, and 3Dmol.js complex inspection.",
  },
  ref: {
    audience: "Regulatory affairs teams, academic reviewers, and computational pharmacy developers",
    highlights: "Directory of 13 curated clinical/chemical repositories, 33 global regulatory agencies, live openFDA/PubChem/Health Canada DPD API testers, and 12 step-by-step verified mathematical proofs.",
  },
};

const canonicalPerson = {
  "@type": "Person",
  "@id": `${BASE_URL}/#person`,
  name: "Bhavik Sakarkar",
  description: "Vibe coder and student developer",
  url: AUTHOR_URL,
  sameAs: [AUTHOR_URL, GITHUB_PROFILE, GITHUB_REPO],
};

const canonicalWebsite = {
  "@type": "WebSite",
  "@id": `${BASE_URL}/#website`,
  url: `${BASE_URL}/`,
  name: "Pharmacy Interactive",
  alternateName: ["Interactive Pharmacy", "Pharmacy Interactive & DockFlow"],
  description:
    "Online interactive pharmacy calculators, clinical pharmacology simulations, compounding tools, and DockFlow molecular docking workbench",
  publisher: { "@id": `${BASE_URL}/#person` },
};

const HOME_FAQS = [
  {
    q: "What is Pharmacy Interactive (Interactive Pharmacy Suite)?",
    a: `Pharmacy Interactive (also searched as Interactive Pharmacy) is a free web application hosting ${TOOLS.length} interactive pharmacy calculators, clinical pharmacology simulations, compounding tools, and molecular docking utilities across ${CATEGORIES.length} scientific domains, plus the standalone DockFlow workbench at /dockflow (computational software for pharmacy education and research — distinct from local retail drugstores).`,
  },
  {
    q: "Who built Pharmacy Interactive?",
    a: "Pharmacy Interactive and DockFlow were created by Bhavik Sakarkar, a vibe coder and student developer (portfolio at bhavik-sakarkar-portfolio.pages.dev and source code on GitHub under whosh289-dotcom/pharmacy-interactive).",
  },
  {
    q: "Do calculations run locally or send data to external servers?",
    a: "All core clinical, pharmacokinetic, ADME, compounding, and toxicology mathematical models run locally in browser JavaScript memory with zero telemetry. Optional user-triggered actions query same-origin proxy endpoints (/api/pubchem, /api/fda/ndc, /api/fda/label, /api/ca/drug, /api/dock), RCSB PDB, or load 3Dmol.js from 3Dmol.org.",
  },
  {
    q: "Does Pharmacy Interactive use WebAssembly or work completely offline?",
    a: "No. The application uses vanilla ES module JavaScript, HTML5 Canvas 2D, and inline SVG (with optional 3Dmol.js WebGL rendering) without WebAssembly, Web Workers, or an offline Service Worker.",
  },
  {
    q: "How does the DockFlow molecular docking workbench operate?",
    a: "DockFlow prepares macromolecule PDB files by stripping crystallographic waters and optional cofactors, ingests ligands from SMILES or PubChem, runs 9-mode Vina-protocol affinity scoring via POST /api/dock, and renders interactive 3D complexes with 3Dmol.js.",
  },
  {
    q: "What verified reference datasets are built into Pharmacy Interactive?",
    a: "The suite bundles 80 pharmacokinetic drug monographs, 40 openFDA NDC prescription records, 120 DDI drugs and 63 interaction pairs, 33 pharmaceutical excipients, 22 toxins/toxidromes, 18 solid-state pill cards, 10 SwissADME validation compounds, 95 chemical stability SMILES strings, 13 connected sources, 33 regulatory authorities, and 12 verified mathematical proofs.",
  },
];

const catById = new Map(CATEGORIES.map((c) => [c.id, c]));

/** Generate 3 tool-specific AEO Q&As aligned between visible HTML and FAQPage schema. */
function buildToolFaqs(tool, catName) {
  const usesLiveApi = [
    "dock-workbench",
    "ref-sources",
    "comm-rxdir",
    "comm-pillid",
    "pk-half-life",
    "pharm-capsule",
    "pharm-tablet",
  ].includes(tool.id);
  const topicList = String(tool.keywords || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .join(", ");

  return [
    {
      q: `What does ${tool.title} calculate or simulate in Pharmacy Interactive?`,
      a: `${tool.title} is an interactive pharmacy calculator in the ${catName} domain. ${tool.blurb}`,
    },
    {
      q: `What inputs, formulas, and clinical concepts does ${tool.title} cover?`,
      a: `Users can test curated clinical/pharmaceutical presets, modify interactive sliders and numeric inputs, inspect live Canvas/SVG charts, and explore topics including ${topicList || tool.title.toLowerCase()}.`,
    },
    {
      q: `Are calculations in ${tool.title} executed locally in the browser?`,
      a: usesLiveApi
        ? `Core math and charting execute locally in browser JavaScript with zero accounts or tracking; optional lookup or docking actions query Pharmacy Interactive endpoints (/api/pubchem, /api/fda/ndc, /api/fda/label, /api/ca/drug, or /api/dock) and optional 3Dmol.org rendering when triggered.`
        : `Yes. Core equations, plots, and SMILES parsers in ${tool.title} execute locally in browser JavaScript with zero telemetry. Optional PubChem or openFDA lookups only run if you click a chemical structure or database lookup button.`,
    },
  ];
}

// 1. Canonical home schema.jsonld + inline schema
const catalogItems = [
  ...TOOLS.map((t, idx) => ({
    "@type": "ListItem",
    position: idx + 1,
    name: t.title,
    description: t.blurb,
    url: `${BASE_URL}/tools/${t.id}`,
  })),
  {
    "@type": "ListItem",
    position: TOOLS.length + 1,
    name: "DockFlow Standalone Molecular Docking Workbench",
    description:
      "Dedicated React Discovery Studio preparation, PyRx grid configuration, and AutoDock Vina /api/dock 9-mode affinity scoring workbench.",
    url: `${BASE_URL}/dockflow`,
  },
];

const homeSchemaGraph = {
  "@context": "https://schema.org",
  "@graph": [
    canonicalPerson,
    canonicalWebsite,
    {
      "@type": "WebApplication",
      "@id": `${BASE_URL}/#app`,
      name: "Pharmacy Interactive",
      alternateName: [
        "Interactive Pharmacy",
        "Online Pharmacy Calculators",
        "Pharmacy Interactive & DockFlow",
        "Pharmacy Interactive Workbench",
      ],
      url: `${BASE_URL}/`,
      image: `${BASE_URL}/og-image.png`,
      description: `Interactive pharmacy suite and ${TOOLS.length} online clinical pharmacology, pharmacokinetics, toxicology, pharmacogenomics, pharmaceutics compounding, and molecular docking tools across ${CATEGORIES.length} domains, plus DockFlow at /dockflow.`,
      applicationCategory: "HealthApplication",
      applicationSubCategory: "Interactive Pharmacy & Clinical Pharmacology Simulation Software",
      operatingSystem: "All modern browsers",
      browserRequirements: "Requires JavaScript and HTML5.",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      author: { "@id": `${BASE_URL}/#person` },
      isPartOf: { "@id": `${BASE_URL}/#website` },
      sameAs: [GITHUB_REPO],
      featureList: [
        "Crippen/Ertl SMILES ADME Profiler, Lipinski/Ghose/Veber/Egan/Muegge & BOILED-Egg Model",
        "80-Monograph Multi-Dose Pharmacokinetics & Two-Compartment ODE Simulation",
        "Cockcroft-Gault, 2021 Race-Free CKD-EPI Renal Dosing & Sawchuk-Zaske TDM",
        "120-Drug Interaction Network, ABG Acid-Base Davenport Engine & CDC MME Opioid Taper",
        "Rumack-Matthew & 110kg-Capped Prescott 3-Bag IV N-Acetylcysteine Calculator",
        "CPIC-Aligned Pharmacogenomics Predictor & Biosimilar Glycan Comparability",
        "USP <711> Dissolution f1/f2 Biowaiver, 33-Excipient Matrix & Schuirmann TOST Bioequivalence",
        "40 Bundled openFDA NDC Records + Live openFDA, NCBI PubChem & Health Canada DPD Proxies",
        "DockFlow AutoDock Vina-Protocol /api/dock Scoring & 3Dmol.js Complex Visualization",
      ],
    },
    {
      "@type": "WebPage",
      "@id": `${BASE_URL}/#webpage`,
      url: `${BASE_URL}/`,
      name: `Pharmacy Interactive — Interactive Pharmacy Calculators, Clinical PK & Docking (${TOOLS.length} Tools)`,
      description: `Free interactive pharmacy web app with ${TOOLS.length} online clinical pharmacology, pharmacokinetics, toxicology, compounding, and molecular docking tools built by Bhavik Sakarkar.`,
      isPartOf: { "@id": `${BASE_URL}/#website` },
      mainEntity: { "@id": `${BASE_URL}/#app` },
      about: { "@id": `${BASE_URL}/#catalog` },
      author: { "@id": `${BASE_URL}/#person` },
      dateModified: LASTMOD,
    },
    {
      "@type": "ItemList",
      "@id": `${BASE_URL}/#catalog`,
      name: "Pharmacy Interactive 40-Tool Catalog & DockFlow Workbench",
      numberOfItems: catalogItems.length,
      itemListElement: catalogItems,
    },
    {
      "@type": "FAQPage",
      "@id": `${BASE_URL}/#faq`,
      mainEntity: HOME_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

writeFileSync(SCHEMA_FILE, JSON.stringify(homeSchemaGraph, null, 2) + "\n");

// 2. Build static crawlable body content INSIDE <main id="main"> of public/index.html & public/pharmacy.html
const categorySectionsHtml = CATEGORIES.map((cat) => {
  const list = TOOLS.filter((t) => t.cat === cat.id);
  const items = list
    .map(
      (t) =>
        `        <li style="margin:0 0 6px"><a href="/tools/${esc(t.id)}" style="font-weight:700">${esc(
          t.title
        )}</a> — ${esc(t.blurb)}</li>`
    )
    .join("\n");
  return `    <section id="cat-${esc(cat.id)}" style="margin-top:18px">
      <h3 style="font-size:15px;margin:0 0 8px">${esc(cat.name)} (${list.length})</h3>
      <ul style="margin:0;padding-left:20px">
${items}
      </ul>
    </section>`;
}).join("\n");

const START = "<!-- tool-index:start -->";
const END = "<!-- tool-index:end -->";
const staticMainInner = `<div class="hero">
        <h1><span>Pharmacy Interactive</span> — Interactive Pharmacy, Clinical PK &amp; Docking (${TOOLS.length} Tools)</h1>
        <p class="hero-lead">Free interactive pharmacy web app and online clinical pharmacology lab: renal dosing, pharmacokinetics, ADME profiling, toxicology, compounding maths, openFDA lookup &amp; DockFlow molecular docking.</p>
      </div>
      ${START}
      <section id="tool-index" aria-labelledby="tool-index-title" style="border-top:1px solid rgba(128,128,128,.25);padding:28px 0 10px;font-size:14px;line-height:1.7">
        <h2 id="tool-index-title" style="font-size:19px;margin:0 0 8px">All ${TOOLS.length} interactive pharmacy tools across ${CATEGORIES.length} domains</h2>
        <p style="margin:0 0 10px;opacity:.9">Core mathematical simulations run locally in browser JavaScript with zero telemetry. Optional structure/registry lookups query PubChem, openFDA, Health Canada DPD, or <code>/api/dock</code>. Browse the <a href="/tools">Full Tool Directory</a> or open <a href="/dockflow">DockFlow Standalone Workbench</a>.</p>
${categorySectionsHtml}
      </section>
      ${END}
      <section id="faq-static" aria-labelledby="faq-static-title" style="border-top:1px solid rgba(128,128,128,.25);padding:24px 0 10px;font-size:14px;line-height:1.7">
        <h2 id="faq-static-title" style="font-size:19px;margin:0 0 12px">Frequently asked questions</h2>
        <dl style="margin:0;display:grid;gap:14px">
${HOME_FAQS.map(
  (item) => `          <div>
            <dt style="font-weight:700">${esc(item.q)}</dt>
            <dd style="margin:4px 0 0;opacity:.9">${esc(item.a)}</dd>
          </div>`
).join("\n")}
        </dl>
      </section>
      <section id="about-static" aria-labelledby="about-static-title" style="border-top:1px solid rgba(128,128,128,.25);padding:24px 0 10px;font-size:14px;line-height:1.75">
        <h2 id="about-static-title" style="font-size:19px;margin:0 0 10px">Pharmacy Interactive (Interactive Pharmacy Suite) — Online Pharmacology &amp; Docking Workbench</h2>
        <p style="margin:0 0 12px">Built by <a href="${AUTHOR_URL}">Bhavik Sakarkar</a>, a vibe coder and student developer, and hosted on Cloudflare Pages at <a href="${BASE_URL}">${BASE_URL.replace("https://", "")}</a>. Distinct from brick-and-mortar retail pharmacies, all ${TOOLS.length} interactive tools plus <a href="/dockflow">DockFlow</a> are free, require no accounts, and run standard browser ES modules without WebAssembly or tracking scripts.</p>
        <p style="margin:0;opacity:.85">Educational simulation only — verify every calculation independently. Machine-readable context: <a href="/tools">tools directory</a> · <a href="/llms.txt">llms.txt</a> · <a href="/llms-full.txt">llms-full.txt</a> · <a href="/schema.jsonld">schema.jsonld</a>.</p>
      </section>`;

let indexHtml = readFileSync(INDEX_FILE, "utf8");

indexHtml = indexHtml
  .replace(
    /<title>[\s\S]*?<\/title>/,
    `<title>Pharmacy Interactive — Interactive Pharmacy Calculators, Clinical PK &amp; Docking (${TOOLS.length} Tools)</title>`
  )
  .replace(
    /<meta name="description" content="[^"]*"\s*\/>/,
    `<meta name="description" content="Free interactive pharmacy web app and 40 online clinical pharmacology, pharmacokinetics, toxicology, compounding &amp; DockFlow AutoDock Vina docking calculators built by Bhavik Sakarkar." />`
  )
  .replace(
    /<meta property="og:title" content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="Pharmacy Interactive (Interactive Pharmacy Suite) — ${TOOLS.length} Clinical &amp; PK Calculators" />`
  )
  .replace(
    /<meta name="twitter:title" content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="Pharmacy Interactive (Interactive Pharmacy Suite) — ${TOOLS.length} Clinical &amp; PK Calculators" />`
  )
  .replace(/\s*<meta name="twitter:creator" content="@whosh289"\s*\/>/g, "")
  .replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${JSON.stringify(homeSchemaGraph, null, 2)}\n  </script>`
  );

if (!/meta name="keywords"/.test(indexHtml)) {
  indexHtml = indexHtml.replace(
    /<meta name="author" content="Bhavik Sakarkar" \/>/,
    `<meta name="author" content="Bhavik Sakarkar" />\n  <meta name="keywords" content="interactive pharmacy, pharmacy interactive, clinical pharmacy calculator, pharmacokinetics calculator, cockcroft gault renal dosing, vancomycin tdm calculator, drug interaction checker, iv compatibility chart, rumack matthew nomogram, alligation calculator pharmacy, swissadme profiler, autodock vina online, dockflow, openfda ndc lookup" />`
  );
}

// First clean any post-</main></div> duplicate blocks above <footer> while preserving styles
indexHtml = indexHtml.replace(
  /(<\/main>\s*<\/div>)[\s\S]*?(?=<footer class="made-by-footer")/,
  `$1\n\n  <style>\n    .made-by-footer a { color: inherit; }\n    .made-by-footer a:hover { opacity: 0.75; }\n  </style>\n  `
);

// Inject full static catalog, FAQ, and About inside <main id="main">
const mainRe = /(<main class="content" id="main">)[\s\S]*?(<\/main>)/;
if (!mainRe.test(indexHtml)) {
  console.error("Could not find <main class=\"content\" id=\"main\"> in public/index.html");
  process.exit(1);
}
indexHtml = indexHtml.replace(mainRe, `$1\n      ${staticMainInner}\n    $2`);

if (/\batlas\b/i.test(indexHtml)) {
  console.error("Invariant violation: generated indexHtml contains disallowed 'atlas' token");
  process.exit(1);
}

writeFileSync(INDEX_FILE, indexHtml);
writeFileSync(PHARMACY_FILE, indexHtml);
writeFileSync(ROOT_INDEX_FILE, indexHtml);

// 3. Emit 40 rich standalone SSR/AEO pages under public/tools/<id>.html + /tools/index.html
mkdirSync(TOOLS_DIR, { recursive: true });
for (const tool of TOOLS) {
  const cat = catById.get(tool.cat);
  const catName = cat ? cat.name : tool.cat;
  const catShort = cat ? cat.short : tool.cat;
  const ctxInfo = DOMAIN_CONTEXT[tool.cat] || {
    audience: "Pharmacists, students, and pharmaceutical scientists",
    highlights: tool.blurb,
  };
  const pageUrl = `${BASE_URL}/tools/${tool.id}`;
  const titleText = `${tool.title} — Online ${catShort} Calculator | Pharmacy Interactive`;
  const descText = `${tool.blurb} Interactive pharmacy calculator in ${catName} on Pharmacy Interactive by Bhavik Sakarkar.`;
  const faqs = buildToolFaqs(tool, catName);
  const kwTags = String(tool.keywords || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 14);
  const siblingTools = TOOLS.filter((t) => t.cat === tool.cat && t.id !== tool.id).slice(0, 8);

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      canonicalPerson,
      canonicalWebsite,
      {
        "@type": "WebApplication",
        "@id": `${pageUrl}#app`,
        name: tool.title,
        alternateName: [`${tool.title} Calculator`, `Interactive ${tool.title}`],
        url: pageUrl,
        image: `${BASE_URL}/icon.png`,
        applicationCategory: "HealthApplication",
        applicationSubCategory: `${catName} — Interactive Pharmacy Simulation`,
        operatingSystem: "All modern browsers",
        browserRequirements: "Requires JavaScript. Requires HTML5.",
        isAccessibleForFree: true,
        description: descText,
        keywords: kwTags.join(", "),
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        author: { "@id": `${BASE_URL}/#person` },
        isPartOf: { "@id": `${BASE_URL}/#website` },
        featureList: [
          `${catName} interactive browser simulator`,
          tool.blurb,
          ...faqs.map((f) => f.q),
        ],
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: titleText,
        description: descText,
        isPartOf: { "@id": `${BASE_URL}/#website` },
        mainEntity: { "@id": `${pageUrl}#app` },
        author: { "@id": `${BASE_URL}/#person` },
        dateModified: LASTMOD,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Pharmacy Interactive", item: `${BASE_URL}/` },
          { "@type": "ListItem", position: 2, name: catName, item: `${BASE_URL}/#cat-${tool.cat}` },
          { "@type": "ListItem", position: 3, name: tool.title, item: pageUrl },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };

  const siblingHtml = siblingTools.length
    ? `<section aria-labelledby="rel-title-${esc(tool.id)}" style="border-top:1px solid rgba(128,128,128,.25);padding-top:14px;margin-top:16px">
          <h2 id="rel-title-${esc(tool.id)}" style="font-size:16px;margin:0 0 8px">Related ${esc(catName)} tools</h2>
          <ul style="margin:0;padding-left:20px;font-size:13.5px;line-height:1.65">
${siblingTools
  .map(
    (s) =>
      `            <li><a href="/tools/${esc(s.id)}">${esc(s.title)}</a> — ${esc(s.blurb)}</li>`
  )
  .join("\n")}
          </ul>
        </section>`
    : "";

  const toolHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#121212" />
  <meta name="color-scheme" content="dark" />
  <title>${esc(titleText)}</title>
  <meta name="description" content="${esc(descText)}" />
  <meta name="keywords" content="${esc([tool.title, catShort, "interactive pharmacy", "pharmacy interactive", ...kwTags].join(", "))}" />
  <meta name="author" content="Bhavik Sakarkar" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <link rel="canonical" href="${pageUrl}" />
  <link rel="alternate" type="text/plain" title="LLMs Context" href="/llms.txt" />
  <link rel="alternate" type="text/plain" title="LLMs Full Corpus" href="/llms-full.txt" />
  <meta name="google-site-verification" content="aSH94K901T9yxSxHWnoP88D_exEuAlXMi2A6PLlMqo0" />
  <meta name="google-site-verification" content="K2iOdhhxbD46DTYmcah63XfYKlZEsbhFY-d0JGiNsdU" />
  <meta name="google-site-verification" content="y3AhwapDh_X-M0__tnlQNungG0NIlCqY4Yb3Hijxhqk" />
  <meta name="google-site-verification" content="7XezL_JF9zytHyTd9dO3TIDZ099NLYS3AqYSd5gmsc8" />
  <meta name="msvalidate.01" content="298B68D4FEB19B871DB381DC1884545B" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" href="/icon.png" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Pharmacy Interactive" />
  <meta property="og:title" content="${esc(titleText)}" />
  <meta property="og:description" content="${esc(descText)}" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:image" content="${BASE_URL}/og-image.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${esc(tool.title)} — Pharmacy Interactive" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(titleText)}" />
  <meta name="twitter:description" content="${esc(descText)}" />
  <meta name="twitter:image" content="${BASE_URL}/og-image.png" />
  <link rel="stylesheet" href="/pharmacy.css?v=3.5.1" />
  <script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
  </script>
  <script type="module" src="/pharmacy/app.js"></script>
</head>
<body>
  <header class="topbar">
    <div class="topbar-main">
      <a class="brand" href="/" style="text-decoration:none;color:inherit">
        <div class="brand-mark"><img src="/icon.png" alt="Pharmacy Interactive Mark" width="38" height="38" /></div>
        <div class="brand-text">
          <div class="brand-name">Pharmacy Interactive</div>
          <div class="brand-sub">Interactive Pharmacy · ADME &amp; DockFlow</div>
        </div>
      </a>
      <div class="edu-tag-top" id="topEduTag" title="Educational simulation only: Any calculation you perform or use here is solely your responsibility to independently calculate and verify.">
        <span class="edu-warn-icon">⚠️</span>
        <span class="edu-warn-txt"><strong>EDUCATIONAL ONLY</strong> — Verify every calc independently</span>
      </div>
      <div class="search-wrap">
        <span class="search-icon">⌕</span>
        <input id="search" type="search" placeholder="Search 40 tools, PK, drugs, or docking…" autocomplete="off" />
      </div>
      <div class="top-actions">
        <a class="top-btn primary" href="/dockflow">DockFlow →</a>
      </div>
    </div>
  </header>

  <div class="shell">
    <aside class="sidebar" id="sidebar" aria-label="Tool navigation"></aside>
    <main class="content" id="main">
      <article class="hero" id="tool-aeo-${esc(tool.id)}">
        <nav aria-label="Breadcrumb" style="font-size:12px;letter-spacing:.04em;opacity:.8;margin:0 0 8px">
          <a href="/" style="color:inherit;text-decoration:underline">Pharmacy Interactive</a> /
          <a href="/tools" style="color:inherit;text-decoration:underline">All Tools</a> /
          <a href="/#cat-${esc(tool.cat)}" style="color:inherit;text-decoration:underline">${esc(catName)}</a> /
          <span>${esc(tool.title)}</span>
        </nav>
        <h1><span>${esc(tool.title)}</span> — Interactive ${esc(catShort)} Tool</h1>
        <p class="hero-lead">${esc(tool.blurb)}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 18px">
          <a class="top-btn primary" href="${pageUrl}">Interactive Simulator Active Below ↓</a>
          <a class="top-btn" href="/tools">Browse All ${TOOLS.length} Tools</a>
          <a class="top-btn" href="/dockflow">Open DockFlow Docking</a>
        </div>
        <section aria-labelledby="ctx-title-${esc(tool.id)}" style="border-top:1px solid rgba(128,128,128,.25);padding-top:14px;margin-top:14px;font-size:13.5px;line-height:1.65">
          <h2 id="ctx-title-${esc(tool.id)}" style="font-size:16px;margin:0 0 8px">${esc(catName)} Scope &amp; Technical Overview</h2>
          <p style="margin:0 0 8px"><strong>Intended Users:</strong> ${esc(ctxInfo.audience)}.</p>
          <p style="margin:0 0 8px"><strong>Domain Workflows:</strong> ${esc(ctxInfo.highlights)}</p>
          ${
            kwTags.length
              ? `<p style="font-size:12.5px;opacity:.85;margin:0"><strong>Key Concepts &amp; Terms:</strong> ${kwTags.map(esc).join(" · ")}</p>`
              : ""
          }
        </section>
        ${siblingHtml}
        <section aria-labelledby="faq-title-${esc(tool.id)}" style="border-top:1px solid rgba(128,128,128,.25);padding-top:14px;margin-top:16px">
          <h2 id="faq-title-${esc(tool.id)}" style="font-size:16px;margin:0 0 10px">Frequently asked questions — ${esc(tool.title)}</h2>
          <dl style="margin:0;display:grid;gap:12px;font-size:13.5px;line-height:1.6">
${faqs
  .map(
    (item) => `            <div>
              <dt style="font-weight:700">${esc(item.q)}</dt>
              <dd style="margin:3px 0 0;opacity:.9">${esc(item.a)}</dd>
            </div>`
  )
  .join("\n")}
          </dl>
        </section>
      </article>
    </main>
  </div>

  <footer class="made-by-footer" style="border-top:1px solid rgba(128,128,128,.25);background:rgba(128,128,128,.06);padding:18px 16px;text-align:center;font-size:12.5px;line-height:1.9">
    <div>Made by <a href="${AUTHOR_URL}" style="font-weight:600;text-decoration:underline">Bhavik Sakarkar</a> (vibe coder and student developer)</div>
    <div style="opacity:.85">
      <a href="/" style="text-decoration:none">Pharmacy Interactive Home</a> ·
      <a href="/tools" style="text-decoration:none">All 40 Tools</a> ·
      <a href="/dockflow" style="text-decoration:none">DockFlow</a> ·
      <a href="/llms.txt" style="text-decoration:none">llms.txt</a> ·
      <a href="/schema.jsonld" style="text-decoration:none">schema.jsonld</a> ·
      <a href="${AUTHOR_URL}" style="text-decoration:none">Portfolio</a>
    </div>
  </footer>
</body>
</html>
`;

  if (/\batlas\b/i.test(toolHtml)) {
    console.error(`Invariant violation: toolHtml ${tool.id} contains disallowed 'atlas' token`);
    process.exit(1);
  }
  writeFileSync(resolve(TOOLS_DIR, `${tool.id}.html`), toolHtml);
}

// 4. Generate /tools/index.html hub page
const toolsIndexLd = {
  "@context": "https://schema.org",
  "@graph": [
    canonicalPerson,
    canonicalWebsite,
    {
      "@type": "CollectionPage",
      "@id": `${BASE_URL}/tools#webpage`,
      url: `${BASE_URL}/tools`,
      name: "All 40 Interactive Pharmacy Tools — Directory | Pharmacy Interactive",
      description: `Browse all ${TOOLS.length} free online pharmacy, pharmacokinetics, clinical dosing, toxicology, compounding, and molecular docking calculators in Pharmacy Interactive.`,
      isPartOf: { "@id": `${BASE_URL}/#website` },
      mainEntity: { "@id": `${BASE_URL}/#catalog` },
      author: { "@id": `${BASE_URL}/#person` },
      dateModified: LASTMOD,
    },
    homeSchemaGraph["@graph"].find((n) => n["@id"] === `${BASE_URL}/#catalog`),
  ],
};

const toolsHubHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#121212" />
  <meta name="color-scheme" content="dark" />
  <title>All ${TOOLS.length} Interactive Pharmacy Tools — Complete Directory | Pharmacy Interactive</title>
  <meta name="description" content="Complete index of all ${TOOLS.length} free interactive pharmacy, clinical dosing, pharmacokinetics, ADME, toxicology, compounding, and molecular docking tools on Pharmacy Interactive." />
  <meta name="author" content="Bhavik Sakarkar" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <link rel="canonical" href="${BASE_URL}/tools" />
  <link rel="alternate" type="text/plain" title="LLMs Context" href="/llms.txt" />
  <link rel="alternate" type="text/plain" title="LLMs Full Corpus" href="/llms-full.txt" />
  <meta name="google-site-verification" content="aSH94K901T9yxSxHWnoP88D_exEuAlXMi2A6PLlMqo0" />
  <meta name="google-site-verification" content="K2iOdhhxbD46DTYmcah63XfYKlZEsbhFY-d0JGiNsdU" />
  <meta name="google-site-verification" content="y3AhwapDh_X-M0__tnlQNungG0NIlCqY4Yb3Hijxhqk" />
  <meta name="google-site-verification" content="7XezL_JF9zytHyTd9dO3TIDZ099NLYS3AqYSd5gmsc8" />
  <meta name="msvalidate.01" content="298B68D4FEB19B871DB381DC1884545B" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="apple-touch-icon" href="/icon.png" />
  <link rel="stylesheet" href="/pharmacy.css?v=3.5.1" />
  <script type="application/ld+json">
${JSON.stringify(toolsIndexLd, null, 2)}
  </script>
  <script type="module" src="/pharmacy/app.js"></script>
</head>
<body>
  <header class="topbar">
    <div class="topbar-main">
      <a class="brand" href="/" style="text-decoration:none;color:inherit">
        <div class="brand-mark"><img src="/icon.png" alt="Pharmacy Interactive Mark" width="38" height="38" /></div>
        <div class="brand-text">
          <div class="brand-name">Pharmacy Interactive</div>
          <div class="brand-sub">Interactive Pharmacy · ADME &amp; DockFlow</div>
        </div>
      </a>
      <div class="search-wrap">
        <span class="search-icon">⌕</span>
        <input id="search" type="search" placeholder="Search 40 tools, PK, drugs, or docking…" autocomplete="off" />
      </div>
      <div class="top-actions">
        <a class="top-btn primary" href="/dockflow">DockFlow →</a>
      </div>
    </div>
  </header>
  <div class="shell">
    <aside class="sidebar" id="sidebar" aria-label="Tool navigation"></aside>
    <main class="content" id="main">
      ${staticMainInner}
    </main>
  </div>
  <footer class="made-by-footer" style="border-top:1px solid rgba(128,128,128,.25);background:rgba(128,128,128,.06);padding:18px 16px;text-align:center;font-size:12.5px;line-height:1.9">
    <div>Made by <a href="${AUTHOR_URL}" style="font-weight:600;text-decoration:underline">Bhavik Sakarkar</a> (vibe coder and student developer)</div>
    <div style="opacity:.85">
      <a href="/" style="text-decoration:none">Pharmacy Interactive Home</a> ·
      <a href="/dockflow" style="text-decoration:none">DockFlow</a> ·
      <a href="/llms.txt" style="text-decoration:none">llms.txt</a> ·
      <a href="/schema.jsonld" style="text-decoration:none">schema.jsonld</a>
    </div>
  </footer>
</body>
</html>
`;
writeFileSync(resolve(TOOLS_DIR, "index.html"), toolsHubHtml);
writeFileSync(resolve(ROOT, "public", "tools.html"), toolsHubHtml);

// 5. Emit complete sitemap.xml
const sitemapUrls = [
  { loc: `${BASE_URL}/`, changefreq: "weekly", priority: "1.0" },
  { loc: `${BASE_URL}/tools`, changefreq: "weekly", priority: "0.95" },
  { loc: `${BASE_URL}/dockflow`, changefreq: "monthly", priority: "0.9" },
  { loc: `${BASE_URL}/pharmacy`, changefreq: "weekly", priority: "0.7" },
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

const words = indexHtml
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .split(/\s+/)
  .filter(Boolean).length;
console.log(
  `Synced schema.jsonld, index.html, pharmacy.html, root index.html, /tools/index.html, ${TOOLS.length} /tools/<id>.html pages, and ${sitemapUrls.length} URLs in sitemap.xml (words: ${words}).`
);
