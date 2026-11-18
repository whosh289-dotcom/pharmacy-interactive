/**
 * Universal Multi-Modal Drug & Chemical Structure Ingestion Engine
 * Provides drag-and-drop file upload (.mol, .sdf, .smi, .pdb, .txt, .json),
 * direct SMILES/InChI/Chemical Formula input, and 2D visual structure rendering.
 */

import { parseUploadedStructure, KNOWN_STRUCTURES } from "../stability_engine.js";
import { findPkDrug, PK_DRUG_PRESETS } from "../data/pk_monographs.js";
import { esc, fmt } from "../ui.js";

export { parseUploadedStructure };

/**
 * Renders the HTML toolbar for File Upload (.mol, .sdf, .smi, .pdb) & SMILES Ingestion
 */
export function renderStructureUploadBar(prefixOrOpts, opts = {}) {
  let prefix = "struct";
  let mergedOpts = opts;
  if (typeof prefixOrOpts === "object" && prefixOrOpts !== null) {
    mergedOpts = { ...prefixOrOpts, ...opts };
    prefix = prefixOrOpts.prefix || (prefixOrOpts.inputId ? prefixOrOpts.inputId.replace(/(Smiles)?Input$/i, "") : "struct");
  } else if (typeof prefixOrOpts === "string") {
    prefix = prefixOrOpts;
  }

  const {
    label = "Structure Ingestion & Upload",
    showLibraryTab = true,
    libraryTabLabel = "Monographs",
    compact = false,
    placeholder = "Paste SMILES (e.g. CC(=O)Oc1ccccc1C(=O)O), InChI, CAS or chemical name...",
  } = mergedOpts;

  const actualFileInputId = mergedOpts.fileInputId || `${prefix}FileInput`;
  const actualSmilesInputId = mergedOpts.inputId || `${prefix}SmilesInput`;
  const actualSmilesBtnId = mergedOpts.uploadBtnId || `${prefix}SmilesBtn`;

  return `
    <div class="drug-upload-container" id="${prefix}UploadBox" style="background:#081020;border:1px solid #1e293b;padding:8px;border-radius:2px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:4px">
        <div class="tag-row" style="margin:0;gap:4px">
          ${showLibraryTab ? `<button type="button" class="btn sm primary" data-uptab="library" id="${prefix}TabLib" style="font-size:10px;padding:2px 7px">${esc(libraryTabLabel)}</button>` : ""}
          <button type="button" class="btn sm ${!showLibraryTab ? "primary" : ""}" data-uptab="upload" id="${prefix}TabUp" style="font-size:10px;padding:2px 7px">📂 Upload File (.mol/.sdf/.smi/.pdb)</button>
          <button type="button" class="btn sm" data-uptab="smiles" id="${prefix}TabSmi" style="font-size:10px;padding:2px 7px">⚗️ Input SMILES / Formula</button>
        </div>
        <span style="font-size:9.5px;color:#64748b;font-weight:600">${esc(label)}</span>
      </div>

      <!-- Tab A: File Upload Dropzone -->
      <div id="${prefix}PanelUpload" style="display:${!showLibraryTab ? "block" : "none"};margin-top:6px">
        <div id="${prefix}Dropzone" style="border:1.5px dashed #38bdf8;padding:${compact ? "8px" : "12px"};text-align:center;background:#050c18;cursor:pointer;border-radius:2px;transition:background 0.2s">
          <input type="file" id="${actualFileInputId}" accept=".mol,.sdf,.smi,.smiles,.pdb,.txt,.json" style="display:none" />
          <div style="font-size:11px;color:#38bdf8;font-weight:600">📁 Drop .mol, .sdf, .smi, .pdb, or .txt file here or click to browse</div>
          <div style="font-size:9.5px;color:#94a3b8;margin-top:3px">Supports chemical files: <strong>.mol / .sdf</strong> (2D/3D structures), <strong>.smi</strong> (SMILES formulas), or <strong>.pdb</strong> (protein/ligand models)</div>
        </div>
      </div>

      <!-- Tab B: SMILES & Chemical Name Input -->
      <div id="${prefix}PanelSmiles" style="display:none;margin-top:6px">
        <div style="display:flex;gap:6px">
          <input type="text" id="${actualSmilesInputId}" placeholder="${esc(placeholder)}" style="flex:1;font-size:11px;padding:5px 8px;background:#050b14;border:1px solid #22314a;color:#fff;border-radius:2px" />
          <button type="button" class="btn sm primary" id="${actualSmilesBtnId}" style="white-space:nowrap;font-size:10.5px;padding:5px 9px">Ingest</button>
        </div>
        <div style="font-size:9.5px;color:#94a3b8;margin-top:4px;line-height:1.4">
          💡 <strong>What is SMILES?</strong> A universal chemical text formula used by chemists (e.g. <code>CC(=O)Oc1ccccc1C(=O)O</code> is Aspirin). You can also type common medicine names.
        </div>
      </div>

      <div id="${prefix}Status" style="font-size:10.5px;color:#94a3b8;margin-top:4px;min-height:14px"></div>
    </div>
  `;
}

/**
 * Binds drag-and-drop, file browsing, and SMILES inputs to structure parsing engine
 */
export function bindStructureUpload(root, prefixOrOpts, onIngest) {
  try {
    if (!root || typeof root.querySelector !== "function") return;
    let prefix = "struct";
    let inputId = "";
    let uploadBtnId = "";
    let fileInputId = "";

    if (typeof prefixOrOpts === "object" && prefixOrOpts !== null) {
      prefix = prefixOrOpts.prefix || (prefixOrOpts.inputId ? prefixOrOpts.inputId.replace(/(Smiles)?Input$/i, "") : "struct");
      inputId = prefixOrOpts.inputId || "";
      uploadBtnId = prefixOrOpts.uploadBtnId || "";
      fileInputId = prefixOrOpts.fileInputId || "";
    } else if (typeof prefixOrOpts === "string") {
      prefix = prefixOrOpts;
    }

    const box = root.querySelector(`#${prefix}UploadBox`) || (inputId ? root.querySelector(`#${inputId}`)?.closest('.drug-upload-container') : null);
    if (!box) return;

    const tabLib = root.querySelector(`#${prefix}TabLib`);
    const tabUp = root.querySelector(`#${prefix}TabUp`);
    const tabSmi = root.querySelector(`#${prefix}TabSmi`);
    const panelUpload = root.querySelector(`#${prefix}PanelUpload`);
    const panelSmiles = root.querySelector(`#${prefix}PanelSmiles`);
    const dropzone = root.querySelector(`#${prefix}Dropzone`);
    const fileInput = (fileInputId ? root.querySelector(`#${fileInputId}`) : null) || root.querySelector(`#${prefix}FileInput`);
    const smilesInput = (inputId ? root.querySelector(`#${inputId}`) : null) || root.querySelector(`#${prefix}SmilesInput`);
    const smilesBtn = (uploadBtnId ? root.querySelector(`#${uploadBtnId}`) : null) || root.querySelector(`#${prefix}SmilesBtn`);
    const statusEl = root.querySelector(`#${prefix}Status`);

  const setTab = (tab) => {
    [tabLib, tabUp, tabSmi].forEach((b) => b?.classList.remove("primary"));
    if (tab === "library") {
      tabLib?.classList.add("primary");
      if (panelUpload) panelUpload.style.display = "none";
      if (panelSmiles) panelSmiles.style.display = "none";
    } else if (tab === "upload") {
      tabUp?.classList.add("primary");
      if (panelUpload) panelUpload.style.display = "block";
      if (panelSmiles) panelSmiles.style.display = "none";
    } else if (tab === "smiles") {
      tabSmi?.classList.add("primary");
      if (panelUpload) panelUpload.style.display = "none";
      if (panelSmiles) panelSmiles.style.display = "block";
      smilesInput?.focus();
    }
  };

  tabLib?.addEventListener("click", () => setTab("library"));
  tabUp?.addEventListener("click", () => setTab("upload"));
  tabSmi?.addEventListener("click", () => setTab("smiles"));

  const handleContent = (content, fileName = "") => {
    if (!content || !content.trim()) return;
    if (statusEl) statusEl.innerHTML = `<span style="color:#38bdf8">Parsing structure from ${esc(fileName || "input")}...</span>`;

    try {
      const parsed = parseUploadedStructure(content, fileName);
      if (!parsed || !parsed.success) {
        if (statusEl) statusEl.innerHTML = `<span style="color:#f87171">Failed to parse valid chemical structure.</span>`;
        return;
      }

      // Check if matches curated PK / known database
      const enriched = enrichStructure(parsed);
      if (statusEl) {
        statusEl.innerHTML = `<span style="color:#34d399">✓ Ingested: <strong>${esc(enriched.name)}</strong> (${esc(enriched.formula || "Structure")}, MW ${fmt(enriched.mw || 0, 1)} g/mol)</span>`;
      }
      onIngest(enriched);
    } catch (err) {
      if (statusEl) statusEl.innerHTML = `<span style="color:#f87171">Error parsing chemical file: ${esc(err.message || String(err))}</span>`;
    }
  };

  // Dropzone click -> file browse
  dropzone?.addEventListener("click", () => fileInput?.click());

  // Drag and drop events
  dropzone?.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.style.background = "#0c1e38";
  });
  dropzone?.addEventListener("dragleave", () => {
    dropzone.style.background = "#050c18";
  });
  dropzone?.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.style.background = "#050c18";
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => handleContent(ev.target.result, file.name);
      reader.readAsText(file);
    }
  });

  fileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => handleContent(ev.target.result, file.name);
      reader.readAsText(file);
    }
  });

  // SMILES button & enter key
  smilesBtn?.addEventListener("click", () => {
    handleContent(smilesInput?.value || "", "manual_smiles.smi");
  });

  smilesInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleContent(smilesInput?.value || "", "manual_smiles.smi");
    }
  });
  } catch (err) {
    console.warn("bindStructureUpload safely caught error:", err);
  }
}

/**
 * Enriches parsed chemical structure with known clinical and pharmacokinetic database records
 */
export function enrichStructure(parsed) {
  const q = (parsed.name || parsed.smiles || "").toLowerCase();
  const pkMatch = findPkDrug(q) || findPkDrug(parsed.smiles);

  let cid = parsed.cid;
  let formula = parsed.formula;
  let mw = parsed.mw;

  if (pkMatch) {
    return {
      ...parsed,
      pkDrug: pkMatch,
      key: pkMatch.id,
      name: pkMatch.name,
      brand: pkMatch.brand,
      cid: cid || pkMatch.cid,
      formula: formula || pkMatch.formula,
      mw: mw || pkMatch.mw,
      class: pkMatch.category,
      indication: pkMatch.indication,
    };
  }

  // Check known structures
  for (const [k, d] of Object.entries(KNOWN_STRUCTURES)) {
    if (q === k || q.includes(d.name.toLowerCase()) || q === d.smiles.toLowerCase()) {
      return {
        ...parsed,
        key: k,
        name: d.name,
        cid: d.cid || cid,
        formula: d.formula || formula,
        mw: d.mw || mw,
        class: d.class || parsed.class,
      };
    }
  }

  return parsed;
}

/**
 * Renders 2D Molecular Structure Diagram (Deterministic SVG vector layout from SMILES,
 * Plasmid Vector SVG for biologics/Voceryq, with optional PubChem PNG overlay).
 */
export function generate2dMoleculeSvg(smiles, opts = {}) {
  const width = opts.width || 110;
  const height = opts.height || 85;
  const s = (smiles || "").trim();

  if (!s) return "";

  // 1. Biological / Plasmid Vector Check
  const sLower = s.toLowerCase();
  if (sLower.includes("plasmid") || sLower.includes("voceryq") || sLower.includes("hpv") || sLower.includes("vector")) {
    const r = Math.min(width, height) * 0.38;
    const cx = width / 2;
    const cy = height / 2 - 2;
    return `
      <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="display:block;margin:0 auto">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="5 2.5"/>
        <circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="none" stroke="#38bdf8" stroke-width="1.5"/>
        <path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx + r * 0.86} ${cy - r * 0.5}" fill="none" stroke="#fbbf24" stroke-width="4"/>
        <path d="M ${cx + r * 0.86} ${cy - r * 0.5} A ${r} ${r} 0 0 1 ${cx + r * 0.5} ${cy + r * 0.86}" fill="none" stroke="#f43f5e" stroke-width="4"/>
        <path d="M ${cx + r * 0.5} ${cy + r * 0.86} A ${r} ${r} 0 0 1 ${cx - r * 0.7} ${cy + r * 0.7}" fill="none" stroke="#34d399" stroke-width="4"/>
        <path d="M ${cx - r * 0.7} ${cy + r * 0.7} A ${r} ${r} 0 0 1 ${cx} ${cy - r}" fill="none" stroke="#a78bfa" stroke-width="4"/>
        <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="7" font-weight="800" fill="#38bdf8" font-family="system-ui,sans-serif">VOCERYQ</text>
        <text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="5.5" fill="#94a3b8" font-family="system-ui,sans-serif">Plasmid DNA</text>
        <text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="5" fill="#34d399" font-family="system-ui,sans-serif">HPV + IL-12</text>
      </svg>
    `;
  }

  // 2. Tokenize SMILES
  const atoms = [];
  const bonds = [];
  const ringOpen = {};
  const branchStack = [];

  let prevAtomIdx = null;
  let nextBondType = 1;

  let i = 0;
  while (i < s.length) {
    const ch = s[i];

    if (ch === "(") {
      branchStack.push(prevAtomIdx);
      i++;
      continue;
    }
    if (ch === ")") {
      prevAtomIdx = branchStack.pop() ?? null;
      i++;
      continue;
    }
    if (ch === "=") {
      nextBondType = 2;
      i++;
      continue;
    }
    if (ch === "#") {
      nextBondType = 3;
      i++;
      continue;
    }
    if (ch === "-") {
      nextBondType = 1;
      i++;
      continue;
    }
    if (ch === ":") {
      nextBondType = 1.5;
      i++;
      continue;
    }
    if (ch === ".") {
      prevAtomIdx = null;
      i++;
      continue;
    }

    if ((ch >= "1" && ch <= "9") || ch === "%") {
      let rNum;
      if (ch === "%") {
        rNum = s.substring(i + 1, i + 3);
        i += 3;
      } else {
        rNum = ch;
        i += 1;
      }
      if (prevAtomIdx !== null) {
        if (ringOpen[rNum] !== undefined) {
          const targetIdx = ringOpen[rNum];
          delete ringOpen[rNum];
          if (!bonds.some(b => (b.u === prevAtomIdx && b.v === targetIdx) || (b.u === targetIdx && b.v === prevAtomIdx))) {
            const isArom = atoms[prevAtomIdx].aromatic && atoms[targetIdx].aromatic;
            bonds.push({ u: prevAtomIdx, v: targetIdx, type: nextBondType !== 1 ? nextBondType : (isArom ? 1.5 : 1) });
          }
          nextBondType = 1;
        } else {
          ringOpen[rNum] = prevAtomIdx;
        }
      }
      continue;
    }

    let symbol = "";
    let aromatic = false;
    let charge = 0;

    if (ch === "[") {
      const end = s.indexOf("]", i);
      if (end !== -1) {
        const inside = s.substring(i + 1, end);
        const match = inside.match(/^([A-Z][a-z]?|[a-z])(.*)$/);
        if (match) {
          symbol = match[1];
          if (symbol === symbol.toLowerCase()) {
            aromatic = true;
            symbol = symbol.toUpperCase();
          }
          if (inside.includes("+2")) charge = 2;
          else if (inside.includes("+")) charge = 1;
          else if (inside.includes("-2")) charge = -2;
          else if (inside.includes("-")) charge = -1;
        } else {
          symbol = inside;
        }
        i = end + 1;
      } else {
        i++;
        continue;
      }
    } else if (i + 1 < s.length && (s.substring(i, i + 2) === "Cl" || s.substring(i, i + 2) === "Br" || s.substring(i, i + 2) === "Na" || s.substring(i, i + 2) === "Mg")) {
      symbol = s.substring(i, i + 2);
      i += 2;
    } else if ("BCNOPSFIbcnosp".includes(ch)) {
      symbol = ch;
      if (ch === ch.toLowerCase()) {
        aromatic = true;
        symbol = ch.toUpperCase();
      }
      i++;
    } else {
      i++;
      continue;
    }

    if (symbol) {
      const atomIdx = atoms.length;
      atoms.push({
        id: atomIdx,
        symbol,
        aromatic,
        charge,
        x: 0,
        y: 0,
        neighbors: [],
      });

      if (prevAtomIdx !== null) {
        const isArom = aromatic && atoms[prevAtomIdx].aromatic;
        const bType = nextBondType !== 1 ? nextBondType : (isArom ? 1.5 : 1);
        bonds.push({ u: prevAtomIdx, v: atomIdx, type: bType });
        atoms[prevAtomIdx].neighbors.push(atomIdx);
        atoms[atomIdx].neighbors.push(prevAtomIdx);
        nextBondType = 1;
      }
      prevAtomIdx = atomIdx;
    }
  }

  if (atoms.length === 0) return "";

  // 3. Find 5 and 6 membered rings
  const rings = [];
  for (let u = 0; u < atoms.length; u++) {
    for (const v of atoms[u].neighbors) {
      if (v <= u) continue;
      for (const w of atoms[v].neighbors) {
        if (w === u) continue;
        for (const x of atoms[w].neighbors) {
          if (x === v || x === u) continue;
          for (const y of atoms[x].neighbors) {
            if (y === w || y === v) continue;
            if (atoms[y].neighbors.includes(u)) {
              const ringSet = [u, v, w, x, y].sort().join(",");
              if (!rings.some(r => r.key === ringSet)) {
                rings.push({ key: ringSet, atoms: [u, v, w, x, y] });
              }
            } else {
              for (const z of atoms[y].neighbors) {
                if (z === x || z === w || z === v) continue;
                if (atoms[z].neighbors.includes(u)) {
                  const ringSet = [u, v, w, x, y, z].sort().join(",");
                  if (!rings.some(r => r.key === ringSet)) {
                    rings.push({ key: ringSet, atoms: [u, v, w, x, y, z] });
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  // 4. Layout coordinates
  const placed = new Set();
  const bondLen = 20;

  rings.forEach((ring, rIdx) => {
    const n = ring.atoms.length;
    const rRadius = n === 5 ? 16 : 20;
    const centerOffset = rIdx * 40;
    const rCx = centerOffset;
    const rCy = 0;

    ring.atoms.forEach((aIdx, k) => {
      if (!placed.has(aIdx)) {
        const ang = (k * 2 * Math.PI) / n - Math.PI / 2;
        atoms[aIdx].x = rCx + rRadius * Math.cos(ang);
        atoms[aIdx].y = rCy + rRadius * Math.sin(ang);
        atoms[aIdx].angle = ang;
        placed.add(aIdx);
      }
    });
  });

  for (let idx = 0; idx < atoms.length; idx++) {
    if (placed.has(idx)) continue;

    const placedNeighbor = atoms[idx].neighbors.find(n => placed.has(n));
    if (placedNeighbor !== undefined) {
      const p = atoms[placedNeighbor];
      const count = atoms[placedNeighbor].neighbors.filter(n => placed.has(n)).length;
      const ang = (p.angle ?? 0) + (count % 2 === 0 ? Math.PI / 3 : -Math.PI / 3);
      atoms[idx].x = p.x + bondLen * Math.cos(ang);
      atoms[idx].y = p.y + bondLen * Math.sin(ang);
      atoms[idx].angle = ang;
      placed.add(idx);
    } else {
      atoms[idx].x = idx * bondLen * 0.8;
      atoms[idx].y = 0;
      atoms[idx].angle = 0;
      placed.add(idx);
    }

    const queue = [idx];
    let toggle = 1;

    while (queue.length > 0) {
      const curr = queue.shift();
      const u = atoms[curr];
      const unplacedNeighs = bonds
        .filter(b => b.u === curr || b.v === curr)
        .map(b => (b.u === curr ? b.v : b.u))
        .filter(n => !placed.has(n));

      unplacedNeighs.forEach((vIdx, nIdx) => {
        placed.add(vIdx);
        toggle = -toggle;
        const ang = (u.angle ?? 0) + toggle * (Math.PI / 3) + (nIdx * (Math.PI / 4));
        atoms[vIdx].x = u.x + bondLen * Math.cos(ang);
        atoms[vIdx].y = u.y + bondLen * Math.sin(ang);
        atoms[vIdx].angle = ang;
        queue.push(vIdx);
      });
    }
  }

  // 5. Fit & scale to SVG box
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  atoms.forEach(a => {
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;
  });

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const pad = 12;
  const drawW = width - pad * 2;
  const drawH = height - pad * 2;

  const scale = Math.min(drawW / spanX, drawH / spanY, 1.6);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const targetX = width / 2;
  const targetY = height / 2;

  atoms.forEach(a => {
    a.px = targetX + (a.x - cx) * scale;
    a.py = targetY + (a.y - cy) * scale;
  });

  // 6. Draw Bonds
  const bondSvg = bonds.map(b => {
    const a1 = atoms[b.u];
    const a2 = atoms[b.v];
    const dx = a2.px - a1.px;
    const dy = a2.py - a1.py;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    if (b.type === 2) {
      const d = 1.7;
      return `<line x1="${(a1.px + nx * d).toFixed(1)}" y1="${(a1.py + ny * d).toFixed(1)}" x2="${(a2.px + nx * d).toFixed(1)}" y2="${(a2.py + ny * d).toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="${(a1.px - nx * d).toFixed(1)}" y1="${(a1.py - ny * d).toFixed(1)}" x2="${(a2.px - nx * d).toFixed(1)}" y2="${(a2.py - ny * d).toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round"/>`;
    }
    if (b.type === 3) {
      const d = 2.4;
      return `<line x1="${a1.px.toFixed(1)}" y1="${a1.py.toFixed(1)}" x2="${a2.px.toFixed(1)}" y2="${a2.py.toFixed(1)}" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
              <line x1="${(a1.px + nx * d).toFixed(1)}" y1="${(a1.py + ny * d).toFixed(1)}" x2="${(a2.px + nx * d).toFixed(1)}" y2="${(a2.py + ny * d).toFixed(1)}" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
              <line x1="${(a1.px - nx * d).toFixed(1)}" y1="${(a1.py - ny * d).toFixed(1)}" x2="${(a2.px - nx * d).toFixed(1)}" y2="${(a2.py - ny * d).toFixed(1)}" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>`;
    }
    if (b.type === 1.5) {
      return `<line x1="${a1.px.toFixed(1)}" y1="${a1.py.toFixed(1)}" x2="${a2.px.toFixed(1)}" y2="${a2.py.toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="3.5 2" stroke-linecap="round"/>`;
    }
    return `<line x1="${a1.px.toFixed(1)}" y1="${a1.py.toFixed(1)}" x2="${a2.px.toFixed(1)}" y2="${a2.py.toFixed(1)}" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/>`;
  }).join("\n");

  // 7. Draw Atom Labels (CPK coloring)
  const atomSvg = atoms.map(a => {
    if (a.symbol === "C" && a.neighbors.length > 0 && a.charge === 0) {
      return "";
    }
    let col = "#f8fafc";
    if (a.symbol === "O") col = "#f87171";
    else if (a.symbol === "N") col = "#60a5fa";
    else if (a.symbol === "S") col = "#fbbf24";
    else if (a.symbol === "P") col = "#fb923c";
    else if (a.symbol === "Cl" || a.symbol === "F") col = "#34d399";
    else if (a.symbol === "Br") col = "#c084fc";
    else if (a.symbol === "I") col = "#e879f9";
    else if (a.symbol === "Mg" || a.symbol === "Na" || a.symbol === "Ca") col = "#a78bfa";

    const chStr = a.charge === 2 ? "²⁺" : a.charge === 1 ? "⁺" : a.charge === -2 ? "²⁻" : a.charge === -1 ? "⁻" : "";
    const label = a.symbol + chStr;

    return `
      <circle cx="${a.px.toFixed(1)}" cy="${a.py.toFixed(1)}" r="6.2" fill="#050a14" />
      <text x="${a.px.toFixed(1)}" y="${(a.py + 3).toFixed(1)}" text-anchor="middle" font-size="8" font-weight="700" font-family="system-ui,sans-serif" fill="${col}">${label}</text>
    `;
  }).join("\n");

  return `
    <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="display:block;margin:0 auto">
      ${bondSvg}
      ${atomSvg}
    </svg>
  `;
}

export function renderVisualStructureSvg(entity, opts = {}) {
  if (!entity) return "";
  let obj = entity;
  if (typeof entity === "string") {
    obj = { smiles: entity, name: entity };
  }
  const name = (obj.name || "").toLowerCase();
  const cid = obj.cid;
  const smiles = obj.smiles || (typeof entity === "string" ? entity : "");

  const w = opts.width || 105;
  const h = opts.height || 85;

  // 1. Voceryq / Plasmid / Biologics
  if (name.includes("voceryq") || obj.key === "voceryq" || smiles.toLowerCase().includes("plasmid")) {
    return `
      <div style="text-align:center">
        ${generate2dMoleculeSvg("voceryq", { width: w, height: h })}
        <span style="font-size:9px;color:#38bdf8;font-weight:600">Dual Plasmid DNA Vector</span>
      </div>
    `;
  }

  // 2. Generate pure 2D vector SVG from SMILES or Formula
  const vectorSvg = generate2dMoleculeSvg(smiles || obj.formula || obj.name || "C", { width: w, height: h });

  // 3. If CID is present, embed PubChem image with instant inline SVG fallback
  if (cid) {
    return `
      <div style="text-align:center">
        <img src="https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/PNG" alt="${esc(obj.name || "Structure")}" style="width:${w}px;height:${h}px;object-fit:contain;background:#ffffff;border-radius:2px;padding:2px;display:block;margin:0 auto" onerror="this.style.display='none';this.nextElementSibling.style.display='block'" />
        <div style="display:none">
          ${vectorSvg}
        </div>
        <span style="font-size:8.5px;color:#94a3b8">PubChem CID #${cid}</span>
      </div>
    `;
  }

  // 4. Deterministic 2D Chemical Structure Vector
  return `
    <div style="text-align:center">
      ${vectorSvg}
      <span style="font-size:8.5px;color:#94a3b8">2D Chemical Structure</span>
    </div>
  `;
}

/**
 * Renders an informative drug & chemical structure card with 2D diagram,
 * name, formula, molecular weight, and canonical SMILES string.
 */
export function renderStructureCard(entity, opts = {}) {
  if (!entity) return "";
  const name = entity.name || "Chemical Substance";
  const brand = entity.brand ? `(${entity.brand})` : "";
  const formula = entity.formula || "";
  const mw = entity.mw ? `${fmt(entity.mw, 1)} g/mol` : "";
  const smiles = entity.smiles || "";
  const cls = entity.class || entity.cls || entity.category || "";
  const cid = entity.cid;
  const note = opts.note || entity.clinicalNote || entity.indication || entity.desc || "";

  return `
    <div class="drug-structure-card" style="background:#091120;border:1px solid #1e2e48;padding:10px;border-radius:3px;display:flex;gap:12px;align-items:center;margin-top:6px;margin-bottom:8px">
      <div style="flex-shrink:0;width:110px;height:95px;background:#050a14;border:1px solid #1a2538;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden">
        ${renderVisualStructureSvg(entity)}
      </div>
      <div style="flex:1;min-width:0">
        <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px">
          <span style="font-weight:700;color:#f8fafc;font-size:13px">${esc(name)} <span style="font-weight:400;color:#94a3b8;font-size:11px">${esc(brand)}</span></span>
          ${cls ? `<span class="chip cyan" style="font-size:9.5px;padding:2px 6px">${esc(cls)}</span>` : ""}
        </div>
        <div style="display:flex;gap:8px;font-size:10.5px;color:#94a3b8;margin-top:3px;flex-wrap:wrap">
          ${formula ? `<span>Formula: <strong style="color:#e2e8f0">${esc(formula)}</strong></span>` : ""}
          ${mw ? `<span>MW: <strong style="color:#38bdf8">${esc(mw)}</strong></span>` : ""}
          ${cid ? `<span>PubChem: <strong style="color:#a78bfa">#${cid}</strong></span>` : ""}
        </div>
        ${smiles ? `
          <div style="margin-top:5px;background:#050912;padding:4px 6px;border-radius:2px;border:1px solid #151f30;overflow-x:auto">
            <span style="font-size:8px;color:#64748b;font-weight:600;display:block;margin-bottom:1px">CHEMICAL FORMULA CODE (CANONICAL SMILES)</span>
            <code style="font-size:10px;color:#34d399;font-family:monospace;word-break:break-all">${esc(smiles)}</code>
          </div>
        ` : ""}
        ${note ? `<div style="font-size:10px;color:#94a3b8;margin-top:4px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(note)}</div>` : ""}
      </div>
    </div>
  `;
}
