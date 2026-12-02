/**
 * Pharmacy Interactive — core runtime
 * Router and view management.
 */

import { TOOLS, CATEGORIES } from "./registry.js";
export * from "./ui.js";
import { $, $$, esc } from "./ui.js";
import { KNOWN_STRUCTURES } from "./stability_engine.js";
import { generate2dMoleculeSvg } from "./engine/structure_uploader.js";

/* ------------------------------------------------------------------ */
/* rendering / router                                                  */
/* ------------------------------------------------------------------ */

const byId = new Map(TOOLS.map((t) => [t.id, t]));
const catById = new Map(CATEGORIES.map((c) => [c.id, c]));
const main = $("#main");
const sidebar = $("#sidebar");
const searchInput = $("#toolSearch");
if (searchInput) searchInput.placeholder = `Search ${TOOLS.length} tools…`;
let navItemObserver = null;

function navMarkup() {
  return `<span class="nav-glider" aria-hidden="true"></span>` + CATEGORIES.map((c) => {
    const items = TOOLS.filter((t) => t.cat === c.id);
    return `<div class="nav-group">
      <div class="nav-group-title"><span class="num">${c.n}</span><span>${c.short}</span></div>
      ${items
        .map(
          (t) =>
            `<a class="nav-item" href="/tools/${t.id}" data-tool="${t.id}"><span aria-hidden="true">${t.icon}</span><span>${t.title}</span></a>`
        )
        .join("")}
    </div>`;
  }).join("");
}

function homeMarkup() {
  const sections = CATEGORIES.map((c) => {
    const items = TOOLS.filter((t) => t.cat === c.id);
    return `<section class="cat-section" id="cat-${c.id}">
      <div class="cat-head"><h2>${c.icon} ${c.name}</h2><span class="count">${items.length} tools</span></div>
      <div class="card-grid">
        ${items
          .map(
            (t) => `<a class="tool-card" href="/tools/${t.id}">
              <span class="tc-icon" aria-hidden="true">${t.icon}</span>
              <h3>${t.title}</h3>
              <p>${t.blurb}</p>
            </a>`
          )
          .join("")}
      </div>
    </section>`;
  }).join("");

  return `<div class="hero">
      <h1><span>Pharmacy Interactive</span> — Interactive Pharmacy, Clinical PK &amp; Docking (${TOOLS.length} Tools)</h1>
      <p class="hero-lead">Free interactive pharmacy web app and online clinical pharmacology lab: renal dosing, pharmacokinetics, ADME profiling, toxicology, compounding maths, openFDA lookup &amp; DockFlow molecular docking.</p>
      <details class="hero-more">
        <summary>See all clinical, compounding &amp; cheminformatics workflows</summary>
        <p>ABG and anion-gap diagnostics, opioid MME tapering, USP &lt;711&gt; dissolution and FDA f1/f2 biowaivers, HLB and emulsion compounding, therapeutic drug monitoring (Sawchuk–Zaske &amp; Hartford), electrolyte deficits, bioequivalence TOST statistics, buffer capacity and isotonicity, renal CrCl/CKD-EPI titration, Rumack–Matthew nomograms, two-compartment simulation, CYP interactions, alligations, 12 formula proofs, and AutoDock Vina-protocol docking via /api/dock.</p>
      </details>
      <div class="hero-stats">
        <div class="hero-stat"><b>${TOOLS.length}</b><span>Interactive tools</span></div>
        <div class="hero-stat"><b>${CATEGORIES.length}</b><span>Domains</span></div>
        <div class="hero-stat"><b>13</b><span>Verified sources</span></div>
      </div>
    </div>
    ${sections}
    <section class="panel" id="faq-home" aria-labelledby="faq-home-title" style="margin-top:20px">
      <div class="panel-head"><h2 id="faq-home-title">Frequently Asked Questions</h2><span class="hint">Platform &amp; AEO Facts</span></div>
      <dl style="margin:0;display:grid;gap:12px;font-size:12.5px;line-height:1.65">
        <div>
          <dt style="font-weight:700;color:#f8fafc">What is Pharmacy Interactive (Interactive Pharmacy Suite)?</dt>
          <dd style="margin:3px 0 0;color:#cbd5e1">An online computational pharmacy and clinical pharmacology web application with 40 interactive calculators, simulators, and visual labs across 10 domains plus DockFlow molecular docking (distinct from retail drugstore delivery apps).</dd>
        </div>
        <div>
          <dt style="font-weight:700;color:#f8fafc">Who created Pharmacy Interactive?</dt>
          <dd style="margin:3px 0 0;color:#cbd5e1">Bhavik Sakarkar, a vibe coder and student developer (see Portfolio and GitHub links in the site footer).</dd>
        </div>
        <div>
          <dt style="font-weight:700;color:#f8fafc">Do all calculations run locally or use remote APIs?</dt>
          <dd style="margin:3px 0 0;color:#cbd5e1">Core mathematical, PK/PD, ADME, compounding, and toxicology simulations run locally in browser JavaScript with zero tracking. Optional buttons query live endpoints (<code>/api/pubchem</code>, <code>/api/fda/ndc</code>, <code>/api/fda/label</code>, <code>/api/ca/drug</code>, <code>/api/dock</code>) and <code>3Dmol.org</code>.</dd>
        </div>
        <div>
          <dt style="font-weight:700;color:#f8fafc">Does Pharmacy Interactive use WebAssembly or work offline?</dt>
          <dd style="margin:3px 0 0;color:#cbd5e1">No — it runs standard ES module JavaScript, HTML5 Canvas 2D, and inline SVG (plus optional WebGL via 3Dmol.js) without WebAssembly, Web Workers, or an offline Service Worker.</dd>
        </div>
      </dl>
    </section>
    <div class="foot">
      <strong>Educational simulation only — verify everything.</strong> Any calculation you perform or use here is solely your responsibility to independently calculate and verify. These interactive models are teaching simulations — not automated clinical decision support. Always consult current official labelling and institutional protocols. Explore <a href="/tools">All 40 Tools</a> · <a href="/dockflow">DockFlow</a> · <a href="/llms.txt">llms.txt</a> · <a href="/schema.jsonld">schema.jsonld</a>.
    </div>`;
}

function updateRouteSeo({ title, description, path }) {
  document.title = title;
  const setAttr = (sel, attr, val) => {
    const el = document.querySelector(sel);
    if (el && val) el.setAttribute(attr, val);
  };
  const canonicalUrl = `${location.origin}${path}`;
  setAttr('link[rel="canonical"]', "href", canonicalUrl);
  setAttr('meta[name="description"]', "content", description);
  setAttr('meta[property="og:title"]', "content", title);
  setAttr('meta[property="og:description"]', "content", description);
  setAttr('meta[property="og:url"]', "content", canonicalUrl);
  setAttr('meta[name="twitter:title"]', "content", title);
  setAttr('meta[name="twitter:description"]', "content", description);
}

function moveNavGlider(active, instant = false) {
  const glider = $(".nav-glider", sidebar);
  if (!glider || !active) return;
  const apply = () => {
    glider.style.width = `${active.offsetWidth}px`;
    glider.style.height = `${active.offsetHeight}px`;
    glider.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
  };
  // First appearance snaps into place; later moves glide with a spring-like ease.
  if (instant || !glider.classList.contains("on")) {
    glider.style.transition = "none";
    apply();
    void glider.offsetWidth;
    glider.style.transition = "";
  } else {
    apply();
  }
  glider.classList.add("on");
}

function watchNavItem(item) {
  if (!("ResizeObserver" in window)) return;
  navItemObserver?.disconnect();
  navItemObserver = null;
  if (!item) return;
  navItemObserver = new ResizeObserver(() => moveNavGlider(item, true));
  navItemObserver.observe(item);
}

function setActiveNav(id) {
  $$(".nav-item", sidebar).forEach((a) => a.classList.toggle("active", a.dataset.tool === id));
  const active = $(`.nav-item[data-tool="${id}"]`, sidebar);
  if (!active) {
    $(".nav-glider", sidebar)?.classList.remove("on");
    watchNavItem(null);
    return;
  }
  watchNavItem(active);
  moveNavGlider(active);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // On the mobile/tablet rail the nav scrolls sideways — centre the active tool
  // without dragging the whole page vertically.
  if (sidebar.scrollWidth > sidebar.clientWidth + 2) {
    const s = sidebar.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    const delta = a.left - s.left - (s.width - a.width) / 2;
    sidebar.scrollBy({ left: delta, behavior: reduce ? "auto" : "smooth" });
  } else if (sidebar.scrollHeight > sidebar.clientHeight + 2) {
    active.scrollIntoView({ block: "nearest" });
  }
}

function renderHome() {
  if (window.innerWidth <= 1080) sidebar.classList.remove("hidden");
  main.innerHTML = homeMarkup();
  setActiveNav(null);
  updateRouteSeo({
    title: "Pharmacy Interactive — Interactive Pharmacy Calculators, Clinical PK & Docking (40 Tools)",
    description: "Free interactive pharmacy web app and 40 online clinical pharmacology, pharmacokinetics, toxicology, compounding & DockFlow molecular docking tools built by Bhavik Sakarkar.",
    path: "/",
  });
}

function renderSearch(q) {
  const query = q.trim().toLowerCase();
  const hits = TOOLS.filter((t) => {
    const hay = `${t.title} ${t.blurb} ${t.keywords || ""} ${catById.get(t.cat).name}`.toLowerCase();
    return query.split(/\s+/).every((w) => hay.includes(w));
  });

  const drugHits = [];
  if (query.length >= 2) {
    for (const [key, d] of Object.entries(KNOWN_STRUCTURES)) {
      const hay = `${key} ${d.name || ""} ${d.class || ""} ${d.formula || ""}`.toLowerCase();
      if (hay.includes(query)) {
        drugHits.push({ key, ...d });
        if (drugHits.length >= 6) break;
      }
    }
  }

  const drugCardsHtml = drugHits.length > 0 ? `
    <div style="margin-bottom:20px">
      <div style="font-size:11.5px;font-weight:700;color:#38bdf8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px">
        ⚗️ Curated Drug &amp; Biologic Entity Matches (${drugHits.length})
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px">
        ${drugHits.map((d) => `
          <div style="background:#081224;border:1px solid #1e3a8a;border-radius:4px;padding:10px;display:flex;gap:10px;align-items:center">
            <div style="width:72px;height:62px;background:#030814;border:1px solid #1e293b;border-radius:3px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
              ${generate2dMoleculeSvg(d.smiles || d.name, { width: 68, height: 58 })}
            </div>
            <div style="flex:1;min-width:0">
              <div style="font-size:11.5px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.name || d.key)}</div>
              <div style="font-size:9.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.class || "Active Entity")}</div>
              <div style="font-size:9px;color:#64748b;margin-top:2px">MW: ${d.mw ? d.mw.toFixed(1) : "—"} · ${esc(d.formula || "")}</div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px">
                <a href="/tools/pharm-degradation" class="btn sm" style="font-size:8.5px;padding:1px 4px;background:#1e293b;color:#38bdf8;text-decoration:none">⏳ Stability</a>
                <a href="/tools/pk-swissadme" class="btn sm" style="font-size:8.5px;padding:1px 4px;background:#1e293b;color:#a78bfa;text-decoration:none">🧬 ADME</a>
                <a href="/tools/clin-ddi" class="btn sm" style="font-size:8.5px;padding:1px 4px;background:#1e293b;color:#34d399;text-decoration:none">🤝 DDI</a>
                <a href="/tools/pharm-surfactant" class="btn sm" style="font-size:8.5px;padding:1px 4px;background:#1e293b;color:#06b6d4;text-decoration:none">🫧 Surfactant</a>
                <a href="/tools/clin-tdm" class="btn sm" style="font-size:8.5px;padding:1px 4px;background:#1e293b;color:#f43f5e;text-decoration:none">💉 TDM</a>
              </div>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  ` : "";

  main.innerHTML = `<div class="tool-head">
      <div class="crumbs"><a href="/">Home</a> / Search</div>
      <h1>${hits.length} matching tool${hits.length === 1 ? "" : "s"}${drugHits.length ? ` & ${drugHits.length} drug monograph${drugHits.length === 1 ? "" : "s"}` : ""} for “${esc(q.trim())}”</h1>
      <p>Instant cross-referencing across clinical calculators, kinetics models, and chemical monographs.</p>
    </div>
    ${drugCardsHtml}
    ${
      hits.length
        ? `<div class="card-grid">${hits
            .map(
              (t) => `<a class="tool-card" href="/tools/${t.id}">
                <span class="tc-icon" aria-hidden="true">${t.icon}</span>
                <h3>${t.title}</h3>
                <p>${t.blurb}</p>
              </a>`
            )
            .join("")}</div>`
        : `<div class="panel"><div class="empty">No tool matches that. Try “half-life”, “vancomycin”, “voceryq”, “alligation”, “capsule”, “osmolar” or “bioequivalence”.</div></div>`
    }`;
  setActiveNav(null);
}

function renderTool(id) {
  const tool = byId.get(id);
  if (!tool) {
    renderHome();
    return;
  }
  const cat = catById.get(tool.cat);
  main.innerHTML = `<div class="tool-head">
      <div class="crumbs"><a href="/">Home</a> / ${cat.name}</div>
      <h1>${tool.title}</h1>
      <p>${tool.blurb}</p>
    </div>
    <div id="toolRoot"></div>
    <div class="foot">
      <strong>Educational model — verify everything.</strong> Any calculation you perform or use here is solely your responsibility to independently calculate and verify against official product monographs and clinical protocols. Values are computed from published mathematical relationships and representative benchmark data.
    </div>`;
  try {
    setActiveNav(id);
  } catch (navErr) {
    console.warn("Navigation highlight warning:", navErr);
  }
  updateRouteSeo({
    title: `${tool.title} — Interactive Pharmacy Calculator | Pharmacy Interactive`,
    description: tool.blurb,
    path: `/tools/${id}`,
  });
  const root = $("#toolRoot");
  if (!root) {
    console.error("Critical: #toolRoot element not found in DOM");
    return;
  }
  try {
    tool.render(root);
    if (!root.innerHTML || root.innerHTML.trim() === "") {
      root.innerHTML = `<div class="panel" style="padding:24px;border:1px solid #3b82f6;background:#061224;border-radius:6px">
        <h3 style="color:#60a5fa;margin-bottom:8px">Loading Interactive Tool Interface</h3>
        <p style="color:#94a3b8;font-size:12px">Preparing live calculation models and parameter listeners...</p>
        <a href="/tools/${esc(id)}" class="btn" style="display:inline-block;margin-top:10px;padding:6px 14px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:4px">Reload Tool</a>
      </div>`;
    }
  } catch (err) {
    console.error(`Tool render failure for [${id}]:`, err);
    const errText = err?.stack || err?.message || String(err);
    root.innerHTML = `<div class="panel" style="padding:22px;border:1px solid #ef4444;background:#180b0e;border-radius:8px">
      <div style="font-weight:700;color:#f87171;font-size:14px;margin-bottom:6px">Tool Initialization Warning</div>
      <div style="color:#fca5a5;font-size:12px;line-height:1.5;margin-bottom:12px;font-family:ui-monospace,Menlo,monospace">${esc(errText)}</div>
      <a href="/tools/${esc(id)}" class="btn" style="display:inline-block;padding:6px 14px;background:#ef4444;color:#fff;text-decoration:none;border-radius:4px">Reload Tool</a>
    </div>`;
  }
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

function getToolIdFromLocation() {
  const pathMatch = location.pathname.match(/^\/tools\/([a-z0-9-]+?)(?:\.html)?\/?$/);
  if (pathMatch && byId.has(pathMatch[1])) return pathMatch[1];
  const hash = location.hash.replace(/^#\/?/, "");
  const hashMatch = hash.match(/^t\/([a-z0-9-]+)$/);
  if (hashMatch && byId.has(hashMatch[1])) return hashMatch[1];
  return null;
}

function route() {
  const toolId = getToolIdFromLocation();
  document.body.classList.toggle("route-tool", !!toolId);
  if (toolId) {
    if (searchInput && searchInput.value) searchInput.value = "";
    renderTool(toolId);
    return;
  }
  if (searchInput && searchInput.value.trim()) {
    renderSearch(searchInput.value);
    return;
  }
  renderHome();
}

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

sidebar.innerHTML = navMarkup();
window.addEventListener("hashchange", route);
window.addEventListener("popstate", route);
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target?.closest?.("a[href]");
  if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("http") || href.startsWith("#")) return;
  if (href === "/" || href.startsWith("/tools/")) {
    e.preventDefault();
    if (location.pathname !== href || location.hash) {
      history.pushState(null, "", href);
    }
    if (searchInput && searchInput.value) searchInput.value = "";
    route();
  }
});

// Keep the sticky rail and sidebar offsets correct when the topbar wraps,
// the device rotates, or mobile browser chrome changes the viewport.
const topbar = $(".topbar");
const syncChrome = () => {
  if (!topbar) return;
  const height = Math.round(topbar.getBoundingClientRect().height);
  if (height > 0) document.documentElement.style.setProperty("--topbar-h", `${height}px`);
  const activeNav = $(".nav-item.active", sidebar);
  if (activeNav) moveNavGlider(activeNav, true);
};
if (topbar && "ResizeObserver" in window) new ResizeObserver(syncChrome).observe(topbar);
window.addEventListener("orientationchange", syncChrome);
window.addEventListener("resize", syncChrome);
syncChrome();

// Font swaps can change an item's width after first paint; re-seat the glider.
const repositionNav = () => {
  const active = $(".nav-item.active", sidebar);
  if (active) moveNavGlider(active, true);
};
window.addEventListener("load", repositionNav);
if (document.fonts?.ready) document.fonts.ready.then(repositionNav).catch(() => {});

searchInput.addEventListener("input", () => {
  const q = searchInput.value;
  if (location.pathname !== "/" || location.hash) {
    history.replaceState(null, "", "/");
  }
  if (!q.trim()) {
    renderHome();
  } else {
    renderSearch(q);
  }
});

// Also clear search input whenever a tool route or hash change occurs
window.addEventListener("hashchange", () => {
  if (location.hash && searchInput.value) {
    searchInput.value = "";
  }
});

searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    searchInput.value = "";
    if (location.pathname !== "/" || location.hash) history.replaceState(null, "", "/");
    renderHome();
  }
});

route();
// Late CSS/font application can widen the first active item after boot.
setTimeout(repositionNav, 350);
