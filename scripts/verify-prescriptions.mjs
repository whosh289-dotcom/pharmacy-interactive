// Re-checks every shipped NDC against the openFDA NDC Directory.
import { PRESCRIPTIONS } from "../public/pharmacy/data/prescriptions.js";

let ok = 0;
const bad = [];
for (const p of PRESCRIPTIONS) {
  const url = `https://api.fda.gov/drug/ndc.json?${new URLSearchParams({ search: `product_ndc:"${p.ndc}"` })}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const hit = (data.results || []).find((r) => r.product_ndc === p.ndc);
    if (!hit) throw new Error("NDC not found");
    const strengths = (hit.active_ingredients || []).map((a) => a.strength).filter(Boolean);
    const match = hit.generic_name.toLowerCase().includes(p.generic.toLowerCase().split(" ")[0]) &&
      strengths.every((s) => p.strength.includes(s));
    if (!match) throw new Error(`mismatch: ${hit.generic_name} / ${strengths.join(",")}`);
    ok++;
  } catch (e) {
    bad.push(`${p.ndc} ${p.generic}: ${e.message}`);
  }
}
console.log(`verified ${ok}/${PRESCRIPTIONS.length} NDCs against openFDA`);
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
