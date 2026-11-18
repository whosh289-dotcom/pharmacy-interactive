#!/usr/bin/env node
/**
 * Generates a static, crawlable index of every tool into public/index.html.
 *
 * The app renders tools in the browser, so crawlers (and Bing's content API) saw
 * almost nothing. This emits the real registry — same source the UI uses — into the
 * served HTML between the tool-index markers, so it can never drift from the app.
 *
 * Usage: bun scripts/seo_tool_index.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { TOOLS, CATEGORIES } from "../public/pharmacy/registry.js";

const FILE = resolve(import.meta.dirname, "..", "public", "index.html");
const START = "<!-- tool-index:start -->";
const END = "<!-- tool-index:end -->";

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const byCat = new Map(CATEGORIES.map((c) => [c.id, []]));
for (const tool of TOOLS) {
  if (!byCat.has(tool.cat)) byCat.set(tool.cat, []);
  byCat.get(tool.cat).push(tool);
}

const groups = [...byCat.entries()]
  .filter(([, tools]) => tools.length)
  .map(([catId, tools]) => {
    const cat = CATEGORIES.find((c) => c.id === catId);
    const label = cat ? cat.name : catId;
    const items = tools
      .map(
        (t) =>
          `        <li style="margin:0 0 6px"><strong>${esc(t.title)}</strong> — ${esc(t.blurb)}</li>`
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

const html = readFileSync(FILE, "utf8");
const start = html.indexOf(START);
const end = html.indexOf(END);
if (start === -1 || end === -1 || end < start) {
  console.error("tool-index markers not found in public/index.html");
  process.exit(1);
}

// Replace everything between the markers, keeping the markers for the next run.
const withMarkers = html.slice(0, start) + block + html.slice(end + END.length);
writeFileSync(FILE, withMarkers);

const words = withMarkers
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .split(/\s+/)
  .filter(Boolean).length;
console.log(`Injected ${TOOLS.length} tools in ${groups.split("<h3").length - 1} groups. Static HTML words: ${words}`);
