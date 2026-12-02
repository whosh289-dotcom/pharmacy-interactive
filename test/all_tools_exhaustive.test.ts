import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

// ---------------------------------------------------------------------------
// Minimal lightweight DOM + Canvas2D + Fetch harness for exhaustive tool checks
// ---------------------------------------------------------------------------
const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);

function decodeHtml(s) {
  return String(s)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseAttrs(str) {
  const attrs = {};
  const re = /([:@a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g;
  let m;
  while ((m = re.exec(str))) {
    attrs[m[1]] = decodeHtml(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function parseSelectorPart(sel) {
  const res = { tag: null, id: null, classes: [], attrs: [], nots: [] };
  let s = sel.trim();
  s = s.replace(/:not\(([^)]+)\)/g, (_, inner) => {
    res.nots.push(inner.trim());
    return "";
  });
  const tagM = s.match(/^[a-zA-Z0-9_-]+|\*/);
  if (tagM) {
    if (tagM[0] !== "*") res.tag = tagM[0].toUpperCase();
    s = s.slice(tagM[0].length);
  }
  for (const m of s.matchAll(/#([a-zA-Z0-9_-]+)/g)) res.id = m[1];
  for (const m of s.matchAll(/\.([a-zA-Z0-9_-]+)/g)) res.classes.push(m[1]);
  for (const m of s.matchAll(/\[([a-zA-Z0-9_-]+)(?:([*^$|~]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)) {
    res.attrs.push({ name: m[1], op: m[2] || null, val: m[3] ?? m[4] ?? m[5] ?? "" });
  }
  return res;
}

function matchesSimple(el, part) {
  if (!el || el.nodeType !== 1) return false;
  if (part.tag && el.tagName !== part.tag) return false;
  if (part.id && el.id !== part.id) return false;
  for (const c of part.classes) if (!el.classList.contains(c)) return false;
  for (const a of part.attrs) {
    const has = a.name in el.attributes || (a.name === "value" && el.value !== undefined) || (a.name === "checked" && el.checked);
    if (!a.op) {
      if (!has) return false;
    } else {
      const actual = a.name === "value" ? String(el.value ?? "") : String(el.attributes[a.name] ?? "");
      if (a.op === "=" && actual !== a.val) return false;
      if (a.op === "*=" && !actual.includes(a.val)) return false;
      if (a.op === "^=" && !actual.startsWith(a.val)) return false;
      if (a.op === "$=" && !actual.endsWith(a.val)) return false;
    }
  }
  for (const notSel of part.nots) if (matchesSelector(el, notSel)) return false;
  return true;
}

function matchesSelector(el, selector) {
  for (const p of selector.split(",").map((s) => s.trim()).filter(Boolean)) {
    const tokens = p.split(/\s+(?![^\[]*\])/).filter(Boolean);
    if (!tokens.length) continue;
    if (!matchesSimple(el, parseSelectorPart(tokens[tokens.length - 1]))) continue;
    if (tokens.length === 1) return true;
    let cur = el.parentNode;
    let idx = tokens.length - 2;
    let ok = true;
    while (idx >= 0) {
      if (tokens[idx] === ">") {
        idx--;
        if (!cur || !matchesSimple(cur, parseSelectorPart(tokens[idx]))) { ok = false; break; }
        cur = cur.parentNode;
        idx--;
      } else {
        const anc = parseSelectorPart(tokens[idx]);
        while (cur && !matchesSimple(cur, anc)) cur = cur.parentNode;
        if (!cur) { ok = false; break; }
        cur = cur.parentNode;
        idx--;
      }
    }
    if (ok) return true;
  }
  return false;
}

class DomNode {
  constructor(tagName = "div", ownerDoc = null) {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDoc;
    this.parentNode = null;
    this.childNodes = [];
    this.attributes = {};
    this.style = {};
    this.listeners = new Map();
    this._innerHTML = "";
    this._value = "";
    this._checked = false;
    this._disabled = false;
    this.clientWidth = 520;
    this.clientHeight = 260;
    this.width = 520;
    this.height = 260;
    this._canvasDraws = [];
    this._nanIssues = [];
    this.dataset = new Proxy({}, {
      get: (_, prop) => this.attributes["data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())],
      set: (_, prop, val) => {
        this.attributes["data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())] = String(val);
        return true;
      },
    });
    this.classList = {
      _set: () => new Set((this.attributes.class || "").split(/\s+/).filter(Boolean)),
      _save: (s) => { this.attributes.class = [...s].join(" "); },
      add: (...c) => { const s = this.classList._set(); c.forEach((x) => s.add(x)); this.classList._save(s); },
      remove: (...c) => { const s = this.classList._set(); c.forEach((x) => s.delete(x)); this.classList._save(s); },
      toggle: (c, force) => { const s = this.classList._set(); const on = force !== undefined ? force : !s.has(c); if (on) s.add(c); else s.delete(c); this.classList._save(s); return on; },
      contains: (c) => this.classList._set().has(c),
    };
  }
  get id() { return this.attributes.id || ""; }
  set id(v) { this.attributes.id = String(v); }
  get className() { return this.attributes.class || ""; }
  set className(v) { this.attributes.class = String(v); }
  get type() { return (this.attributes.type || (this.tagName === "INPUT" ? "text" : "")).toLowerCase(); }
  set type(v) { this.attributes.type = String(v); }
  get min() { return this.attributes.min ?? ""; }
  get max() { return this.attributes.max ?? ""; }
  get checked() { return this._checked; }
  set checked(v) { this._checked = !!v; }
  get disabled() { return this._disabled; }
  set disabled(v) { this._disabled = !!v; }
  get isConnected() { return true; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get options() { return this.tagName === "SELECT" ? this.querySelectorAll("option") : []; }
  get value() {
    if (this.tagName === "SELECT") {
      const opts = this.options;
      if (this._value && opts.some((o) => o.value === this._value)) return this._value;
      const sel = opts.find((o) => "selected" in o.attributes);
      return sel ? sel.value : (opts[0]?.value ?? "");
    }
    return this._value;
  }
  set value(v) {
    this._value = String(v ?? "");
    if (this.tagName === "SELECT") {
      for (const o of this.options) {
        if (o.value === this._value) o.attributes.selected = "";
        else delete o.attributes.selected;
      }
    }
  }
  get textContent() { return this.childNodes.map((c) => (c.nodeType === 3 ? c.text : c.textContent)).join(""); }
  set textContent(v) { this.childNodes = [{ nodeType: 3, text: String(v ?? ""), parentNode: this }]; this._innerHTML = String(v ?? ""); }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(html) {
    this._innerHTML = String(html ?? "");
    this.childNodes = [];
    parseHtmlInto(this._innerHTML, this, this.ownerDocument);
    if (this.tagName === "SELECT") {
      const opts = this.options;
      const sel = opts.find((o) => "selected" in o.attributes);
      this._value = sel ? sel.value : (opts[0]?.value ?? "");
    }
  }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === "value") this._value = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.childNodes = child.parentNode.childNodes.filter((n) => n !== child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertAdjacentHTML(pos, html) {
    const tmp = new DomNode("div", this.ownerDocument);
    tmp.innerHTML = html;
    if (pos === "beforebegin" && this.parentNode) {
      const idx = this.parentNode.childNodes.indexOf(this);
      tmp.childNodes.forEach((c) => { c.parentNode = this.parentNode; });
      this.parentNode.childNodes.splice(idx, 0, ...tmp.childNodes);
    } else {
      tmp.childNodes.forEach((c) => this.appendChild(c));
      this._innerHTML += html;
    }
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this.listeners.get(type);
    if (arr) this.listeners.set(type, arr.filter((f) => f !== fn));
  }
  dispatchEvent(ev) {
    if (!ev.target) ev.target = this;
    ev.currentTarget = this;
    ev.preventDefault = ev.preventDefault || (() => {});
    ev.stopPropagation = ev.stopPropagation || (() => { ev._stopped = true; });
    let cur = this;
    while (cur && !ev._stopped) {
      ev.currentTarget = cur;
      const fns = cur.listeners.get(ev.type) || [];
      for (const fn of [...fns]) fn.call(cur, ev);
      if (!ev.bubbles) break;
      cur = cur.parentNode;
    }
  }
  click() {
    if (this.tagName === "INPUT" && this.type === "checkbox") {
      this.checked = !this.checked;
      this.dispatchEvent({ type: "change", bubbles: true, target: this });
    }
    this.dispatchEvent({ type: "click", bubbles: true, target: this });
  }
  focus() {}
  closest(sel) {
    let cur = this;
    while (cur) {
      if (cur.nodeType === 1 && matchesSelector(cur, sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          if (matchesSelector(c, sel)) out.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth || 520, height: this.clientHeight || 260, right: 520, bottom: 260 }; }
  getTotalLength() { return 500; }
  getPointAtLength(d) { return { x: 56 + d * 0.8, y: 80 }; }
  getContext() {
    const rec = this._canvasDraws;
    const nans = this._nanIssues;
    const chk = (op, args) => {
      for (const a of args) if (typeof a === "number" && !Number.isFinite(a)) nans.push(`${op}(${args.join(",")})`);
      rec.push(op);
    };
    return {
      clearRect: (...a) => chk("clearRect", a),
      fillRect: (...a) => chk("fillRect", a),
      strokeRect: (...a) => chk("strokeRect", a),
      beginPath: () => rec.push("beginPath"),
      closePath: () => rec.push("closePath"),
      moveTo: (...a) => chk("moveTo", a),
      lineTo: (...a) => chk("lineTo", a),
      bezierCurveTo: (...a) => chk("bezierCurveTo", a),
      quadraticCurveTo: (...a) => chk("quadraticCurveTo", a),
      stroke: () => rec.push("stroke"),
      fill: () => rec.push("fill"),
      arc: (...a) => chk("arc", a),
      ellipse: (...a) => chk("ellipse", a),
      roundRect: (...a) => chk("roundRect", a),
      measureText: (t) => ({ width: String(t || "").length * 6 }),
      fillText: (t, x, y) => chk("fillText", [x, y]),
      strokeText: (t, x, y) => chk("strokeText", [x, y]),
      setLineDash: () => {},
      save: () => {},
      restore: () => {},
      setTransform: (...a) => chk("setTransform", a),
      resetTransform: () => {},
      scale: (...a) => chk("scale", a),
      translate: (...a) => chk("translate", a),
      rotate: (...a) => chk("rotate", a),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "10px sans-serif",
      textAlign: "left", textBaseline: "alphabetic", lineJoin: "miter", lineCap: "butt",
    };
  }
}

function parseHtmlInto(html, root, doc) {
  const stack = [root];
  const tagRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)([^>]*)>/g;
  let last = 0;
  let m;
  while ((m = tagRe.exec(html))) {
    if (m.index > last) {
      const txt = decodeHtml(html.slice(last, m.index));
      if (txt) stack[stack.length - 1].childNodes.push({ nodeType: 3, text: txt, parentNode: stack[stack.length - 1] });
    }
    last = tagRe.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) if (stack[i].tagName === closeTag) { stack.length = i; break; }
      continue;
    }
    const tag = m[2];
    let attrStr = m[3] || "";
    const selfClose = attrStr.endsWith("/");
    if (selfClose) attrStr = attrStr.slice(0, -1);
    const el = new DomNode(tag, doc);
    const attrs = parseAttrs(attrStr);
    Object.assign(el.attributes, attrs);
    if ("value" in attrs) el._value = attrs.value;
    if ("checked" in attrs) el._checked = true;
    if ("disabled" in attrs) el._disabled = true;
    stack[stack.length - 1].appendChild(el);
    if (!selfClose && !VOID_TAGS.has(tag.toLowerCase())) stack.push(el);
  }
  if (last < html.length) {
    const txt = decodeHtml(html.slice(last));
    if (txt) stack[stack.length - 1].childNodes.push({ nodeType: 3, text: txt, parentNode: stack[stack.length - 1] });
  }
  const fixOpts = (n) => {
    if (n.tagName === "OPTION" && !("value" in n.attributes)) n._value = n.textContent.trim();
    n.children.forEach(fixOpts);
  };
  fixOpts(root);
}

function serializeHtml(n) {
  if (n.nodeType === 3) return n.text;
  const attrs = Object.entries(n.attributes).map(([k, v]) => `${k}="${v}"`).join(" ");
  return `<${n.tagName.toLowerCase()}${attrs ? " " + attrs : ""}>${n.childNodes.map(serializeHtml).join("")}</${n.tagName.toLowerCase()}>`;
}

// ---------------------------------------------------------------------------
// 1. Answer Engine Optimization (AEO) & Structured Metadata Verification
// ---------------------------------------------------------------------------
describe("Pharmacy Interactive — AEO & Structured Data Verification", () => {
  test("llms.txt and llms-full.txt match canonical persona, verified dataset counts, and all 40 tool URLs", async () => {
    const { TOOLS, CATEGORIES } = await import("../public/pharmacy/registry.js");
    const llms = read("public/llms.txt");
    const full = read("public/llms-full.txt");

    for (const docText of [llms, full]) {
      expect(docText).toContain("Bhavik Sakarkar");
      expect(docText).toContain("vibe coder and student developer");
      expect(docText).toContain("https://bhavik-sakarkar-portfolio.pages.dev");
      expect(docText).toContain("https://github.com/whosh289-dotcom/pharmacy-interactive");
      expect(docText).toMatch(/does \*\*not\*\* use WebAssembly/i);
      expect(docText).not.toMatch(/AI systems engineer/i);
      expect(docText).not.toContain("\\AA^2");
      expect(docText).not.toContain("$$");
      expect(docText).not.toContain("/api/compound");
      expect(docText).not.toContain("14 curated clinical/chemical data sources");
      expect(docText).not.toContain("35 excipients");
      expect(docText).not.toContain("Twenty-one toxins");
    }

    expect(llms).not.toContain("100% offline-capable");
    expect(full).not.toContain("completely offline-capable");

    for (const tool of TOOLS) {
      expect(llms).toContain(`https://pharmacy-interactive.pages.dev/tools/${tool.id}`);
      expect(full).toContain(`/tools/${tool.id}`);
    }
    for (const cat of CATEGORIES) {
      expect(full).toContain(cat.name.split(" ")[0]);
    }
    expect(llms).toContain("Interactive Pharmacy");
    expect(full).toContain("Interactive Pharmacy");
    expect(llms).toContain("https://pharmacy-interactive.pages.dev/tools");
    expect(llms).toContain("https://pharmacy-interactive.pages.dev/dockflow");
    expect(full).toContain("/api/pubchem");
    expect(full).toContain("/api/fda/ndc");
    expect(full).toContain("/api/fda/label");
    expect(full).toContain("/api/ca/drug");
    expect(full).toContain("/api/dock");
  });

  test("public/schema.jsonld, public/index.html, and public/pharmacy.html share unified graph and non-duplicated SSR <main>", async () => {
    const { TOOLS, CATEGORIES } = await import("../public/pharmacy/registry.js");
    const schema = JSON.parse(read("public/schema.jsonld"));
    const indexHtml = read("public/index.html");
    const pharmacyHtml = read("public/pharmacy.html");
    const rootHtml = read("index.html");
    const pkg = JSON.parse(read("package.json"));

    expect(indexHtml).toBe(pharmacyHtml);
    expect(rootHtml).toBe(indexHtml);
    expect(rootHtml).not.toContain("whosh289.workers.dev");
    expect(indexHtml).not.toContain("@whosh289");
    expect(pkg.description).toContain("40");
    expect(pkg.author).toBe("Bhavik Sakarkar");

    expect(indexHtml).toContain('rel="alternate" type="text/plain" title="LLMs Context" href="/llms.txt"');
    expect(indexHtml).toContain('rel="alternate" type="text/plain" title="LLMs Full Corpus" href="/llms-full.txt"');

    // Tool index & static FAQ sit INSIDE <main id="main"> (not duplicated outside </main>)
    const mainMatch = indexHtml.match(/<main class="content" id="main">([\s\S]*?)<\/main>/);
    expect(mainMatch).toBeTruthy();
    const afterMain = indexHtml.slice(indexHtml.indexOf("</main>"));
    expect(afterMain).not.toContain('id="tool-index"');
    expect(afterMain).not.toContain('id="faq-static"');
    for (const cat of CATEGORIES) {
      expect(mainMatch[1]).toContain(`id="cat-${cat.id}"`);
    }
    for (const tool of TOOLS) {
      expect(mainMatch[1]).toContain(`href="/tools/${tool.id}"`);
    }

    const person = schema["@graph"].find((n) => n["@type"] === "Person");
    const catalog = schema["@graph"].find((n) => n["@type"] === "ItemList");
    const faq = schema["@graph"].find((n) => n["@type"] === "FAQPage");
    const webpage = schema["@graph"].find((n) => n["@type"] === "WebPage");
    expect(person?.description).toBe("Vibe coder and student developer");
    expect(catalog?.numberOfItems).toBe(TOOLS.length + 1);
    expect(webpage?.mainEntity?.["@id"]).toContain("#app");
    expect(faq?.mainEntity?.length).toBeGreaterThanOrEqual(5);
    // Visible FAQ questions must match schema FAQPage questions
    for (const q of faq.mainEntity) {
      expect(mainMatch[1]).toContain(q.name.replace(/&/g, "&amp;"));
    }
  });

  test("public/dockflow.html has dedicated DockFlow schema, Person attribution, alternates, and matching visible FAQs", () => {
    const df = read("public/dockflow.html");
    expect(df).toContain('rel="canonical" href="https://pharmacy-interactive.pages.dev/dockflow"');
    expect(df).toContain('name="author" content="Bhavik Sakarkar"');
    expect(df).toContain('href="/llms.txt"');
    expect(df).not.toContain("@whosh289");

    const ldMatch = df.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(ldMatch).toBeTruthy();
    const graph = JSON.parse(ldMatch[1])["@graph"];
    const app = graph.find((n) => n["@type"] === "WebApplication");
    const page = graph.find((n) => n["@type"] === "WebPage");
    const person = graph.find((n) => n["@type"] === "Person");
    const faq = graph.find((n) => n["@type"] === "FAQPage");
    const crumbs = graph.find((n) => n["@type"] === "BreadcrumbList");

    expect(app?.url).toBe("https://pharmacy-interactive.pages.dev/dockflow");
    expect(app?.name).toContain("DockFlow");
    expect(page?.url).toBe("https://pharmacy-interactive.pages.dev/dockflow");
    expect(person?.description).toBe("Vibe coder and student developer");
    expect(crumbs?.itemListElement?.length).toBe(2);
    expect(faq?.mainEntity?.length).toBeGreaterThanOrEqual(3);
    for (const q of faq.mainEntity) expect(df).toContain(q.name);
  });

  test("all 40 /tools/<id>.html pages, sitemap.xml, and robots.txt are complete and consistent", async () => {
    const { TOOLS } = await import("../public/pharmacy/registry.js");
    const sitemap = read("public/sitemap.xml");
    const robots = read("public/robots.txt");

    expect(robots).toContain("GPTBot");
    expect(robots).toContain("ClaudeBot");
    expect(robots).toContain("PerplexityBot");
    expect(robots).toContain("Sitemap: https://pharmacy-interactive.pages.dev/sitemap.xml");
    expect(sitemap).toContain("https://pharmacy-interactive.pages.dev/tools");
    expect(sitemap).toContain("https://pharmacy-interactive.pages.dev/dockflow");
    expect(sitemap).toContain("https://pharmacy-interactive.pages.dev/pharmacy");
    expect(existsSync(resolve(ROOT, "public/tools/index.html"))).toBe(true);

    for (const tool of TOOLS) {
      expect(sitemap).toContain(`https://pharmacy-interactive.pages.dev/tools/${tool.id}`);
      const p = `public/tools/${tool.id}.html`;
      expect(existsSync(resolve(ROOT, p))).toBe(true);
      const html = read(p);
      expect(html).toContain('name="author" content="Bhavik Sakarkar"');
      expect(html).toContain('href="/llms.txt"');
      expect(html).not.toContain("@whosh289");

      const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      expect(ldMatch).toBeTruthy();
      const graph = JSON.parse(ldMatch[1])["@graph"];
      const faq = graph.find((n) => n["@type"] === "FAQPage");
      const crumbs = graph.find((n) => n["@type"] === "BreadcrumbList");
      expect(crumbs?.itemListElement?.[1]?.item).toBe(`https://pharmacy-interactive.pages.dev/#cat-${tool.cat}`);
      expect(faq?.mainEntity?.length).toBe(3);
      for (const q of faq.mainEntity) {
        expect(html).toContain(q.name.replace(/&/g, "&amp;"));
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Combinatorial & Regression Verification Across All 40 Interactive Tools
// ---------------------------------------------------------------------------
describe("Pharmacy Interactive — Exhaustive Interactive Combinatorics (All 40 Tools)", () => {
  test("all 40 tools handle selects, checkboxes, numbers, ranges, SMILES/files, buttons, and API outages cleanly", async () => {
    const doc = new DomNode("document", null);
    doc.ownerDocument = doc;
    doc.head = new DomNode("head", doc);
    doc.body = new DomNode("body", doc);
    doc.documentElement = new DomNode("html", doc);
    doc.appendChild(doc.documentElement);
    doc.documentElement.appendChild(doc.head);
    doc.documentElement.appendChild(doc.body);
    doc.createElement = (t) => new DomNode(t, doc);
    doc.getElementById = (id) => doc.querySelector(`#${id}`);

    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const prevFetch = globalThis.fetch;
    const prevFileReader = globalThis.FileReader;
    const prevEvent = globalThis.Event;
    const prevResize = globalThis.ResizeObserver;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCaf = globalThis.cancelAnimationFrame;
    const prevSetInt = globalThis.setInterval;
    const activeIntervals = [];
    let apiFailMode = false;
    const brokenCalls = [];

    globalThis.setInterval = (fn, ms) => {
      const id = prevSetInt(fn, ms);
      activeIntervals.push(id);
      return id;
    };
    globalThis.document = doc;
    globalThis.window = {
      addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false }),
      scrollTo: () => {}, devicePixelRatio: 2,
      ResizeObserver: class { observe() {} disconnect() {} },
      requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
      $3Dmol: { createViewer: () => ({ addModel: () => {}, setStyle: () => {}, zoomTo: () => {}, render: () => {}, spin: () => {}, clear: () => {} }) },
    };
    globalThis.ResizeObserver = globalThis.window.ResizeObserver;
    globalThis.requestAnimationFrame = () => 1;
    globalThis.cancelAnimationFrame = () => {};
    globalThis.Event = class { constructor(type, opts = {}) { this.type = type; this.bubbles = !!opts.bubbles; } };
    globalThis.FileReader = class { readAsText(f) { this.onload?.({ target: { result: f.content || "" } }); } };

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("/api/compound")) {
        brokenCalls.push(u);
        return new Response(JSON.stringify({ success: false }), { status: 404 });
      }
      if (apiFailMode) {
        return new Response(JSON.stringify({ success: false, error: "Simulated outage" }), { status: 502 });
      }
      if (u.includes("/api/pubchem") || u.includes("pubchem.ncbi.nlm.nih.gov")) {
        return new Response(JSON.stringify({
          success: true, cid: 2244, name: "aspirin", smiles: "CC(=O)Oc1ccccc1C(=O)O",
          formula: "C9H8O4", mw: 180.16, logp: 1.2, tpsa: 63.6, rotatable_bonds: 3, hbd: 1, hba: 4, iupac: "aspirin",
          PropertyTable: { Properties: [{ CID: 2244, CanonicalSMILES: "CC(=O)Oc1ccccc1C(=O)O", MolecularWeight: "180.16", XLogP: 1.2, TPSA: 63.6, RotatableBondCount: 3, HBondDonorCount: 1, HBondAcceptorCount: 4, IUPACName: "aspirin", MolecularFormula: "C9H8O4" }] },
        }), { status: 200 });
      }
      if (u.includes("/api/fda/ndc") || u.includes("api.fda.gov/drug/ndc")) {
        return new Response(JSON.stringify({
          success: true, total: 1,
          results: [{ product_ndc: "0000-0001", generic_name: "ASPIRIN", brand_name: "BAYER", dosage_form: "TABLET", labeler_name: "Bayer", active_ingredients: [{ name: "ASPIRIN", strength: "325 mg" }], pharm_class: ["Platelet Aggregation Inhibitor"], route: ["ORAL"] }],
        }), { status: 200 });
      }
      if (u.includes("/api/fda/label") || u.includes("api.fda.gov/drug/label")) {
        return new Response(JSON.stringify({
          success: true,
          results: [{ openfda: { generic_name: ["ASPIRIN"], brand_name: ["ASPIRIN"], route: ["ORAL"] }, clinical_pharmacology: ["Half-life 6h"] }],
        }), { status: 200 });
      }
      if (u.includes("/api/ca/drug")) {
        return new Response(JSON.stringify({
          success: true, total: 1,
          results: [{ drug_code: 13510, brand_name: "ASPIRIN", din: "01904949", company: "BAYER", class_name: "Human", updated: "2025-03-22" }],
        }), { status: 200 });
      }
      if (u.includes("/api/dock")) {
        return new Response(JSON.stringify({
          success: true,
          stats: { water_atoms_removed: 10, hetero_atoms_removed: 5, protein_atoms_kept: 1500, chains: ["A"] },
          center: [16, 26.5, 3.8], box_size: [20, 20, 20], rotatable_bonds: 3,
          poses: Array.from({ length: 9 }, (_, i) => ({ mode: i + 1, affinity_kcal_mol: -7.5 + i * 0.2, rmsd_lb: i * 1.1, rmsd_ub: i * 1.8 })),
          complex_pdb: "ATOM 1 N PRO A 1 16 26 4 1 20 N\nTER\nHETATM 1 C UNL 1 16 26 4 1 20 C\nEND\n",
        }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    };

    try {
      const { TOOLS } = await import("../public/pharmacy/registry.js");
      expect(TOOLS.length).toBe(40);
      const issues = [];

      const inspectDom = (toolId, phase, root) => {
        const html = serializeHtml(root);
        const txt = root.textContent;
        if (html.includes("[object Object]")) issues.push(`${toolId}[${phase}]: [object Object]`);
        if (/\bNaN\b/.test(txt)) issues.push(`${toolId}[${phase}]: NaN text`);
        if (/\bInfinity\b/.test(txt)) issues.push(`${toolId}[${phase}]: Infinity text`);
        if (/>\s*undefined\s*</.test(html)) issues.push(`${toolId}[${phase}]: >undefined< HTML`);
        if (/viewBox="[^"]*NaN|<rect[^>]*(?:x|y|width|height)="NaN|<circle[^>]*(?:cx|cy|r)="NaN/.test(html)) {
          issues.push(`${toolId}[${phase}]: NaN SVG geometry`);
        }
        for (const c of root.querySelectorAll("canvas")) {
          if (c._nanIssues.length) {
            issues.push(`${toolId}[${phase}]: Canvas #${c.id} NaN`);
            c._nanIssues.length = 0;
          }
        }
        for (const st of root.querySelectorAll('[id$="Status"]')) {
          if (/Error parsing chemical file|is not defined/i.test(st.textContent)) {
            issues.push(`${toolId}[${phase}]: ${st.id}=${st.textContent.trim()}`);
          }
        }
      };

      for (const tool of TOOLS) {
        apiFailMode = false;
        const root = new DomNode("div", doc);
        doc.body.childNodes = [root];
        root.parentNode = doc.body;
        tool.render(root);
        inspectDom(tool.id, "initial", root);

        for (const c of root.querySelectorAll("canvas")) {
          expect(c._canvasDraws.length).toBeGreaterThan(0);
        }

        // Selects
        for (const sid of root.querySelectorAll("select").map((s) => s.id).filter(Boolean)) {
          const s0 = root.querySelector(`#${sid}`);
          if (!s0) continue;
          for (const optVal of s0.options.map((o) => o.value)) {
            const s = root.querySelector(`#${sid}`);
            if (!s) break;
            s.value = optVal;
            const t0 = performance.now();
            s.dispatchEvent({ type: "change", bubbles: true, target: s });
            if (performance.now() - t0 > 80) {
              issues.push(`${tool.id}[select:${sid}=${optVal}]: slow/duplicate listener`);
              break;
            }
            inspectDom(tool.id, `select:${sid}=${optVal}`, root);
          }
        }

        // Checkboxes
        for (const cid of root.querySelectorAll('input[type="checkbox"]').map((c) => c.id).filter(Boolean)) {
          for (const next of [true, false]) {
            const cb = root.querySelector(`#${cid}`);
            if (!cb) break;
            cb.checked = next;
            cb.dispatchEvent({ type: "change", bubbles: true, target: cb });
            inspectDom(tool.id, `cb:${cid}=${next}`, root);
          }
        }

        // Ranges & numbers
        for (const iid of root.querySelectorAll('input[type="range"], input[type="number"]').map((i) => i.id).filter(Boolean)) {
          const inp0 = root.querySelector(`#${iid}`);
          if (!inp0) continue;
          const min = parseFloat(inp0.min);
          const max = parseFloat(inp0.max);
          const vals = [min, (min + max) / 2, max].filter(Number.isFinite);
          if (!vals.length) vals.push(0, 10, 100);
          for (const v of vals) {
            const inp = root.querySelector(`#${iid}`);
            if (!inp) break;
            inp.value = String(v);
            const t0 = performance.now();
            inp.dispatchEvent({ type: "input", bubbles: true, target: inp });
            inp.dispatchEvent({ type: "change", bubbles: true, target: inp });
            if (performance.now() - t0 > 80) {
              issues.push(`${tool.id}[num:${iid}=${v}]: slow/duplicate listener`);
              break;
            }
            inspectDom(tool.id, `num:${iid}=${v}`, root);
          }
        }

        // Text inputs
        for (const iid of root.querySelectorAll('input[type="text"]').map((i) => i.id).filter(Boolean)) {
          const samples = iid.toLowerCase().includes("smiles")
            ? ["CC(=O)Oc1ccccc1C(=O)O", "CCN(CC)CC", "Voceryq"]
            : ["aspirin", ""];
          for (const v of samples) {
            const inp = root.querySelector(`#${iid}`);
            if (!inp) break;
            inp.value = v;
            const t0 = performance.now();
            inp.dispatchEvent({ type: "input", bubbles: true, target: inp });
            inp.dispatchEvent({ type: "change", bubbles: true, target: inp });
            if (performance.now() - t0 > 80) {
              issues.push(`${tool.id}[text:${iid}]: slow/duplicate listener`);
              break;
            }
            inspectDom(tool.id, `text:${iid}`, root);
          }
        }

        // Structure uploader SMILES & .mol ingestion
        const prefixes = root.querySelectorAll('[id$="SmilesBtn"]').map((b) => b.id.replace(/SmilesBtn$/, ""));
        for (const prefix of prefixes) {
          for (const payload of ["Vancomycin", "CCN(CC)CC(=O)c1ccccc1", "Voceryq"]) {
            const smiInp = root.querySelector(`#${prefix}SmilesInput`);
            const btn = root.querySelector(`#${prefix}SmilesBtn`);
            if (smiInp && btn) {
              smiInp.value = payload;
              btn.click();
              await Promise.resolve();
              await new Promise((r) => setTimeout(r, 0));
              inspectDom(tool.id, `struct:${prefix}=${payload}`, root);
            }
          }
          const fileInp = root.querySelector(`#${prefix}FileInput`);
          if (fileInp) {
            fileInp.dispatchEvent({
              type: "change",
              bubbles: true,
              target: { files: [{ name: "mol.mol", content: "\n  Mrv\n\n  3  2  0  0  0  0            999 V2000\n    0 0 0 C 0\n    1.5 0 0 C 0\n    2.2 1.3 0 O 0\n  1 2 1 0\n  2 3 2 0\nM END\n" }] },
            });
            await Promise.resolve();
            await new Promise((r) => setTimeout(r, 0));
            inspectDom(tool.id, `file:${prefix}`, root);
          }
        }

        // Click interactive buttons & data-* elements
        const clickSel = "button, [data-gene], [data-glist], [data-tx], [data-tox], [data-subpos], [data-pos], [data-shape], [data-color], [data-pill], [data-hlcat], [data-filter], [data-region], [data-dock-preset], [data-step], [data-slot], [data-med], [data-value], [data-lig], [data-fpspeed]";
        const clickCount = root.querySelectorAll(clickSel).length;
        for (let i = 0; i < clickCount; i++) {
          const el = root.querySelectorAll(clickSel)[i];
          if (!el) break;
          el.click();
          await Promise.resolve();
          inspectDom(tool.id, `click:${el.id || i}`, root);
        }

        // Targeted regression assertions
        if (tool.id === "pgx-predictor") {
          const drugSel = root.querySelector("#pgxDrug");
          if (drugSel) {
            drugSel.value = "custom";
            drugSel.dispatchEvent({ type: "change", bubbles: true, target: drugSel });
            const customName = root.querySelector("#pgxCustomDrugName");
            const t0 = performance.now();
            for (let k = 0; k < 20; k++) {
              customName.value = `Drug_${k}`;
              customName.dispatchEvent({ type: "input", bubbles: true, target: customName });
            }
            expect(performance.now() - t0).toBeLessThan(80);
          }
        }
        if (tool.id === "pk-cyp") {
          const vic = root.querySelector("#cypVictim");
          const per = root.querySelector("#cypPerp");
          const pot = root.querySelector("#cypCustomPotency");
          if (vic && per && pot) {
            vic.value = vic.options[0].value;
            vic.dispatchEvent({ type: "change", bubbles: true, target: vic });
            per.value = "custom";
            per.dispatchEvent({ type: "change", bubbles: true, target: per });
            pot.value = "2";
            pot.dispatchEvent({ type: "input", bubbles: true, target: pot });
            const textLow = root.querySelector("#cypNote")?.textContent || "";
            expect(textLow.length).toBeGreaterThan(10);
            pot.value = "20";
            pot.dispatchEvent({ type: "input", bubbles: true, target: pot });
            const textHigh = root.querySelector("#cypNote")?.textContent || "";
            expect(textHigh).not.toBe(textLow);
          }
        }
        if (tool.id === "bio-biosimilar") {
          const refAf = root.querySelector("#bsRefAfuc");
          if (refAf) {
            refAf.value = "12.5";
            refAf.dispatchEvent({ type: "input", bubbles: true, target: refAf });
            expect(root.querySelector("#bsScene")?.innerHTML || "").toContain("12.5%");
          }
        }
        if (tool.id === "pk-swissadme") {
          const ov = root.querySelector("#swCustomOverride");
          const mw = root.querySelector("#swCustomMw");
          const tpsa = root.querySelector("#swCustomTpsa");
          const computeBtn = root.querySelector("#swCompute");
          if (ov && mw && tpsa && computeBtn) {
            ov.checked = true;
            ov.dispatchEvent({ type: "change", bubbles: true, target: ov });
            mw.value = "720";
            tpsa.value = "180";
            computeBtn.click();
            expect(root.querySelector("#swPK")?.textContent || "").toContain("Low");
            expect(root.querySelector("#swDruglikeness")?.textContent || "").toContain("17%");
          }
        }

        // Simulated API outage resilience
        apiFailMode = true;
        for (const btn of root.querySelectorAll("button")) {
          if (/(Fetch|Query|Search|Execute|Dock|PubChem|FDA|Health Canada)/i.test(btn.textContent)) {
            btn.click();
            await new Promise((r) => setTimeout(r, 0));
            inspectDom(tool.id, `apiFail:${btn.id || "btn"}`, root);
          }
        }
      }

      expect(brokenCalls).toEqual([]);
      expect(issues).toEqual([]);
    } finally {
      for (const id of activeIntervals) clearInterval(id);
      globalThis.setInterval = prevSetInt;
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
      globalThis.FileReader = prevFileReader;
      globalThis.Event = prevEvent;
      globalThis.ResizeObserver = prevResize;
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCaf;
    }
  }, 30000);
});
