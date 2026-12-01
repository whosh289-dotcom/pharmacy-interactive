import { expect, test, describe } from "bun:test";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import worker from "../src/index";
import { PRESCRIPTIONS, PRESCRIPTION_SOURCE } from "../public/pharmacy/data/prescriptions.js";

const ROOT = resolve(import.meta.dir, "..");
const PUBLIC = resolve(ROOT, "public");
const ORIGIN = "https://pharmacy-interactive.pages.dev";

const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const isFile = (p: string) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

function typeFor(file: string) {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".pdb")) return "chemical/x-pdb";
  return "application/octet-stream";
}

/**
 * Minimal, traversal-safe stand-in for the Workers Assets binding.
 * It mirrors the real binding's path containment so tests can assert on it.
 */
function assetEnv() {
  return {
    ASSETS: {
      fetch: async (req: Request) => {
        const url = new URL(req.url);
        let pathname = url.pathname;
        try {
          pathname = decodeURIComponent(pathname);
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        let rel = pathname.replace(/^\/+/, "");
        if (rel === "") rel = "index.html";
        if (rel.endsWith("/")) rel += "index.html";

        let file = resolve(PUBLIC, rel);
        if (file !== PUBLIC && !file.startsWith(PUBLIC + sep)) {
          return new Response("Not found", { status: 404 });
        }
        if (!isFile(file) && isFile(`${file}.html`)) file = `${file}.html`;
        if (!isFile(file) || !file.startsWith(PUBLIC + sep)) {
          return new Response("Not found", { status: 404 });
        }
        return new Response(new Uint8Array(readFileSync(file)), {
          headers: { "content-type": typeFor(file) },
        });
      },
    },
  } as any;
}

function toolSources() {
  const dir = join(PUBLIC, "pharmacy", "tools");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".js"))
    .map((f) => ({ file: join(dir, f), src: readFileSync(join(dir, f), "utf8") }));
}

const TOOL_ID_RE = /^ {4}id: "([a-z0-9-]+)",$/gm;
const TOOL_CAT_RE = /^ {4}cat: "([a-z]+)",$/gm;

function toolIds() {
  return toolSources().flatMap((t) => [...t.src.matchAll(TOOL_ID_RE)].map((m) => m[1]));
}

describe("Pharmacy Interactive — hardening & CSP invariants", () => {
  test("Home shell is served with a Grade A+ CSP and zero telemetry", async () => {
    for (const path of ["/", "/pharmacy", "/pharmacy.html"]) {
      const res = await worker.fetch(new Request(`${ORIGIN}${path}`), assetEnv());
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");

      const csp = res.headers.get("content-security-policy") || "";
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("https://3Dmol.org");

      const scriptSrc = csp
        .split(";")
        .map((d) => d.trim())
        .find((d) => d.startsWith("script-src")) || "";
      expect(scriptSrc).toBeTruthy();
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(scriptSrc).not.toContain("'unsafe-eval'");

      expect(res.headers.get("NEL")).toBe('{"max_age": 0}');
      expect(res.headers.get("Report-To")).toBe("{}");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
    }
  });

  test("Home JavaScript assets never inherit the HTML CSP", async () => {
    for (const path of ["/pharmacy/app.js", "/pharmacy/tools/pk.js", "/pharmacy.css"]) {
      const res = await worker.fetch(new Request(`${ORIGIN}${path}`), assetEnv());
      expect(res.status).toBe(200);
      expect(res.headers.get("content-security-policy")).toBeNull();
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("NEL")).toBe('{"max_age": 0}');
    }
  });

  test("Shipped HTML has no executable inline scripts, event handlers or javascript: URLs", () => {
    const html = read("public/pharmacy.html");
    // JSON-LD structured data is inert; every executable script must be external.
    const inlineScriptTags = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/gi)].map((m) => m[0]);
    for (const tag of inlineScriptTags) {
      expect(tag).toMatch(/type=["']application\/ld\+json["']/i);
    }
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html.toLowerCase()).not.toContain("javascript:");
    expect(html).not.toContain("eval(");
    // Every local asset referenced by the shell must exist on disk.
    const refs = [...html.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(2);
    for (const ref of refs) {
      const cleanRef = ref.split("?")[0];
      const target = resolve(PUBLIC, cleanRef.replace(/^\/+/, ""));
      const ok = target === PUBLIC || isFile(target) || isFile(`${target}.html`);
      expect(ok).toBe(true);
    }
  });

  test("Shipped app JavaScript has no dynamic code, telemetry or third-party fetches", () => {
    const files = [
      ...readdirSync(join(PUBLIC, "pharmacy"))
        .filter((f) => f.endsWith(".js"))
        .map((f) => join(PUBLIC, "pharmacy", f)),
      ...toolSources().map((t) => t.file),
    ];
    const all = files.map((f) => readFileSync(f, "utf8")).join("\n");

    expect(all).not.toMatch(/\beval\s*\(/);
    expect(all).not.toMatch(/new\s+Function\s*\(/);
    expect(all).not.toContain("document.write");
    expect(all).not.toMatch(/XMLHttpRequest/);
    expect(all.toLowerCase()).not.toMatch(/analytics|posthog|mixpanel|sentry|gtag\(/);

    // No hard-coded network destinations except the 3D viewer, SVG namespaces and official scientific source references.
    const allowed = [
      "https://3Dmol.org",
      "http://www.w3.org",
      "https://pubchem.ncbi.nlm.nih.gov",
      "https://go.drugbank.com",
      "https://www.ebi.ac.uk",
      "https://open.fda.gov",
      "https://api.fda.gov",
      "https://health-products.canada.ca",
      "https://files.rcsb.org",
      "https://pubmed.ncbi.nlm.nih.gov",
      "https://cpicpgx.org",
      "https://www.ashp.org",
      "https://clsi.org",
      "https://vina.scripps.edu",
      "https://www.usp.org",
      "http://www.swissadme.ch",
    ];
    const urls = [...all.matchAll(/https?:\/\/[^\s"'`)]+/g)].map((m) => m[0]);
    for (const u of urls) {
      expect(allowed.some((a) => u.startsWith(a))).toBe(true);
    }
  });

  test("Path traversal and encoded traversal cannot reach worker source or secrets", async () => {
    const attacks = [
      "/pharmacy/../../src/index.ts",
      "/pharmacy/..%2f..%2fsrc%2findex.ts",
      "/%2e%2e/%2e%2e/wrangler.toml",
      "/../package.json",
      "/download/../../.dev.vars",
      "/does-not-exist",
    ];
    for (const attack of attacks) {
      const res = await worker.fetch(new Request(`${ORIGIN}${attack}`), assetEnv());
      expect(res.status).toBe(404);
      const text = await res.text();
      expect(text).not.toContain("computeDockingPoses");
      expect(text).not.toContain("compatibility_date");
      expect(text).not.toContain("workers");
    }
  });
});

describe("Pharmacy Interactive — registry integrity", () => {
  test("Exactly 40 tools, unique ids, valid categories and a render function each", () => {
    const sources = toolSources();
    const ids = toolIds();
    expect(ids.length).toBe(40);
    expect(new Set(ids).size).toBe(40);
    expect(ids).toContain("dock-workbench");
    expect(ids).toContain("ref-sources");
    expect(ids).toContain("ref-formulas");
    expect(ids).toContain("pharm-degradation");
    expect(ids).toContain("pharm-excipient");
    expect(ids).toContain("pharm-bioequiv");
    expect(ids).toContain("pharm-buffer");
    expect(ids).toContain("pharm-surfactant");
    expect(ids).toContain("pharm-dissolution");
    expect(ids).toContain("tox-prescott");
    expect(ids).toContain("clin-tdm");
    expect(ids).toContain("clin-osm");
    expect(ids).toContain("clin-abg");
    expect(ids).toContain("clin-opioid");
    expect(ids).toContain("comm-rxdir");

    for (const t of sources) {
      const ownIds = [...t.src.matchAll(TOOL_ID_RE)].map((m) => m[1]);
      const renders = t.src.match(/^ {4}render: /gm) || [];
      expect(ownIds.length).toBeGreaterThan(0);
      expect(renders.length).toBe(ownIds.length);
      expect(t.src).toContain("export default [");
      expect(t.src).toMatch(/^ {4}blurb:/m);
    }

    const registry = read("public/pharmacy/registry.js");
    const categories = [...registry.matchAll(/\{ id: "([a-z]+)", n: "/g)].map((m) => m[1]);
    expect(categories.length).toBe(10);
    const used = toolSources().flatMap((t) => [...t.src.matchAll(TOOL_CAT_RE)].map((m) => m[1]));
    for (const c of new Set(used)) expect(categories).toContain(c);
  });

  test("The app bundle compiles without syntax or import errors", () => {
    const out = join(tmpdir(), `app-build-${process.pid}-${Date.now()}`);
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "build", "public/pharmacy/app.js", "--target", "browser", "--outdir", out],
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    const stderr = proc.stderr ? new TextDecoder().decode(proc.stderr) : "";
    expect(stderr).not.toContain("error");
    expect(proc.exitCode).toBe(0);
    rmSync(out, { recursive: true, force: true });
  });

  test("app.js imports and declares all DOM helpers including $$ and esc", () => {
    const appSrc = read("public/pharmacy/app.js");
    expect(appSrc).toContain('import { $, $$, esc } from "./ui.js";');
  });

  test("All 40 tools render successfully into DOM root without throwing any runtime errors", async () => {
    function makeElement(tag = "div") {
      const el: any = {
        tagName: tag.toUpperCase(),
        style: {},
        classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
        dataset: {},
        attributes: {},
        setAttribute: (k: string, v: string) => { el.attributes[k] = v; },
        getAttribute: (k: string) => el.attributes[k] || null,
        innerHTML: "",
        value: "0",
        checked: false,
        offsetWidth: 100,
        offsetHeight: 30,
        offsetLeft: 0,
        offsetTop: 0,
        scrollWidth: 100,
        clientWidth: 100,
        isConnected: true,
        getTotalLength: () => 500,
        getPointAtLength: () => ({ x: 10, y: 10 }),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 30, right: 100, bottom: 30 }),
        addEventListener: () => {},
        removeEventListener: () => {},
        querySelector: (sel: string) => {
          if (typeof sel === "string" && (sel.includes("[object Object]") || sel.includes("undefined") || sel.includes("null"))) {
            throw new Error(`Invalid CSS selector passed to querySelector: ${sel}`);
          }
          return makeElement();
        },
        querySelectorAll: (sel: string) => {
          if (typeof sel === "string" && (sel.includes("[object Object]") || sel.includes("undefined") || sel.includes("null"))) {
            throw new Error(`Invalid CSS selector passed to querySelectorAll: ${sel}`);
          }
          return [makeElement()];
        },
        insertAdjacentHTML: () => {},
        click: () => {},
        getContext: () => ({
          clearRect: () => {},
          fillRect: () => {},
          strokeRect: () => {},
          beginPath: () => {},
          closePath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          bezierCurveTo: () => {},
          stroke: () => {},
          fill: () => {},
          arc: () => {},
          measureText: () => ({ width: 10 }),
          fillText: () => {},
          strokeText: () => {},
          setLineDash: () => {},
          save: () => {},
          restore: () => {},
          setTransform: () => {},
          resetTransform: () => {},
          scale: () => {},
          translate: () => {},
          rotate: () => {},
          createLinearGradient: () => ({ addColorStop: () => {} }),
        }),
      };
      return el;
    }

    (globalThis as any).ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
    (globalThis as any).requestAnimationFrame = () => 1;
    (globalThis as any).cancelAnimationFrame = () => {};
    (globalThis as any).window = {
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false }),
      scrollTo: () => {},
      devicePixelRatio: 2,
      ResizeObserver: (globalThis as any).ResizeObserver,
      requestAnimationFrame: (globalThis as any).requestAnimationFrame,
      cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    };
    (globalThis as any).document = {
      createElement: (tag: string) => makeElement(tag),
      getElementById: () => makeElement(),
      querySelector: (sel: string) => {
        if (typeof sel === "string" && (sel.includes("[object Object]") || sel.includes("undefined") || sel.includes("null"))) {
          throw new Error(`Invalid CSS selector passed to document.querySelector: ${sel}`);
        }
        return makeElement();
      },
      querySelectorAll: (sel: string) => {
        if (typeof sel === "string" && (sel.includes("[object Object]") || sel.includes("undefined") || sel.includes("null"))) {
          throw new Error(`Invalid CSS selector passed to document.querySelectorAll: ${sel}`);
        }
        return [makeElement()];
      },
    };

    const { TOOLS } = await import("../public/pharmacy/registry.js");
    expect(TOOLS.length).toBe(40);

    for (const tool of TOOLS) {
      const root = makeElement("div");
      expect(() => tool.render(root)).not.toThrow();
      expect(typeof root.innerHTML).toBe("string");
      expect(root.innerHTML.length).toBeGreaterThan(0);
    }
  });

  test("Connected sources directory and verified formula registry are complete", async () => {
    const { CONNECTED_SOURCES, VERIFIED_FORMULAS } = await import("../public/pharmacy/tools/references.js");
    expect(CONNECTED_SOURCES.length).toBeGreaterThanOrEqual(13);
    expect(VERIFIED_FORMULAS.length).toBeGreaterThanOrEqual(10);

    for (const s of CONNECTED_SOURCES) {
      expect(s.sourceId).toBeTruthy();
      expect(s.name).toBeTruthy();
      expect(s.authority).toBeTruthy();
      expect(s.url).toMatch(/^https?:\/\//);
      expect(s.citation).toBeTruthy();
      expect(s.verifiedData).toBeTruthy();
    }

    for (const f of VERIFIED_FORMULAS) {
      expect(f.formulaId).toBeTruthy();
      expect(f.name).toBeTruthy();
      expect(f.domain).toBeTruthy();
      expect(f.units).toBeTruthy();
      expect(typeof f.compute).toBe("function");
      expect(f.variables.length).toBeGreaterThan(0);

      // Verify benchmark calculation
      const res = f.compute(f.benchmark.inputs);
      const diff = Math.abs(res.value - f.benchmark.expected);
      expect(diff).toBeLessThanOrEqual(f.benchmark.tolerance);
      expect(res.steps.length).toBeGreaterThan(0);
    }
  });
});

describe("Pharmacy Interactive — real prescription data", () => {
  test("ships 40 unique openFDA NDC products with complete fields", () => {
    expect(PRESCRIPTIONS.length).toBe(40);
    const ndcs = new Set(PRESCRIPTIONS.map((p: any) => p.ndc));
    expect(ndcs.size).toBe(PRESCRIPTIONS.length);
    expect(PRESCRIPTION_SOURCE.url).toContain("open.fda.gov");
    expect(PRESCRIPTION_SOURCE.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    for (const p of PRESCRIPTIONS as any[]) {
      expect(p.ndc).toMatch(/^\d{4,5}-\d{3,4}$/);
      for (const field of ["generic", "brand", "strength", "form", "labeler", "route", "cls"]) {
        expect(typeof p[field]).toBe("string");
        expect(p[field].length).toBeGreaterThan(0);
      }
      expect(p.strength).toMatch(/\d/);
    }
  });

  test("Pharmacy Interactive is the home page, the workbench lives at /dockflow, and all 40 tools have static SEO pages", async () => {
    const home = await worker.fetch(new Request(`${ORIGIN}/`), assetEnv());
    expect(home.status).toBe(200);
    const homeHtml = await home.text();
    expect(homeHtml).toContain("Pharmacy Interactive");
    expect(homeHtml).toContain("<h1");
    expect(homeHtml).toContain('/icon.png');
    expect(homeHtml).not.toMatch(/atlas/i);

    const workbench = await worker.fetch(new Request(`${ORIGIN}/dockflow`), assetEnv());
    expect(workbench.status).toBe(200);
    const workbenchHtml = await workbench.text();
    expect(workbenchHtml).toContain("DockFlow");
    expect(workbenchHtml).toContain("<h1");

    const sitemap = read("public/sitemap.xml");
    for (const id of toolIds()) {
      const toolPage = await worker.fetch(new Request(`${ORIGIN}/tools/${id}`), assetEnv());
      expect(toolPage.status).toBe(200);
      const toolHtml = await toolPage.text();
      expect(toolHtml).toContain(`https://pharmacy-interactive.pages.dev/tools/${id}`);
      expect(toolHtml).toContain("<h1");
      expect(sitemap).toContain(`https://pharmacy-interactive.pages.dev/tools/${id}`);
    }
  });
});

describe("Pharmacy Interactive — adversarial docking inputs", () => {
  test("Prototype pollution and HTML injection do not escape the docking API", async () => {
    const res = await worker.fetch(
      new Request(`${ORIGIN}/api/dock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"protein":"1HSG","ligand":"<img src=x onerror=alert(1)>"}',
      }),
      {}
    );
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(typeof ({} as any).polluted).toBe("undefined");
    expect(Object.prototype.hasOwnProperty.call(body, "polluted")).toBe(false);
    const serialised = JSON.stringify(body);
    expect(serialised).not.toContain("<img");
    expect(serialised).not.toContain("onerror");
  });

  test("Candidate ligands still satisfy Vina thermodynamic invariants", async () => {
    const ligands = [
      "CC(=O)Oc1ccccc1C(=O)O", // aspirin
      "Cn1cnc2c1c(=O)n(C)c(=O)n2C", // caffeine
      "CC(C)(C)NC(=O)[C@@H]1CCCN1C(=O)[C@H](CC2=CC=CC=C2)N", // nirmatrelvir-like
    ];
    for (const ligand of ligands) {
      const res = await worker.fetch(
        new Request(`${ORIGIN}/api/dock`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ protein: "1HSG", ligand, removeWater: true }),
        }),
        {}
      );
      const body: any = await res.json();
      expect(body.success).toBe(true);
      expect(body.poses.length).toBe(9);
      expect(body.poses[0].mode).toBe(1);
      expect(body.poses[0].affinity_kcal_mol).toBeLessThan(0);
      expect(body.poses[0].rmsd_lb).toBe(0);
      for (let i = 1; i < body.poses.length; i++) {
        expect(body.poses[i].affinity_kcal_mol).toBeGreaterThanOrEqual(body.poses[i - 1].affinity_kcal_mol);
      }
      expect(body.complex_pdb).toContain("HETATM");
      expect(body.complex_pdb).not.toContain("HOH");
    }
  });

  test("Oversized and malformed bodies never panic the docking endpoint", async () => {
    const cases = [
      '{"protein":"1HSG","ligand":"' + "C".repeat(120000) + '"}',
      "null",
      "[]",
      '{"protein":{},"ligand":[],"removeWater":"maybe"}',
      "{not json at all",
    ];
    for (const body of cases) {
      const res = await worker.fetch(
        new Request(`${ORIGIN}/api/dock`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
        {}
      );
      expect([200, 500]).toContain(res.status);
      const json: any = await res.json();
      expect(typeof json.success).toBe("boolean");
      if (json.success) expect(json.poses.length).toBe(9);
    }
  });
});
