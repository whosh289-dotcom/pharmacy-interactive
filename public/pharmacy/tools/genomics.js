/**
 * 04 — Pharmacogenomics
 * Genotype → phenotype → prescribing, plus a chromosomal locus map.
 */

import {
  selectField,
  value,
  num,
  stats,
  verdict,
  fmt,
  clamp,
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
/* 1. Genetic drug-response predictor                                  */
/* ================================================================== */

const PGX_DRUGS = {
  clopidogrel: {
    name: "Clopidogrel",
    cls: "P2Y12 antiplatelet prodrug",
    gene: "CYP2C19",
    cid: 60606,
    formula: "C16H16ClNO2S",
    mw: 321.82,
    smiles: "CCOC(=O)C(c1ccccc1Cl)N2CCc3c(C2)scc3",
    alleles: [
      { id: "*1", label: "*1 (normal)", activity: 1 },
      { id: "*2", label: "*2 (loss of function)", activity: 0 },
      { id: "*3", label: "*3 (loss of function)", activity: 0 },
      { id: "*17", label: "*17 (increased function)", activity: 1.5 },
    ],
    phenotype: (score) => (score === 0 ? "Poor metaboliser" : score < 1.5 ? "Intermediate metaboliser" : score <= 2 ? "Normal metaboliser" : "Rapid/ultrarapid metaboliser"),
    interpret: (score) => {
      if (score === 0)
        return { tone: "bad", label: "Poor metaboliser", text: "Little active metabolite is formed — on-treatment platelet reactivity stays high. Use prasugrel or ticagrelor if no contraindication.", dose: "Alternative P2Y12 inhibitor" };
      if (score < 1.5)
        return { tone: "warn", label: "Intermediate metaboliser", text: "Reduced conversion to the active thiol metabolite; reduced antiplatelet effect after PCI.", dose: "Consider prasugrel/ticagrelor" };
      if (score <= 2)
        return { tone: "good", label: "Normal metaboliser", text: "Standard activation of clopidogrel. Label-directed dosing applies.", dose: "75 mg daily (600 mg load if indicated)" };
      return { tone: "warn", label: "Ultrarapid metaboliser", text: "Higher active metabolite exposure; bleeding risk may be modestly increased. Standard dose unless bleeding.", dose: "75 mg daily — monitor bleeding" };
    },
    note: "Clopidogrel is a prodrug requiring two CYP2C19-dependent oxidations. CPIC recommends an alternative P2Y12 inhibitor for intermediate and poor metabolisers after acute coronary syndrome or PCI.",
  },
  warfarin: {
    name: "Warfarin",
    cls: "Vitamin K antagonist",
    gene: "CYP2C9 + VKORC1",
    dual: true,
    cid: 54678486,
    formula: "C19H16O4",
    mw: 308.33,
    smiles: "CC(=O)CC(c1ccccc1)c2c(c3ccccc3oc2=O)O",
    cypAlleles: [
      { id: "*1", label: "*1 (normal)", activity: 1 },
      { id: "*2", label: "*2 (reduced)", activity: 0.5 },
      { id: "*3", label: "*3 (reduced)", activity: 0 },
    ],
    vkor: ["GG", "GA", "AA"],
    interpret: (score, vkor) => {
      const sensitive = vkor === "AA" ? 1 : vkor === "GA" ? 0.6 : 0;
      const weekly = clamp(35 * score - sensitive * 12, 7, 70);
      const risk = score <= 0.5 || vkor === "AA";
      const caution = score < 1 || vkor === "GA";
      return {
        tone: risk ? "bad" : caution ? "warn" : "good",
        label: risk ? "High sensitivity — expect a low dose" : caution ? "Reduced dose likely" : "Typical dose requirement",
        text: `Modelled weekly dose ≈ ${fmt(weekly / 7, 1)} mg/day (${fmt(weekly, 0)} mg/week). Genotype explains ~35–50% of dose variability; age, weight, diet and interacting drugs account for much of the rest.`,
        dose: `${fmt(weekly / 7, 1)} mg/day estimated`,
        weekly,
      };
    },
    note: "VKORC1 −1639G>A increases sensitivity to warfarin (AA genotype needs the lowest doses). CYP2C9 *2/*3 reduce S-warfarin clearance. Genotype-guided dosing improves time-in-range modestly; INR monitoring remains mandatory.",
  },
  codeine: {
    name: "Codeine",
    cls: "Opioid prodrug",
    gene: "CYP2D6",
    cid: 5284371,
    formula: "C18H21NO3",
    mw: 299.36,
    smiles: "COc1ccc2c3c1O[C@H]4[C@@H](O)C=C[C@H]5[C@@H](C2)N(C)CC[C@]345",
    alleles: [
      { id: "*1", label: "*1 (normal)", activity: 1 },
      { id: "*2", label: "*2 (normal)", activity: 1 },
      { id: "*4", label: "*4 (loss of function)", activity: 0 },
      { id: "*10", label: "*10 (reduced)", activity: 0.5 },
      { id: "xN", label: "Gene duplication (ultrarapid)", activity: 3 },
    ],
    interpret: (score) => {
      if (score === 0)
        return { tone: "warn", label: "Poor metaboliser", text: "Almost no morphine is formed — analgesia is unreliable. Use a non-codeine opioid or non-opioid.", dose: "Avoid codeine — no benefit" };
      if (score <= 1)
        return { tone: "good", label: "Intermediate metaboliser", text: "Reduced morphine formation; response may be blunted but toxicity is unlikely.", dose: "Use with caution; consider alternative" };
      if (score <= 2)
        return { tone: "good", label: "Normal metaboliser", text: "Expected conversion of codeine to morphine. Standard dosing with usual monitoring.", dose: "15–60 mg q4–6h PRN" };
      return { tone: "bad", label: "Ultrarapid metaboliser", text: "Rapid conversion to morphine causes dangerous exposure — contraindicated in breastfeeding mothers and children.", dose: "Contraindicated — avoid codeine" };
    },
    note: "CYP2D6 ultrarapid metabolisers convert codeine to morphine faster; the FDA and CPIC advise avoiding codeine in breastfeeding mothers and children under 12 for this reason.",
  },
  azathioprine: {
    name: "Azathioprine",
    cls: "Thiopurine immunosuppressant",
    gene: "TPMT / NUDT15",
    cid: 2265,
    formula: "C9H7N7O2S",
    mw: 277.26,
    smiles: "Cn1cnc(c1[N+](=O)[O-])Sc2ncnc3[nH]cnc23",
    alleles: [
      { id: "normal", label: "Normal function", activity: 1 },
      { id: "het", label: "Heterozygous deficiency", activity: 0.5 },
      { id: "hom", label: "Homozygous deficiency", activity: 0 },
    ],
    interpret: (score) => {
      if (score === 0)
        return { tone: "bad", label: "Thiopurine-deficient", text: "Severe myelosuppression at conventional doses. Use 10% of the dose on alternate days, or choose an alternative.", dose: "10% of standard dose, 3×/week" };
      if (score <= 1)
        return { tone: "warn", label: "Intermediate metaboliser", text: "Start at 30–70% of the target dose and titrate with weekly full blood counts.", dose: "30–70% of standard dose" };
      return { tone: "good", label: "Normal metaboliser", text: "Standard weight-based dosing with routine monitoring.", dose: "2–2.5 mg/kg/day" };
    },
    note: "TPMT and NUDT15 both shunt thiopurines away from the cytotoxic thioguanine nucleotides. Deficiency is common in East Asian populations for NUDT15 and in Europeans for TPMT.",
  },
  abacavir: {
    name: "Abacavir",
    cls: "NRTI antiretroviral",
    gene: "HLA-B*57:01",
    hla: true,
    cid: 441300,
    formula: "C14H18N6O",
    mw: 286.33,
    smiles: "Nc1nc(NC2CC2)c3ncn([C@H]4C=C[C@@H](CO)C4)c3n1",
    interpret: (score, hla) => {
      if (hla === "positive")
        return { tone: "bad", label: "HLA-B*57:01 positive", text: "Approximately 50% of carriers develop a potentially fatal multi-organ hypersensitivity reaction. Do not prescribe abacavir.", dose: "Contraindicated — never use" };
      return { tone: "good", label: "HLA-B*57:01 negative", text: "Hypersensitivity risk is reduced to background. Standard dosing is appropriate.", dose: "300 mg PO BID" };
    },
    note: "This is a pharmacogenomic screening allele, not a metabolic enzyme: the HLA protein presents abacavir as a neo-antigen, driving a CD8 T-cell response. Screening has nearly eliminated abacavir hypersensitivity.",
  },
  simvastatin: {
    name: "Simvastatin",
    cls: "Statin",
    gene: "SLCO1B1",
    cid: 54454,
    formula: "C25H38O5",
    mw: 418.57,
    smiles: "CCC(C)(C)C(=O)O[C@H]1C[C@@H](C)C=C2C=C[C@H](C)[C@H](CC[C@@H]3C[C@@H](O)CC(=O)O3)[C@H]12",
    alleles: [
      { id: "normal", label: "Normal function (c.521TT)", activity: 1 },
      { id: "het", label: "Decreased function (c.521TC)", activity: 0.6 },
      { id: "hom", label: "Poor function (c.521CC)", activity: 0.25 },
    ],
    interpret: (score) => {
      if (score <= 0.25)
        return { tone: "bad", label: "SLCO1B1 poor function", text: "Simvastatin acid exposure is ~3× higher — myopathy risk with 40–80 mg. Cap the dose or switch statin.", dose: "Max 20 mg/day, or switch statin" };
      if (score <= 0.6)
        return { tone: "warn", label: "Decreased function", text: "Moderate increase in simvastatin exposure; myopathy risk rises with dose and interacting drugs.", dose: "Max 40 mg/day; monitor for myalgia" };
      return { tone: "good", label: "Normal function", text: "Typical statin clearance — standard dosing and monitoring.", dose: "10–40 mg nightly" };
    },
    note: "SLCO1B1 encodes the hepatic OATP1B1 uptake transporter. Reduced function slows simvastatin acid uptake, raising plasma concentrations; CPIC recommends a lower dose or a different statin.",
  },
  custom: {
    name: "Pure Custom Gene & Drug",
    cls: "Custom Pharmacogenetic Interaction",
    gene: "Custom Pharmacogene",
    custom: true,
    alleles: [
      { id: "allele1", label: "Allele 1 (User Defined)", activity: 1.0 },
      { id: "allele2", label: "Allele 2 (User Defined)", activity: 0.0 },
    ],
    interpret: (score) => {
      if (score === 0) return { tone: "bad", label: "Poor metaboliser (Score 0.0)", text: "Severe metabolic deficit — active drug failure or toxic accumulation.", dose: "Avoid drug or use 10–25% standard dose" };
      if (score < 1.25) return { tone: "warn", label: `Intermediate metaboliser (Score ${fmt(score, 2)})`, text: "Reduced metabolic capacity — clinical titration indicated.", dose: "50% dose reduction with therapeutic drug monitoring" };
      if (score <= 2.25) return { tone: "good", label: `Normal metaboliser (Score ${fmt(score, 2)})`, text: "Expected enzyme clearance profile.", dose: "Standard clinical regimen" };
      return { tone: "warn", label: `Ultrarapid metaboliser (Score ${fmt(score, 2)})`, text: "Accelerated clearance or hyper-activation of prodrug.", dose: "Alternative non-metabolic pathway required" };
    },
    note: "Pure custom diplotype modeling: assign arbitrary allele activity values from 0.0 to 2.0 to model any rare CPIC or DPWG variant."
  }
};

function pgxPredictor(root) {
  let activePgxDrug = PGX_DRUGS.clopidogrel;

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Prescription &amp; Structure Ingestion</h2></div>
        ${selectField("pgxDrug", "Medicine", Object.entries(PGX_DRUGS).map(([k, v]) => ({ value: k, label: `${v.name} · ${v.gene}` })), { value: "clopidogrel" })}
        ${renderStructureUploadBar("pgxStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "PGx Presets" })}
        <div id="pgxStructCard" style="margin-top:8px"></div>

        <div id="pgxGenotype" style="margin-top:12px"></div>
        <p class="note" id="pgxGeneNote"></p>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Diplotype logic</h2></div>
        <div id="pgxMath"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Genotype → phenotype</h2><span class="hint" id="pgxPhenotype"></span></div>
        <div id="pgxScene"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Diplotype Activity Score &amp; Metabolic Spectrum</div>
          <canvas id="pgxCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Prescribing recommendation</h2></div>
        <div id="pgxVerdict"></div>
        <div id="pgxStats" style="margin-top:12px"></div>
        <p class="note" id="pgxNote"></p>
      </div>
    </div>
  </div>`;

  let state = {};

  const drug = () => PGX_DRUGS[value(root, "pgxDrug")] || Object.values(PGX_DRUGS)[0];

  const genotypeMarkup = () => {
    const d = drug();
    if (d.hla) {
      return `<div class="field">
        <div class="field-label">HLA-B*57:01 result</div>
        <select id="pgxHla">
          <option value="negative"${state.hla === "negative" ? " selected" : ""}>Negative — no allele detected</option>
          <option value="positive"${state.hla === "positive" ? " selected" : ""}>Positive — allele detected</option>
        </select>
      </div>`;
    }
    if (d.custom) {
      return `<div style="padding:10px;border:1px solid #1e293b;background:#081020;margin-bottom:10px">
        <div class="field">
          <label for="pgxCustomDrugName">Custom Drug Name</label>
          <input type="text" id="pgxCustomDrugName" value="${esc(state.customDrugName || "Tacrolimus / Ivacaftor")}" />
        </div>
        <div class="field">
          <label for="pgxCustomGene">Target Pharmacogene</label>
          <input type="text" id="pgxCustomGene" value="${esc(state.customGene || "CYP3A5 / CFTR")}" />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div class="field">
            <label for="pgxCustomAct1">Allele 1 Activity (0.0–2.0)</label>
            <input type="number" id="pgxCustomAct1" value="${state.customAct1 ?? 1.0}" min="0" max="2" step="0.25" />
          </div>
          <div class="field">
            <label for="pgxCustomAct2">Allele 2 Activity (0.0–2.0)</label>
            <input type="number" id="pgxCustomAct2" value="${state.customAct2 ?? 0.0}" min="0" max="2" step="0.25" />
          </div>
        </div>
        <div class="field" style="margin-top:6px">
          <label for="pgxCustomDose">Custom Clinical Recommendation</label>
          <input type="text" id="pgxCustomDose" value="${esc(state.customDose || "Titrate dose with therapeutic trough monitoring")}" />
        </div>
      </div>`;
    }
    if (d.dual) {
      return `<div class="field">
          <div class="field-label">CYP2C9 allele 1</div>
          <select id="pgxA1">${d.cypAlleles.map((a) => `<option value="${a.id}"${state.a1 === a.id ? " selected" : ""}>${a.label}</option>`).join("")}</select>
        </div>
        <div class="field">
          <div class="field-label">CYP2C9 allele 2</div>
          <select id="pgxA2">${d.cypAlleles.map((a) => `<option value="${a.id}"${state.a2 === a.id ? " selected" : ""}>${a.label}</option>`).join("")}</select>
        </div>
        <div class="field">
          <div class="field-label">VKORC1 −1639G&gt;A</div>
          <select id="pgxVkor">${d.vkor.map((v) => `<option value="${v}"${state.vkor === v ? " selected" : ""}>${v}${v === "GG" ? " (wild type)" : v === "GA" ? " (heterozygous)" : " (sensitive)"}</option>`).join("")}</select>
        </div>`;
    }
    if (d.alleles && d.alleles.length === 3 && d.alleles[0].id === "normal") {
      // TPMT / SLCO1B1 style single-select functional status
      return `<div class="field">
        <div class="field-label">Functional status</div>
        <select id="pgxStatus">${d.alleles.map((a) => `<option value="${a.id}"${state.status === a.id ? " selected" : ""}>${a.label}</option>`).join("")}</select>
      </div>`;
    }
    return `<div class="field">
        <div class="field-label">Allele 1</div>
        <select id="pgxA1">${d.alleles.map((a) => `<option value="${a.id}"${state.a1 === a.id ? " selected" : ""}>${a.label}</option>`).join("")}</select>
      </div>
      <div class="field">
        <div class="field-label">Allele 2</div>
        <select id="pgxA2">${d.alleles.map((a) => `<option value="${a.id}"${state.a2 === a.id ? " selected" : ""}>${a.label}</option>`).join("")}</select>
      </div>`;
  };

  const drawPgxCanvas = (canvas, score, d, result) => {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 420;
    const h = 180;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 28, bottom: 38, left: 36, right: 20 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const bands = [
      { label: "Poor (0)", from: 0, to: 0.25, col: "#fb7185" },
      { label: "Interm (0.25–1)", from: 0.25, to: 1.0, col: "#fbbf24" },
      { label: "Normal (1–2)", from: 1.0, to: 2.0, col: "#34d399" },
      { label: "Ultra (>2)", from: 2.0, to: 2.5, col: "#38bdf8" },
    ];
    const maxScore = 2.5;
    bands.forEach((b) => {
      const x1 = pad.left + (b.from / maxScore) * plotW;
      const x2 = pad.left + (b.to / maxScore) * plotW;
      ctx.fillStyle = b.col + "22";
      ctx.fillRect(x1, pad.top, x2 - x1, plotH);
      ctx.strokeStyle = b.col + "66";
      ctx.strokeRect(x1, pad.top, x2 - x1, plotH);
      ctx.fillStyle = b.col;
      ctx.font = "9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(b.label, (x1 + x2) / 2, pad.top + 16);
    });

    const clamped = clamp(Number.isFinite(score) ? score : 1, 0, maxScore);
    const markerX = pad.left + (clamped / maxScore) * plotW;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(markerX, pad.top + 24);
    ctx.lineTo(markerX, pad.top + plotH);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(markerX, pad.top + plotH * 0.58, 6, 0, Math.PI * 2);
    ctx.fillStyle = result.tone === "bad" ? "#fb7185" : result.tone === "warn" ? "#fbbf24" : "#34d399";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = markerX > w * 0.72 ? "right" : markerX < w * 0.25 ? "left" : "center";
    const tx = markerX > w * 0.72 ? markerX - 10 : markerX < w * 0.25 ? markerX + 10 : markerX;
    ctx.fillText(`Activity ${fmt(score, 2)} · ${result.label}`, tx, pad.top + plotH + 20);
  };

  const scene = (d, result, score, phenotype) => {
    const W = 640;
    const H = 250;
    const active = result.tone === "good";
    const geneSafe = esc(d.gene || "");
    const nameSafe = esc(d.name || "");
    const doseSafe = esc(result.dose || "");
    let s = "";
    s += `<rect x="16" y="26" width="176" height="86" rx="0" fill="rgba(237, 69, 111,0.06)" stroke="${active ? "rgba(52,211,153,0.5)" : "rgba(251,113,133,0.5)"}"/>
      <text x="104" y="50" text-anchor="middle" font-size="8.5" fill="#ff9db2">GENE</text>
      <text x="104" y="70" text-anchor="middle" font-size="12" fill="#e6f9ff" font-family="monospace">${geneSafe}</text>
      <text x="104" y="90" text-anchor="middle" font-size="9" fill="${active ? "#6ee7b7" : "#fda4af"}">${esc(phenotype)}</text>`;

    s += `<path d="M 196 69 L 246 69" stroke="#4a4a4a" stroke-width="2" marker-end="url(#pgxArr)"/>
      <rect x="250" y="26" width="150" height="86" rx="0" fill="rgba(237, 69, 111,0.07)" stroke="rgba(237, 69, 111,0.4)"/>
      <text x="325" y="50" text-anchor="middle" font-size="8.5" fill="#c7d2fe">ENZYME ACTIVITY</text>
      <text x="325" y="74" text-anchor="middle" font-size="17" fill="#e0e7ff" font-family="monospace">${fmt(score, 2)}</text>
      <text x="325" y="94" text-anchor="middle" font-size="8.5" fill="#8b9bb3">relative activity score</text>`;

    s += `<path d="M 404 69 L 454 69" stroke="#4a4a4a" stroke-width="2" marker-end="url(#pgxArr)"/>
      <rect x="458" y="26" width="166" height="86" rx="0" fill="rgba(52,211,153,0.06)" stroke="${active ? "rgba(52,211,153,0.5)" : "rgba(251,113,133,0.55)"}"/>
      <text x="541" y="50" text-anchor="middle" font-size="8.5" fill="#a7f3d0">DRUG EXPOSURE / EFFECT</text>
      <text x="541" y="72" text-anchor="middle" font-size="11" fill="${active ? "#6ee7b7" : "#fda4af"}">${esc(result.label)}</text>
      <text x="541" y="92" text-anchor="middle" font-size="9" fill="#8b9bb3">${doseSafe}</text>`;

    s += `<defs><marker id="pgxArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#4a4a4a"/></marker></defs>`;

    s += `<line x1="16" y1="140" x2="624" y2="140" stroke="rgba(148,163,184,0.12)"/>`;
    s += `<text x="16" y="162" font-size="9.5" fill="#8a8a8a">${nameSafe} · ${esc(d.cls || "")}</text>`;
    const steps = [
      ["Genotype", d.gene || ""],
      ["Phenotype", phenotype || ""],
      ["Clinical action", result.dose || ""],
    ];
    steps.forEach((st, i) => {
      const x = 16 + i * 206;
      s += `<rect x="${x}" y="176" width="190" height="52" rx="0" fill="#0a1322" stroke="#303030"/>
        <text x="${x + 12}" y="194" font-size="7.8" fill="#7a7a7a" letter-spacing=".08em">${st[0].toUpperCase()}</text>
        <text x="${x + 12}" y="212" font-size="10" fill="#c3d0e3">${esc(st[1].length > 27 ? st[1].slice(0, 26) + "…" : st[1])}</text>`;
    });
    return svg(s, W, 244);
  };

  let render = () => {
    const baseD = drug();
    root.querySelector("#pgxGenotype").innerHTML = genotypeMarkup();
    root.querySelector("#pgxGeneNote").textContent = baseD.note;

    const recompute = () => {
      let d = baseD;
      let score = 1;
      let phenotype = "";
      let result;

      if (d.custom) {
        state.customDrugName = value(root, "pgxCustomDrugName") || "Tacrolimus / Ivacaftor";
        state.customGene = value(root, "pgxCustomGene") || "CYP3A5 / CFTR";
        state.customAct1 = num(value(root, "pgxCustomAct1"), 1.0);
        state.customAct2 = num(value(root, "pgxCustomAct2"), 0.0);
        state.customDose = value(root, "pgxCustomDose") || "Titrate dose with therapeutic trough monitoring";
        score = state.customAct1 + state.customAct2;
        d = { ...d, name: state.customDrugName, gene: state.customGene };
        result = { ...d.interpret(score) };
        if (state.customDose) result.dose = state.customDose;
        phenotype = result.label;
      } else if (d.hla) {
        state.hla = value(root, "pgxHla") || "negative";
        result = d.interpret(1, state.hla);
        phenotype = state.hla === "positive" ? "Allele present" : "Allele absent";
        score = state.hla === "positive" ? 0 : 1;
      } else if (d.dual) {
        state.a1 = value(root, "pgxA1");
        state.a2 = value(root, "pgxA2");
        state.vkor = value(root, "pgxVkor") || "G/G";
        const a1 = (d.cypAlleles && d.cypAlleles.find((a) => a.id === state.a1)) || d.cypAlleles[0] || { activity: 1, id: "*1" };
        const a2 = (d.cypAlleles && d.cypAlleles.find((a) => a.id === state.a2)) || d.cypAlleles[0] || { activity: 1, id: "*1" };
        score = (a1.activity || 0) + (a2.activity || 0);
        phenotype = `CYP2C9 activity ${fmt(score, 2)} · VKORC1 ${state.vkor}`;
        result = d.interpret(score, state.vkor);
      } else if (d.alleles && d.alleles.length === 3 && d.alleles[0].id === "normal") {
        state.status = value(root, "pgxStatus");
        const a = (d.alleles && d.alleles.find((x) => x.id === state.status)) || d.alleles[0] || { activity: 1, label: "Normal" };
        score = a.activity || 0;
        phenotype = a.label || "Normal";
        result = d.interpret(score);
      } else {
        state.a1 = value(root, "pgxA1");
        state.a2 = value(root, "pgxA2");
        const a1 = (d.alleles && d.alleles.find((a) => a.id === state.a1)) || (d.alleles && d.alleles[0]) || { activity: 1 };
        const a2 = (d.alleles && d.alleles.find((a) => a.id === state.a2)) || (d.alleles && d.alleles[0]) || { activity: 1 };
        score = (a1.activity || 0) + (a2.activity || 0);
        phenotype = d.phenotype ? d.phenotype(score) : "Activity " + fmt(score, 2);
        result = d.interpret(score);
      }

      root.querySelector("#pgxPhenotype").textContent = phenotype;
      root.querySelector("#pgxScene").innerHTML = scene(d, result, score, phenotype);
      drawPgxCanvas(root.querySelector("#pgxCanvas"), score, d, result);
      root.querySelector("#pgxVerdict").innerHTML = verdict(result.tone, result.label, result.text);

      const items = [
        { k: "Gene", v: esc((d.gene || "Gene").split(" ")[0]) },
        { k: "Activity score", v: fmt(score, 2) },
        { k: "Phenotype", v: esc(phenotype.length > 16 ? phenotype.slice(0, 15) + "…" : phenotype) },
        { k: "Dose", v: esc((result.dose || "").length > 18 ? result.dose.slice(0, 17) + "…" : result.dose) },
      ];
      root.querySelector("#pgxStats").innerHTML = stats(items);

      root.querySelector("#pgxMath").innerHTML =
        `<div style="font-size:11.5px;line-height:1.7;color:#d4d4d4">` +
        (d.dual
          ? `CYP2C9 alleles <b class="mono" style="color:#ffd0da">${state.a1}</b> + <b class="mono" style="color:#ffd0da">${state.a2}</b> → activity ${fmt(score, 2)}<br>
             VKORC1 <b class="mono" style="color:#ffd0da">${state.vkor}</b> adjusts sensitivity.<br>
             Weekly dose ≈ 35 mg × activity − VKORC1 penalty, bounded to 7–70 mg.`
          : d.hla
          ? `Binary result: <b class="mono" style="color:#ffd0da">${state.hla === "positive" ? "positive" : "negative"}</b>.<br>
             One allele is enough to trigger the hypersensitivity T-cell response — there is no carrier state.`
          : `Each allele contributes its activity score:<br>
             <b class="mono" style="color:#ffd0da">${root.querySelector("#pgxA1") ? value(root, "pgxA1") : esc(phenotype)}</b>${
               root.querySelector("#pgxA1") ? ` + <b class="mono" style="color:#ffd0da">${value(root, "pgxA2")}</b>` : ""
             } = ${fmt(score, 2)}.<br>
             Score → phenotype → prescribing action, following CPIC-style logic.`) +
        `</div>
        <p class="note">Allele frequencies differ sharply by ancestry — for example CYP2C19 *2 is common in East Asians, *17 in Europeans, and CYP2D6 duplications in North African and Oceanian populations. Genotype without ancestry context is easy to misread.</p>`;
    };

    root.querySelectorAll("#pgxGenotype select").forEach((el) => el.addEventListener("change", recompute));
    root.querySelectorAll("#pgxGenotype input").forEach((el) => {
      el.addEventListener("input", recompute);
      el.addEventListener("change", recompute);
    });

    recompute();
  };

  const updatePgxDrugCard = (d) => {
    activePgxDrug = d;
    const cardEl = root.querySelector("#pgxStructCard");
    if (cardEl) {
      if (d.smiles || d.cid) {
        cardEl.innerHTML = renderStructureCard(d);
      } else {
        cardEl.innerHTML = "";
      }
    }
  };

  root.querySelector("#pgxDrug").addEventListener("change", () => {
    state = {};
    const d = drug();
    if (d) updatePgxDrugCard(d);
    render();
  });

  bindStructureUpload(root, "pgxStruct", (enriched) => {
    updatePgxDrugCard(enriched);
    const qLow = (enriched.name || "").toLowerCase();
    let found = false;
    for (const [key, d] of Object.entries(PGX_DRUGS)) {
      if (key !== "custom" && (qLow.includes(key) || (d.name && qLow.includes(d.name.toLowerCase())))) {
        const drugEl = root.querySelector("#pgxDrug");
        if (drugEl) drugEl.value = key;
        state = {};
        found = true;
        break;
      }
    }
    if (!found) {
      const drugEl = root.querySelector("#pgxDrug");
      if (drugEl) drugEl.value = "custom";
      state = {
        customDrugName: enriched.name || "Custom Ingested Drug",
        customGene: "Candidate Pharmacogene",
        customAct1: 1.0,
        customAct2: 0.0,
        customDose: "Titrate based on phenotypic drug response",
      };
    }
    render();
  });

  updatePgxDrugCard(activePgxDrug);
  render();
}

/* ================================================================== */
/* 2. Chromosomal target map                                           */
/* ================================================================== */

const GENES = [
  {
    gene: "DPYD",
    chr: 1,
    band: "1p21.3",
    pos: 0.42,
    length: 249,
    drugs: "5-Fluorouracil, capecitabine",
    effect: "Dihydropyrimidine dehydrogenase deficiency",
    detail:
      "DPYD is the rate-limiting enzyme for fluoropyrimidine catabolism. Loss-of-function alleles (e.g. *2A, c.2846A>T) cause 80% of severe toxicity: mucositis, neutropenia and fatal fluoropyrimidine toxicity.",
    action: "Reduce starting dose 25–50% (or avoid) in poor metabolisers; test before first cycle.",
  },
  {
    gene: "UGT1A1",
    chr: 2,
    band: "2q37.1",
    pos: 0.93,
    length: 243,
    drugs: "Irinotecan, atazanavir",
    effect: "Gilbert-type reduced glucuronidation",
    detail:
      "*28 homozygosity reduces UGT1A1 activity to ~30%, slowing SN-38 glucuronidation. Irinotecan exposure to the active metabolite rises, causing severe neutropenia and diarrhoea.",
    action: "Start irinotecan at a reduced dose; consider bilirubin trend and regimen intensity.",
  },
  {
    gene: "HLA-B",
    chr: 6,
    band: "6p21.33",
    pos: 0.22,
    length: 170,
    drugs: "Abacavir, carbamazepine, allopurinol",
    effect: "Immune-mediated hypersensitivity alleles",
    detail:
      "HLA-B*57:01 presents abacavir as a neo-antigen causing a systemic hypersensitivity syndrome. HLA-B*15:02 is strongly associated with carbamazepine-induced Stevens–Johnson syndrome in Han Chinese, Thai and other Southeast Asian populations.",
    action: "Screen before first exposure; a positive allele is an absolute contraindication.",
  },
  {
    gene: "TPMT",
    chr: 6,
    band: "6p22.3",
    pos: 0.18,
    length: 170,
    drugs: "Azathioprine, mercaptopurine, thioguanine",
    effect: "Thiopurine methyltransferase deficiency",
    detail:
      "TPMT methylates thiopurines to inactive metabolites. Deficient patients accumulate thioguanine nucleotides in bone marrow, causing profound myelosuppression at standard doses.",
    action: "Homozygous deficiency: 10% dose thrice weekly. Heterozygous: 30–70% with weekly FBC.",
  },
  {
    gene: "CYP3A5",
    chr: 7,
    band: "7q22.1",
    pos: 0.62,
    length: 159,
    drugs: "Tacrolimus",
    effect: "CYP3A5 expresser status",
    detail:
      "CYP3A5*1 expressers clear tacrolimus faster and need 1.5–2× the dose. Most Europeans are non-expressers (*3/*3), while ~60–80% of people of African ancestry express CYP3A5.",
    action: "Expressers: start at 1.5–2× the standard mg/kg dose and titrate to trough.",
  },
  {
    gene: "CYP2C19",
    chr: 10,
    band: "10q23.33",
    pos: 0.76,
    length: 135,
    drugs: "Clopidogrel, PPIs, voriconazole, citalopram",
    effect: "Loss-of-function (*2, *3) or gain-of-function (*17)",
    detail:
      "CYP2C19 activates clopidogrel and clears PPIs. Poor metabolisers have less antiplatelet effect; ultrarapid metabolisers clear PPIs faster and may fail eradication therapy.",
    action: "Poor metabolisers on clopidogrel: switch P2Y12 inhibitor. Adjust PPI dose by phenotype.",
  },
  {
    gene: "CYP2C9",
    chr: 10,
    band: "10q23.33",
    pos: 0.77,
    length: 135,
    drugs: "Warfarin, phenytoin, NSAIDs, sulfonylureas",
    effect: "*2 and *3 reduce enzyme activity",
    detail:
      "S-warfarin is cleared by CYP2C9. *3 homozygotes have ~10% of normal activity and need drastically lower warfarin doses; the same alleles raise phenytoin and glipizide exposure.",
    action: "Genotype-guided warfarin initiation plus INR titration; reduce sulfonylurea doses.",
  },
  {
    gene: "SLCO1B1",
    chr: 12,
    band: "12p12.1",
    pos: 0.28,
    length: 133,
    drugs: "Simvastatin, atorvastatin, methotrexate",
    effect: "Reduced hepatic OATP1B1 uptake",
    detail:
      "The c.521T>C variant lowers hepatic uptake of simvastatin acid, raising plasma concentrations ~3-fold in homozygotes and increasing myopathy risk at 40–80 mg.",
    action: "Cap simvastatin at 20 mg (homozygous) or 40 mg (heterozygous), or choose rosuvastatin.",
  },
  {
    gene: "NUDT15",
    chr: 13,
    band: "13q14.2",
    pos: 0.46,
    length: 114,
    drugs: "Azathioprine, mercaptopurine",
    effect: "Thiopurine degradation deficiency",
    detail:
      "NUDT15 hydrolyses thioguanine nucleotides. The p.Arg139Cys variant is common in East Asian and Hispanic populations and causes early, severe leukopenia.",
    action: "Start at 25–50% of the dose in heterozygotes; avoid in homozygotes.",
  },
  {
    gene: "VKORC1",
    chr: 16,
    band: "16p11.2",
    pos: 0.36,
    length: 90,
    drugs: "Warfarin",
    effect: "−1639G>A promoter variant",
    detail:
      "VKORC1 is the warfarin target. The A allele lowers VKORC1 expression, so less enzyme must be inhibited — AA patients need roughly half the dose of GG patients.",
    action: "Combine with CYP2C9 genotype and clinical factors when initiating warfarin.",
  },
  {
    gene: "CYP2D6",
    chr: 22,
    band: "22q13.2",
    pos: 0.62,
    length: 51,
    drugs: "Codeine, tamoxifen, tramadol, many antidepressants",
    effect: "Deletions, duplications and reduced-function alleles",
    detail:
      "CYP2D6 handles ~25% of marketed drugs. Copy-number variation creates phenotypes from no activity to ultrarapid metabolism, and the effect differs by drug: prodrug activation rises with activity, while active-drug clearance also rises.",
    action: "Avoid codeine/tramadol in ultrarapid metabolisers; adjust tricyclics and antipsychotics by phenotype.",
  },
  {
    gene: "G6PD",
    chr: "X",
    band: "Xq28",
    pos: 0.97,
    length: 156,
    drugs: "Primaquine, dapsone, nitrofurantoin, rasburicase",
    effect: "X-linked glucose-6-phosphate dehydrogenase deficiency",
    detail:
      "G6PD regenerates NADPH, the only reducing power red cells have. Deficient erythrocytes haemolyse under oxidative drug stress — and the gene is X-linked, so hemizygous males are most affected.",
    action: "Screen before primaquine/dapsone; avoid oxidant drugs and check baseline haemoglobin.",
  },
];

function chromosomeMap(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Pharmacogenomic Drug &amp; SMILES</h2><span class="hint">Substrate Structure</span></div>
        <div id="chrUploadBar" style="margin-bottom:10px">${renderStructureUploadBar("chrStruct", {
          label: "Ingest PGx Drug (.mol/.sdf/SMILES)",
          placeholder: "Upload PGx drug structure or enter SMILES (e.g. Warfarin, Clopidogrel)...",
          showLibraryTab: false,
        })}</div>
        <div id="chrMolCard" style="margin-bottom:10px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Locus</h2></div>
        <div id="chrList" class="stack" style="gap:5px;max-height:420px;overflow-y:auto"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Legend &amp; Custom Locus</h2></div>
        <div class="tag-row">
          <span class="chip cyan">Metabolic enzyme</span>
          <span class="chip violet">Transporter</span>
          <span class="chip rose">Immune / target</span>
        </div>
        <div style="margin-top:14px;padding:12px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:8px">Pure Custom Genomic Locus Builder</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="field">
              <label for="chrCustomGene">Gene Symbol</label>
              <input type="text" id="chrCustomGene" value="" placeholder="e.g. UGT1A1" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="chrCustomChr">Chromosome</label>
              <input type="text" id="chrCustomChr" value="" placeholder="e.g. 2, 19, X" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
            <div class="field">
              <label for="chrCustomBand">Cytogenetic Band</label>
              <input type="text" id="chrCustomBand" value="" placeholder="e.g. 2q37.1" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="chrCustomDrugs">Linked Drugs</label>
              <input type="text" id="chrCustomDrugs" value="" placeholder="e.g. Irinotecan, Atazanavir" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
          <div class="field" style="margin-top:6px">
            <label for="chrCustomAction">Clinical Prescribing Action</label>
            <input type="text" id="chrCustomAction" value="" placeholder="e.g. Dose reduction for poor metabolizers to prevent severe toxicity." style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <button type="button" class="btn sm" id="chrAddCustomBtn" style="margin-top:8px;width:100%">Pin Custom Locus to Ideogram</button>
        </div>
        <p class="note" style="margin-top:10px">Click any marked locus on the ideogram — or the list — to see the variant, its functional consequence and the prescribing action.</p>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Pharmacogene loci</h2><span class="hint">ideogram is schematic, not to scale</span></div>
        <div id="chrScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Gene detail</h2></div>
        <div id="chrDetail"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Population Allele Frequency Distribution</h2><span class="hint">Global Ancestry Cohorts</span></div>
        <canvas class="chart" id="chrCanvas" style="width:100%;height:140px;display:block"></canvas>
      </div>
      <!-- Professor's Pearls Panel -->
      <div class="panel" style="border-left:3px solid #38bdf8">
        <div class="panel-head">
          <h2>🎓 Professor's Clinical &amp; Academic Pearls</h2>
          <span class="hint">PharmGKB Evidence · Cytogenetic Loci</span>
        </div>
        <div style="font-size:11.5px;line-height:1.55;color:#cbd5e1">
          <p style="margin-bottom:6px">
            <strong>Chromosomal Cytogenetics of CYP Clusters:</strong>
            The CYP2C cluster (CYP2C18, CYP2C19, CYP2C9, CYP2C8) spans 500 kb on chromosome 10q23.33 in tight linkage disequilibrium. High sequence homology (92%–95%) predisposes to non-allelic homologous recombination and complex gene conversions.
          </p>
          <p style="margin-bottom:6px">
            <strong>DPYD Fluoropyrimidine Toxicity (1p21.3):</strong> Dihydropyrimidine dehydrogenase metabolizes &gt;80% of 5-Fluorouracil (5-FU) and Capecitabine. Variants DPYD*2A (c.1905+1G&gt;A) and c.2846A&gt;T eliminate enzyme activity, precipitating lethal neutropenia and mucositis; 50%–100% dose reduction is mandatory.
          </p>
          <p style="margin:0">
            <strong>TPMT &amp; NUDT15 Thiopurine Dosing (6p22.3 / 13q14.2):</strong> Azathioprine and 6-Mercaptopurine toxicity occurs via non-functional TPMT (*2, *3A, *3C) or NUDT15 (c.415C&gt;T in Asian populations), leading to 6-thioguanine nucleotide (6-TGN) bone marrow accumulation.
          </p>
        </div>
      </div>
    </div>
  </div>`;

  let active = "CYP2D6";
  let hov = null;

  const colorForGene = (g) =>
    g.gene === "HLA-B" || g.gene === "VKORC1" ? "#fb7185" : g.gene === "SLCO1B1" ? "#c084fc" : "#ed456f";

  const scene = () => {
    const chroms = [...new Set(GENES.map((g) => g.chr))].sort((a, b) => {
      if (a === "X") return 1;
      if (b === "X") return -1;
      return a - b;
    });
    const W = 700;
    const H = 380;
    const colW = (W - 40) / chroms.length;
    const maxLen = Math.max(...GENES.map((g) => g.length));

    let s = "";
    chroms.forEach((chr, i) => {
      const x = 20 + i * colW + colW / 2 - 16;
      const genes = GENES.filter((g) => g.chr === chr);
      const len = Math.max(...genes.map((g) => g.length));
      const hgt = 60 + (len / maxLen) * 250;
      const top = 30;

      // band pattern
      s += `<g>`;
      s += `<rect x="${x}" y="${top}" width="32" height="${hgt}" rx="0" fill="#0a1322" stroke="#3a3a3a"/>`;
      const bands = 12;
      for (let b = 0; b < bands; b++) {
        const bh = hgt / bands;
        const shade = b % 3 === 0 ? "rgba(148,163,184,0.30)" : b % 3 === 1 ? "rgba(148,163,184,0.16)" : "rgba(148,163,184,0.08)";
        s += `<rect x="${x + 2}" y="${top + b * bh}" width="28" height="${bh - 1}" fill="${shade}" rx="${b === 0 || b === bands - 1 ? 12 : 1}"/>`;
      }
      s += `<rect x="${x}" y="${top}" width="32" height="${hgt}" rx="0" fill="none" stroke="#3a3a3a"/>`;
      s += `<text x="${x + colW / 2 - 0}" y="${top + hgt + 16}" text-anchor="middle" font-size="10" fill="#a8a8a8" font-family="monospace">${chr === "X" ? "X" : "chr" + chr}</text>`;
      s += `</g>`;

      genes.forEach((g) => {
        const gy = top + g.pos * hgt;
        const cx = x + colW / 2;
        const isActive = g.gene === active;
        const col = colorForGene(g);
        s += `<g style="cursor:pointer" data-gene="${g.gene}">
          <line x1="${x + 34}" y1="${gy}" x2="${cx + 62}" y2="${gy}" stroke="${col}" stroke-opacity="0.4" stroke-width="1"/>
          <circle cx="${x + 16}" cy="${gy}" r="${isActive ? 5.5 : 4}" fill="${col}" opacity="${isActive ? 1 : 0.75}"/>
          <circle cx="${x + 16}" cy="${gy}" r="12" fill="transparent"/>
          <text x="${cx + 66}" y="${gy + 3.5}" font-size="8.8" fill="${isActive ? "#e6f9ff" : "#a8a8a8"}" font-weight="${isActive ? 700 : 400}">${g.gene}</text>
          <text x="${cx + 66}" y="${gy + 14}" font-size="7.4" fill="#7a7a7a">${g.band}</text>
        </g>`;
      });
    });

    return svg(s, W, H);
  };

  const detail = () => {
    const g = GENES.find((x) => x.gene === active);
    const col = colorForGene(g);
    root.querySelector("#chrDetail").innerHTML = `
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px">
        <span style="font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#e6f9ff" class="mono">${g.gene}</span>
        <span class="chip gray">chr${g.chr} · ${g.band}</span>
        <span class="chip" style="background:${col}22;color:${col};border-color:${col}55">${g.effect}</span>
      </div>
      <p style="margin:0 0 10px;font-size:12.5px;line-height:1.6;color:#d4d4d4">${g.detail}</p>
      <div class="verdict info">
        <div class="vt">Prescribing action</div>
        <div class="vv" style="font-size:13px;font-weight:600;line-height:1.5">${g.action}</div>
      </div>
      <p class="note"><b>Medicines affected:</b> ${g.drugs}</p>`;
  };

  let render = () => {
    root.querySelector("#chrScene").innerHTML = scene();
    root.querySelectorAll("[data-gene]").forEach((el) =>
      el.addEventListener("click", () => {
        active = el.dataset.gene;
        render();
      })
    );

    root.querySelector("#chrList").innerHTML = GENES.map(
      (g) =>
        `<button type="button" class="step-item ${g.gene === active ? "active" : ""}" data-glist="${g.gene}" style="text-align:left;width:100%">
          <span class="idx" style="background:${colorForGene(g)}22;color:${colorForGene(g)}">${g.chr === "X" ? "X" : g.chr}</span>
          <div><b style="color:${g.gene === active ? "#e6f9ff" : "#c3d0e3"}">${g.gene}</b>
          <div style="font-size:9.5px;color:#6f8099">${g.band} · ${g.drugs.split(",")[0]}</div></div>
        </button>`
    ).join("");
    root.querySelectorAll("[data-glist]").forEach((el) =>
      el.addEventListener("click", () => {
        active = el.dataset.glist;
        render();
      })
    );
    detail();
  };

  root.querySelector("#chrAddCustomBtn")?.addEventListener("click", () => {
    const gene = (root.querySelector("#chrCustomGene")?.value || "").trim().toUpperCase() || "CUSTOM1";
    let chrVal = (root.querySelector("#chrCustomChr")?.value || "").trim().toUpperCase() || "1";
    const band = (root.querySelector("#chrCustomBand")?.value || "").trim() || "1q21";
    const drugs = (root.querySelector("#chrCustomDrugs")?.value || "").trim() || "Target Agent";
    const action = (root.querySelector("#chrCustomAction")?.value || "").trim() || "Custom genotype-guided dosing protocol.";
    
    let parsedChr = chrVal === "X" ? "X" : parseInt(chrVal, 10);
    if (isNaN(parsedChr) && parsedChr !== "X") parsedChr = 1;

    const existingIdx = GENES.findIndex((g) => g.gene === gene);
    const newEntry = {
      gene,
      chr: parsedChr,
      band,
      pos: 0.5,
      length: 120,
      drugs,
      effect: "Pure custom pharmacogenetic variation",
      detail: `User-defined locus for ${gene} on chromosome ${chrVal} (${band}). Governs pharmacology of ${drugs}.`,
      action,
    };
    if (existingIdx >= 0) {
      GENES[existingIdx] = newEntry;
    } else {
      GENES.unshift(newEntry);
    }
    active = gene;
    render();
  });

  let currentChrSmiles = "CCOC(=O)C(c1ccccc1Cl)N2CCc3c(C2)scc3"; // Clopidogrel
  let currentChrDrugName = "Clopidogrel (CYP2C19 Substrate)";

  bindStructureUpload(root, "chrStruct", (chem) => {
    if (chem && chem.smiles) {
      currentChrSmiles = chem.smiles;
      currentChrDrugName = chem.name || "Custom PGx Drug";
      renderChrMolCard();
    }
  });

  function renderChrMolCard() {
    const cardEl = root.querySelector("#chrMolCard");
    if (cardEl) {
      cardEl.innerHTML = renderStructureCard(
        {
          name: currentChrDrugName,
          smiles: currentChrSmiles,
          formula: "C16H16ClNO2S",
          mw: 321.82,
          category: "PGx Substrate Drug",
          clinicalNote: "Thienopyridine prodrug bioactivated by CYP2C19 into active antiplatelet thiol metabolite."
        },
        { note: "Pharmacogenomic Substrate API" }
      );
    }
  }

  function drawChrCanvas() {
    const canvas = root.querySelector("#chrCanvas");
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

    const cohorts = [
      { name: "European", freq: 0.15 },
      { name: "African", freq: 0.18 },
      { name: "East Asian", freq: 0.32 },
      { name: "South Asian", freq: 0.28 },
      { name: "Amerind", freq: 0.12 },
    ];

    const barW = plotW / cohorts.length - 12;
    cohorts.forEach((c, i) => {
      const bx = padL + i * (plotW / cohorts.length) + 6;
      const barH = (c.freq / 0.40) * plotH;
      const by = padT + plotH - barH;

      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeStyle = "#fff";
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 9.5px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText((c.freq * 100).toFixed(0) + "%", bx + barW / 2, by - 4);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px sans-serif";
      ctx.fillText(c.name, bx + barW / 2, h - padB + 14);
    });

    ctx.strokeStyle = "#162338";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(w - padR, padT + plotH);
    ctx.stroke();
  }

  const prevChrRender = render;
  render = () => {
    prevChrRender();
    renderChrMolCard();
    drawChrCanvas();
  };

  render();
}

/* ================================================================== */

export default [
  {
    id: "pgx-predictor",
    cat: "pgx",
    icon: "🧬",
    title: "Genetic drug-response predictor",
    blurb:
      "Choose alleles for CYP2C19, CYP2C9/VKORC1, CYP2D6, TPMT, HLA-B or SLCO1B1 and see the phenotype, dose and CPIC-style action change live.",
    keywords: "pharmacogenomics cpic cyp2c19 clopidogrel warfarin vkorc1 codeine tpmt abacavir slco1b1",
    render: pgxPredictor,
  },
  {
    id: "pgx-chromosome",
    cat: "pgx",
    icon: "🗺️",
    title: "Chromosomal target map",
    blurb:
      "Click pharmacogenes on a chromosome ideogram — DPYD, CYP2D6, HLA-B, VKORC1, G6PD and more — to see variants, consequences and actions.",
    keywords: "chromosome locus ideogram dpyd ugt1a1 g6pd cyp2d6 vkorc1 mutation",
    render: chromosomeMap,
  },
];
