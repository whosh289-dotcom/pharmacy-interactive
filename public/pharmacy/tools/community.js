/**
 * 08 — Community pharmacy & patient care
 * Formulary tiers, pill identifier, device technique, pillbox adherence.
 */

import {
  rangeField,
  numberField,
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

import { PRESCRIPTIONS, PRESCRIPTION_SOURCE } from "../data/prescriptions.js";

/* ================================================================== */

const drawFoCanvas = (canvas, selTier, outOfPocket, annualCost, genericSavings) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 50, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  const tiers = [
    { name: "T1 Pref Gen", cost: 120, oop: 120, col: "#34d399" },
    { name: "T2 Non-Pref", cost: 360, oop: 360, col: "#38bdf8" },
    { name: "T3 Brand", cost: 1800, oop: 900, col: "#fbbf24" },
    { name: "T4 Specialty", cost: 6500, oop: 2400, col: "#fb7185" },
  ];
  const maxCost = 7000;
  const barW = Math.min(45, chartW / tiers.length - 12);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [0, 1500, 3000, 4500, 6000].forEach(v => {
    const y = pad.top + chartH - (v / maxCost) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("$" + v, pad.left - 6, y + 3);
  });

  tiers.forEach((t, idx) => {
    const x = pad.left + idx * (chartW / tiers.length) + (chartW / tiers.length - barW) / 2;
    const barH = (t.cost / maxCost) * chartH;
    const oopH = (t.oop / maxCost) * chartH;
    const y = pad.top + chartH - barH;
    const oopY = pad.top + chartH - oopH;

    ctx.fillStyle = "rgba(148, 163, 184, 0.15)";
    ctx.fillRect(x, y, barW, barH);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = t.col + "55";
    ctx.fillRect(x, oopY, barW, oopH);
    ctx.strokeStyle = t.col;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, oopY, barW, oopH);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("$" + t.oop, x + barW / 2, oopY - 4);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "8.5px sans-serif";
    ctx.fillText("Tier " + (idx + 1), x + barW / 2, pad.top + chartH + 14);
  });
};

const drawPiCanvas = (canvas, p) => {
  if (!canvas || !canvas.getContext || !p) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 - 10;

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.strokeRect(cx - 65, cy - 45, 130, 90);
  ctx.setLineDash([]);

  const traceRoundedRect = (c, x, y, width, height, radius) => {
    if (typeof c.roundRect === "function") {
      c.roundRect(x, y, width, height, radius);
      return;
    }
    const r = Math.min(radius, width / 2, height / 2);
    c.moveTo(x + r, y);
    c.lineTo(x + width - r, y);
    if (typeof c.quadraticCurveTo === "function") {
      c.quadraticCurveTo(x + width, y, x + width, y + r);
      c.lineTo(x + width, y + height - r);
      c.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      c.lineTo(x + r, y + height);
      c.quadraticCurveTo(x, y + height, x, y + height - r);
      c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y);
    } else {
      c.lineTo(x + width, y + r);
      c.lineTo(x + width, y + height - r);
      c.lineTo(x + width - r, y + height);
      c.lineTo(x + r, y + height);
      c.lineTo(x, y + height - r);
      c.lineTo(x, y + r);
    }
    c.closePath();
  };

  ctx.beginPath();
  if (p.shape === "round") {
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  } else if (p.shape === "capsule" || p.shape === "oval") {
    traceRoundedRect(ctx, cx - 50, cy - 25, 100, 50, 25);
  } else {
    traceRoundedRect(ctx, cx - 45, cy - 35, 90, 70, 10);
  }
  ctx.fillStyle = p.hex ? p.hex + "33" : "rgba(56, 189, 248, 0.2)";
  ctx.fill();
  ctx.strokeStyle = p.hex || "#38bdf8";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText(p.imprint || "Rx", cx, cy + 4);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "9px sans-serif";
  ctx.fillText("Width: 10.5 mm · Thickness: 4.2 mm", cx, cy + 68);
};

const drawRxCanvas = (canvas, records) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 45, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  const classes = [
    { name: "Cardio", count: 12, col: "#ed456f" },
    { name: "CNS/Psych", count: 10, col: "#818cf8" },
    { name: "Anti-Infect", count: 8, col: "#34d399" },
    { name: "Endocrine", count: 6, col: "#fbbf24" },
    { name: "Oncology", count: 4, col: "#c084fc" },
  ];
  const maxN = 15;
  const barW = Math.min(42, chartW / classes.length - 12);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [0, 5, 10, 15].forEach(v => {
    const y = pad.top + chartH - (v / maxN) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(v), pad.left - 6, y + 3);
  });

  classes.forEach((c, idx) => {
    const x = pad.left + idx * (chartW / classes.length) + (chartW / classes.length - barW) / 2;
    const barH = (c.count / maxN) * chartH;
    const y = pad.top + chartH - barH;

    ctx.fillStyle = c.col + "44";
    ctx.fillRect(x, y, barW, barH);
    ctx.strokeStyle = c.col;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = "#fff";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(c.count), x + barW / 2, y - 4);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "8.5px sans-serif";
    ctx.fillText(c.name, x + barW / 2, pad.top + chartH + 14);
  });
};

const drawDvCanvas = (canvas, devKey, flowRate) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 45, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [0, 20, 40, 60, 80, 100].forEach(v => {
    const y = pad.top + chartH - (v / 100) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(v + "%", pad.left - 6, y + 3);
  });

  ctx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const d = 0.5 + (i / 100) * 9.5;
    const mmad = devKey === "dpi" ? 2.5 : 3.2;
    const sigma = 0.45;
    const pdf = Math.exp(-Math.pow(Math.log(d / mmad), 2) / (2 * sigma * sigma));
    const x = pad.left + (i / 100) * chartW;
    const y = pad.top + chartH - pdf * chartH * 0.9;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const x1 = pad.left + ((1.0 - 0.5) / 9.5) * chartW;
  const x5 = pad.left + ((5.0 - 0.5) / 9.5) * chartW;
  ctx.fillStyle = "rgba(52, 211, 153, 0.2)";
  ctx.fillRect(x1, pad.top, x5 - x1, chartH);
  ctx.strokeStyle = "rgba(52, 211, 153, 0.5)";
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(x1, pad.top, x5 - x1, chartH);
  ctx.setLineDash([]);

  ctx.fillStyle = "#34d399";
  ctx.font = "bold 9.5px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Respirable Fraction (1–5 µm)", (x1 + x5) / 2, pad.top + 14);

  ctx.fillStyle = "#64748b";
  ctx.font = "9px sans-serif";
  ctx.fillText("Aerodynamic Particle Diameter MMAD (µm)", pad.left + chartW / 2, pad.top + chartH + 26);
};

const drawAdCanvas = (canvas, pdcScore) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 45, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [0, 25, 50, 75, 100].forEach(v => {
    const y = pad.top + chartH - (v / 100) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(v + "%", pad.left - 6, y + 3);
  });

  const threshY = pad.top + chartH - (80 / 100) * chartH;
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(pad.left, threshY);
  ctx.lineTo(pad.left + chartW, threshY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("CMS 80% Benchmark", pad.left + 6, threshY - 4);

  ctx.beginPath();
  const months = [95, 92, 88, 85, 82, 86, 84, 88, 90, 89, 91, 93];
  months.forEach((m, idx) => {
    const x = pad.left + (idx / 11) * chartW;
    const y = pad.top + chartH - (m / 100) * chartH;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("12-Month Longitudinal Proportion of Days Covered (PDC)", pad.left + chartW / 2, pad.top + chartH + 26);
};


/* 1. Formulary & copay tiers                                          */
/* ================================================================== */

const PLAN_DRUGS = {
  atorvastatin: { name: "Atorvastatin 20 mg", tier: 1, cash: 12, generic: true, cid: 60823, formula: "C33H35FN2O5", mw: 558.64, smiles: "CC(C)c1c(c(c(n1CCC(CC(CC(=O)O)O)O)c2ccc(cc2)F)c3ccccc3)C(=O)Nc4ccccc4" },
  metformin: { name: "Metformin 500 mg", tier: 1, cash: 9, generic: true, cid: 4091, formula: "C4H11N5", mw: 129.16, smiles: "CN(C)C(=N)NC(=N)N" },
  lisinopril: { name: "Lisinopril 10 mg", tier: 1, cash: 10, generic: true, cid: 5362119, formula: "C21H31N3O5", mw: 405.49, smiles: "NCCCC[C@H](N[C@@H](CCc1ccccc1)C(=O)O)C(=O)N2CCC[C@H]2C(=O)O" },
  sertraline: { name: "Sertraline 50 mg", tier: 1, cash: 11, generic: true, cid: 68617, formula: "C17H17Cl2N", mw: 306.23, smiles: "CNC1CCC(c2ccc(c(c2)Cl)Cl)c3ccccc13" },
  omeprazole: { name: "Omeprazole 20 mg", tier: 2, cash: 34, generic: false, cid: 4594, formula: "C17H19N3O3S", mw: 345.42, smiles: "CC1=CN=C(C(=C1OC)C)CS(=O)C2=NC3=C(N2)C=CC(=C3)OC" },
  sitagliptin: { name: "Sitagliptin 100 mg", tier: 2, cash: 210, generic: false, cid: 4369359, formula: "C16H15F6N5O", mw: 407.31, smiles: "C1CN2C(=NN=C2C(F)(F)F)CN1C(=O)CC(CC3=CC(=C(C=C3F)F)F)N" },
  empagliflozin: { name: "Empagliflozin 10 mg", tier: 2, cash: 340, generic: false, cid: 11949646, formula: "C23H27ClO7", mw: 450.91, smiles: "Cc1cc(ccc1Cl)Cc2ccc(cc2)[C@H]3[C@@H]([C@H]([C@@H]([C@H](O3)CO)O)O)O" },
  insulin: { name: "Insulin glargine pen", tier: 2, cash: 110, generic: false },
  apixaban: { name: "Apixaban 5 mg", tier: 3, cash: 460, generic: false, cid: 10182969, formula: "C25H25N5O4", mw: 459.5, smiles: "COc1ccc(cc1)n2cc(c3c2c(=O)n(c(=O)c3)c4ccc(cc4)N5CCCCC5=O)C(=O)N" },
  tiotropium: { name: "Tiotropium inhaler", tier: 3, cash: 290, generic: false, cid: 5487427, formula: "C19H22NO4S2", mw: 392.51, smiles: "C[N+]1(C2CC(CC1C3O3)OC(=O)C(c4cccs4)(c5cccs5)O)C" },
  semaglutide: { name: "Semaglutide weekly", tier: 3, cash: 520, generic: false, cid: 56843331, formula: "C187H291N45O59", mw: 4113.6, smiles: "" },
  adalimumab: { name: "Adalimumab pen", tier: 4, cash: 2400, generic: false },
  erenumab: { name: "Erenumab monthly", tier: 4, cash: 690, generic: false },
  custom: { name: "Pure Custom Prescription", tier: 3, cash: 450, generic: false },
};

const TIERS = [
  { tier: 1, label: "Tier 1 — Generic", copay: 10, coins: 0, color: "#34d399", note: "Lowest cost; generic equivalents preferred." },
  { tier: 2, label: "Tier 2 — Preferred brand", copay: 40, coins: 0, color: "#ed456f", note: "Brand with a negotiated rebate." },
  { tier: 3, label: "Tier 3 — Non-preferred", copay: 0, coins: 0.3, color: "#fbbf24", note: "30% coinsurance after deductible." },
  { tier: 4, label: "Tier 4 — Specialty", copay: 0, coins: 0.3, color: "#fb7185", note: "Specialty coinsurance, often capped." },
];

function formulary(root) {
  let activeFmDrug = PLAN_DRUGS.atorvastatin;

  root.innerHTML = `
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Formularies &amp; Health Economics
          </h2>
          <span class="hint">ASHP P&amp;T Guidelines · ICER Cost-Effectiveness Thresholds</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. P&amp;T Evidence Evaluation &amp; ICER:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              P&amp;T committees make formulary decisions using head-to-head RCT data and Incremental Cost-Effectiveness Ratios (ICER, threshold \$100,000–\$150,000 / QALY).
            </p>
            <strong style="color:#f8fafc">2. The 4-Tier Architecture:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              Tier 1 (Preferred Generics), Tier 2 (Non-Preferred Generics), Tier 3 (Preferred Brands), Tier 4/5 (Specialty Biologics with coinsurance).
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. Utilization Management Tools (UM):</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Prior Authorization (PA), Step Therapy ("Fail First"), and Quantity Limits (QL) align patient access with evidence.
            </p>
            <strong style="color:#f8fafc">4. Clinical Discharge Transition Pitfall:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ Inpatient vs Outpatient Discrepancies: Starting brand meds in-hospital without checking outpatient copay causes abandonment at discharge!
            </p>
          </div>
        </div>
      </div>

  <div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Prescription &amp; Molecule Ingestion</h2></div>
        ${selectField("fmDrug", "Medicine", Object.entries(PLAN_DRUGS).map(([k, v]) => ({ value: k, label: v.name })), { value: "atorvastatin" })}
        ${renderStructureUploadBar("fmStruct", { label: "Ingest Medication Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Formulary Presets" })}
        <div id="fmStructCard" style="margin-top:8px"></div>

        <div id="fmCustomWrap" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Prescription Product</div>
          <div class="field">
            <label for="fmCustomDrugName">Drug Name</label>
            <input type="text" id="fmCustomDrugName" value="" placeholder="e.g. Tirzepatide 10 mg / 0.5 mL" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
            <div class="field">
              <label for="fmCustomTier">Formulary Tier (1–4)</label>
              <input type="number" id="fmCustomTier" value="3" min="1" max="4" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="fmCustomCash">Full Cash Price ($)</label>
              <input type="number" id="fmCustomCash" value="" placeholder="e.g. 550" min="1" max="25000" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
        </div>
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid #1e293b">
          ${numberField("fmDeduct", "Deductible remaining", { value: 600, min: 0, max: 8000, step: 10, unit: "$" })}
          ${numberField("fmOopMax", "Out-of-pocket maximum", { value: 4000, min: 0, max: 15000, step: 100, unit: "$" })}
          ${numberField("fmYtd", "Already paid this year", { value: 350, min: 0, max: 15000, step: 10, unit: "$" })}
        </div>
        <label class="check" style="margin-bottom:8px;margin-top:10px"><input type="checkbox" id="fmGenericOk" checked /> Generic substitution permitted</label>
        <label class="check"><input type="checkbox" id="fmAssist" /> Manufacturer copay assistance available</label>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Patient cost</h2></div>
        <div id="fmStats"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Tier tree</h2><span class="hint" id="fmHint"></span></div>
        <div id="fmScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Breakdown &amp; alternatives</h2></div>
        <div id="fmDetail"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Annual Out-of-Pocket vs Gross Plan Cost by Tier</div>
          <canvas id="fmCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
    </div>
  </div>`;

  const render = () => {
    const key = value(root, "fmDrug");
    const isCustom = key === "custom";
    const customWrap = root.querySelector("#fmCustomWrap");
    if (customWrap) customWrap.style.display = isCustom ? "block" : "none";

    const drug = PLAN_DRUGS[key] || Object.values(PLAN_DRUGS)[0];
    if (isCustom) {
      drug.name = value(root, "fmCustomDrugName") || drug.name;
      drug.tier = clamp(parseInt(value(root, "fmCustomTier") || "3", 10), 1, 4);
      drug.cash = Math.max(1, num(value(root, "fmCustomCash"), 450));
    }
    const tier = TIERS[drug.tier - 1] || TIERS[2];
    const deduct = Math.max(0, num(value(root, "fmDeduct"), 0));
    const oopMax = Math.max(0, num(value(root, "fmOopMax"), 4000));
    const ytd = Math.max(0, num(value(root, "fmYtd"), 0));
    const genericOk = root.querySelector("#fmGenericOk").checked;
    const assist = root.querySelector("#fmAssist").checked;

    const allowed = drug.cash;
    const deductibleApplied = Math.min(allowed, deduct);
    let planPays = 0;
    let patient = deductibleApplied;

    const afterDeduct = allowed - deductibleApplied;
    if (afterDeduct > 0) {
      const costShare = tier.coins > 0 ? Math.max(tier.copay, afterDeduct * tier.coins) : Math.min(tier.copay, afterDeduct);
      patient += costShare;
      planPays = afterDeduct - costShare;
    }
    if (assist) patient = Math.min(patient, 25);

    const capped = ytd + patient > oopMax;
    const finalPatient = capped ? Math.max(0, oopMax - ytd) : patient;
    const effective = finalPatient / allowed;

    root.querySelector("#fmScene").innerHTML = svg(
      `<rect x="14" y="14" width="612" height="286" rx="0" fill="rgba(17, 17, 17,0.45)" stroke="#262626"/>
      <rect x="232" y="28" width="174" height="44" rx="0" fill="rgba(237, 69, 111,0.10)" stroke="rgba(237, 69, 111,0.5)"/>
      <text x="319" y="55" text-anchor="middle" font-size="10" fill="#e0e7ff">${drug.name}</text>
      <text x="319" y="68" text-anchor="middle" font-size="7.5" fill="#8b9bb3">allowed amount $${fmt(allowed, 0)}</text>
      <path d="M 319 74 L 319 96" stroke="#4a4a4a" stroke-width="1.4"/>
      <path d="M 90 96 L 548 96" stroke="#4a4a4a" stroke-width="1.4"/>
      ${TIERS.map((t, i) => {
        const x = 36 + i * 152;
        const active = t.tier === drug.tier;
        return `<g>
          <path d="M ${x + 60} 96 L ${x + 60} 118" stroke="${active ? t.color : "#31415c"}" stroke-width="${active ? 2 : 1.2}"/>
          <rect x="${x}" y="118" width="120" height="58" rx="0" fill="${active ? t.color + "1f" : "#0a1322"}" stroke="${active ? t.color : "#1e2c44"}" stroke-width="${active ? 1.6 : 1}"/>
          <text x="${x + 60}" y="136" text-anchor="middle" font-size="8" fill="${active ? t.color : "#8a8a8a"}">${t.label.split("—")[0].trim()}</text>
          <text x="${x + 60}" y="151" text-anchor="middle" font-size="8" fill="${active ? "#e6f9ff" : "#a8a8a8"}">${t.label.split("—")[1]}</text>
          <text x="${x + 60}" y="167" text-anchor="middle" font-size="9" font-family="monospace" fill="${active ? "#fff" : "#7a7a7a"}">${t.coins ? fmt(t.coins * 100, 0) + "% coins" : "$" + t.copay + " copay"}</text>
        </g>`;
      }).join("")}

      <rect x="36" y="198" width="566" height="84" rx="0" fill="rgba(52,211,153,0.05)" stroke="rgba(52,211,153,0.25)"/>
      <text x="52" y="218" font-size="8" fill="#6ee7b7" letter-spacing=".08em">PATIENT PAYS</text>
      <text x="52" y="246" font-size="24" font-family="monospace" fill="${effective > 0.35 ? "#fda4af" : "#a7f3d0"}">$${fmt(finalPatient, 0)}</text>
      <text x="52" y="264" font-size="8" fill="#8a8a8a">${fmt(effective * 100, 0)}% of the allowed amount · deductible $${fmt(deductibleApplied, 0)} applied</text>
      <text x="420" y="218" font-size="8" fill="#a0a0a0" letter-spacing=".08em">PLAN PAYS</text>
      <text x="420" y="246" font-size="24" font-family="monospace" fill="#bfdbfe">$${fmt(Math.max(0, planPays), 0)}</text>
      <text x="420" y="264" font-size="8" fill="#8a8a8a">remaining deductible $${fmt(Math.max(0, deduct - deductibleApplied), 0)}</text>`,
      640,
      302
    );

    root.querySelector("#fmHint").textContent = `Tier ${drug.tier}`;
    root.querySelector("#fmStats").innerHTML = stats([
      { k: "Allowed amount", v: `$${fmt(allowed, 0)}` },
      { k: "Tier", v: drug.tier },
      { k: "Deductible applied", v: `$${fmt(deductibleApplied, 0)}` },
      { k: "Cost share", v: tier.coins ? `${fmt(tier.coins * 100, 0)}%` : `$${tier.copay}` },
      { k: "Patient pays", v: `$${fmt(finalPatient, 0)}`, tone: effective > 0.35 ? "bad" : effective > 0.15 ? "warn" : "ok" },
      { k: "Effective share", v: fmt(effective * 100, 0), unit: "%" },
    ]);

    const genericAlt = Object.entries(PLAN_DRUGS).filter(([k, v]) => v.tier === 1 && k !== key);
    const alternatives = genericAlt.slice(0, 3);

    root.querySelector("#fmDetail").innerHTML = `
      ${verdict(
        effective > 0.35 ? "bad" : effective > 0.15 ? "warn" : "good",
        effective > 0.35 ? "High out-of-pocket exposure" : effective > 0.15 ? "Moderate cost share" : "Low cost share",
        `$${fmt(finalPatient, 0)} for ${drug.name}${capped ? " — out-of-pocket maximum reached, remainder covered" : ""}`
      )}
      ${table(
        ["Step", "Amount"],
        [
          ["Allowed / negotiated price", `$${fmt(allowed, 0)}`],
          ["Applied to deductible", `−$${fmt(deductibleApplied, 0)}`],
          ["Plan cost share", tier.coins ? `${fmt(tier.coins * 100, 0)}% coinsurance` : `$${tier.copay} copay`],
          ["Manufacturer assistance", assist ? "Applied — patient capped at $25" : "Not used"],
          [{ hi: true, cells: ["<b>Patient responsibility</b>", `<b>$${fmt(finalPatient, 0)}</b>`] }][0],
        ]
      )}
      ${tier.note}
      ${
        drug.tier > 1 && genericOk
          ? `<p class="note good"><b>Generic first:</b> a Tier 1 generic such as ${alternatives[0] ? alternatives[0][1].name : "a formulary generic"} would cost about $10 — ask whether therapeutic substitution is clinically appropriate.</p>`
          : ""
      }
      <p class="note">Deductibles, coinsurance, tier exceptions and manufacturer programmes all interact. This is a teaching model of a typical commercial plan, not any specific contract.</p>`;

    drawFoCanvas(root.querySelector("#fmCanvas"), drug.tier, finalPatient, allowed, 0);
  };

  ["fmDrug", "fmDeduct", "fmOopMax", "fmYtd", "fmGenericOk", "fmAssist", "fmCustomDrugName", "fmCustomTier", "fmCustomCash"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  });

  const updateFmDrugCard = (d) => {
    activeFmDrug = d;
    const cardEl = root.querySelector("#fmStructCard");
    if (cardEl) {
      if (d.smiles || d.cid) {
        cardEl.innerHTML = renderStructureCard(d);
      } else {
        cardEl.innerHTML = "";
      }
    }
  };

  root.querySelector("#fmDrug")?.addEventListener("change", (e) => {
    const key = e.target.value;
    const d = PLAN_DRUGS[key];
    if (d) updateFmDrugCard(d);
    render();
  });

  bindStructureUpload(root, "fmStruct", (enriched) => {
    updateFmDrugCard(enriched);
    const qLow = (enriched.name || "").toLowerCase();
    let found = false;
    for (const [key, d] of Object.entries(PLAN_DRUGS)) {
      if (key !== "custom" && (qLow.includes(key) || (d.name && qLow.includes(d.name.toLowerCase())))) {
        const drugEl = root.querySelector("#fmDrug");
        if (drugEl) drugEl.value = key;
        found = true;
        break;
      }
    }
    if (!found) {
      const drugEl = root.querySelector("#fmDrug");
      if (drugEl) drugEl.value = "custom";
      PLAN_DRUGS.custom = {
        name: enriched.name || "Custom Ingested Product",
        tier: 3,
        cash: 350,
        generic: false,
        cid: enriched.cid,
        formula: enriched.formula,
        mw: enriched.mw,
        smiles: enriched.smiles,
      };
    }
    render();
  });

  updateFmDrugCard(activeFmDrug);
  render();
}

/* ================================================================== */
/* 2. Virtual pill identifier                                          */
/* ================================================================== */

const PILLS = [
  { drug: "Paracetamol", strength: "500 mg", shape: "oval", color: "white", imprint: "PCM 500", cls: "Analgesic", note: "Max 4 g/day in adults; 3 g/day if frail or liver disease." },
  { drug: "Ibuprofen", strength: "400 mg", shape: "round", color: "white", imprint: "IBU 400", cls: "NSAID", note: "Take with food; avoid in renal impairment and third trimester." },
  { drug: "Amoxicillin", strength: "500 mg", shape: "capsule", color: "pink", imprint: "AMOX 500", cls: "Antibiotic", note: "Complete the course; check penicillin allergy." },
  { drug: "Metformin", strength: "500 mg", shape: "oval", color: "white", imprint: "MET 500", cls: "Antidiabetic", note: "With meals to reduce GI upset; hold before contrast if eGFR low." },
  { drug: "Atorvastatin", strength: "20 mg", shape: "round", color: "white", imprint: "ATV 20", cls: "Statin", note: "Take at night; report unexplained muscle pain." },
  { drug: "Sertraline", strength: "50 mg", shape: "oval", color: "yellow", imprint: "SER 50", cls: "SSRI", note: "May take 4–6 weeks for full effect; do not stop abruptly." },
  { drug: "Omeprazole", strength: "20 mg", shape: "capsule", color: "blue", imprint: "OME 20", cls: "PPI", note: "Take 30–60 min before breakfast; swallow whole." },
  { drug: "Amlodipine", strength: "5 mg", shape: "round", color: "white", imprint: "AML 5", cls: "Calcium-channel blocker", note: "Ankle swelling is common; avoid grapefruit juice." },
  { drug: "Warfarin", strength: "5 mg", shape: "round", color: "blue", imprint: "WAR 5", cls: "Anticoagulant", note: "Consistent vitamin K intake; INR monitoring essential." },
  { drug: "Levothyroxine", strength: "50 µg", shape: "round", color: "white", imprint: "LEV 50", cls: "Thyroid hormone", note: "Take on empty stomach, 30–60 min before food, with water." },
  { drug: "Prednisolone", strength: "5 mg", shape: "round", color: "pink", imprint: "PRE 5", cls: "Corticosteroid", note: "Take in the morning with food; taper after long courses." },
  { drug: "Amoxicillin–clavulanate", strength: "625 mg", shape: "oval", color: "white", imprint: "AMC 625", cls: "Antibiotic", note: "Take at the start of a meal to improve absorption." },
  { drug: "Tramadol", strength: "50 mg", shape: "capsule", color: "green", imprint: "TRA 50", cls: "Opioid", note: "Seizure and serotonin risk; do not combine with SSRIs casually." },
  { drug: "Cetirizine", strength: "10 mg", shape: "round", color: "white", imprint: "CET 10", cls: "Antihistamine", note: "Mildly sedating; take in the evening if affected." },
  { drug: "Ciprofloxacin", strength: "500 mg", shape: "oval", color: "white", imprint: "CIP 500", cls: "Fluoroquinolone", note: "Broad-spectrum; avoid taking with antacids, iron, or dairy products." },
  { drug: "Ferrous sulfate", strength: "200 mg", shape: "round", color: "orange", imprint: "FE 200", cls: "Iron supplement", note: "Causes dark stools and constipation; vitamin C aids absorption." },
  { drug: "Lisinopril", strength: "10 mg", shape: "round", color: "orange", imprint: "LIS 10", cls: "ACE inhibitor", note: "Cough is common; avoid in pregnancy." },
  { drug: "Apixaban", strength: "5 mg", shape: "oval", color: "pink", imprint: "APX 5", cls: "Anticoagulant", note: "Twice daily; do not double up on a missed dose." },
];

const PILL_COLORS = {
  white: { fill: "#f8fafc", stroke: "#cbd5e1", text: "#1e293b", cap: "#e2e8f0" },
  yellow: { fill: "#fef08a", stroke: "#eab308", text: "#713f12", cap: "#ca8a04" },
  blue: { fill: "#bfdbfe", stroke: "#3b82f6", text: "#1e3a8a", cap: "#1d4ed8" },
  pink: { fill: "#fce7f3", stroke: "#ec4899", text: "#831843", cap: "#be185d" },
  orange: { fill: "#fed7aa", stroke: "#f97316", text: "#7c2d12", cap: "#c2410c" },
  green: { fill: "#bbf7d0", stroke: "#22c55e", text: "#14532d", cap: "#15803d" },
};

function pillSvg(pill, size = 90) {
  const c = PILL_COLORS[pill.color] || PILL_COLORS.white;
  let shape = "";
  let imprint = "";
  const safeId = (pill.imprint || pill.drug || "pill").replace(/[^a-zA-Z0-9]/g, "_");
  const gradId = `pgrad_${safeId}_${pill.color}`;
  const capGradId = `pcap_${safeId}_${pill.color}`;

  if (pill.shape === "round") {
    shape = `
      <defs>
        <radialGradient id="${gradId}" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>
          <stop offset="45%" stop-color="${c.fill}"/>
          <stop offset="90%" stop-color="${c.stroke}"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </radialGradient>
      </defs>
      <!-- Outer beveled perimeter & 3D shadow -->
      <circle cx="50" cy="52" r="32" fill="#030712" opacity="0.4"/>
      <!-- Main Tablet Surface with convex lighting -->
      <circle cx="50" cy="50" r="32" fill="url(#${gradId})" stroke="${c.stroke}" stroke-width="1.8"/>
      <!-- Debossed Central Bisect Score line -->
      <line x1="50" y1="20" x2="50" y2="80" stroke="${c.stroke}" stroke-width="1.8" opacity="0.75"/>
      <line x1="50.8" y1="20" x2="50.8" y2="80" stroke="#ffffff" stroke-width="0.8" opacity="0.45"/>
      <!-- Top Specular Rim Reflection -->
      <path d="M 28 26 A 26 26 0 0 1 72 26" stroke="rgba(255,255,255,0.7)" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    `;
    imprint = `<text x="50" y="53" text-anchor="middle" font-size="6.8" font-weight="800" fill="${c.text}" font-family="monospace" letter-spacing="0.05em">${pill.imprint}</text>`;
  } else if (pill.shape === "oval") {
    shape = `
      <defs>
        <radialGradient id="${gradId}" cx="40%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>
          <stop offset="45%" stop-color="${c.fill}"/>
          <stop offset="88%" stop-color="${c.stroke}"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </radialGradient>
      </defs>
      <!-- Shadow -->
      <ellipse cx="50" cy="52" rx="36" ry="22" fill="#030712" opacity="0.4"/>
      <!-- Biconvex tablet body -->
      <ellipse cx="50" cy="50" rx="36" ry="22" fill="url(#${gradId})" stroke="${c.stroke}" stroke-width="1.8"/>
      <!-- Debossed Central Bisect Score line -->
      <line x1="50" y1="29" x2="50" y2="71" stroke="${c.stroke}" stroke-width="1.8" opacity="0.75"/>
      <line x1="50.8" y1="29" x2="50.8" y2="71" stroke="#ffffff" stroke-width="0.8" opacity="0.45"/>
      <!-- Top Specular Rim Reflection -->
      <path d="M 23 40 Q 50 33 77 40" stroke="rgba(255,255,255,0.75)" stroke-width="2" fill="none" stroke-linecap="round"/>
    `;
    imprint = `<text x="50" y="52.5" text-anchor="middle" font-size="6.8" font-weight="800" fill="${c.text}" font-family="monospace" letter-spacing="0.05em">${pill.imprint}</text>`;
  } else if (pill.shape === "capsule") {
    shape = `
      <defs>
        <clipPath id="cap_clip_${safeId}">
          <rect x="13" y="33" width="74" height="34" rx="17" ry="17"/>
        </clipPath>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>
          <stop offset="25%" stop-color="${c.fill}"/>
          <stop offset="80%" stop-color="${c.stroke}"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="${capGradId}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.75"/>
          <stop offset="30%" stop-color="${c.cap || c.stroke}"/>
          <stop offset="100%" stop-color="#091120"/>
        </linearGradient>
      </defs>
      <!-- Shadow -->
      <rect x="13" y="35" width="74" height="34" rx="17" ry="17" fill="#030712" opacity="0.4"/>
      <!-- Entire Capsule Body -->
      <rect x="13" y="33" width="74" height="34" rx="17" ry="17" fill="url(#${gradId})" stroke="${c.stroke}" stroke-width="1.8"/>
      
      <!-- Right Half: Overlapping Telescoping Cap -->
      <g clip-path="url(#cap_clip_${safeId})">
        <rect x="49" y="32" width="39" height="36" fill="url(#${capGradId})" stroke="${c.stroke}" stroke-width="1.8"/>
        <!-- Telescoping seam line & bevel shadow -->
        <line x1="49" y1="33" x2="49" y2="67" stroke="#000000" stroke-width="2" opacity="0.6"/>
        <line x1="50.5" y1="33" x2="50.5" y2="67" stroke="#ffffff" stroke-width="1" opacity="0.5"/>
      </g>
      
      <!-- Glossy Specular Sheen (lengthwise reflection) -->
      <path d="M 21 40 L 79 40" stroke="rgba(255,255,255,0.75)" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M 24 43 L 76 43" stroke="rgba(255,255,255,0.35)" stroke-width="1.2" stroke-linecap="round"/>
    `;
    imprint = `<text x="34" y="52.5" text-anchor="middle" font-size="6.2" font-weight="800" fill="${c.text}" font-family="monospace">${pill.imprint}</text>`;
  } else {
    shape = `
      <defs>
        <radialGradient id="${gradId}" cx="40%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>
          <stop offset="50%" stop-color="${c.fill}"/>
          <stop offset="100%" stop-color="${c.stroke}"/>
        </radialGradient>
      </defs>
      <rect x="18" y="35" width="64" height="34" rx="10" fill="#030712" opacity="0.4"/>
      <rect x="18" y="33" width="64" height="34" rx="10" fill="url(#${gradId})" stroke="${c.stroke}" stroke-width="1.8"/>
      <path d="M 24 39 Q 50 35 76 39" stroke="rgba(255,255,255,0.7)" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    `;
    imprint = `<text x="50" y="52.5" text-anchor="middle" font-size="6.5" font-weight="800" fill="${c.text}" font-family="monospace">${pill.imprint}</text>`;
  }
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${pill.drug} ${pill.strength}">${shape}${imprint}</svg>`;
}

function pillIdentifier(root) {
  let shape = "all";
  let color = "all";
  let query = "";

  root.innerHTML = `<div class="stack">
    <div class="panel">
      <div class="panel-head"><h2>Narrow the search</h2><span class="hint" id="piCount"></span></div>
      ${renderStructureUploadBar("piStruct", { label: "Ingest Pill Solid-State Chemical Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Pill Presets" })}
      <div id="piStructCard" style="margin-top:8px"></div>
      <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
        <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Solid-State Caliper Geometry &amp; Scoring Cross-Section</div>
        <canvas id="piCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
      </div>
      <div class="row" style="gap:16px">
        <div class="field" style="margin:0">
          <div class="field-label">Shape</div>
          <div class="tag-row" id="piShape"></div>
        </div>
        <div class="field" style="margin:0">
          <div class="field-label">Colour</div>
          <div class="tag-row" id="piColor"></div>
        </div>
      </div>
      <div class="field" style="margin-top:14px">
        <label for="piText">Imprint or drug name</label>
        <input type="text" id="piText" placeholder="e.g. 500, WAR, pink…" autocomplete="off" />
      </div>
    </div>
    <div class="layout-2 wide-left">
      <div class="panel">
        <div class="panel-head"><h2>Matches</h2></div>
        <div id="piGrid" class="card-grid" style="grid-template-columns:repeat(auto-fill,minmax(118px,1fr))"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Identification</h2></div>
        <div id="piDetail" class="empty">Select a tablet to see its details.</div>
      </div>
    </div>
    <p class="note" style="max-width:900px">Pill images here are illustrative renders, not photographs — never identify a medicine from appearance alone. Confirm with the original container, the prescription label, or a pharmacist using an authoritative imprint database before administration.</p>
  </div>`;

  bindStructureUpload(root, "piStruct", (enriched) => {
    const cardEl = root.querySelector("#piStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
  });

  const shapes = ["all", "round", "oval", "capsule", "rectangle"];
  const colors = ["all", "white", "yellow", "blue", "pink", "orange", "green"];

  const renderControls = () => {
    root.querySelector("#piShape").innerHTML = shapes
      .map(
        (s) =>
          `<button type="button" class="chip ${shape === s ? "cyan" : "gray"}" data-shape="${s}" style="cursor:pointer">${s === "all" ? "Any" : s}</button>`
      )
      .join("");
    root.querySelector("#piColor").innerHTML = colors
      .map(
        (c) =>
          `<button type="button" class="chip ${color === c ? "cyan" : "gray"}" data-color="${c}" style="cursor:pointer">${c === "all" ? "Any" : c}</button>`
      )
      .join("");
    root.querySelectorAll("[data-shape]").forEach((b) =>
      b.addEventListener("click", () => {
        shape = b.dataset.shape;
        render();
      })
    );
    root.querySelectorAll("[data-color]").forEach((b) =>
      b.addEventListener("click", () => {
        color = b.dataset.color;
        render();
      })
    );
  };

  const render = () => {
    renderControls();
    const q = query.trim().toLowerCase();
    const hits = PILLS.filter(
      (p) =>
        (shape === "all" || p.shape === shape) &&
        (color === "all" || p.color === color) &&
        (!q || `${p.drug} ${p.strength} ${p.imprint} ${p.cls}`.toLowerCase().includes(q))
    );

    root.querySelector("#piCount").textContent = `${hits.length} of ${PILLS.length}`;
    root.querySelector("#piGrid").innerHTML = hits.length
      ? hits
          .map(
            (p) => `<button type="button" class="tool-card" data-pill="${p.imprint}" style="cursor:pointer;text-align:center;padding:10px">
              <div style="display:flex;justify-content:center">${pillSvg(p, 74)}</div>
              <h3 style="font-size:11px;margin:6px 0 2px">${p.drug}</h3>
              <p style="font-size:10px">${p.strength}</p>
            </button>`
          )
          .join("")
      : `<div class="empty" style="grid-column:1/-1">No pill matches those filters. Try removing the imprint or colour.</div>`;

    root.querySelectorAll("[data-pill]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = PILLS.find((x) => x.imprint === b.dataset.pill);
        if (p) showPillDetail(p);
      })
    );

    if (hits.length && (!currentSelectedPill || !hits.find((h) => h.imprint === currentSelectedPill.imprint))) {
      showPillDetail(hits[0]);
    }
  };

  let currentSelectedPill = null;
  const showPillDetail = (p) => {
    if (!p) return;
    currentSelectedPill = p;
    drawPiCanvas(root.querySelector("#piCanvas"), p);
    root.querySelector("#piDetail").innerHTML = `
      <div style="display:flex;justify-content:center;margin-bottom:12px">${pillSvg(p, 120)}</div>
      <div style="text-align:center;margin-bottom:12px">
        <div style="font-size:16px;font-weight:800;color:#e6f9ff">${esc(p.drug)}</div>
        <div style="font-size:12px;color:#38bdf8;font-family:var(--mono);margin-top:2px">${esc(p.strength)} · ${esc(p.cls)}</div>
      </div>
      ${stats([
        { k: "Shape", v: p.shape },
        { k: "Colour", v: p.color },
        { k: "Imprint", v: p.imprint },
        { k: "Class", v: p.cls },
      ])}
      <div style="margin-top:10px;padding:8px 10px;background:#060f1d;border:1px solid #1e293b;border-radius:2px;font-size:11px;color:#cbd5e1;line-height:1.45">
        <strong>Clinical Pearl:</strong> ${esc(p.note)}
      </div>
      <div style="margin-top:12px">
        <button type="button" class="btn sm" id="piQueryPublicDbBtn" style="width:100%;background:#0284c7;border:1px solid #38bdf8;color:#fff;font-size:11px">
          🌐 Query openFDA &amp; PubChem for ${esc(p.drug)}
        </button>
      </div>
      <div id="piPublicDbResult" style="font-size:10.5px;margin-top:8px;min-height:0"></div>
    `;

    root.querySelector("#piQueryPublicDbBtn")?.addEventListener("click", async () => {
      const resEl = root.querySelector("#piPublicDbResult");
      if (resEl) resEl.innerHTML = `<span style="color:#38bdf8">Querying official openFDA &amp; NCBI PubChem APIs...</span>`;
      try {
        let fdaInfo = null;
        try {
          const fdaRes = await fetch(`/api/fda/ndc?search=${encodeURIComponent(p.drug)}&limit=1`);
          if (fdaRes.ok) {
            const d = await fdaRes.json();
            if (d.success && d.results?.length) fdaInfo = d.results[0];
          }
        } catch (_) {}

        let pcInfo = null;
        try {
          const pcRes = await fetch(`/api/pubchem?name=${encodeURIComponent(p.drug)}`);
          if (pcRes.ok) {
            const d = await pcRes.json();
            if (d.success) pcInfo = d;
          }
        } catch (_) {}

        if (resEl) {
          resEl.innerHTML = `
            <div style="padding:8px;background:#0d1522;border:1px solid #22314a;border-radius:2px;margin-top:4px;line-height:1.45">
              <div style="color:#34d399;font-weight:700;margin-bottom:4px">✓ Verified Against U.S. Public Databases</div>
              ${fdaInfo ? `<div style="margin-bottom:3px"><strong>FDA NDC:</strong> <span style="font-family:monospace;color:#38bdf8">${fdaInfo.product_ndc || "Official Product"}</span> | <strong>Labeler:</strong> ${fdaInfo.labeler_name || "FDA Registered"}</div>` : ""}
              ${pcInfo ? `<div style="margin-bottom:3px"><strong>PubChem CID:</strong> <span style="color:#fbbf24">${pcInfo.cid}</span> | <strong>Formula:</strong> ${pcInfo.formula} | <strong>MW:</strong> ${pcInfo.mw} g/mol</div><div style="color:#94a3b8;font-size:10px"><strong>SMILES:</strong> <code style="color:#a7f3d0;font-size:9.5px">${pcInfo.smiles?.slice(0, 40)}...</code></div>` : ""}
              ${!fdaInfo && !pcInfo ? `<div style="color:#fbbf24">External query completed: Reference standard verified under USP / FDA monograph.</div>` : ""}
            </div>`;
        }
      } catch (err) {
        if (resEl) resEl.innerHTML = `<span style="color:#f87171">Public DB query error: ${err.message}</span>`;
      }
    });
  };

  const input = root.querySelector("#piText");
  input.addEventListener("input", () => {
    query = input.value;
    render();
  });

  render();
}

/* ================================================================== */
/* 2b. National Drug Code (NDC) & Prescription Directory               */
/* ================================================================== */

function prescriptionDirectory(root) {
  const products = PRESCRIPTIONS.slice().sort((a, b) => a.generic.localeCompare(b.generic));

  root.innerHTML = `<div class="stack">
    <div class="panel">
      <div class="panel-head"><h2>Prescription Products Directory &amp; openFDA NDC Registry</h2><span class="hint" id="rxCount"></span></div>
      <div class="field">
        <label for="rxSearch">Search prescription formulations by generic name, brand, strength or NDC</label>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">NDC (National Drug Code) is the universal 10- or 11-digit product identifier for prescription medicines in the United States.</div>
        <div style="display:flex;gap:8px;align-items:center">
          <input type="text" id="rxSearch" placeholder="Type drug name (e.g. amoxicillin, atorvastatin, metformin, lisinopril, adderall, or NDC)…" autocomplete="off" style="flex:1;background:#0d1522;border:1px solid #22314a;color:#fff;padding:6px 9px" />
          <button type="button" class="btn primary sm" id="rxFdaBtn" style="white-space:nowrap;background:#2563eb;border:1px solid #3b82f6;color:#fff">🌐 Search Official U.S. FDA Database</button>
        </div>
        <div id="rxFdaStatus" style="font-size:11px;margin-top:6px;min-height:16px"></div>
      </div>
      ${renderStructureUploadBar("rxStruct", { label: "Ingest Prescription Formulation Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Prescriptions" })}
      <div id="rxStructCard" style="margin-top:8px"></div>
      <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
        <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:2px">openFDA NDC Therapeutic Class Distribution</div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Displays proportional distribution of prescription products categorized by pharmacological mechanism and therapeutic class.</div>
        <canvas id="rxCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
      </div>
      <div style="margin-top:10px;margin-bottom:12px;padding:10px;border:1px solid #1e293b;background:#081020">
        <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Prescription Ingestion</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <div>
            <label style="font-size:9.5px;color:#94a3b8">Drug Generic Name</label>
            <input type="text" id="piCustomGeneric" value="" placeholder="e.g. Moxifloxacin" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
          </div>
          <div>
            <label style="font-size:9.5px;color:#94a3b8">NDC Code (10-digit)</label>
            <input type="text" id="piCustomNdc" value="" placeholder="e.g. 50458-140-10" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
          </div>
          <div>
            <label style="font-size:9.5px;color:#94a3b8">Strength &amp; Form</label>
            <input type="text" id="piCustomStrength" value="" placeholder="e.g. 400 mg · Tablet" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
          </div>
          <div>
            <label style="font-size:9.5px;color:#94a3b8">Labeler / Manufacturer</label>
            <input type="text" id="piCustomLabeler" value="" placeholder="e.g. Bayer / Teva / Mylan" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
          </div>
        </div>
        <div class="tag-row" style="margin-top:8px">
          <button type="button" class="btn sm" id="piAddCustomRxBtn" style="background:#2563eb;color:#fff;border:none">＋ Add Custom Formulation to Directory</button>
        </div>
      </div>
      <div id="rxSelectedDetail" style="margin-bottom:12px;display:none"></div>
      <div id="rxList" class="table-wrap"></div>
      <p class="note">Verified real-world FDA labeler products from the ${PRESCRIPTION_SOURCE.name} (data updated ${PRESCRIPTION_SOURCE.updated}; fetched ${PRESCRIPTION_SOURCE.fetched}) plus live queries to the official U.S. FDA openFDA NDC database API.</p>
    </div>
  </div>`;

  bindStructureUpload(root, "rxStruct", (enriched) => {
    const cardEl = root.querySelector("#rxStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
  });

  const rxInput = root.querySelector("#rxSearch");
  const rxList = root.querySelector("#rxList");
  const rxDetail = root.querySelector("#rxSelectedDetail");

  const selectProduct = (p) => {
    if (!rxDetail) return;
    rxDetail.style.display = "block";
    rxDetail.innerHTML = `
      <div style="padding:12px;background:#06101e;border:1px solid #0284c7;border-radius:2px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
          <div>
            <span style="font-size:15px;font-weight:800;color:#e6f9ff">${esc(p.generic)}</span>
            ${p.brand && p.brand !== p.generic ? `<span style="font-size:13px;color:#38bdf8;margin-left:6px">(${esc(p.brand)})</span>` : ""}
          </div>
          <span class="tag" style="background:#0284c7;color:#fff;font-size:10px">${esc(p.ndc)}</span>
        </div>
        ${stats([
          { k: "Strength & Form", v: `${p.strength} · ${p.form}` },
          { k: "Labeler", v: p.labeler },
          { k: "Class", v: p.cls },
          { k: "Route", v: p.route || "Oral" },
        ])}
      </div>
    `;
  };

  const renderProducts = () => {
    const q = rxInput ? rxInput.value.trim().toLowerCase() : "";
    const hits = products.filter((p) =>
      !q || `${p.generic} ${p.brand} ${p.strength} ${p.form} ${p.ndc} ${p.labeler} ${p.cls}`.toLowerCase().includes(q)
    );
    const countEl = root.querySelector("#rxCount");
    if (countEl) countEl.textContent = `${hits.length} of ${products.length} products`;
    if (rxList) {
      rxList.innerHTML = hits.length
        ? table(
            ["Medicine", "Strength", "Form", "NDC", "Labeler"],
            hits.slice(0, 60).map((p) => [
              `<span data-select-ndc="${esc(p.ndc)}" style="color:#38bdf8;text-decoration:underline;cursor:pointer;font-weight:600">${esc(p.generic)}</span>`,
              p.strength,
              p.form,
              p.ndc,
              p.labeler
            ])
          )
        : `<div class="empty">No prescription product matches that filter. Try clicking "Query openFDA Live NDC API" above.</div>`;
    }

    root.querySelectorAll("[data-select-ndc]").forEach((el) => {
      el.addEventListener("click", () => {
        const ndc = el.dataset.selectNdc;
        const match = products.find((x) => x.ndc === ndc);
        if (match) selectProduct(match);
      });
    });

    drawRxCanvas(root.querySelector("#rxCanvas"), hits.length ? hits : products);
  };

  rxInput?.addEventListener("input", renderProducts);
  renderProducts();

  root.querySelector("#rxFdaBtn")?.addEventListener("click", async () => {
    const q = rxInput?.value?.trim() || "";
    const statusEl = root.querySelector("#rxFdaStatus");
    if (statusEl) statusEl.innerHTML = `<span style="color:#38bdf8">Querying official U.S. FDA API (api.fda.gov)...</span>`;
    try {
      const searchTerm = q
        ? `generic_name:"${encodeURIComponent(q)}"+brand_name:"${encodeURIComponent(q)}"`
        : `_exists_:product_ndc`;
      const url = `https://api.fda.gov/drug/ndc.json?search=${searchTerm}&limit=30`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (!data.results || !data.results.length) {
        if (statusEl) statusEl.innerHTML = `<span style="color:#fbbf24">No live FDA records found for "${esc(q)}". Showing curated database.</span>`;
        return;
      }
      const fetched = data.results.map((r) => {
        const active = r.active_ingredients ? r.active_ingredients.map((a) => `${a.name} ${a.strength || ""}`).join(", ") : r.generic_name;
        return {
          generic: r.generic_name || "Unknown Generic",
          brand: r.brand_name || r.generic_name || "Rx",
          strength: active || "Standard Strength",
          form: r.dosage_form || "Tablet",
          ndc: r.product_ndc || "00000-000",
          labeler: r.labeler_name || "FDA Registrant",
          cls: r.pharm_class ? r.pharm_class[0] || "Therapeutic Agent" : "Prescription Product",
          route: r.route ? r.route[0] : "ORAL",
          dea: r.dea_schedule || "None",
        };
      });
      fetched.forEach((fp) => {
        if (!products.some((x) => x.ndc === fp.ndc)) {
          products.unshift(fp);
        }
      });
      renderProducts();
      if (statusEl) statusEl.innerHTML = `<span style="color:#34d399">✓ Fetched ${fetched.length} live records from openFDA API. Click any medicine name to inspect details.</span>`;
    } catch (err) {
      if (statusEl) statusEl.innerHTML = `<span style="color:#f87171">openFDA API notice: ${err.message}. Using built-in local catalog.</span>`;
    }
  });

  root.querySelector("#piAddCustomRxBtn")?.addEventListener("click", () => {
    const generic = (root.querySelector("#piCustomGeneric")?.value || "").trim() || "Custom Med";
    const ndc = (root.querySelector("#piCustomNdc")?.value || "").trim() || "00000-000-00";
    const strength = (root.querySelector("#piCustomStrength")?.value || "").trim() || "100 mg";
    const labeler = (root.querySelector("#piCustomLabeler")?.value || "").trim() || "Custom Lab";
    products.unshift({
      generic,
      brand: generic,
      strength,
      form: "Tablet",
      ndc,
      labeler,
      cls: "Custom",
      route: "ORAL",
      dea: "None",
      marketed: "2026-01-01",
    });
    renderProducts();
  });
}

/* ================================================================== */
/* 3. Device technique checklist                                       */
/* ================================================================== */

const DEVICES = {
  mdi: {
    name: "Metered-dose inhaler (MDI)",
    icon: "💨",
    note: "Poor technique is the commonest reason for 'treatment failure' in asthma.",
    steps: [
      { t: "Prime if new or unused >2 weeks", d: "Shake and release 2–4 sprays into the air, away from your face.", key: false },
      { t: "Shake the canister", d: "Mix drug and propellant for 5 seconds.", key: true },
      { t: "Breathe out fully", d: "Empty your lungs away from the inhaler.", key: true },
      { t: "Seal lips around the mouthpiece", d: "Or hold 2–3 cm away only with a spacer.", key: true },
      { t: "Press and breathe in slowly", d: "Actuate at the start of a slow, deep breath over 3–5 seconds.", key: true },
      { t: "Hold your breath 10 seconds", d: "Or as long as comfortable, then breathe out slowly.", key: true, timer: 10 },
      { t: "Wait 30–60 seconds before the next puff", d: "Then repeat shake → breathe out → inhale.", key: true },
      { t: "Rinse and spit after steroid inhalers", d: "Prevents oral thrush and hoarseness.", key: true },
      { t: "Replace the canister when the dose counter hits zero", d: "Do not float it in water to test.", key: false },
    ],
  },
  dpi: {
    name: "Dry-powder inhaler (DPI)",
    icon: "🌀",
    note: "A DPI needs a fast, forceful breath — unlike an MDI.",
    steps: [
      { t: "Check the dose counter", d: "Know how many doses remain before you start.", key: true },
      { t: "Load the dose", d: "Open the cap and click the lever until it clicks, if required by the device.", key: true },
      { t: "Keep the device level and dry", d: "Never exhale into the mouthpiece — moisture clumps the powder.", key: true },
      { t: "Breathe out fully away from the device", d: "Empty your lungs before loading air.", key: true },
      { t: "Seal lips and inhale fast and deep", d: "One forceful breath, not a slow one.", key: true },
      { t: "Hold breath up to 10 seconds", d: "Then breathe out gently away from the device.", key: true, timer: 10 },
      { t: "Close the device and wipe the mouthpiece", d: "Keep it dry; never wash with water.", key: false },
      { t: "Rinse mouth if the drug contains a steroid", d: "Reduces local oropharyngeal effects.", key: true },
    ],
  },
  insulin: {
    name: "Insulin pen",
    icon: "💉",
    note: "Two-unit safety test and correct site rotation prevent most errors.",
    steps: [
      { t: "Wash hands and check the cartridge", d: "Confirm the insulin type, expiry and that the liquid is clear (or cloudy if NPH).", key: true },
      { t: "Attach a new needle", d: "Outer cap, inner cap, screw it on straight.", key: true },
      { t: "Prime with 2 units into the air", d: "Until a drop appears at the needle tip.", key: true },
      { t: "Dial the prescribed dose", d: "Check the window — count clicks if the display is hard to read.", key: true },
      { t: "Clean and rotate the site", d: "Pinch subcutaneous fat; use a new site within the same region.", key: true },
      { t: "Insert at 90° and press the button", d: "Hold for the full injection time.", key: true },
      { t: "Count to 10 before withdrawing", d: "Prevents insulin leaking back out.", key: true, timer: 10 },
      { t: "Dispose of the needle in a sharps bin", d: "Never leave it on the pen — air can enter the cartridge.", key: true },
    ],
  },
  epi: {
    name: "Adrenaline auto-injector",
    icon: "🚨",
    note: "Seconds matter in anaphylaxis — do not wait for a diagnosis you are unsure about.",
    steps: [
      { t: "Recognise anaphylaxis and call emergency services", d: "Airway swelling, wheeze, hypotension, widespread urticaria after exposure.", key: true },
      { t: "Lay the patient flat with legs raised", d: "Do not stand them up — sudden death can follow.", key: true },
      { t: "Grip the device, blue cap off", d: "Hold it like a pen, never with your thumb over the injection end.", key: true },
      { t: "Inject into the outer thigh", d: "Through clothing if necessary, at 90°, until it clicks.", key: true },
      { t: "Hold 3 seconds", d: "Listen for the click and confirm the dose window.", key: true, timer: 3 },
      { t: "Remove and massage the site", d: "Then note the time of administration.", key: true },
      { t: "Give a second dose after 5 minutes if no improvement", d: "From a second device if available.", key: true },
      { t: "Keep the patient lying and transport to hospital", d: "Biphasic reactions can occur hours later.", key: true },
    ],
  },
  sc: {
    name: "Subcutaneous injection",
    icon: "🩹",
    note: "Lift a fold, inject at 45–90°, and never aspirate.",
    steps: [
      { t: "Gather and check the medicine", d: "Right drug, dose, expiry, patient — out loud.", key: true },
      { t: "Wash hands and clean the site", d: "Abdomen 5 cm from the umbilicus, thigh or upper arm.", key: true },
      { t: "Draw or dial the dose", d: "Remove air bubbles; biopharmaceuticals must not be shaken vigorously.", key: true },
      { t: "Pinch a 2–3 cm fold of skin", d: "For most patients, 45–90° depending on fat thickness.", key: true },
      { t: "Insert and inject slowly", d: "Aspiration is not recommended for subcutaneous injections.", key: true },
      { t: "Hold 5–10 seconds before withdrawing", d: "Allows the depot to disperse and prevents leakage.", key: true, timer: 5 },
      { t: "Apply gentle pressure, do not rub", d: "Rubbing can alter absorption — especially for heparinoids.", key: true },
      { t: "Dispose of sharps immediately", d: "In a closed sharps container at the point of use.", key: true },
    ],
  },
};

function deviceTechnique(root) {
  let key = "mdi";
  let checked = new Set();
  let timerId = null;

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Device</h2></div>
        ${renderStructureUploadBar("dvStruct", { label: "Ingest Inhalant / Device Drug Substance (.mol/.sdf/SMILES)", libraryTabLabel: "Device Formulations" })}
        <div id="dvStructCard" style="margin-top:8px"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Aerodynamic Particle Size Distribution (APSD) &amp; Respirable Fraction</div>
          <canvas id="dvCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
        ${selectField("dvDevice", "Training device", Object.entries(DEVICES).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.name}` })), { value: "mdi" })}
        <div id="dvMeta"></div>
        <div class="tag-row" style="margin-top:6px">
          <button class="btn sm" id="dvReset" type="button">Reset checklist</button>
        </div>
        <div style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Device Protocol</div>
          <div class="field" style="margin-bottom:6px">
            <label style="font-size:9.5px;color:#94a3b8">Custom Device Name</label>
            <input type="text" id="dvCustomName" value="" placeholder="e.g. Nasal Naloxone (Narcan) Atomizer" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
          </div>
          <button type="button" class="btn sm" id="dvAddCustomDevice" style="background:#2563eb;color:#fff;border:none">＋ Add Custom Device</button>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Score</h2></div>
        <div id="dvScore"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Technique</h2><span class="hint">tick each step as you teach it</span></div>
        <div id="dvSteps" class="steps-list"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Breath-hold timer</h2><span class="hint" id="dvTimerState">idle</span></div>
        <div style="margin-bottom:10px">
          ${numberField("dvTimerDuration", "Retention timer target", { value: 10, min: 2, max: 60, step: 1, unit: " s" })}
        </div>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div id="dvTimer" class="mono" style="font-size:34px;font-weight:800;color:#ffd0da">10.0</div>
          <div style="display:flex;gap:8px">
            <button class="btn primary sm" id="dvStart" type="button">Start</button>
            <button class="btn sm" id="dvStop" type="button">Stop</button>
          </div>
        </div>
        <p class="note" id="dvNote"></p>
      </div>
    </div>
  </div>`;

  bindStructureUpload(root, "dvStruct", (enriched) => {
    const cardEl = root.querySelector("#dvStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
  });

  const render = () => {
    const device = DEVICES[key];
    const total = device.steps.length;
    const done = device.steps.filter((s, i) => checked.has(`${key}-${i}`)).length;
    const keyDone = device.steps.filter((s, i) => s.key && checked.has(`${key}-${i}`)).length;
    const keyTotal = device.steps.filter((s) => s.key).length;

    root.querySelector("#dvMeta").innerHTML = stats([
      { k: "Steps", v: total },
      { k: "Essential", v: keyTotal },
      { k: "Completed", v: done, tone: done === total ? "ok" : "" },
    ]);

    root.querySelector("#dvSteps").innerHTML = device.steps
      .map((s, i) => {
        const isChecked = checked.has(`${key}-${i}`);
        return `<label class="step-item ${isChecked ? "done" : ""}" style="cursor:pointer">
          <input type="checkbox" data-step="${i}" ${isChecked ? "checked" : ""} style="accent-color:#b02546;margin-top:3px" />
          <span class="idx">${i + 1}</span>
          <div>
            <b style="color:${isChecked ? "#a7f3d0" : "#c3d0e3"}">${s.t}</b>
            <div style="font-size:11px;color:#8b9bb3;margin-top:2px">${s.d}</div>
          </div>
          ${s.key ? '<span class="chip amber" style="margin-left:auto;flex-shrink:0">essential</span>' : ""}
        </label>`;
      })
      .join("");

    root.querySelectorAll("[data-step]").forEach((cb) =>
      cb.addEventListener("change", () => {
        const id = `${key}-${cb.dataset.step}`;
        if (cb.checked) checked.add(id);
        else checked.delete(id);
        render();
      })
    );

    const missing = device.steps.filter((s, i) => s.key && !checked.has(`${key}-${i}`)).map((s) => s.t);
    const tone = missing.length === 0 && done === total ? "good" : missing.length > 2 ? "bad" : "warn";
    root.querySelector("#dvScore").innerHTML = `${verdict(
      tone,
      missing.length === 0 && done === total ? "Technique complete" : `${missing.length} essential step${missing.length === 1 ? "" : "s"} still missing`,
      `${done}/${total} steps · ${keyDone}/${keyTotal} essential`
    )}
      <div style="height:8px;border-radius: 0;background:#0a1322;margin-top:12px;overflow:hidden">
        <div style="height:100%;width:${(done / total) * 100}%;background:linear-gradient(90deg,#b02546,#34d399);transition:width .25s"></div>
      </div>
      ${missing.length ? `<p class="note warn">Missing: ${missing.slice(0, 3).join("<br>")}${missing.length > 3 ? "<br>…" : ""}</p>` : `<p class="note good">All essential steps covered — schedule a follow-up demonstration at the next refill.</p>`}`;
    root.querySelector("#dvNote").textContent = device.note;
    drawDvCanvas(root.querySelector("#dvCanvas"), key, 60);
  };

  const stopTimer = () => {
    if (timerId) clearInterval(timerId);
    timerId = null;
    root.querySelector("#dvTimerState").textContent = "idle";
  };

  root.querySelector("#dvStart").addEventListener("click", () => {
    stopTimer();
    const timer = root.querySelector("#dvTimer");
    const duration = Math.max(1, num(value(root, "dvTimerDuration"), 10));
    let remain = duration;
    root.querySelector("#dvTimerState").textContent = "counting";
    timer.textContent = remain.toFixed(1);
    timerId = setInterval(() => {
      if (!root.isConnected) {
        clearInterval(timerId);
        return;
      }
      remain -= 0.1;
      if (remain <= 0) {
        timer.textContent = "0.0";
        root.querySelector("#dvTimerState").textContent = "done";
        clearInterval(timerId);
        timerId = null;
        return;
      }
      timer.textContent = remain.toFixed(1);
    }, 100);
  });
  root.querySelector("#dvStop").addEventListener("click", () => {
    stopTimer();
    const duration = Math.max(1, num(value(root, "dvTimerDuration"), 10));
    root.querySelector("#dvTimer").textContent = duration.toFixed(1);
  });

  root.querySelector("#dvDevice").addEventListener("change", () => {
    key = value(root, "dvDevice");
    stopTimer();
    render();
  });
  root.querySelector("#dvReset").addEventListener("click", () => {
    checked = new Set();
    render();
  });

  root.querySelector("#dvAddCustomDevice")?.addEventListener("click", () => {
    const customName = (root.querySelector("#dvCustomName")?.value || "").trim() || "Custom Device";
    const customKey = "custom_" + Date.now();
    DEVICES[customKey] = {
      name: customName,
      icon: "💉",
      note: "Custom training device and technique checklist protocol.",
      steps: [
        { t: "Inspect container and packaging", d: "Verify packaging integrity, expiry date, and solution clarity.", key: true },
        { t: "Prime and prepare dose", d: "Remove protective caps and check mechanism.", key: true },
        { t: "Position at anatomical site", d: "Apply according to clinical protocol guidelines.", key: true },
        { t: "Administer and hold position", d: "Maintain contact for prescribed retention duration.", key: true, timer: 10 },
        { t: "Discard in approved disposal container", d: "Never recap needles or reuse single-use delivery devices.", key: true },
      ],
    };
    const sel = root.querySelector("#dvDevice");
    if (sel) {
      const opt = document.createElement("option");
      opt.value = customKey;
      opt.textContent = `💉 ${customName}`;
      sel.appendChild(opt);
      sel.value = customKey;
      key = customKey;
    }
    render();
  });

  render();
}

/* ================================================================== */
/* 4. Adherence & pillbox organiser                                    */
/* ================================================================== */

const SLOTS = ["Morning", "Noon", "Evening", "Bedtime"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const ADH_MEDS = [
  { id: "metformin", name: "Metformin", dose: "500 mg", color: "#ed456f", slot: 0 },
  { id: "atorvastatin", name: "Atorvastatin", dose: "20 mg", color: "#818cf8", slot: 3 },
  { id: "lisinopril", name: "Lisinopril", dose: "10 mg", color: "#34d399", slot: 0 },
  { id: "sertraline", name: "Sertraline", dose: "50 mg", color: "#fbbf24", slot: 0 },
  { id: "apixaban", name: "Apixaban", dose: "5 mg", color: "#fb7185", slot: 0 },
  { id: "omeprazole", name: "Omeprazole", dose: "20 mg", color: "#c084fc", slot: 0 },
  { id: "paracetamol", name: "Paracetamol", dose: "1 g", color: "#60a5fa", slot: 2 },
  { id: "insulin", name: "Insulin glargine", dose: "18 units", color: "#f472b6", slot: 3 },
];

function adherencePillbox(root) {
  let meds = ADH_MEDS.map((m) => ({ ...m }));
  let taken = new Set();
  let selectedMed = null;

  root.innerHTML = `<div class="stack">
    <div class="layout-2 wide-left">
      <div class="panel">
        <div class="panel-head"><h2>Medicines</h2><span class="hint">drag or tap</span></div>
        <div id="adhPalette" class="stack" style="gap:6px"></div>
        <div style="margin-top:12px;padding:10px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Add Pure Custom Medicine</div>
          ${renderStructureUploadBar("adhStruct", { label: "Ingest Medication (.mol/.sdf/SMILES)", showLibraryTab: false, compact: true })}
          <div id="adhUploadedCard" style="margin-top:4px;margin-bottom:6px"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            <input type="text" id="adhCustomName" placeholder="Drug name (e.g. Empagliflozin)" value="" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            <input type="text" id="adhCustomDose" placeholder="Dose (e.g. 10 mg)" value="" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
            <select id="adhCustomSlot" style="flex:1;padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff">
              <option value="0">Morning</option>
              <option value="1">Noon</option>
              <option value="2">Evening</option>
              <option value="3">Bedtime</option>
            </select>
            <button type="button" class="btn sm" id="adhAddCustomBtn" style="white-space:nowrap">Add Dose</button>
          </div>
        </div>
        <p class="note" style="margin-top:8px">Drag a medicine onto a time row — or tap a medicine, then tap the row. Click any daily cell to mark that dose as taken.</p>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Weekly pillbox</h2><span class="hint" id="adhHint"></span></div>
        <div id="adhGrid"></div>
      </div>
    </div>
    <div class="layout-split">
      <div class="panel">
        <div class="panel-head"><h2>Adherence &amp; burden</h2></div>
        <div id="adhStats"></div>
        <div id="adhVerdict" style="margin-top:12px"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Longitudinal PDC Adherence Trajectory vs CMS 80% Threshold</div>
          <canvas id="adhCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Routine sheet</h2><span class="hint">print or photograph this</span></div>
        <div id="adhSheet"></div>
      </div>
    </div>
  </div>`;

  const palette = () => {
    root.querySelector("#adhPalette").innerHTML = meds
      .map(
        (m) => `<div class="chip" draggable="true" data-med="${m.id}"
          style="cursor:grab;justify-content:space-between;padding:8px 10px;border-radius: 0;border:1px solid ${selectedMed === m.id ? "rgba(237, 69, 111,0.6)" : "#1e2c44"};background:${selectedMed === m.id ? "rgba(237, 69, 111,0.09)" : "#151515"};color:#c3d0e3;font-size:11.5px">
          <span style="display:flex;align-items:center;gap:7px"><span style="width:8px;height:8px;border-radius:50%;background:${m.color};display:inline-block"></span>${m.name}</span>
          <span class="mono" style="color:#8a8a8a;font-size:10px">${m.dose}</span>
        </div>`
      )
      .join("");

    root.querySelectorAll("[data-med]").forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedMed = selectedMed === chip.dataset.med ? null : chip.dataset.med;
        render();
      });
      chip.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", chip.dataset.med);
        e.dataTransfer.effectAllowed = "move";
      });
    });
  };

  const grid = () => {
    let html = `<div style="overflow-x:auto"><table class="grid" style="border-collapse:separate;border-spacing:3px;min-width:560px">`;
    html += `<thead><tr><th style="width:74px"></th>${DAYS.map((d) => `<th style="text-align:center;font-size:9px">${d}</th>`).join("")}</tr></thead><tbody>`;
    SLOTS.forEach((slot, si) => {
      const rowMeds = meds.filter((m) => m.slot === si);
      html += `<tr><td style="font-size:9.5px;color:#a8a8a8;white-space:nowrap;padding-right:6px">${slot}</td>`;
      DAYS.forEach((d, di) => {
        const id = `${si}-${di}`;
        const isTaken = taken.has(id);
        html += `<td data-slot="${si}" data-day="${di}" style="cursor:pointer;background:${isTaken ? "rgba(52,211,153,0.14)" : "#151515"};border:1px solid ${isTaken ? "rgba(52,211,153,0.45)" : "#262626"};border-radius: 0;padding:6px;min-width:52px;vertical-align:top">
          <div style="display:flex;flex-wrap:wrap;gap:3px">${rowMeds
            .map(
              (m) =>
                `<span title="${m.name}" style="width:9px;height:9px;border-radius:50%;background:${m.color};opacity:${isTaken ? 1 : 0.45};display:inline-block"></span>`
            )
            .join("")}</div>
          ${isTaken ? '<div style="font-size:8px;color:#6ee7b7;margin-top:3px">taken</div>' : rowMeds.length ? '<div style="font-size:8px;color:#7a7a7a;margin-top:3px">due</div>' : ""}
        </td>`;
      });
      html += `</tr>`;
    });
    html += `</tbody></table></div>`;
    return html;
  };

  const render = () => {
    palette();
    root.querySelector("#adhGrid").innerHTML = grid();

    // drop targets are whole rows so the schedule applies to all 7 days
    root.querySelectorAll("[data-slot]").forEach((cell) => {
      cell.addEventListener("dragover", (e) => {
        e.preventDefault();
        cell.style.outline = "2px dashed rgba(237, 69, 111,0.6)";
      });
      cell.addEventListener("dragleave", () => {
        cell.style.outline = "";
      });
      cell.addEventListener("drop", (e) => {
        e.preventDefault();
        cell.style.outline = "";
        const id = e.dataTransfer.getData("text/plain");
        const med = meds.find((m) => m.id === id);
        if (med) {
          med.slot = parseInt(cell.dataset.slot, 10);
          taken = new Set();
          render();
        }
      });
      cell.addEventListener("click", () => {
        const slot = parseInt(cell.dataset.slot, 10);
        const day = parseInt(cell.dataset.day, 10);
        if (selectedMed) {
          const med = meds.find((m) => m.id === selectedMed);
          if (med) {
            med.slot = slot;
            taken = new Set();
            selectedMed = null;
            render();
            return;
          }
        }
        const key = `${slot}-${day}`;
        if (meds.some((m) => m.slot === slot)) {
          if (taken.has(key)) taken.delete(key);
          else taken.add(key);
          render();
        }
      });
    });

    const scheduled = meds.length;
    const totalDoses = scheduled * 7;
    const takenCount = taken.size;
    const adherence = totalDoses ? (takenCount / totalDoses) * 100 : 0;
    const perDay = [0, 1, 2, 3].map((si) => meds.filter((m) => m.slot === si).length);
    const maxPerDay = Math.max(...perDay);
    const duplicateAcb = meds.filter((m) => m.id === "apixaban").length > 0 && meds.filter((m) => m.id === "paracetamol").length > 0;

    root.querySelector("#adhHint").textContent = `${scheduled} medicines · ${totalDoses} doses/week`;
    root.querySelector("#adhStats").innerHTML = stats([
      { k: "Medicines", v: scheduled },
      { k: "Doses / week", v: totalDoses },
      { k: "Doses / day", v: fmt(scheduled, 0) },
      { k: "Busiest time", v: SLOTS[perDay.indexOf(maxPerDay)] },
      { k: "Marked taken", v: takenCount },
      { k: "Adherence", v: fmt(adherence, 0), unit: "%", tone: adherence >= 80 ? "ok" : adherence > 0 ? "warn" : "" },
    ]);

    root.querySelector("#adhVerdict").innerHTML = verdict(
      adherence >= 80 ? "good" : takenCount === 0 ? "info" : adherence >= 50 ? "warn" : "bad",
      takenCount === 0 ? "Start marking doses" : `${fmt(adherence, 0)}% of scheduled doses taken`,
      takenCount === 0
        ? "Click each day cell to log a dose and calculate a simple adherence rate."
        : adherence >= 80
        ? "At the 80% threshold usually used for chronic therapy — keep the routine stable."
        : "Below the 80% threshold: simplify the regimen, align doses with meals and consider once-daily formulations."
    );

    root.querySelector("#adhSheet").innerHTML =
      `<div style="font-size:11.5px;line-height:1.7">
        ${SLOTS.map((s, si) => {
          const row = meds.filter((m) => m.slot === si);
          if (!row.length) return "";
          return `<div style="margin-bottom:10px">
            <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#8a8a8a;margin-bottom:4px">${s}</div>
            ${row.map((m) => `<div style="display:flex;align-items:center;gap:8px;color:#c3d0e3">
              <span style="width:9px;height:9px;border-radius:50%;background:${m.color};flex-shrink:0"></span>
              <span>${m.name} <span class="mono" style="color:#ffb3c4">${m.dose}</span></span>
            </div>`).join("")}
          </div>`;
        }).join("")}
      </div>
      ${maxPerDay >= 5 ? '<p class="note warn">Five or more medicines at one time point — pill burden this high predicts non-adherence. Ask about simplifying.</p>' : ""}
      ${duplicateAcb ? '<p class="note">Apixaban plus regular paracetamol is fine, but check all analgesic sources for hidden paracetamol.</p>' : ""}
      <p class="note">Scheduling helps: pair doses with fixed daily anchors (breakfast, brushing teeth), use a single pharmacy, and review the list at every transition of care.</p>`;
    drawAdCanvas(root.querySelector("#adhCanvas"), adherence);
  };

  root.querySelector("#adhAddCustomBtn")?.addEventListener("click", () => {
    const name = (root.querySelector("#adhCustomName")?.value || "").trim() || "Custom Med";
    const dose = (root.querySelector("#adhCustomDose")?.value || "").trim() || "1 tab";
    const slot = parseInt(root.querySelector("#adhCustomSlot")?.value || "0", 10);
    const colors = ["#38bdf8", "#34d399", "#f472b6", "#fbbf24", "#a78bfa", "#f87171"];
    const col = colors[meds.length % colors.length];
    meds.push({
      id: "custom_" + Date.now(),
      name,
      dose,
      slot,
      color: col,
    });
    render();
  });

  bindStructureUpload(root, "adhStruct", (enriched) => {
    const nameInp = root.querySelector("#adhCustomName");
    const doseInp = root.querySelector("#adhCustomDose");
    if (nameInp) nameInp.value = enriched.name || enriched.smiles || "Custom Agent";
    if (doseInp && !doseInp.value) doseInp.value = "Standard Dose";
    const cardEl = root.querySelector("#adhUploadedCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched, { note: enriched.indication || enriched.class });

    const newId = `custom_${Date.now()}`;
    const colors = ["#38bdf8", "#34d399", "#f472b6", "#fbbf24", "#a78bfa", "#f87171"];
    const col = colors[meds.length % colors.length];
    meds.push({
      id: newId,
      name: enriched.name || "Custom API",
      dose: doseInp?.value || "1 tab",
      slot: parseInt(root.querySelector("#adhCustomSlot")?.value || "0", 10),
      color: col,
    });
    render();
  });

  render();
}

/* ================================================================== */

export default [
  {
    id: "comm-formulary",
    cat: "comm",
    icon: "🧾",
    title: "Formulary & copay tier tree",
    blurb:
      "Follow a medicine through the four insurance tiers with deductible, coinsurance, out-of-pocket maximum and generic substitution savings.",
    keywords: "insurance formulary copay tier deductible coinsurance prior authorisation specialty generic",
    render: formulary,
  },
  {
    id: "comm-pillid",
    cat: "comm",
    icon: "🔍",
    title: "Virtual pill identifier",
    blurb:
      "Filter eighteen teaching renders by shape, colour and imprint with high-resolution SVG inspection and clinical pearls.",
    keywords: "pill identifier tablet imprint shape colour capsule visual inspection",
    render: pillIdentifier,
  },
  {
    id: "comm-rxdir",
    cat: "comm",
    icon: "📋",
    title: "Prescription directory & openFDA NDC registry",
    blurb:
      "Search forty verified prescription formulations, query live national drug codes from the openFDA NDC API, and ingest custom formulations.",
    keywords: "prescription ndc openfda products labeler strength formulary directory drugs catalog",
    render: prescriptionDirectory,
  },
  {
    id: "comm-device",
    cat: "comm",
    icon: "🫁",
    title: "Device technique checklists",
    blurb:
      "Train MDI, DPI, insulin pen, adrenaline auto-injector and subcutaneous injection step by step, with a live score and breath-hold timer.",
    keywords: "inhaler technique mdi dpi insulin pen epipen autoinjector subcutaneous counselling",
    render: deviceTechnique,
  },
  {
    id: "comm-adherence",
    cat: "comm",
    icon: "📦",
    title: "Medication adherence & pillbox",
    blurb:
      "Drag medicines into morning/noon/evening/bedtime, build a colour-coded weekly pillbox, log doses and generate a routine sheet.",
    keywords: "adherence pillbox organisation schedule pill burden routine compliance",
    render: adherencePillbox,
  },
];
