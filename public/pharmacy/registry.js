/**
 * Registry — category metadata and the assembled tool list.
 */

import pk from "./tools/pk.js";
import pharmacology from "./tools/pharmacology.js";
import clinical from "./tools/clinical.js";
import genomics from "./tools/genomics.js";
import toxicology from "./tools/toxicology.js";
import biologics from "./tools/biologics.js";
import pharmaceutics from "./tools/pharmaceutics.js";
import community from "./tools/community.js";
import docking from "./tools/docking.js";
import references from "./tools/references.js";

export const CATEGORIES = [
  { id: "pk", n: "01", name: "Pharmacokinetics & Drug Metabolism (ADME)", short: "Pharmacokinetics", icon: "🧬" },
  { id: "moa", n: "02", name: "Pharmacology & Molecular Mechanisms", short: "Mechanism of Action", icon: "⚛️" },
  { id: "clinical", n: "03", name: "Clinical Pharmacy & Diagnostics", short: "Clinical Pharmacy", icon: "🏥" },
  { id: "pgx", n: "04", name: "Pharmacogenomics", short: "Pharmacogenomics", icon: "🧬" },
  { id: "tox", n: "05", name: "Toxicology & Emergency Pharmacy", short: "Toxicology", icon: "☣️" },
  { id: "bio", n: "06", name: "Biologics & Biotechnology", short: "Biologics", icon: "🔬" },
  { id: "pharm", n: "07", name: "Pharmaceutics & Compounding", short: "Pharmaceutics", icon: "💊" },
  { id: "comm", n: "08", name: "Community Pharmacy & Patient Care", short: "Community Practice", icon: "🏪" },
  { id: "dock", n: "09", name: "Molecular Docking & Structure", short: "Docking Workbench", icon: "⚗️" },
  { id: "ref", n: "10", name: "Connected Sources & Mathematical Verification", short: "Sources & Verification", icon: "📚" },
];

export const TOOLS = [
  ...pk,
  ...pharmacology,
  ...clinical,
  ...genomics,
  ...toxicology,
  ...biologics,
  ...pharmaceutics,
  ...community,
  ...docking,
  ...references,
];

const ids = new Set();
for (const t of TOOLS) {
  if (ids.has(t.id)) throw new Error(`Duplicate tool id: ${t.id}`);
  ids.add(t.id);
  if (!CATEGORIES.some((c) => c.id === t.cat)) throw new Error(`Unknown category on ${t.id}`);
}
