/**
 * 06 — Biologics & biotechnology
 * Monoclonal antibody builder and biosimilar structural comparator.
 */

import {
  rangeField,
  selectField,
  value,
  stats,
  verdict,
  fmt,
  clamp,
  num,
  svg,
  table,
  chart,
  plot,
  legend,
  esc,
} from "../ui.js";

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";

/* ================================================================== */
/* 1. Monoclonal antibody builder                                      */
/* ================================================================== */

const MAB_TARGETS = {
  her2: { name: "HER2", cell: "Breast cancer cell", drug: "Trastuzumab", color: "#f472b6", note: "Receptor tyrosine kinase overexpressed in ~20% of breast cancers." },
  tnf: { name: "TNF-α", cell: "Inflammatory macrophage", drug: "Infliximab / adalimumab", color: "#fb923c", note: "Soluble cytokine driving RA, IBD and psoriasis." },
  pd1: { name: "PD-1", cell: "Exhausted T cell", drug: "Nivolumab / pembrolizumab", color: "#818cf8", note: "Checkpoint receptor; blockade restores T-cell killing." },
  cd20: { name: "CD20", cell: "B lymphocyte", drug: "Rituximab", color: "#60a5fa", note: "B-cell surface antigen; enables complement and NK killing." },
  vegf: { name: "VEGF-A", cell: "Tumour endothelium", drug: "Bevacizumab", color: "#34d399", note: "Ligand driving angiogenesis; neutralised rather than cell-bound." },
  il6r: { name: "IL-6 receptor", cell: "Hepatocyte / T cell", drug: "Tocilizumab", color: "#fbbf24", note: "Drives CRP production and cytokine storm." },
  cgrp: { name: "CGRP ligand", cell: "Trigeminal neuron", drug: "Erenumab", color: "#c084fc", note: "Migraine neuropeptide; blockade prevents attack initiation." },
  custom: { name: "Pure Custom Target", cell: "User Target Tissue", drug: "Investigational Biologic", color: "#38bdf8", note: "Pure custom antibody target with user-configurable molecular properties." },
};

const MAB_FORMATS = {
  igg1: { name: "IgG1", mw: 150, halfLife: 21, adcc: 3, cdc: 3, note: "Classic effector-competent backbone — ADCC and CDC." },
  igg4: { name: "IgG4", mw: 150, halfLife: 21, adcc: 1, cdc: 1, note: "Low effector function; used when simple blockade is wanted." },
  fab: { name: "Fab fragment", mw: 50, halfLife: 0.5, adcc: 0, cdc: 0, note: "No Fc — tiny, penetrates tissue, but cleared within hours." },
  adc: { name: "Antibody–drug conjugate", mw: 152, halfLife: 21, adcc: 2, cdc: 2, note: "Cytotoxic payload delivered by a cleavable linker." },
  bispecific: { name: "Bispecific", mw: 105, halfLife: 21, adcc: 1, cdc: 1, note: "Two different Fab arms recruit T cells to a target cell." },
};

const MAB_FC = {
  wild: { name: "Wild-type Fc", adccMul: 1, cdcMul: 1, note: "Native FcγR affinity." },
  enhanced: { name: "Effector-enhanced (afucosylated)", adccMul: 4, cdcMul: 1.4, note: "Afucosylation raises FcγRIIIa affinity ~10-fold, boosting NK killing." },
  silenced: { name: "Effector-silenced (LALA)", adccMul: 0.05, cdcMul: 0.1, note: "Removes FcγR binding — reduces depletion of non-target cells." },
};

const MAB_HUMAN = {
  murine: { name: "Murine", humanPct: 0, immunogenicity: 90, halfLifeMul: 0.4, note: "Rodent sequence triggers strong HAMA responses." },
  chimeric: { name: "Chimeric (-ximab)", humanPct: 65, immunogenicity: 45, halfLifeMul: 0.85, note: "Human constant regions with murine variable domains." },
  humanized: { name: "Humanized (-zumab)", humanPct: 90, immunogenicity: 18, halfLifeMul: 1, note: "Murine CDRs grafted onto human framework." },
  human: { name: "Fully human (-mumab)", humanPct: 100, immunogenicity: 6, halfLifeMul: 1, note: "Phage-display or transgenic-mouse derived." },
};

function mabBuilder(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>ADC Payload / Conjugate Small Molecule</h2></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Antibody-Drug Conjugate (ADC) cytotoxic payload or small-molecule targeting conjugate.</div>
        <div id="mabUploadBar" style="margin-bottom:10px">${renderStructureUploadBar("mabStruct", {
            label: "Ingest ADC Payload (.mol/.sdf/SMILES)",
            placeholder: "Upload ADC small-molecule payload SMILES (e.g. DM1 emtansine, MMAE)...",
            showLibraryTab: false,
          })}</div>
        <div id="mabMolCard" style="margin-bottom:10px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Build</h2></div>
        ${selectField("mabTarget", "Target antigen", Object.entries(MAB_TARGETS).map(([k, v]) => ({ value: k, label: `${v.name} · ${v.drug}` })), { value: "her2" })}
        <div id="mabCustomWrap" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Monoclonal Antibody Parameters</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="field">
              <label for="mabCustomTargetName">Antigen Name</label>
              <input type="text" id="mabCustomTargetName" value="" placeholder="e.g. Claudin-18.2" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="mabCustomDrug">Antibody / Biologic</label>
              <input type="text" id="mabCustomDrug" value="" placeholder="e.g. Zolbetuximab" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
            <div class="field">
              <label for="mabCustomKd">Binding Affinity Kd (nM)</label>
              <input type="number" id="mabCustomKd" value="0.85" min="0.01" max="100" step="0.05" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="mabCustomHalfLife">Base Half-life (days)</label>
              <input type="number" id="mabCustomHalfLife" value="24" min="0.1" max="100" step="1" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
        </div>
        ${selectField("mabFormat", "Format", Object.entries(MAB_FORMATS).map(([k, v]) => ({ value: k, label: v.name })), { value: "igg1" })}
        ${selectField("mabFc", "Fc engineering", Object.entries(MAB_FC).map(([k, v]) => ({ value: k, label: v.name })), { value: "wild" })}
        ${selectField("mabHuman", "Humanisation", Object.entries(MAB_HUMAN).map(([k, v]) => ({ value: k, label: v.name })), { value: "humanized" })}
        <div class="tag-row" style="margin-top:4px">
          <button class="btn primary sm" id="mabBind" type="button">▶ Simulate binding</button>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Developability</h2></div>
        <div id="mabStats"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Structure &amp; engagement</h2><span class="hint" id="mabHint"></span></div>
        <div id="mabScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Interpretation</h2></div>
        <div id="mabVerdict"></div>
        <div id="mabTable" style="margin-top:12px"></div>
        <div style="margin-top:10px">
          <canvas class="chart" id="mabCanvas" style="width:100%;height:140px;display:block"></canvas>
        </div>
        <p class="note" id="mabNote"></p>
      </div>
      <!-- Professor's Pearls Panel -->
      <div class="panel" style="border-left:3px solid #38bdf8">
        <div class="panel-head">
          <h2>🎓 Professor's Clinical &amp; Academic Pearls</h2>
          <span class="hint">Brambell Salvage · ADCC &amp; CDC</span>
        </div>
        <div style="font-size:11.5px;line-height:1.55;color:#cbd5e1">
          <p style="margin-bottom:6px">
            <strong>Brambell Endosomal FcRn Salvage Mechanism:</strong>
            IgG antibodies undergo pinocytosis by vascular endothelial cells. At acidic endosomal pH (~6.0), IgG Fc domain binds tightly to FcRn (neonatal Fc receptor), routing the antibody away from lysosomal degradation. Upon exocytosis into physiological pH 7.4 bloodstream, IgG dissociates cleanly, extending circulating half-life to ~21 days.
          </p>
          <p style="margin-bottom:6px">
            <strong>IgG Subclass Functional Effector Triage:</strong>
            IgG1 (Trastuzumab, Rituximab) exhibits potent FcγRIIIa crosslinking on Natural Killer cells (ADCC) and C1q fixation (CDC). In contrast, IgG4 (Pembrolizumab, Nivolumab) has weak effector binding, preventing unwanted destruction of target checkpoint T lymphocytes.
          </p>
          <p style="margin:0">
            <strong>Antibody-Drug Conjugates (ADCs):</strong> Linker chemistry dictates stability (cleavable valine-citrulline vs. non-cleavable thioether). Drug-to-Antibody Ratio (DAR) must be tightly controlled at 3–4 to prevent hydrophobic aggregation and accelerated hepatic clearance.
          </p>
        </div>
      </div>
    </div>
  </div>`;

  let bound = true;

  let render = () => {
    const isCustom = value(root, "mabTarget") === "custom";
    const customWrap = root.querySelector("#mabCustomWrap");
    if (customWrap) customWrap.style.display = isCustom ? "block" : "none";

    const rawTarget = MAB_TARGETS[value(root, "mabTarget")] || Object.values(MAB_TARGETS)[0];
    const target = isCustom
      ? {
          ...rawTarget,
          name: value(root, "mabCustomTargetName") || rawTarget.name,
          drug: value(root, "mabCustomDrug") || rawTarget.drug,
        }
      : rawTarget;
    const format = MAB_FORMATS[value(root, "mabFormat")] || Object.values(MAB_FORMATS)[0];
    const fc = MAB_FC[value(root, "mabFc")] || Object.values(MAB_FC)[0];
    const human = MAB_HUMAN[value(root, "mabHuman")] || Object.values(MAB_HUMAN)[0];

    const adcc = format.adcc * fc.adccMul;
    const cdc = format.cdc * fc.cdcMul;
    const baseHL = isCustom ? num(value(root, "mabCustomHalfLife"), 24) : format.halfLife;
    const halfLife = baseHL * human.halfLifeMul;
    const immunogenicity = human.immunogenicity;
    const mw = format.mw;

    const isBispecific = value(root, "mabFormat") === "bispecific";
    const isAdc = value(root, "mabFormat") === "adc";
    const isFab = value(root, "mabFormat") === "fab";

    const groupY = 86 + (bound ? 0 : 30);

    // antibody SVG
    let arms = "";
    const armFill = "rgba(237, 69, 111,0.12)";
    const armStroke = "rgba(237, 69, 111,0.55)";
    const varFill = target.color + "33";
    const varStroke = target.color;

    const drawArm = (dir) => `<g transform="translate(0,58) rotate(${dir * 34})">
        <rect x="-13" y="-76" width="26" height="76" rx="0" fill="${armFill}" stroke="${armStroke}" stroke-width="1.2"/>
        <rect x="-13" y="-76" width="26" height="30" rx="0" fill="${isBispecific && dir > 0 ? "rgba(192,132,252,0.25)" : varFill}" stroke="${isBispecific && dir > 0 ? "#c084fc" : varStroke}" stroke-width="1.3"/>
      </g>`;

    if (!isFab) {
      arms = drawArm(-1) + drawArm(1);
    }

    const fcBlock = isFab
      ? ""
      : `<rect x="-30" y="56" width="60" height="76" rx="0" fill="${fc.adccMul > 2 ? "rgba(251,191,36,0.15)" : fc.adccMul < 0.2 ? "rgba(148,163,184,0.12)" : "rgba(237, 69, 111,0.13)"}"
           stroke="${fc.adccMul > 2 ? "rgba(251,191,36,0.65)" : fc.adccMul < 0.2 ? "rgba(148,163,184,0.5)" : "rgba(237, 69, 111,0.5)"}" stroke-width="1.4"/>`;

    let payload = "";
    if (isAdc) {
      [0, 1, 2, 3].forEach((i) => {
        payload += `<circle cx="${i % 2 === 0 ? -18 : 18}" cy="${92 + Math.floor(i / 2) * 20}" r="4" fill="#f472b6" stroke="#fbcfe8" stroke-width="1"/>`;
      });
    }

    const cell = `<g>
      <ellipse cx="370" cy="40" rx="198" ry="24" fill="rgba(244,114,182,0.06)" stroke="rgba(244,114,182,0.25)"/>
      <text x="370" y="44" text-anchor="middle" font-size="9" fill="#a8a8a8">${target.cell}</text>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const ax = 292 + i * 26;
        return `<g><rect x="${ax - 4}" y="60" width="8" height="10" rx="2" fill="${target.color}55" stroke="${target.color}" stroke-width="0.8"/>
          <circle cx="${ax}" cy="60" r="3" fill="${target.color}" opacity="0.75"/></g>`;
      }).join("")}
      <text x="286" y="63" text-anchor="end" font-size="7" fill="${target.color}">${target.name}</text>
    </g>`;

    const sceneSvg = svg(
      `<defs>
        <marker id="mabArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#4a4a4a"/></marker>
      </defs>
      ${cell}
      <g id="mabMolecule" transform="translate(370,${groupY})">
        ${isFab
          ? `<rect x="-18" y="-14" width="36" height="74" rx="0" fill="${armFill}" stroke="${armStroke}"/>
             <rect x="-18" y="-14" width="36" height="30" rx="0" fill="${varFill}" stroke="${varStroke}"/>`
          : `${arms}${fcBlock}${payload}
             <line x1="-30" y1="56" x2="30" y2="56" stroke="rgba(148,163,184,0.35)" stroke-width="1"/>`}
        <text x="0" y="${isFab ? 78 : 148}" text-anchor="middle" font-size="8" fill="#8a8a8a">${format.name}</text>
      </g>
      <text x="20" y="120" font-size="9" fill="#a0a0a0">${bound ? "Fab arms engaged with target" : "free in circulation"}</text>
      <text x="20" y="136" font-size="8" fill="${target.color}">${isBispecific ? "bivalent + T-cell arm" : isAdc ? "payload-armed" : isFab ? "monovalent" : "bivalent"}</text>
      <text x="20" y="164" font-size="7.5" fill="#7a7a7a">FC ENGINEERING</text>
      <text x="20" y="178" font-size="8" fill="${fc.adccMul > 2 ? "#fcd34d" : fc.adccMul < 0.2 ? "#9a9a9a" : "#a5b4fc"}">${fc.name}</text>`,
      640,
      300
    );

    root.querySelector("#mabScene").innerHTML = sceneSvg;
    root.querySelector("#mabHint").textContent = `${target.name} · ${format.name} · ${human.name}`;

    root.querySelector("#mabStats").innerHTML = stats([
      { k: "Molecular weight", v: fmt(mw, 0), unit: "kDa" },
      { k: "Half-life", v: fmt(halfLife, halfLife < 1 ? 1 : 0), unit: "days", tone: halfLife < 2 ? "warn" : "ok" },
      { k: "ADCC", v: adcc < 0.2 ? "None" : adcc > 3 ? "Strong" : adcc > 1 ? "Moderate" : "Low", tone: adcc > 3 ? "warn" : "" },
      { k: "CDC", v: cdc < 0.2 ? "None" : cdc > 3 ? "Strong" : cdc > 1 ? "Moderate" : "Low" },
      { k: "Human sequence", v: `${human.humanPct}%` },
      { k: "Immunogenicity", v: `${immunogenicity}`, unit: "/100", tone: immunogenicity > 40 ? "bad" : immunogenicity > 20 ? "warn" : "ok" },
    ]);

    const effective = clamp((adcc + cdc) / 6, 0, 1);
    let tone = "good";
    let label = "Balanced therapeutic profile";
    let text = `${format.name} against ${target.name} with ${human.name.toLowerCase()} framework.`;

    if (isAdc) {
      tone = "info";
      label = "Payload-driven cytotoxicity";
      text = "Killing depends on internalisation and linker cleavage, not on effector cells — bystander effect can extend activity.";
    } else if (format.name === "IgG4") {
      tone = "info";
      label = "Pure blockade strategy";
      text = "Low ADCC/CDC avoids depleting the target cell — ideal for chronic inflammatory disease, not for tumour killing.";
    } else if (human.immunogenicity > 40) {
      tone = "bad";
      label = "High immunogenicity risk";
      text = "Murine or chimeric frameworks generate anti-drug antibodies that neutralise the drug and shorten exposure.";
    } else if (isFab) {
      tone = "warn";
      label = "Rapid clearance";
      text = "No FcRn recycling — the fragment is cleared in hours, requiring higher or more frequent dosing (or PEGylation).";
    } else if (fc.adccMul > 2 && target.name !== "TNF-α") {
      tone = "warn";
      label = "Effector-enhanced killing";
      text = "Afucosylation boosts NK-mediated ADCC — powerful against tumours, but consider off-target depletion.";
    }
    root.querySelector("#mabVerdict").innerHTML = verdict(tone, label, text);

    root.querySelector("#mabTable").innerHTML = table(
      ["Design choice", "Consequence"],
      [
        [`Target: <b style="color:${target.color}">${target.name}</b>`, target.note],
        [`Format: ${format.name}`, format.note],
        [`Fc: ${fc.name}`, fc.note],
        [`Humanisation: ${human.name}`, human.note],
        ["Simulated binding", bound ? "Fab arms engaged; Fc engaged with FcγRIIIa on NK cells." : "No target engagement yet."],
      ]
    );

    root.querySelector("#mabNote").innerHTML =
      `Biologicals do not follow small-molecule rules: they are not renally cleared, are too large for oral absorption, and their clearance is dominated by proteolysis and target-mediated drug disposition. ` +
      `Half-life here is FcRn-recycling dependent — ${fmt(halfLife, 0)} days for this construct.`;
  };

  root.querySelector("#mabBind").addEventListener("click", () => {
    bound = !bound;
    render();
  });
  ["mabTarget", "mabFormat", "mabFc", "mabHuman"].forEach((id) => {
    root.querySelector(`#${id}`).addEventListener("change", render);
  });
  ["mabCustomTargetName", "mabCustomDrug", "mabCustomKd", "mabCustomHalfLife"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  });
  let currentPayloadSmiles = "CC1=C2C3=CC(=C(C=C3N(C(=O)C(CC2=O)C)C)OC)Cl"; // DM1 emtansine payload fragment
  let currentPayloadName = "DM1 (Maytansinoid Cytotoxic Payload)";
  let currentPayloadFormula = "C35H48ClN3O10S";
  let currentPayloadMw = 738.3;
  let currentPayloadCid = 11659021; // DM1 Mertansine PubChem CID

  bindStructureUpload(root, "mabStruct", (chem) => {
    if (chem) {
      if (chem.smiles) currentPayloadSmiles = chem.smiles;
      currentPayloadName = chem.name || (chem.smiles ? "Custom ADC Payload" : currentPayloadName);
      if (chem.formula) currentPayloadFormula = chem.formula;
      if (chem.mw) currentPayloadMw = chem.mw;
      currentPayloadCid = chem.cid || null;
      renderPayloadCard();
    }
  });

  function renderPayloadCard() {
    const cardEl = root.querySelector("#mabMolCard");
    if (cardEl) {
      cardEl.innerHTML = renderStructureCard(
        {
          name: currentPayloadName,
          smiles: currentPayloadSmiles,
          formula: currentPayloadFormula,
          mw: currentPayloadMw,
          cid: currentPayloadCid,
          category: "Cytotoxic ADC Payload",
          clinicalNote: "Maytansinoid antimitotic agent chemically conjugated via non-cleavable thioether linker."
        },
        { note: "Conjugated Small-Molecule Payload (ADC)" }
      );
    }
  }

  function drawMabCanvas() {
    const canvas = root.querySelector("#mabCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 420;
    const h = rect.height || 140;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);

    ctx.fillStyle = "#070c14";
    ctx.fillRect(0, 0, w, h);

    const padL = 40;
    const padR = 20;
    const padT = 20;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Draw IgG1 21-day clearance curve vs non-recycled protein
    ctx.strokeStyle = "#162338";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(w - padR, padT + plotH);
    ctx.stroke();

    // 1. IgG1 (t1/2 = 21d)
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let day = 0; day <= 28; day += 0.5) {
      const x = padL + (day / 28) * plotW;
      const frac = Math.exp(-0.693 * day / 21);
      const y = padT + (1 - frac) * plotH;
      if (day === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 2. Unsalvaged protein (t1/2 = 2d)
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let day = 0; day <= 28; day += 0.5) {
      const x = padL + (day / 28) * plotW;
      const frac = Math.exp(-0.693 * day / 2);
      const y = padT + (1 - frac) * plotH;
      if (day === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "9.5px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("IgG1 FcRn Salvage (t½ = 21d)", w - padR, padT + 12);

    ctx.fillStyle = "#f43f5e";
    ctx.fillText("Without FcRn Salvage (t½ = 2d)", w - padR, padT + 26);
  }

  const prevMabRender = render;
  render = () => {
    prevMabRender();
    renderPayloadCard();
    drawMabCanvas();
  };

  render();
}

/* ================================================================== */
/* 2. Biosimilar structural comparator                                 */
/* ================================================================== */

const BIOSIMILAR_REFERENCES = {
  trastuzumab: { name: "Trastuzumab (Herceptin)", afucose: 4.0, galactose: 8.0, sialic: 2.0, oxidation: 1.4, aggregation: 0.5, desc: "HER2-targeted IgG1 monoclonal antibody with ADCC mechanism." },
  adalimumab: { name: "Adalimumab (Humira)", afucose: 5.5, galactose: 14.0, sialic: 1.5, oxidation: 1.8, aggregation: 0.4, desc: "Fully human anti-TNF-α IgG1 with antibody-dependent cellular cytotoxicity." },
  infliximab: { name: "Infliximab (Remicade)", afucose: 3.5, galactose: 18.0, sialic: 2.2, oxidation: 2.0, aggregation: 0.8, desc: "Chimeric anti-TNF-α IgG1 with high complement-dependent cytotoxicity (CDC)." },
  rituximab: { name: "Rituximab (Rituxan)", afucose: 4.2, galactose: 12.5, sialic: 1.8, oxidation: 1.6, aggregation: 0.6, desc: "Chimeric anti-CD20 IgG1 driving both ADCC and CDC against B-cells." },
  bevacizumab: { name: "Bevacizumab (Avastin)", afucose: 6.0, galactose: 10.0, sialic: 1.2, oxidation: 1.2, aggregation: 0.3, desc: "Humanized anti-VEGF-A IgG1 neutralizer inhibiting angiogenesis." },
  custom: { name: "Pure Custom Reference Standard", afucose: 4.0, galactose: 8.0, sialic: 2.0, oxidation: 1.0, aggregation: 0.5, desc: "User-calibrated compendial specification." },
};

const REFERENCE = { afucose: 4, galactose: 8, sialic: 2, oxidation: 1, aggregation: 0.5 };

function biosimilarTool(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Biosimilar &amp; Reference Comparator</h2></div>
        ${selectField("bsRefPreset", "Reference Biologic Standard", Object.entries(BIOSIMILAR_REFERENCES).map(([k, v]) => ({ value: k, label: v.name })), { value: "trastuzumab" })}
        ${renderStructureUploadBar("bsStruct", { label: "Ingest Biologic Candidate (.mol/.sdf/SMILES)", showLibraryTab: false, compact: true })}
        <div id="bsCandidateCard" style="margin-top:4px;margin-bottom:8px"></div>
        ${rangeField("bsAfuc", "Afucosylation", { min: 0, max: 20, step: 0.5, value: 6, unit: "%", digits: 1 })}
        ${rangeField("bsGal", "Galactosylation", { min: 0, max: 25, step: 0.5, value: 11, unit: "%", digits: 1 })}
        ${rangeField("bsSial", "Sialylation", { min: 0, max: 12, step: 0.2, value: 2.8, unit: "%", digits: 1 })}
        ${rangeField("bsOx", "Methionine oxidation", { min: 0, max: 10, step: 0.1, value: 1.4, unit: "%", digits: 1 })}
        ${rangeField("bsAgg", "Aggregate content", { min: 0, max: 5, step: 0.05, value: 0.7, unit: "%", digits: 2 })}
        
        <div style="margin-top:12px;padding:10px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Reference Standard &amp; Tolerance</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            <div class="field">
              <label for="bsRefAfuc">Ref. Afucose %</label>
              <input type="number" id="bsRefAfuc" value="4.0" step="0.5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="bsRefGal">Ref. Galactose %</label>
              <input type="number" id="bsRefGal" value="8.0" step="0.5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="bsRefSial">Ref. Sialic %</label>
              <input type="number" id="bsRefSial" value="2.0" step="0.2" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="bsRefAgg">Ref. Aggregates %</label>
              <input type="number" id="bsRefAgg" value="0.5" step="0.1" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
          <div class="field" style="margin-top:6px">
            <label for="bsTolMargin">Regulatory Equivalence Tolerance (±%)</label>
            <input type="number" id="bsTolMargin" value="25" min="5" max="100" step="5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
        </div>

        <div class="tag-row" style="margin-top:8px">
          <button class="btn sm" id="bsReset" type="button">Reset to reference</button>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Similarity verdict</h2></div>
        <div id="bsVerdict"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Glycan architecture</h2><span class="hint">reference vs biosimilar</span></div>
        <div id="bsScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Critical quality attributes</h2></div>
        <div id="bsTable"></div>
        <canvas class="chart chart-short" id="bsChart" style="margin-top:12px"></canvas>
        ${legend([
          { color: "#ed456f", label: "Reference product" },
          { color: "#c084fc", label: "Biosimilar" },
        ])}
        <p class="note" id="bsNote"></p>
      </div>
    </div>
  </div>`;

  const glycan = (x, y, afucose, scale, label, color) => {
    // schematic biantennary glycan with fucose proportional to afucosylation
    const fuc = 1 - clamp(afucose / 20, 0, 1);
    return `<g transform="translate(${x},${y}) scale(${scale})">
      <circle cx="0" cy="0" r="9" fill="rgba(148,163,184,0.2)" stroke="#4b5f7d"/>
      <text x="0" y="3" text-anchor="middle" font-size="7" fill="#a8a8a8">GlcNAc</text>
      <circle cx="0" cy="-20" r="8" fill="rgba(148,163,184,0.16)" stroke="#4b5f7d"/>
      <circle cx="0" cy="-36" r="7" fill="rgba(52,211,153,0.2)" stroke="#34d399"/>
      <text x="0" y="-33" text-anchor="middle" font-size="5.5" fill="#a7f3d0">Man</text>
      <line x1="-4" y1="-38" x2="-26" y2="-52" stroke="#4b5f7d"/>
      <line x1="4" y1="-38" x2="26" y2="-52" stroke="#4b5f7d"/>
      <circle cx="-30" cy="-54" r="7" fill="rgba(52,211,153,0.18)" stroke="#34d399"/>
      <circle cx="30" cy="-54" r="7" fill="rgba(52,211,153,0.18)" stroke="#34d399"/>
      <circle cx="-46" cy="-62" r="6" fill="rgba(96,165,250,0.24)" stroke="#60a5fa"/>
      <circle cx="46" cy="-62" r="6" fill="rgba(96,165,250,0.24)" stroke="#60a5fa"/>
      <text x="-46" y="-59" text-anchor="middle" font-size="5" fill="#bfdbfe">Gal</text>
      <text x="46" y="-59" text-anchor="middle" font-size="5" fill="#bfdbfe">Gal</text>
      <circle cx="${-4 - 16 * fuc}" cy="${4 + 10 * fuc}" r="6.5" fill="rgba(251,191,36,${0.12 + 0.5 * fuc})" stroke="#fbbf24" stroke-opacity="${0.25 + 0.6 * fuc}"/>
      <text x="${-4 - 16 * fuc}" y="${7 + 10 * fuc}" text-anchor="middle" font-size="5" fill="#fde68a">Fuc</text>
      <text x="0" y="30" text-anchor="middle" font-size="9" fill="${color}">${label}</text>
    </g>`;
  };

  let render = () => {
    const refAfuc = num(value(root, "bsRefAfuc"), REFERENCE.afucose);
    const refGal = num(value(root, "bsRefGal"), REFERENCE.galactose);
    const refSial = num(value(root, "bsRefSial"), REFERENCE.sialic);
    const refOx = REFERENCE.oxidation;
    const refAgg = num(value(root, "bsRefAgg"), REFERENCE.aggregation);
    const tolMargin = Math.max(5, num(value(root, "bsTolMargin"), 25)) / 100;

    const afuc = num(value(root, "bsAfuc"), 6);
    const gal = num(value(root, "bsGal"), 11);
    const sial = num(value(root, "bsSial"), 2.8);
    const ox = num(value(root, "bsOx"), 1.4);
    const agg = num(value(root, "bsAgg"), 0.7);

    const cqas = [
      { k: "Afucosylation", ref: refAfuc, val: afuc, unit: "%", critical: true, limit: refAfuc * tolMargin, effect: "High afucose → stronger FcγRIIIa binding and ADCC." },
      { k: "Galactosylation", ref: refGal, val: gal, unit: "%", critical: false, limit: refGal * (tolMargin * 1.5), effect: "Alters complement binding and serum half-life slightly." },
      { k: "Sialylation", ref: refSial, val: sial, unit: "%", critical: false, limit: refSial * (tolMargin * 1.2), effect: "More sialic acid can reduce clearance and anti-inflammatory activity." },
      { k: "Met oxidation", ref: refOx, val: ox, unit: "%", critical: true, limit: 3, effect: "Oxidation in the Fc alters binding and stability." },
      { k: "Aggregates", ref: refAgg, val: agg, unit: "%", critical: true, limit: refAgg * tolMargin, effect: "Aggregates are the main immunogenicity driver." },
    ];

    const dev = cqas.map((c) => Math.abs(c.val - c.ref) / Math.max(c.ref, 0.5));
    const penalty = dev.reduce((acc, d, i) => acc + Math.min(1, d) * (cqas[i].critical ? 22 : 9), 0);
    const score = clamp(100 - penalty, 0, 100);

    root.querySelector("#bsScene").innerHTML = svg(
      `<rect x="16" y="16" width="608" height="196" rx="0" fill="rgba(17, 17, 17,0.5)" stroke="#262626"/>
       ${glycan(180, 130, refAfuc, 1.15, "Reference (originator)", "#ed456f")}
       ${glycan(460, 130, afuc, 1.15, "Biosimilar", "#c084fc")}
       <line x1="320" y1="40" x2="320" y2="190" stroke="rgba(148,163,184,0.14)" stroke-dasharray="4 5"/>
       <text x="320" y="26" text-anchor="middle" font-size="8" fill="#7a7a7a">CQA fingerprint comparison</text>
       <text x="180" y="196" text-anchor="middle" font-size="7.5" fill="#7a7a7a">afucose ${fmt(refAfuc, 1)}% · gal ${fmt(refGal, 1)}%</text>
       <text x="460" y="196" text-anchor="middle" font-size="7.5" fill="#7a7a7a">afucose ${fmt(afuc, 1)}% · gal ${fmt(gal, 1)}%</text>`,
      640,
      228
    );

    const ok = cqas.every((c) => Math.abs(c.val - c.ref) <= c.limit);
    root.querySelector("#bsVerdict").innerHTML = `${verdict(
      score > 90 ? "good" : score > 75 ? "warn" : "bad",
      score > 90 ? "Highly similar" : score > 75 ? "Similar with drift" : "Not analytically similar",
      `Analytical similarity score ${fmt(score, 0)} / 100`
    )}
      <p class="note ${ok ? "good" : "warn"}">${ok ? "Every attribute sits inside its acceptance window — the kind of package that supports a biosimilar licence." : "At least one critical attribute falls outside the acceptance window; regulators would require more comparability data."}</p>`;

    root.querySelector("#bsTable").innerHTML = table(
      ["Attribute", "Reference", "Biosimilar", "Δ", "Status"],
      cqas.map((c) => {
        const delta = c.val - c.ref;
        const pass = Math.abs(delta) <= c.limit;
        return {
          hi: !pass,
          cells: [
            `${c.k}${c.critical ? ' <span class="chip rose" style="font-size:8px;padding:1px 5px">CQA</span>' : ""}`,
            `<span class="mono">${fmt(c.ref, c.ref < 1 ? 2 : 1)}${c.unit}</span>`,
            `<span class="mono">${fmt(c.val, c.val < 1 ? 2 : 1)}${c.unit}</span>`,
            `<span class="mono" style="color:${Math.abs(delta) > c.limit ? "#fda4af" : "#a7f3d0"}">${delta > 0 ? "+" : ""}${fmt(delta, 2)}</span>`,
            pass ? '<span class="chip emerald">Within range</span>' : '<span class="chip rose">Out of range</span>',
          ],
        };
      })
    );

    chart(root.querySelector("#bsChart"), (ctx, W, H) => {
      const labels = cqas.map((c) => c.k.split(" ")[0]);
      const padL = 88;
      const padR = 16;
      const rowH = (H - 18) / cqas.length;
      ctx.save();
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.textBaseline = "middle";
      cqas.forEach((c, i) => {
        const y = 8 + i * rowH;
        const max = Math.max(c.ref, c.val) * 1.4 || 1;
        ctx.fillStyle = "#a0a0a0";
        ctx.textAlign = "left";
        ctx.fillText(labels[i], 2, y + rowH / 2 - 5);
        ctx.fillStyle = "#ed456f";
        ctx.fillRect(padL, y, ((W - padL - padR) * c.ref) / max, rowH / 2.6);
        ctx.fillStyle = "#c084fc";
        ctx.fillRect(padL, y + rowH / 2.6, ((W - padL - padR) * c.val) / max, rowH / 2.6);
      });
      ctx.restore();
    });

    root.querySelector("#bsNote").innerHTML =
      `Biosimilarity is not identity. Glycoforms vary batch to batch even for the originator, so regulators compare a <b>fingerprint</b> of critical quality attributes with predefined acceptance ranges. ` +
      `Afucosylation matters because it controls FcγRIIIa affinity and therefore ADCC; aggregation and oxidation matter because they change immunogenicity and stability. ` +
      `Clinical interchangeability is a separate regulatory decision from analytical similarity.`;
  };

  ["bsAfuc", "bsGal", "bsSial", "bsOx", "bsAgg", "bsRefAfuc", "bsRefGal", "bsRefSial", "bsRefAgg", "bsTolMargin"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  });
  root.querySelector("#bsRefPreset")?.addEventListener("change", (e) => {
    const p = BIOSIMILAR_REFERENCES[e.target.value];
    if (p) {
      const setInp = (id, v) => {
        const el = root.querySelector(`#${id}`);
        if (el) el.value = v;
      };
      setInp("bsRefAfuc", p.afucose);
      setInp("bsRefGal", p.galactose);
      setInp("bsRefSial", p.sialic);
      setInp("bsRefAgg", p.aggregation);
      render();
    }
  });

  bindStructureUpload(root, "bsStruct", (enriched) => {
    const card = root.querySelector("#bsCandidateCard");
    if (card) card.innerHTML = renderStructureCard(enriched, { note: enriched.indication || enriched.class });
  });

  root.querySelector("#bsReset").addEventListener("click", () => {
    const set = (id, v) => {
      const el = root.querySelector(`#${id}`);
      el.value = v;
    };
    set("bsAfuc", REFERENCE.afucose);
    set("bsGal", REFERENCE.galactose);
    set("bsSial", REFERENCE.sialic);
    set("bsOx", REFERENCE.oxidation);
    set("bsAgg", REFERENCE.aggregation);
    render();
  });
  render();
}

/* ================================================================== */

export default [
  {
    id: "bio-mab",
    cat: "bio",
    icon: "🧷",
    title: "Monoclonal antibody builder",
    blurb:
      "Choose target, format, Fc engineering and humanisation; the Y-shaped construct redraws with ADCC, CDC, half-life and immunogenicity.",
    keywords: "monoclonal antibody biologics adc bispecific igg1 fc adcc cdc trastuzumab nivolumab",
    render: mabBuilder,
  },
  {
    id: "bio-biosimilar",
    cat: "bio",
    icon: "🧫",
    title: "Biosimilar structural comparator",
    blurb:
      "Tune glycan microheterogeneity, oxidation and aggregation to see the analytical similarity score and which critical attributes drift out of range.",
    keywords: "biosimilar glycan afucosylation cqa comparability aggregation similarity biologic",
    render: biosimilarTool,
  },
];
