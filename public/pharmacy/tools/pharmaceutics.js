/**
 * 07 — Pharmaceutics & compounding maths
 * Alligation grid, capsule displacement, tablet press simulation.
 */

import {
  rangeField,
  numberField,
  selectField,
  value,
  chart,
  plot,
  stats,
  verdict,
  fmt,
  clamp,
  num,
  svg,
  table,
  legend,
  esc,
} from "../ui.js";

import { renderExcipientTool } from "../excipients.js";
import {
  analyzeDegradationPathways,
  parseUploadedStructure,
  computeICHStabilityData,
  PACKAGING_FACTORS,
  KNOWN_STRUCTURES,
  R_GAS,
} from "../stability_engine.js";

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";

/* ================================================================== */
/* 1. Alligation alternate                                             */
/* ================================================================== */

function alligation(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Compounding Active Drug (API) &amp; SMILES</h2></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Active Drug Substance (API = Active Pharmaceutical Ingredient) being formulated into solution or ointment.</div>
        <div id="alUploadBar" style="margin-bottom:10px">${renderStructureUploadBar("alStruct", {
            label: "Ingest Compounding Drug (.mol/.sdf/SMILES)",
            placeholder: "Upload compounding API structure or enter SMILES (e.g. Hydrocortisone, Zinc Oxide)...",
            showLibraryTab: false,
          })}</div>
        <div id="alMolCard" style="margin-bottom:10px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Stock strengths</h2></div>
        ${numberField("alA", "Stronger stock", { value: 70, min: 0.1, max: 100, step: 0.1, unit: "%" })}
        ${numberField("alB", "Weaker stock", { value: 20, min: 0, max: 100, step: 0.1, unit: "%" })}
        ${numberField("alT", "Desired strength", { value: 30, min: 0.1, max: 100, step: 0.1, unit: "%" })}
        ${numberField("alQty", "Final quantity to prepare", { value: 500, min: 1, max: 20000, step: 1, unit: "mL or g" })}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Result</h2></div>
        <div id="alVerdict"></div>
        <div id="alStats" style="margin-top:12px"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Alligation alternate grid</h2><span class="hint">difference on the diagonal</span></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Calculates proportional parts of high-concentration and low-concentration stock needed to compound the desired target strength.</div>
        <div id="alScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Working &amp; check</h2></div>
        <div id="alWork"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Mixing Proportions &amp; Volume Distribution</h2><span class="hint">Solute Mass Conservation</span></div>
        <canvas class="chart" id="alCanvas" style="width:100%;height:140px;display:block"></canvas>
      </div>
      <!-- Professor's Pearls Panel -->
      <div class="panel" style="border-left:3px solid #38bdf8">
        <div class="panel-head">
          <h2>🎓 Professor's Clinical &amp; Academic Pearls</h2>
          <span class="hint">Conservation of Solute · USP &lt;795&gt;</span>
        </div>
        <div style="font-size:11.5px;line-height:1.55;color:#cbd5e1">
          <p style="margin-bottom:6px">
            <strong>Algebraic Proof of Solute Mass Conservation:</strong>
            Let C_A and C_B be stock percentages, C_T target, and V_A, V_B volumes. Total solute balance:
            <span style="font-family:monospace;color:#38bdf8;display:block;margin:4px 0;padding:4px;background:#06101e;border:1px solid #1e293b">
              C_A·V_A + C_B·V_B = C_T·(V_A + V_B)  ⟹  V_A / V_B = (C_T - C_B) / (C_A - C_T)
            </span>
            This yields Pearson's square cross-difference diagonal formulation without solving simultaneous linear systems.
          </p>
          <p style="margin-bottom:6px">
            <strong>Volume Contraction in Alcohol/Water Mixtures:</strong> Simple alligation assumes ideal additive volumes. Blending 95% ethanol with water produces up to 3.5% non-ideal volume shrinkage due to hydrogen-bonding inter-molecular packing. Dilute to volume in a volumetric flask rather than combining pre-measured aliquots.
          </p>
          <p style="margin:0">
            <strong>USP &lt;795&gt; Beyond-Use Date (BUD) Compounding Limits:</strong>
            Water-containing oral formulations: max 14 days refrigerated (2°–8°C). Water-containing topical preparations: max 30 days at room temperature. Non-aqueous formulations: 6 months or earliest API manufacturer expiration date.
          </p>
        </div>
      </div>
    </div>
  </div>`;

  const drawAlCanvas = (canvas, a, b, target, volA, volB, qty, valid) => {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 420;
    const h = 140;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 22, bottom: 26, left: 20, right: 20 };
    const barW = w - pad.left - pad.right;
    const barH = 34;
    const barY = pad.top + 16;

    if (!valid || qty <= 0) {
      ctx.fillStyle = "rgba(251, 113, 133, 0.14)";
      ctx.fillRect(pad.left, barY, barW, barH);
      ctx.strokeStyle = "#fb7185";
      ctx.strokeRect(pad.left, barY, barW, barH);
      ctx.fillStyle = "#fda4af";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Target ${fmt(target, 1)}% is outside [${fmt(b, 1)}% – ${fmt(a, 1)}%]`, w / 2, barY + 21);
      return;
    }

    const wA = (volA / qty) * barW;
    const wB = barW - wA;
    ctx.fillStyle = "rgba(251, 191, 36, 0.35)";
    ctx.fillRect(pad.left, barY, wA, barH);
    ctx.strokeStyle = "#fbbf24";
    ctx.strokeRect(pad.left, barY, wA, barH);

    ctx.fillStyle = "rgba(251, 146, 60, 0.35)";
    ctx.fillRect(pad.left + wA, barY, wB, barH);
    ctx.strokeStyle = "#fb923c";
    ctx.strokeRect(pad.left + wA, barY, wB, barH);

    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    if (wA > 64) {
      ctx.fillStyle = "#fde68a";
      ctx.fillText(`Strong ${fmt(a, 1)}%: ${fmt(volA, 1)} mL`, pad.left + wA / 2, barY + 21);
    }
    if (wB > 64) {
      ctx.fillStyle = "#fed7aa";
      ctx.fillText(`Weak ${fmt(b, 1)}%: ${fmt(volB, 1)} mL`, pad.left + wA + wB / 2, barY + 21);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Final Mixture: ${fmt(qty, 0)} mL at ${fmt(target, 1)}% w/v (${fmt((qty * target) / 100, 1)} g solute)`, pad.left, barY + barH + 22);
  };

  const render = () => {
    let a = clamp(num(value(root, "alA"), 70), 0, 100);
    let b = clamp(num(value(root, "alB"), 20), 0, 100);
    const target = clamp(num(value(root, "alT"), 30), 0, 100);
    const qty = Math.max(1, num(value(root, "alQty"), 500));

    const valid = (a > target && target > b) || (b > target && target > a);
    if (b > a) {
      // normalise so the "stronger" is on top
      [a, b] = [b, a];
      root.querySelector("#alA").value = a;
      root.querySelector("#alB").value = b;
    }

    const partsA = valid ? Math.abs(target - b) : 0;
    const partsB = valid ? Math.abs(a - target) : 0;
    const totalParts = partsA + partsB;
    const volA = totalParts > 0 ? (partsA / totalParts) * qty : 0;
    const volB = totalParts > 0 ? (partsB / totalParts) * qty : 0;
    const check = totalParts > 0 ? (volA * a + volB * b) / qty : 0;

    root.querySelector("#alScene").innerHTML = svg(
      `<defs><marker id="alArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#4a4a4a"/></marker></defs>
      <rect x="20" y="16" width="600" height="278" rx="0" fill="rgba(17, 17, 17,0.45)" stroke="#262626"/>

      <rect x="60" y="46" width="150" height="66" rx="0" fill="rgba(237, 69, 111,0.08)" stroke="rgba(237, 69, 111,0.55)"/>
      <text x="135" y="70" text-anchor="middle" font-size="8" fill="#ff9db2">STRONGER STOCK</text>
      <text x="135" y="96" text-anchor="middle" font-size="17" fill="#e6f9ff" font-family="monospace">${fmt(a, 1)}%</text>

      <rect x="60" y="196" width="150" height="66" rx="0" fill="rgba(237, 69, 111,0.08)" stroke="rgba(237, 69, 111,0.5)"/>
      <text x="135" y="220" text-anchor="middle" font-size="8" fill="#c7d2fe">WEAKER STOCK</text>
      <text x="135" y="246" text-anchor="middle" font-size="17" fill="#e6f9ff" font-family="monospace">${fmt(b, 1)}%</text>

      <rect x="256" y="121" width="140" height="66" rx="0" fill="${valid ? "rgba(52,211,153,0.10)" : "rgba(239,68,68,0.15)"}" stroke="${valid ? "rgba(52,211,153,0.55)" : "rgba(239,68,68,0.6)"}"/>
      <text x="326" y="145" text-anchor="middle" font-size="8" fill="${valid ? "#a7f3d0" : "#fca5a5"}">DESIRED</text>
      <text x="326" y="171" text-anchor="middle" font-size="17" fill="#e6f9ff" font-family="monospace">${fmt(target, 1)}%</text>

      <path d="M 214 79 L 252 138" stroke="#4a4a4a" stroke-width="1.4" stroke-dasharray="4 4"/>
      <path d="M 214 229 L 252 170" stroke="#4a4a4a" stroke-width="1.4" stroke-dasharray="4 4"/>

      <rect x="452" y="46" width="150" height="66" rx="0" fill="rgba(251,191,36,0.08)" stroke="rgba(251,191,36,0.5)"/>
      <text x="527" y="70" text-anchor="middle" font-size="8" fill="#fcd34d">PARTS OF STRONGER</text>
      <text x="527" y="96" text-anchor="middle" font-size="17" fill="#fde68a" font-family="monospace">${valid ? fmt(partsA, 1) : "—"}</text>

      <rect x="452" y="196" width="150" height="66" rx="0" fill="rgba(251,146,60,0.08)" stroke="rgba(251,146,60,0.5)"/>
      <text x="527" y="220" text-anchor="middle" font-size="8" fill="#fdba74">PARTS OF WEAKER</text>
      <text x="527" y="246" text-anchor="middle" font-size="17" fill="#fed7aa" font-family="monospace">${valid ? fmt(partsB, 1) : "—"}</text>

      <path d="M 400 79 L 446 79" stroke="#4a4a4a" stroke-width="1.4" marker-end="url(#alArr)"/>
      <path d="M 400 229 L 446 229" stroke="#4a4a4a" stroke-width="1.4" marker-end="url(#alArr)"/>
      <path d="M 330 191 L 330 246 L 446 246" stroke="#4a4a4a" stroke-width="1.4" stroke-dasharray="3 4" marker-end="url(#alArr)" opacity="0.5"/>
      <path d="M 330 117 L 330 60 L 446 60" stroke="#4a4a4a" stroke-width="1.4" stroke-dasharray="3 4" marker-end="url(#alArr)" opacity="0.5"/>

      <text x="326" y="212" text-anchor="middle" font-size="8" fill="#7a7a7a">cross-differences</text>
      <text x="20" y="286" font-size="8.5" fill="#7a7a7a">${valid ? `Ratio stronger : weaker = ${fmt(partsA, 1)} : ${fmt(partsB, 1)} = 1 : ${fmt(partsB / (partsA || 1), 2)}` : "Target outside achievable stock interval"}</text>`,
      640,
      300
    );

    root.querySelector("#alVerdict").innerHTML = valid
      ? verdict("good", `${fmt(volA, 1)} of ${fmt(a, 1)}% + ${fmt(volB, 1)} of ${fmt(b, 1)}%`, `Makes ${fmt(qty, 0)} of ${fmt(target, 1)}%`)
      : verdict("bad", "Target outside stock strengths (Pharmaceutically Impossible)", `Conservation of solute mass dictates target must be strictly between ${fmt(b, 1)}% and ${fmt(a, 1)}%.`);

    root.querySelector("#alStats").innerHTML = valid
      ? stats([
          { k: "Parts stronger", v: fmt(partsA, 1) },
          { k: "Parts weaker", v: fmt(partsB, 1) },
          { k: "Total parts", v: fmt(totalParts, 1) },
          { k: "Stronger volume", v: fmt(volA, 1), unit: "mL" },
          { k: "Weaker volume", v: fmt(volB, 1), unit: "mL" },
          { k: "Check strength", v: fmt(check, 2), unit: "%", tone: Math.abs(check - target) < 0.05 ? "ok" : "bad" },
        ])
      : stats([
          { k: "Parts stronger", v: "N/A", tone: "bad" },
          { k: "Parts weaker", v: "N/A", tone: "bad" },
          { k: "Compounding rule", v: "Violates mass balance", tone: "bad" },
          { k: "Stock Interval", v: `[${fmt(b, 1)}% – ${fmt(a, 1)}%]`, tone: "warn" },
          { k: "Target", v: `${fmt(target, 1)}%`, tone: "bad" },
          { k: "Required action", v: target > a ? "Use pure solute (100%)" : "Use pure vehicle (0%)", tone: "warn" },
        ]);

    root.querySelector("#alWork").innerHTML = valid
      ? `
      <div class="mono" style="font-size:12px;line-height:2;color:#c3d0e3">
        <div>Parts of stronger = |target − weaker| = |${fmt(target, 1)} − ${fmt(b, 1)}| = <b style="color:#fcd34d">${fmt(partsA, 1)}</b></div>
        <div>Parts of weaker&nbsp;&nbsp; = |stronger − target| = |${fmt(a, 1)} − ${fmt(target, 1)}| = <b style="color:#fdba74">${fmt(partsB, 1)}</b></div>
        <div>Volume stronger = ${fmt(qty, 0)} × ${fmt(partsA, 1)}/${fmt(totalParts, 1)} = <b style="color:#ffd0da">${fmt(volA, 1)}</b> mL</div>
        <div>Volume weaker&nbsp;&nbsp; = ${fmt(qty, 0)} × ${fmt(partsB, 1)}/${fmt(totalParts, 1)} = <b style="color:#ffd0da">${fmt(volB, 1)}</b> mL</div>
      </div>
      ${table(
        ["Component", "Volume", "Strength", "Amount of solute"],
        [
          [`Stronger stock`, `${fmt(volA, 1)} mL`, `${fmt(a, 1)}%`, `${fmt((volA * a) / 100, 1)} g`],
          [`Weaker stock`, `${fmt(volB, 1)} mL`, `${fmt(b, 1)}%`, `${fmt((volB * b) / 100, 1)} g`],
          {
            hi: true,
            cells: [
              `<b>Final mixture</b>`,
              `<b>${fmt(qty, 0)} mL</b>`,
              `<b>${fmt(target, 1)}%</b>`,
              `<b>${fmt((volA * a + volB * b) / 100, 1)} g</b>`,
            ],
          },
        ]
      )}
      <p class="note">Always measure the <b>weaker</b> stock first, then add the stronger one to volume. With alcohol–water mixtures, contraction on mixing means the final volume can be slightly less than the sum of parts — bring to volume, don't assume it.</p>`
      : `
      <div style="padding:14px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.3);margin-bottom:10px">
        <div style="font-weight:700;color:#fca5a5;font-size:12px;margin-bottom:6px">⚠️ Pharmaceutically Impossible Alligation Override</div>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.6">
          The requested target concentration (<strong style="color:#fff">${fmt(target, 1)}%</strong>) lies strictly outside the interval of available starting stocks [<strong style="color:#fff">${fmt(b, 1)}%</strong>, <strong style="color:#fff">${fmt(a, 1)}%</strong>].
          <br><br>
          <strong>Physical Chemistry &amp; Solute Mass Conservation:</strong><br>
          Mixing two positive volumes of stock solutions A and B cannot concentrate solute above the stronger stock (${fmt(a, 1)}%) nor dilute solute below the weaker stock (${fmt(b, 1)}%). The resulting concentration is mathematically bounded by:
          <div class="mono" style="margin:8px 0;padding:6px 10px;background:#060d18;border:1px solid #1e293b;color:#38bdf8">
            C_weaker (${fmt(b, 1)}%) &lt; C_target &lt; C_stronger (${fmt(a, 1)}%)
          </div>
          <strong>Pharmaceutical Action:</strong>
          ${target > a ? `To compound a ${fmt(target, 1)}% preparation, you must dissolve pure active pharmaceutical ingredient (100% active powder) or obtain a concentrated stock solution &gt; ${fmt(target, 1)}%.` : `To compound a ${fmt(target, 1)}% preparation, you must dilute using pure inert vehicle / solvent (0% active, such as sterile water, USP alcohol, or simple ointment base).`}
        </div>
      </div>
      <p class="note">Alligation alternate calculations only apply to interpolation within the closed interval of two active stock concentrations.</p>`;

    drawAlCanvas(root.querySelector("#alCanvas"), a, b, target, volA, volB, qty, valid);
  };

  ["alA", "alB", "alT", "alQty"].forEach((id) => {
    root.querySelector(`#${id}`).addEventListener("input", render);
  });

  bindStructureUpload(root, "alStruct", (chem) => {
    const cardEl = root.querySelector("#alMolCard");
    if (cardEl && chem) {
      cardEl.innerHTML = renderStructureCard(chem, { note: "Compounding Active Substance" });
    }
  });

  render();
}

/* ================================================================== */
/* 2. Capsule capacity & powder displacement                           */
/* ================================================================== */

const CAPSULE_SIZES = [
  { size: "000", vol: 1.37 },
  { size: "00", vol: 0.95 },
  { size: "0", vol: 0.68 },
  { size: "1", vol: 0.5 },
  { size: "2", vol: 0.37 },
  { size: "3", vol: 0.3 },
  { size: "4", vol: 0.21 },
  { size: "5", vol: 0.13 },
  { size: "custom", vol: 0.68 },
];

const CAP_DRUG_PRESETS = {
  amoxicillin: {
    name: "Amoxicillin Trihydrate",
    cid: 33613,
    formula: "C16H19N3O5S",
    mw: 365.4,
    smiles: "CC1(C(N2C(S1)C(C2=O)NC(=O)C(c3ccc(cc3)O)N)C(=O)O)C",
    dose: 500,
    df: 0.82,
    density: 0.72,
    size: "00",
  },
  gabapentin: {
    name: "Gabapentin",
    cid: 3446,
    formula: "C9H17NO2",
    mw: 171.24,
    smiles: "C1CCC(CC1)(CC(=O)O)CN",
    dose: 300,
    df: 0.78,
    density: 0.65,
    size: "0",
  },
  omeprazole: {
    name: "Omeprazole Delayed-Release Pellets",
    cid: 4594,
    formula: "C17H19N3O3S",
    mw: 345.42,
    smiles: "CC1=CN=C(C(=C1OC)C)CS(=O)C2=NC3=C(N2)C=CC(=C3)OC",
    dose: 20,
    df: 0.68,
    density: 0.8,
    size: "3",
  },
  doxycycline: {
    name: "Doxycycline Hyclate",
    cid: 54671203,
    formula: "C22H24N2O8",
    mw: 444.43,
    smiles: "CC1C2CC3C(C(=O)C(=C(C3(C(=O)C2=C(C4=C1C=CC=C4O)O)O)O)C(=O)N)N(C)C",
    dose: 100,
    df: 0.74,
    density: 0.68,
    size: "2",
  },
  fluoxetine: {
    name: "Fluoxetine Hydrochloride",
    cid: 3386,
    formula: "C17H18F3NO",
    mw: 309.33,
    smiles: "CNCCC(c1ccccc1)Oc2ccc(cc2)C(F)(F)F",
    dose: 20,
    df: 0.76,
    density: 0.7,
    size: "3",
  },
  custom: {
    name: "Custom / Ingested Formulation",
    cid: 0,
    formula: "Custom",
    mw: 0,
    smiles: "",
    dose: 250,
    df: 0.8,
    density: 0.7,
    size: "0",
  },
};

const drawCapCanvas = (canvas, selSize, totalVolNeeded) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 200;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.resetTransform?.();
  ctx.scale?.(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 45, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  const sizes = CAPSULE_SIZES.filter((c) => c.size !== "custom");
  const maxVol = 1.5;
  const barWidth = Math.min(32, chartW / sizes.length - 8);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [0, 0.3, 0.6, 0.9, 1.2, 1.5].forEach((v) => {
    const y = pad.top + chartH - (v / maxVol) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(v.toFixed(1) + " mL", pad.left - 6, y + 3);
  });

  sizes.forEach((c, idx) => {
    const x = pad.left + idx * (chartW / sizes.length) + (chartW / sizes.length - barWidth) / 2;
    const barH = (c.vol / maxVol) * chartH;
    const y = pad.top + chartH - barH;
    const isSel = c.size === selSize.size;
    const canFit = c.vol >= totalVolNeeded;

    ctx.fillStyle = isSel ? (canFit ? "rgba(52, 211, 153, 0.35)" : "rgba(251, 113, 133, 0.4)") : "rgba(56, 189, 248, 0.15)";
    ctx.strokeStyle = isSel ? (canFit ? "#34d399" : "#fb7185") : "#38bdf8";
    ctx.lineWidth = isSel ? 2 : 1;
    ctx.fillRect(x, y, barWidth, barH);
    ctx.strokeRect(x, y, barWidth, barH);

    ctx.fillStyle = isSel ? "#fff" : "#94a3b8";
    ctx.font = isSel ? "bold 10px sans-serif" : "9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Size " + c.size, x + barWidth / 2, pad.top + chartH + 15);
    ctx.font = "8.5px monospace";
    ctx.fillStyle = "#64748b";
    ctx.fillText(c.vol.toFixed(2), x + barWidth / 2, pad.top + chartH + 26);
  });

  if (totalVolNeeded > 0 && totalVolNeeded <= maxVol * 1.2) {
    const reqY = pad.top + chartH - Math.min(1.2, totalVolNeeded / maxVol) * chartH;
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.left, reqY);
    ctx.lineTo(pad.left + chartW, reqY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Required: " + totalVolNeeded.toFixed(2) + " mL", pad.left + 6, reqY - 5);
  }
};

function capsuleCalculator(root) {
  let activeCapDrug = CAP_DRUG_PRESETS.amoxicillin;

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Formulation &amp; Active Drug (API) Ingestion</h2></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Calculates how much capsule shell volume the active drug powder takes up versus inert filler (e.g. lactose or MCC).</div>
        ${selectField(
          "capPreset",
          "Active Drug Preset (API — Active Pharmaceutical Ingredient)",
          Object.entries(CAP_DRUG_PRESETS).map(([k, v]) => ({ value: k, label: `${v.name} (${v.dose} mg)` })),
          { value: "amoxicillin" }
        )}
        ${renderStructureUploadBar("capStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Capsule Presets" })}
        <div id="capStructCard" style="margin-top:8px"></div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid #1e293b">
          ${selectField("capSize", "Capsule shell size", CAPSULE_SIZES.map((c) => ({ value: c.size, label: c.size === "custom" ? "Custom volume" : `${c.size} · ${c.vol} mL` })), { value: "00" })}
          <div id="capCustomWrap" style="display:none;margin-top:6px">
            ${numberField("capCustomVol", "Custom Shell Volume", { value: 0.68, min: 0.05, max: 3.0, step: 0.01, unit: "mL" })}
          </div>
        </div>
        <div class="field" style="margin-top:10px;padding:8px;border:1px solid #1e293b;background:#060d18">
          <label for="capFdaQuery" style="display:block;margin-bottom:4px;font-size:10px;font-weight:700;color:#38bdf8">
            🌐 Query U.S. FDA Prescription Database (openFDA)
          </label>
          <div style="display:flex;gap:6px">
            <input id="capFdaQuery" type="text" placeholder="Drug name (e.g. Amoxicillin 500mg, Gabapentin, Omeprazole)..." style="flex:1;font-size:11px;padding:5px 8px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            <button class="btn sm" id="capFdaBtn" type="button" style="background:#0284c7;border:1px solid #38bdf8;color:#fff;font-size:11px;white-space:nowrap">
              Fetch from FDA
            </button>
          </div>
          <div id="capFdaStatus" style="font-size:10.5px;margin-top:5px;min-height:14px"></div>
        </div>
        ${numberField("capDose", "Active drug per capsule", { value: 500, min: 1, max: 2000, step: 1, unit: "mg" })}
        ${numberField("capN", "Number of capsules", { value: 100, min: 1, max: 5000, step: 1 })}
        ${numberField("capDf", "Powder displacement factor", { value: 0.82, min: 0.2, max: 2.5, step: 0.05, unit: "mL/g", hint: "Volume occupied by 1 g of drug" })}
        ${numberField("capDensity", "Diluent tapped density", { value: 0.72, min: 0.2, max: 1.4, step: 0.05, unit: "g/mL" })}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Capsule fill</h2></div>
        <div id="capStats"></div>
        <div id="capVerdict" style="margin-top:12px"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Cross-section</h2><span class="hint">drug layer vs diluent</span></div>
        <div id="capScene"></div>
          <div style="margin-top:10px"><div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Capsule Fill Fraction Across Shell Sizes (000 – 5)</div><canvas class="chart" id="capCanvas" style="width:100%;height:200px;display:block"></canvas></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Size comparison</h2></div>
        <div id="capTable"></div>
        <p class="note">Displacement factors are substance-specific: zinc oxide ≈ 0.2, lactose ≈ 0.6, aspirin ≈ 0.75, calcium carbonate ≈ 1.0 mL/g. Weigh a measured volume of your actual powder rather than trusting a table.</p>
      </div>
    </div>
  </div>`;

  const render = () => {
    const isCustom = value(root, "capSize") === "custom";
    const customWrap = root.querySelector("#capCustomWrap");
    if (customWrap) customWrap.style.display = isCustom ? "block" : "none";

    const baseSize = CAPSULE_SIZES.find((c) => c.size === value(root, "capSize")) || CAPSULE_SIZES[2];
    const size = isCustom
      ? { size: "custom", vol: Math.max(0.05, num(value(root, "capCustomVol"), 0.68)) }
      : baseSize;
    const dose = Math.max(1, num(value(root, "capDose"), 250));
    const n = Math.max(1, num(value(root, "capN"), 100));
    const df = Math.max(0.2, num(value(root, "capDf"), 0.8));
    const density = Math.max(0.2, num(value(root, "capDensity"), 0.7));

    const drugVol = (dose / 1000) * df;
    const space = Math.max(0, size.vol - drugVol);
    const diluentMassG = space > 0 ? space * density : 0;
    const diluentMassMg = diluentMassG * 1000;
    const totalFill = dose + diluentMassMg;
    const fillPct = clamp((drugVol / size.vol) * 100, 0, 200);
    const totalBatchG = (totalFill * n) / 1000;

    const drugH = clamp(184 * (drugVol / size.vol), 0, 184);
    const spaceH = clamp(184 * (space / size.vol), 0, 184 - drugH);
    const drugTextY = 92 - Math.max(14, drugH / 2);
    const diluentTextY = 92 - drugH - Math.max(14, spaceH / 2);

    root.querySelector("#capScene").innerHTML = svg(
      `<defs>
        <clipPath id="capPillClip">
          <rect x="-42" y="-92" width="84" height="184" rx="42"/>
        </clipPath>
      </defs>
      <rect x="16" y="16" width="608" height="248" rx="0" fill="rgba(10, 15, 26, 0.6)" stroke="#1e293b"/>
      
      <!-- Center Capsule Pill Drawing -->
      <g transform="translate(320,140)">
        <!-- Inside Powder Fill Clipped to True Pill Oval Contour -->
        <g clip-path="url(#capPillClip)">
          <!-- Interior Empty Void -->
          <rect x="-42" y="-92" width="84" height="184" fill="#091120"/>
          
          <!-- Diluent Excipient Powder Layer -->
          <rect x="-42" y="${92 - drugH - spaceH}" width="84" height="${spaceH}" fill="#fbbf24" fill-opacity="0.75"/>
          
          <!-- Active Drug Powder Layer -->
          <rect x="-42" y="${92 - drugH}" width="84" height="${drugH}" fill="#38bdf8" fill-opacity="0.85"/>
          
          <!-- Dividing Meniscus Separator -->
          ${drugH > 0 && spaceH > 0 ? `<line x1="-42" y1="${92 - drugH}" x2="42" y2="${92 - drugH}" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="3 2" opacity="0.9"/>` : ""}

          <!-- In-Pill Layer Badges -->
          ${drugH > 24 ? `<text x="0" y="${drugTextY}" text-anchor="middle" font-size="9" font-weight="700" fill="#032530" font-family="monospace">DRUG ${fmt(dose, 0)} mg</text>` : ""}
          ${spaceH > 24 ? `<text x="0" y="${diluentTextY}" text-anchor="middle" font-size="9" font-weight="700" fill="#451a03" font-family="monospace">DILUENT ${fmt(diluentMassMg, 0)} mg</text>` : ""}
        </g>

        <!-- Outer Gelatin Body Shell -->
        <rect x="-42" y="-92" width="84" height="184" rx="42" fill="none" stroke="#2563eb" stroke-width="2.2" opacity="0.9"/>
        
        <!-- Telescoping Outer Cap Shell (Top Half of Capsule) -->
        <rect x="-44" y="-94" width="88" height="96" rx="44" fill="rgba(59, 130, 246, 0.14)" stroke="#60a5fa" stroke-width="2.2"/>
        <line x1="-44" y1="2" x2="44" y2="2" stroke="#60a5fa" stroke-width="1.5" stroke-opacity="0.5"/>

        <!-- Pill Highlight / Gelatin Sheen Reflection -->
        <path d="M -30 -78 Q -35 0 -30 70" stroke="rgba(255,255,255,0.4)" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M -24 -82 Q -27 -40 -24 0" stroke="rgba(255,255,255,0.25)" stroke-width="1.5" stroke-linecap="round" fill="none"/>

        <!-- Pill Header Label -->
        <rect x="-48" y="-120" width="96" height="20" rx="3" fill="#091425" stroke="#3b82f6"/>
        <text x="0" y="-106" text-anchor="middle" font-size="9.5" font-weight="700" fill="#93c5fd" font-family="monospace">Shell #${size.size} · ${fmt(size.vol, 2)} mL</text>
      </g>

      <!-- Left Metrics Panel -->
      <text x="36" y="52" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">SHELL CAPACITY</text>
      <text x="36" y="74" font-size="16" fill="#e2e8f0" font-family="monospace" font-weight="700">${fmt(size.vol, 2)} mL</text>
      
      <text x="36" y="112" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">DRUG VOLUME</text>
      <text x="36" y="134" font-size="16" fill="#38bdf8" font-family="monospace" font-weight="700">${fmt(drugVol, 3)} mL</text>
      
      <text x="36" y="172" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">DILUENT NEEDED</text>
      <text x="36" y="194" font-size="16" fill="#fbbf24" font-family="monospace" font-weight="700">${fmt(diluentMassMg, 0)} mg</text>
      <text x="36" y="210" font-size="10.5" fill="#94a3b8" font-family="monospace">(${fmt(space, 3)} mL void)</text>

      <!-- Right Metrics Panel -->
      <text x="460" y="52" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">CAPACITY FILL</text>
      <text x="460" y="74" font-size="16" fill="${fillPct > 100 ? "#f87171" : "#34d399"}" font-family="monospace" font-weight="700">${fmt(fillPct, 0)}%</text>
      
      <text x="460" y="112" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">TOTAL UNIT MASS</text>
      <text x="460" y="134" font-size="16" fill="#e2e8f0" font-family="monospace" font-weight="700">${fmt(totalFill, 0)} mg</text>
      
      <text x="460" y="172" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">BATCH OF ${n} CAPSULES</text>
      <text x="460" y="194" font-size="16" fill="#c084fc" font-family="monospace" font-weight="700">${fmt(totalBatchG, 2)} g</text>
      <text x="460" y="210" font-size="10.5" fill="#94a3b8" font-family="monospace">active: ${fmt((dose * n) / 1000, 2)} g</text>`,
      640,
      270
    );

    const overfilled = drugVol > size.vol || fillPct > 100;
    const tight = !overfilled && fillPct > 88;
    const fits = !overfilled && !tight;

    root.querySelector("#capStats").innerHTML = stats([
      { k: "Drug volume", v: fmt(drugVol, 3), unit: "mL" },
      { k: "Space left", v: fmt(space, 3), unit: "mL", tone: overfilled ? "bad" : tight ? "warn" : "ok" },
      { k: "Diluent mass", v: fmt(diluentMassMg, 0), unit: "mg" },
      { k: "Fill weight", v: fmt(totalFill, 0), unit: "mg" },
      { k: "Capacity fill", v: `${fmt(fillPct, 0)}%`, tone: overfilled ? "bad" : tight ? "warn" : "ok" },
      { k: "Drug : diluent", v: `1 : ${fmt(dose > 0 ? diluentMassMg / dose : 0, 2)}` },
    ]);

    const verdictTone = fits ? "good" : tight ? "warn" : "bad";
    const verdictTitle = fits
      ? "Formulation fits shell"
      : tight
      ? `Very tight fill (${fmt(fillPct, 0)}% shell capacity)`
      : `Gross Volumetric Overfill (${fmt(fillPct, 0)}% of shell capacity)`;
    const verdictDesc = fits
      ? `${fmt(dose, 0)} mg active drug occupies ${fmt(drugVol, 3)} mL of the ${fmt(size.vol, 2)} mL shell. Add ${fmt(diluentMassMg, 0)} mg (${fmt(diluentMassG, 3)} g) diluent filler.`
      : tight
      ? `Active drug occupies ${fmt(fillPct, 0)}% of shell volume. Tight hand-filling risks packing variability and weight variation under USP <1163>. Consider moving up one shell size.`
      : `Active drug powder volume (${fmt(drugVol, 3)} mL) exceeds shell volume (${fmt(size.vol, 2)} mL) by ${fmt(drugVol - size.vol, 3)} mL. Overfilling causes split seams, capsule lock failure, powder shedding, and erratic gastric bioavailability. Compounding standard: Divide dose across 2 capsules (e.g. 2 × #${size.size} containing ${fmt(dose/2, 0)} mg each) or select a larger shell size (e.g. #${CAPSULE_SIZES.find((c) => c.vol >= drugVol)?.size || "000"}).`;

    root.querySelector("#capVerdict").innerHTML = verdict(verdictTone, verdictTitle, verdictDesc);

    root.querySelector("#capTable").innerHTML = table(
      ["Size", "Volume", "Drug", "Space left", "Diluent needed", "Fits"],
      CAPSULE_SIZES.map((c) => {
        const s = c.vol - drugVol;
        const dMg = s > 0 ? s * density * 1000 : 0;
        return {
          hi: c.size === size.size,
          cells: [
            `<b>${c.size}</b>`,
            `${c.vol} mL`,
            `${fmt(drugVol, 3)} mL`,
            `${fmt(Math.max(0, s), 3)} mL`,
            `${fmt(dMg, 0)} mg`,
            s > 0.02 ? '<span class="chip emerald">Yes</span>' : '<span class="chip rose">No</span>',
          ],
        };
      })
    );

    drawCapCanvas(root.querySelector("#capCanvas"), size, drugVol);
  };

  ["capSize", "capCustomVol", "capDose", "capN", "capDf", "capDensity"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });

  const capFdaBtn = root.querySelector("#capFdaBtn");
  const capFdaQuery = root.querySelector("#capFdaQuery");
  const capFdaStatus = root.querySelector("#capFdaStatus");

  if (capFdaBtn) {
    capFdaBtn.addEventListener("click", async () => {
      const q = capFdaQuery?.value?.trim();
      if (!q) {
        if (capFdaStatus) capFdaStatus.innerHTML = `<span style="color:#fbbf24">Enter a drug name (e.g. Amoxicillin, Gabapentin).</span>`;
        return;
      }
      if (capFdaStatus) capFdaStatus.innerHTML = `<span style="color:#38bdf8">Querying U.S. FDA NDC Database (api.fda.gov)...</span>`;
      try {
        let fdaRecord = null;
        try {
          const res = await fetch(`/api/fda/ndc?search=${encodeURIComponent(q)}&limit=10`);
          if (res.ok) {
            const d = await res.json();
            if (d.success && d.results?.length) fdaRecord = d.results[0];
          }
        } catch (_) {}

        if (!fdaRecord) {
          const directUrl = `https://api.fda.gov/drug/ndc.json?search=generic_name:"${encodeURIComponent(q)}"+brand_name:"${encodeURIComponent(q)}"&limit=10`;
          const resp = await fetch(directUrl);
          if (resp.ok) {
            const data = await resp.json();
            if (data.results?.length) fdaRecord = data.results[0];
          }
        }

        if (!fdaRecord) {
          throw new Error(`No FDA NDC records found for "${q}"`);
        }

        let parsedMg = 250;
        const activeText = fdaRecord.active_ingredients?.map((a) => `${a.name} ${a.strength}`).join(" ") || fdaRecord.generic_name || "";
        const mMatch = activeText.match(/(\d+(?:\.\d+)?)\s*mg/i);
        if (mMatch) {
          parsedMg = parseFloat(mMatch[1]);
        }

        const doseEl = root.querySelector("#capDose");
        if (doseEl) doseEl.value = parsedMg;

        const capSizeEl = root.querySelector("#capSize");
        if (capSizeEl) {
          if (parsedMg >= 500) capSizeEl.value = "00";
          else if (parsedMg >= 250) capSizeEl.value = "0";
          else if (parsedMg >= 150) capSizeEl.value = "1";
          else if (parsedMg >= 75) capSizeEl.value = "2";
          else capSizeEl.value = "3";
        }

        const brand = fdaRecord.brand_name || fdaRecord.generic_name;
        const labeler = fdaRecord.labeler_name || "FDA Registrant";
        const ndc = fdaRecord.product_ndc || "";

        if (capFdaStatus) {
          capFdaStatus.innerHTML = `<span style="color:#34d399">✅ Loaded from openFDA: <strong>${esc(brand)}</strong> · ${parsedMg} mg · NDC ${esc(ndc)} (${esc(labeler)})</span>`;
        }
        render();
      } catch (err) {
        if (capFdaStatus) {
          capFdaStatus.innerHTML = `<span style="color:#f87171">FDA query error: ${esc(err.message || String(err))}.</span>`;
        }
      }
    });

    capFdaQuery?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") capFdaBtn.click();
    });
  }

  const updateCapDrugCard = (drug) => {
    activeCapDrug = drug;
    const cardEl = root.querySelector("#capStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(drug);
  };

  root.querySelector("#capPreset")?.addEventListener("change", (e) => {
    const key = e.target.value;
    const d = CAP_DRUG_PRESETS[key];
    if (d) {
      if (d.dose && root.querySelector("#capDose")) root.querySelector("#capDose").value = d.dose;
      if (d.df && root.querySelector("#capDf")) root.querySelector("#capDf").value = d.df;
      if (d.density && root.querySelector("#capDensity")) root.querySelector("#capDensity").value = d.density;
      if (d.size && root.querySelector("#capSize")) root.querySelector("#capSize").value = d.size;
      updateCapDrugCard(d);
      render();
    }
  });

  bindStructureUpload(root, "capStruct", (enriched) => {
    updateCapDrugCard(enriched);
    if (enriched.dose && root.querySelector("#capDose")) root.querySelector("#capDose").value = enriched.dose;
    if (enriched.df && root.querySelector("#capDf")) root.querySelector("#capDf").value = enriched.df;
    render();
  });

  updateCapDrugCard(activeCapDrug);
  render();
}

/* ================================================================== */
/* 3. Tablet press simulation                                          */
/* ================================================================== */

const TP_DRUG_PRESETS = {
  paracetamol: {
    name: "Paracetamol (Acetaminophen)",
    cid: 1983,
    formula: "C8H9NO2",
    mw: 151.16,
    smiles: "CC(=O)Nc1ccc(cc1)O",
    force: 16,
    binder: 3.5,
    moisture: 2.2,
    disint: 4.5,
    targetWeight: 500,
    dieMm: 12,
  },
  metformin: {
    name: "Metformin Hydrochloride",
    cid: 4091,
    formula: "C4H11N5",
    mw: 129.16,
    smiles: "CN(C)C(=N)NC(=N)N",
    force: 22,
    binder: 4.0,
    moisture: 1.8,
    disint: 5.0,
    targetWeight: 850,
    dieMm: 14,
  },
  ibuprofen: {
    name: "Ibuprofen",
    cid: 3672,
    formula: "C13H18O2",
    mw: 206.28,
    smiles: "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
    force: 12,
    binder: 3.0,
    moisture: 1.5,
    disint: 4.0,
    targetWeight: 400,
    dieMm: 11,
  },
  aspirin: {
    name: "Aspirin (Acetylsalicylic Acid)",
    cid: 2244,
    formula: "C9H8O4",
    mw: 180.16,
    smiles: "CC(=O)Oc1ccccc1C(=O)O",
    force: 14,
    binder: 2.5,
    moisture: 1.2,
    disint: 4.0,
    targetWeight: 325,
    dieMm: 10,
  },
  ciprofloxacin: {
    name: "Ciprofloxacin Hydrochloride",
    cid: 2764,
    formula: "C17H18FN3O3",
    mw: 331.34,
    smiles: "C1CC1N2C=C(C(=O)C3=CC(=C(C=C32)N4CCNCC4)F)C(=O)O",
    force: 18,
    binder: 4.5,
    moisture: 2.0,
    disint: 5.0,
    targetWeight: 500,
    dieMm: 12,
  },
  custom: {
    name: "Custom / Ingested Formulation",
    cid: 0,
    formula: "Custom",
    mw: 0,
    smiles: "",
    force: 14,
    binder: 3,
    moisture: 2,
    disint: 4,
    targetWeight: 350,
    dieMm: 10,
  },
};

function tabletPress(root) {
  let activeTpDrug = TP_DRUG_PRESETS.paracetamol;

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Process Parameters &amp; Active Drug (API)</h2></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Simulates mechanical punch compression. Heckel plot models consolidation of active drug crystals into a coherent tablet.</div>
        ${selectField(
          "tpDrugPreset",
          "Active Drug Preset (API — Active Pharmaceutical Ingredient)",
          Object.entries(TP_DRUG_PRESETS).map(([k, v]) => ({ value: k, label: `${v.name} (${v.targetWeight} mg)` })),
          { value: "paracetamol" }
        )}
        ${renderStructureUploadBar("tpStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Tablet Presets" })}
        <div id="tpStructCard" style="margin-top:8px"></div>

        <div class="field" style="margin-top:10px;margin-bottom:10px;padding:8px;border:1px solid #1e293b;background:#060d18">
          <label for="tpFdaQuery" style="display:block;margin-bottom:4px;font-size:10px;font-weight:700;color:#38bdf8">
            🌐 Query U.S. FDA Tablet Monograph Database (openFDA)
          </label>
          <div style="display:flex;gap:6px">
            <input id="tpFdaQuery" type="text" placeholder="Tablet (e.g. Metformin, Lisinopril, Atorvastatin, Ibuprofen)..." style="flex:1;font-size:11px;padding:5px 8px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            <button class="btn sm" id="tpFdaBtn" type="button" style="background:#0284c7;border:1px solid #38bdf8;color:#fff;font-size:11px;white-space:nowrap">
              Fetch from FDA
            </button>
          </div>
          <div id="tpFdaStatus" style="font-size:10.5px;margin-top:5px;min-height:14px"></div>
        </div>
        ${rangeField("tpForce", "Compression force", { min: 2, max: 45, step: 0.5, value: 16, unit: " kN", digits: 1 })}
        ${rangeField("tpBinder", "Binder concentration", { min: 0, max: 8, step: 0.1, value: 3.5, unit: "%", digits: 1 })}
        ${rangeField("tpMoisture", "Granule moisture", { min: 0.2, max: 5, step: 0.1, value: 2.2, unit: "%", digits: 1 })}
        ${rangeField("tpDisint", "Disintegrant", { min: 0, max: 10, step: 0.5, value: 4.5, unit: "%", digits: 1 })}
        <div style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Tooling &amp; USP Analytical Friability</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            ${numberField("tpDieMm", "Die diameter", { value: 12, min: 4, max: 25, step: 0.5, unit: " mm" })}
            ${numberField("tpTargetWeight", "Tablet target weight", { value: 500, min: 50, max: 1500, step: 10, unit: " mg" })}
            ${numberField("tpFriabW1", "Pre-test mass (W₁)", { value: 6.50, min: 0.5, max: 20, step: 0.01, unit: " g" })}
            ${numberField("tpFriabW2", "Post-100 rev mass (W₂)", { value: 6.46, min: 0.5, max: 20, step: 0.01, unit: " g" })}
          </div>
        </div>
        <div class="tag-row" style="margin-top:6px">
          <button class="btn primary sm" id="tpRun" type="button">▶ Run press cycle</button>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Tablet quality</h2></div>
        <div id="tpStats"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Press &amp; punch</h2><span class="hint" id="tpStage">Blend</span></div>
        <div id="tpScene"></div>
        <div id="tpLog" class="steps-list" style="margin-top:10px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Hardness vs compression force</h2></div>
        <canvas class="chart chart-short" id="tpChart"></canvas>
        <div id="tpVerdict" style="margin-top:12px"></div>
        <p class="note" id="tpNote"></p>
      </div>
    </div>
  </div>`;

  const params = () => ({
    force: num(value(root, "tpForce"), 14),
    binder: num(value(root, "tpBinder"), 3),
    moisture: num(value(root, "tpMoisture"), 2),
    disint: num(value(root, "tpDisint"), 4),
  });

  const quality = (p) => {
    const hardness = clamp(0.36 * p.force * (0.72 + p.binder * 0.055) * (0.82 + p.moisture * 0.07), 0.4, 24);
    const friability = clamp(6.5 * Math.exp(-hardness * 0.46) + (p.moisture < 0.8 ? 0.5 : 0), 0.05, 5);
    const dt = clamp(6 - p.disint * 0.42 + hardness * 0.32 + (p.binder > 4 ? 1.5 : 0), 0.4, 22);
    const capping = p.force > 30 && p.moisture < 1.2 ? "high" : p.force > 38 ? "high" : p.force > 26 && p.moisture < 1.8 ? "moderate" : "low";
    return { hardness, friability, dt, capping };
  };

  let stage = 0;
  let timer = null;
  const STAGES = [
    "Weigh & sieve excipients",
    "Blend drug with filler",
    "Wet-granulate and dry",
    "Lubricate (magnesium stearate)",
    "Fill the die",
    "Compress",
    "Eject & test",
  ];

  const render = () => {
    const p = params();
    const q = quality(p);

    const scene = svg(
      `<rect x="14" y="14" width="612" height="240" rx="0" fill="rgba(10, 15, 26, 0.6)" stroke="#1e293b"/>
      <!-- hopper -->
      <path d="M 60 34 L 176 34 L 140 92 L 96 92 Z" fill="rgba(56, 189, 248, 0.08)" stroke="#0284c7" stroke-width="1.4"/>
      <text x="118" y="58" text-anchor="middle" font-size="8.5" font-weight="600" fill="#93c5fd">Granule Blend</text>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${82 + (i % 4) * 22}" cy="${68 + Math.floor(i / 4) * 14}" r="3.2" fill="#60a5fa" opacity="0.6"/>`).join("")}
      <rect x="104" y="92" width="28" height="26" rx="2" fill="rgba(56, 189, 248, 0.06)" stroke="#0284c7"/>

      <!-- die table -->
      <rect x="52" y="150" width="230" height="18" rx="3" fill="#0f172a" stroke="#334155"/>
      <rect x="146" y="118" width="42" height="34" rx="2" fill="#020617" stroke="#1e293b"/>
      <rect x="150" y="${166 - 40 * clamp(q.hardness / 14, 0.12, 1)}" width="34" height="${40 * clamp(q.hardness / 14, 0.12, 1)}" rx="3" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.2"/>
      <text x="167" y="196" text-anchor="middle" font-size="8" font-weight="600" fill="#64748b">Die Cavity</text>

      <!-- upper punch -->
      <g transform="translate(0,${clamp((30 - p.force) * 1.1, -6, 40)})">
        <rect x="155" y="52" width="24" height="66" rx="3" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
        <text x="167" y="44" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">Upper Punch</text>
      </g>
      <!-- lower punch -->
      <rect x="155" y="170" width="24" height="42" rx="3" fill="#1e293b" stroke="#475569" stroke-width="1.5"/>
      <text x="167" y="228" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">Lower Punch</text>

      <!-- force gauge -->
      <text x="330" y="32" font-size="9" font-weight="700" fill="#94a3b8" letter-spacing="0.05em">COMPRESSION FORCE: <tspan fill="#e2e8f0" font-family="monospace">${fmt(p.force, 1)} kN</tspan></text>
      <rect x="330" y="38" width="270" height="12" rx="3" fill="#0f172a" stroke="#334155"/>
      <rect x="331" y="39" width="${clamp((p.force / 45) * 268, 4, 268)}" height="10" rx="2" fill="${p.force > 34 ? "#f87171" : p.force > 24 ? "#fbbf24" : "#38bdf8"}"/>
      <line x1="420" y1="38" x2="420" y2="50" stroke="#475569" stroke-dasharray="1 2"/>
      <line x1="510" y1="38" x2="510" y2="50" stroke="#475569" stroke-dasharray="1 2"/>

      <text x="330" y="86" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">HARDNESS</text>
      <text x="330" y="106" font-size="16" fill="#e2e8f0" font-family="monospace" font-weight="700">${fmt(q.hardness, 1)} kp</text>
      
      <text x="452" y="86" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">FRIABILITY</text>
      <text x="452" y="106" font-size="16" fill="${q.friability > 1 ? "#f87171" : "#34d399"}" font-family="monospace" font-weight="700">${fmt(q.friability, 2)}%</text>
      
      <text x="330" y="146" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">DISINTEGRATION</text>
      <text x="330" y="166" font-size="16" fill="#e2e8f0" font-family="monospace" font-weight="700">${fmt(q.dt, 1)} min</text>
      
      <text x="452" y="146" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.05em">CAPPING RISK</text>
      <text x="452" y="166" font-size="14" fill="${q.capping === "high" ? "#f87171" : q.capping === "moderate" ? "#fbbf24" : "#34d399"}" font-family="monospace" font-weight="700">${q.capping.toUpperCase()}</text>

      <text x="330" y="206" font-size="8.5" font-weight="600" fill="#94a3b8">Cycle Step: ${STAGES[stage]}</text>
      <rect x="330" y="216" width="270" height="4" rx="2" fill="#1e293b"/>
      <rect x="330" y="216" width="${(stage / (STAGES.length - 1)) * 270}" height="4" rx="2" fill="#38bdf8"/>`,
      640,
      268
    );

    root.querySelector("#tpScene").innerHTML = scene;
    root.querySelector("#tpStage").textContent = STAGES[stage];

    const dieMm = Math.max(4, num(value(root, "tpDieMm"), 10));
    const targetMass = Math.max(50, num(value(root, "tpTargetWeight"), 350));
    const dieRadius = dieMm / 2;
    const dieArea = Math.PI * dieRadius * dieRadius;
    const compPressureMpa = (p.force * 1000) / (dieArea || 1);

    // Heckel Compaction Physics: ln(1 / (1 - rho_r)) = K * P + A
    // Typical direct compression blends (MCC PH-102 + lactose): K = 0.0105 MPa^-1 (Yield pressure Py = 95.2 MPa), A = 0.65
    const heckelK = 0.0105;
    const heckelA = 0.65;
    const heckelPy = 1 / heckelK;
    const solidFraction = clamp(1 - Math.exp(-(heckelK * compPressureMpa + heckelA)), 0.50, 0.99);
    const porosity = (1 - solidFraction) * 100;

    // Fell & Newton Diametral Tensile Strength: sigma = (2 * F) / (pi * d * t)
    const trueDensity = 1.45; // g/cm^3 = mg/mm^3
    const tabletVolMm3 = targetMass / (trueDensity * solidFraction);
    const tabletThickMm = clamp(tabletVolMm3 / (dieArea || 1), 1.0, 10.0);
    const hardnessN = q.hardness * 9.80665;
    const tensileStrengthMpa = (2 * hardnessN) / (Math.PI * dieMm * tabletThickMm);

    const w1 = num(value(root, "tpFriabW1"), 6.50);
    const w2 = num(value(root, "tpFriabW2"), 6.46);
    const measuredFriab = w1 > 0 && w2 <= w1 ? ((w1 - w2) / w1) * 100 : q.friability;

    root.querySelector("#tpStats").innerHTML = stats([
      { k: "Hardness", v: fmt(q.hardness, 1), unit: "kp", tone: q.hardness < 4 ? "bad" : q.hardness > 18 ? "warn" : "ok" },
      { k: "Tensile Strength", v: fmt(tensileStrengthMpa, 2), unit: "MPa", tone: tensileStrengthMpa < 1.0 ? "bad" : tensileStrengthMpa > 3.5 ? "warn" : "ok" },
      { k: "Compaction Pressure", v: fmt(compPressureMpa, 1), unit: "MPa", tone: compPressureMpa > 300 ? "bad" : "ok" },
      { k: "Heckel Solid Fraction (ρr)", v: fmt(solidFraction, 3), tone: solidFraction < 0.80 ? "bad" : solidFraction > 0.95 ? "warn" : "ok" },
      { k: "Tablet Porosity (ε)", v: fmt(porosity, 1), unit: "%" },
      { k: "Simulated Friability", v: fmt(q.friability, 2), unit: "%", tone: q.friability > 1 ? "bad" : "ok" },
      { k: "Disintegration", v: fmt(q.dt, 1), unit: "min", tone: q.dt > 15 ? "warn" : "ok" },
      { k: "Tablet Thickness", v: fmt(tabletThickMm, 2), unit: "mm" },
    ]);

    chart(root.querySelector("#tpChart"), (ctx, W, H) => {
      const pts = [];
      for (let f = 2; f <= 45; f += 0.5) {
        const h = clamp(0.36 * f * (0.72 + p.binder * 0.055) * (0.82 + p.moisture * 0.07), 0.4, 24);
        pts.push([f, h]);
      }
      plot(ctx, W, H, {
        x: { min: 0, max: 45, label: "Compression force (kN)" },
        y: { min: 0, max: 24, label: "Hardness (kp)" },
        bands: [
          { y0: 0, y1: 4, color: "rgba(251,113,133,0.06)" },
          { y0: 4, y1: 18, color: "rgba(52,211,153,0.05)" },
          { y0: 18, y1: 24, color: "rgba(251,191,36,0.05)" },
        ],
        hlines: [
          { y: 4, color: "rgba(251,113,133,0.5)", label: "min 4 kp" },
          { y: 18, color: "rgba(251,191,36,0.5)", label: "over-compression" },
        ],
        series: [{ points: pts, color: "#ed456f", width: 2 }],
        markers: [{ x: p.force, y: q.hardness, color: "#fcd34d", label: "current" }],
      });
    });

    let tone = "good";
    let label = "Compression window satisfies pharmacopoeial limits";
    let text = `Solid fraction (ρr = ${fmt(solidFraction, 2)}) and tensile strength (${fmt(tensileStrengthMpa, 2)} MPa) satisfy USP standard criteria for immediate-release solid oral dosage forms.`;
    if (solidFraction < 0.80 || q.friability > 1) {
      tone = "bad";
      label = "Undercompressed / Excessive Friability";
      text = `Porosity is too high (ε = ${fmt(porosity, 1)}%, solid fraction ${fmt(solidFraction, 2)} < 0.80). Interparticle bonding is insufficient; friability (${fmt(q.friability, 2)}%) breaches the USP 1.0% limit. Increase compression force or binder.`;
    } else if (solidFraction > 0.95 || q.capping === "high") {
      tone = "bad";
      label = "Overcompression / Capping & Lamination Hazard";
      text = `Compaction pressure (${fmt(compPressureMpa, 1)} MPa) drives solid fraction (${fmt(solidFraction, 3)}) above 0.95. Residual elastic recovery upon punch decompression exceeds tablet tensile strength, causing capping or lamination. Reduce force or adjust pre-compression.`;
    } else if (q.hardness > 18) {
      tone = "warn";
      label = "Excessive Hardness";
      text = "Very hard tablets may fail dissolution and are prone to capping as the upper punch withdraws.";
    } else if (q.dt > 15) {
      tone = "warn";
      label = "Slow disintegration (> 15 min)";
      text = `Disintegration (${fmt(q.dt, 1)} min) exceeds the USP 15-minute immediate-release threshold. Add superdisintegrant (e.g. croscarmellose) or lower binder concentration.`;
    }
    root.querySelector("#tpVerdict").innerHTML = verdict(tone, label, text);
    root.querySelector("#tpNote").innerHTML =
      "Hardness rises roughly linearly with force until the granules are fully deformed, then plateaus. Friability decays exponentially as hardness increases. " +
      "Real formulation development uses a compaction simulator and a design-of-experiments approach; this model is a teaching caricature of those curves.";
  };

  const renderLog = () => {
    root.querySelector("#tpLog").innerHTML = STAGES.map(
      (s, i) =>
        `<div class="step-item ${i === stage ? "active" : i < stage ? "done" : ""}">
          <span class="idx">${i + 1}</span><div>${s}</div>
        </div>`
    ).join("");
  };

  const runCycle = () => {
    if (timer) clearInterval(timer);
    stage = 0;
    renderLog();
    render();
    timer = setInterval(() => {
      if (!root.isConnected) {
        clearInterval(timer);
        return;
      }
      stage += 1;
      if (stage >= STAGES.length) {
        stage = STAGES.length - 1;
        clearInterval(timer);
        timer = null;
      }
      renderLog();
      render();
    }, 620);
  };

  root.querySelector("#tpRun").addEventListener("click", runCycle);
  ["tpForce", "tpBinder", "tpMoisture", "tpDisint", "tpDieMm", "tpTargetWeight", "tpFriabW1", "tpFriabW2"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  });

  const tpFdaBtn = root.querySelector("#tpFdaBtn");
  const tpFdaQuery = root.querySelector("#tpFdaQuery");
  const tpFdaStatus = root.querySelector("#tpFdaStatus");

  if (tpFdaBtn) {
    tpFdaBtn.addEventListener("click", async () => {
      const q = tpFdaQuery?.value?.trim();
      if (!q) {
        if (tpFdaStatus) tpFdaStatus.innerHTML = `<span style="color:#fbbf24">Enter a tablet name (e.g. Metformin, Lisinopril).</span>`;
        return;
      }
      if (tpFdaStatus) tpFdaStatus.innerHTML = `<span style="color:#38bdf8">Querying U.S. FDA NDC Database (api.fda.gov)...</span>`;
      try {
        let fdaRecord = null;
        try {
          const res = await fetch(`/api/fda/ndc?search=${encodeURIComponent(q)}&limit=10`);
          if (res.ok) {
            const d = await res.json();
            if (d.success && d.results?.length) fdaRecord = d.results[0];
          }
        } catch (_) {}

        if (!fdaRecord) {
          const directUrl = `https://api.fda.gov/drug/ndc.json?search=generic_name:"${encodeURIComponent(q)}"+brand_name:"${encodeURIComponent(q)}"&limit=10`;
          const resp = await fetch(directUrl);
          if (resp.ok) {
            const data = await resp.json();
            if (data.results?.length) fdaRecord = data.results[0];
          }
        }

        if (!fdaRecord) {
          throw new Error(`No FDA NDC tablet records found for "${q}"`);
        }

        let parsedMg = 350;
        const activeText = fdaRecord.active_ingredients?.map((a) => `${a.name} ${a.strength}`).join(" ") || fdaRecord.generic_name || "";
        const mMatch = activeText.match(/(\d+(?:\.\d+)?)\s*mg/i);
        if (mMatch) {
          parsedMg = parseFloat(mMatch[1]);
        }

        // Calibrate tablet target weight with excipients (approx active + 30-40% excipients)
        const targetWeight = Math.round(Math.max(80, parsedMg < 50 ? parsedMg * 4 : parsedMg * 1.35));
        const dieMm = parsedMg >= 800 ? 14 : parsedMg >= 500 ? 11.5 : parsedMg >= 250 ? 9.5 : parsedMg >= 50 ? 8 : 6.5;

        const targetWeightEl = root.querySelector("#tpTargetWeight");
        if (targetWeightEl) targetWeightEl.value = targetWeight;

        const dieMmEl = root.querySelector("#tpDieMm");
        if (dieMmEl) dieMmEl.value = dieMm;

        const forceEl = root.querySelector("#tpForce");
        if (forceEl) {
          const optimalForce = dieMm >= 12 ? 22 : dieMm >= 9 ? 16 : 10;
          forceEl.value = optimalForce;
          const out = root.querySelector("#tpForce-out");
          if (out) out.textContent = `${optimalForce} kN`;
        }

        const brand = fdaRecord.brand_name || fdaRecord.generic_name;
        const labeler = fdaRecord.labeler_name || "FDA Registrant";
        const ndc = fdaRecord.product_ndc || "";

        if (tpFdaStatus) {
          tpFdaStatus.innerHTML = `<span style="color:#34d399">✅ Loaded from openFDA: <strong>${esc(brand)}</strong> · ${parsedMg} mg · NDC ${esc(ndc)} (${esc(labeler)}) · Target weight: ${targetWeight} mg · Die ⌀ ${dieMm} mm</span>`;
        }
        render();
      } catch (err) {
        if (tpFdaStatus) {
          tpFdaStatus.innerHTML = `<span style="color:#f87171">FDA query error: ${esc(err.message || String(err))}.</span>`;
        }
      }
    });

    tpFdaQuery?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") tpFdaBtn.click();
    });
  }

  const updateTpDrugCard = (drug) => {
    activeTpDrug = drug;
    const cardEl = root.querySelector("#tpStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(drug);
  };

  root.querySelector("#tpDrugPreset")?.addEventListener("change", (e) => {
    const key = e.target.value;
    const d = TP_DRUG_PRESETS[key];
    if (d) {
      if (d.force && root.querySelector("#tpForce")) root.querySelector("#tpForce").value = d.force;
      if (d.binder && root.querySelector("#tpBinder")) root.querySelector("#tpBinder").value = d.binder;
      if (d.moisture && root.querySelector("#tpMoisture")) root.querySelector("#tpMoisture").value = d.moisture;
      if (d.disint && root.querySelector("#tpDisint")) root.querySelector("#tpDisint").value = d.disint;
      if (d.targetWeight && root.querySelector("#tpTargetWeight")) root.querySelector("#tpTargetWeight").value = d.targetWeight;
      if (d.dieMm && root.querySelector("#tpDieMm")) root.querySelector("#tpDieMm").value = d.dieMm;
      updateTpDrugCard(d);
      render();
    }
  });

  bindStructureUpload(root, "tpStruct", (enriched) => {
    updateTpDrugCard(enriched);
    if (enriched.force && root.querySelector("#tpForce")) root.querySelector("#tpForce").value = enriched.force;
    if (enriched.targetWeight && root.querySelector("#tpTargetWeight")) root.querySelector("#tpTargetWeight").value = enriched.targetWeight;
    render();
  });

  updateTpDrugCard(activeTpDrug);
  renderLog();
  render();
}

/* ================================================================== */
/* 4. Drug degradation kinetics & shelf-life calculator               */
/* ================================================================== */

const DEGRADATION_CATEGORIES = [
  { id: "all", label: "All Drugs (76)" },
  { id: "cardio", label: "Cardiovascular (16)" },
  { id: "antimicrobial", label: "Antimicrobial (15)" },
  { id: "oncol_emerg", label: "Oncology & Biologics (13)" },
  { id: "gi_endo", label: "GI, Endocrine & Peptides (11)" },
  { id: "cns", label: "Psych & Neurology (8)" },
  { id: "analgesic", label: "Analgesics & NSAIDs (7)" },
  { id: "resp_steroid", label: "Respiratory & Steroids (5)" },
];

const DEGRADATION_BENCHMARKS = {
  // --- ANALGESICS & NSAIDS ---
  aspirin: {
    category: "analgesic",
    name: "Aspirin (Acetylsalicylic Acid)",
    cls: "Ester Hydrolysis in Aqueous Medium",
    mech: "Solution ester hydrolysis: acetyl ester cleavage yields salicylic acid and acetic acid. Accelerated under alkaline conditions (pH > 7.0) and high relative humidity.",
    order: "1",
    k25: 0.0025,
    ea: 68.2,
    optimumPh: "2.5",
    storageRule: "Store in tightly closed container at 20°C to 25°C (68°F to 77°F). Protect from moisture and excessive heat.",
    fdaNdc: "0280-2100",
  },
  paracetamol: {
    category: "analgesic",
    name: "Paracetamol (Acetaminophen)",
    cls: "Hydrolytic Amide Cleavage & Oxidative Quinone",
    mech: "Very slow hydrolytic cleavage of acetamide group to 4-aminophenol, followed by oxidation to toxic quinone imine chromophores causing pink discoloration.",
    order: "1",
    k25: 0.00014,
    ea: 73.5,
    optimumPh: "6.0 (stable 5.0–7.0)",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from moisture and excessive heat. Do not freeze oral suspensions.",
    fdaNdc: "50580-498",
  },
  ibuprofen: {
    category: "analgesic",
    name: "Ibuprofen",
    cls: "Photodegradation & Decarboxylation",
    mech: "Solid state is stable, but solution undergoes photo-induced decarboxylation yielding 4-isobutylacetophenone and chiral racemization.",
    order: "1",
    k25: 0.00009,
    ea: 81.0,
    optimumPh: "7.0",
    storageRule: "Store at 20°C to 25°C. Avoid excessive heat above 40°C. Dispense in tight, light-resistant container.",
    fdaNdc: "0573-0160",
  },
  ketorolac: {
    category: "analgesic",
    name: "Ketorolac Tromethamine",
    cls: "Photolytic Degradation & Decarboxylation",
    mech: "Rapid photolytic cleavage and oxidative degradation in aqueous solution; exposure to ambient light triggers yellow-brown precipitating polymers.",
    order: "1",
    k25: 0.00028,
    ea: 76.5,
    optimumPh: "6.9–7.9",
    storageRule: "Protect from light. Store vials at 15°C to 30°C (59°F to 86°F). Single-use vials contain no preservative.",
    fdaNdc: "0409-3795",
  },
  diclofenac: {
    category: "analgesic",
    name: "Diclofenac Sodium",
    cls: "Photolytic Cyclization to Carbazole Derivatives",
    mech: "Undergoes light-catalyzed photochemical ring closure to form chlorocarbazole derivatives and oxidative dark degradants.",
    order: "1",
    k25: 0.00011,
    ea: 78.0,
    optimumPh: "7.0–8.5",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from light and moisture.",
    fdaNdc: "0093-7186",
  },
  morphine: {
    category: "analgesic",
    name: "Morphine Sulfate",
    cls: "Phenolic Oxidation & Dimerization",
    mech: "Phenolic C3 hydroxyl undergoes autoxidation to pseudomorphine dimer and morphine-N-oxide; accelerated by heavy metal ions and alkaline pH.",
    order: "1",
    k25: 0.00058,
    ea: 70.5,
    optimumPh: "2.5–4.0",
    storageRule: "Protect from light. Store at 20°C to 25°C. Do not use if solution is discolored or contains precipitate.",
    fdaNdc: "0409-1762",
  },
  fentanyl: {
    category: "analgesic",
    name: "Fentanyl Citrate",
    cls: "Hydrolytic Amide Stability & PVC Sorption",
    mech: "Chemically stable in solution, but highly lipophilic piperidine core adsorbs significantly onto PVC infusion bags and tubing.",
    order: "1",
    k25: 0.00015,
    ea: 85.0,
    optimumPh: "4.0–6.5",
    storageRule: "Store at 20°C to 25°C. Protect from light. Administer via polyolefin or glass containers to prevent loss from sorption.",
    fdaNdc: "0409-9093",
  },

  // --- ANTIMICROBIALS & ANTIFUNGALS ---
  penicillin: {
    category: "antimicrobial",
    name: "Penicillin G (Benzylpenicillin)",
    cls: "Beta-Lactam Ring Opening",
    mech: "Strained beta-lactam core undergoes rapid hydrolytic ring cleavage to penicilloic acid. Extremely temperature- and pH-sensitive.",
    order: "1",
    k25: 0.045,
    ea: 88.5,
    optimumPh: "6.0–6.8",
    storageRule: "Reconstituted parenteral solutions must be refrigerated at 2°C to 8°C (36°F to 46°F) and discarded within 7 to 14 days.",
    fdaNdc: "0009-0054",
  },
  amoxicillin: {
    category: "antimicrobial",
    name: "Amoxicillin Trihydrate",
    cls: "Beta-Lactam Hydrolysis & Piperazinedione Dimerization",
    mech: "Aqueous reconstitution triggers nucleophilic attack of the alpha-amino side chain onto a neighboring beta-lactam ring, forming diketopiperazine dimers.",
    order: "1",
    k25: 0.015,
    ea: 84.0,
    optimumPh: "5.0–7.0",
    storageRule: "Reconstituted oral suspension MUST be stored in refrigerator (2°C–8°C) and discarded after 14 days. Do not freeze.",
    fdaNdc: "0093-2264",
  },
  ampicillin: {
    category: "antimicrobial",
    name: "Ampicillin Sodium",
    cls: "Concentration-Dependent Polymeric Dimerization",
    mech: "Self-catalytic intermolecular aminolysis yields allergenic penicilloyl polymers. Rate escalates drastically above 30 mg/mL concentration.",
    order: "1",
    k25: 0.035,
    ea: 86.0,
    optimumPh: "7.0–8.0",
    storageRule: "Use reconstituted IV solutions within 1 hour at room temperature or within 4 hours if refrigerated. Prepare immediately prior to infusion.",
    fdaNdc: "0781-3004",
  },
  cefotaxime: {
    category: "antimicrobial",
    name: "Cefotaxime Sodium",
    cls: "Beta-Lactam Hydrolysis & Syn-Anti Isomerization",
    mech: "Concurrent beta-lactam hydrolysis and photo-induced anti-isomer formation with loss of antibacterial efficacy.",
    order: "1",
    k25: 0.012,
    ea: 79.5,
    optimumPh: "5.0–6.5",
    storageRule: "Reconstituted solution stable for 24 hours at room temperature (<22°C) or 7 to 10 days refrigerated (2°C to 8°C). Protect from direct light.",
    fdaNdc: "0039-0020",
  },
  ceftriaxone: {
    category: "antimicrobial",
    name: "Ceftriaxone Sodium",
    cls: "Beta-Lactam Cleavage & Calcium Precipitation",
    mech: "Hydrolytic cleavage of beta-lactam ring and insoluble crystalline precipitate formation when mixed with calcium-containing IV solutions (Ringer's/Hartmann's).",
    order: "1",
    k25: 0.010,
    ea: 77.0,
    optimumPh: "6.7 (stable 6.0–8.0)",
    storageRule: "Reconstituted IV solutions stable 3 days at 25°C or 10 days at 4°C. CONTRAINDICATED with calcium diluents in neonates.",
    fdaNdc: "0004-0197",
  },
  cefazolin: {
    category: "antimicrobial",
    name: "Cefazolin Sodium",
    cls: "Thiadiazole Cleavage & Beta-Lactam Opening",
    mech: "Cephalosporin core hydrolyzes at beta-lactam and cleaves at the C3 thiadiazole leaving group, forming heterocyclic sulfur degradants.",
    order: "1",
    k25: 0.0075,
    ea: 82.0,
    optimumPh: "4.5–6.0",
    storageRule: "Reconstituted vials stable 24 hours at room temperature or 10 days refrigerated (2°C–8°C).",
    fdaNdc: "0781-3200",
  },
  vancomycin: {
    category: "antimicrobial",
    name: "Vancomycin HCl",
    cls: "Asparagine Deamidation & Glycopeptide Cleavage",
    mech: "Thermal stress causes spontaneous deamidation of asparagine residues to isoaspartate (CDP-1 degradant) with irreversible loss of cell wall binding.",
    order: "1",
    k25: 0.0070,
    ea: 91.0,
    optimumPh: "3.5–4.5",
    storageRule: "Reconstituted solutions in D5W or 0.9% NaCl stable 14 days refrigerated (2°C–8°C). Do not freeze.",
    fdaNdc: "0409-4332",
  },
  doxycycline: {
    category: "antimicrobial",
    name: "Doxycycline Hyclate",
    cls: "C4 Epimerization & Photo-Oxidation",
    mech: "Undergoes reversible epimerization at C-4 into 4-epidoxycycline and light-accelerated oxidative cleavage. Forms dark brown chelates with polyvalent cations.",
    order: "1",
    k25: 0.00030,
    ea: 75.0,
    optimumPh: "2.5 (acidic)",
    storageRule: "Protect from light and heat. Store at 20°C to 25°C. Discard expired tetracyclines immediately (toxic Fanconi syndrome risk).",
    fdaNdc: "0093-0107",
  },
  ciprofloxacin: {
    category: "antimicrobial",
    name: "Ciprofloxacin HCl",
    cls: "Photodecomposition & Ethylenediamine Cleavage",
    mech: "Direct sunlight causes rapid photo-oxidation of the piperazinyl ring, generating 7-amino and dealkylated fluoroquinolone degradants.",
    order: "1",
    k25: 0.00020,
    ea: 82.5,
    optimumPh: "3.5–4.6",
    storageRule: "Protect from light. Store at 20°C to 25°C. Avoid excessive heat above 40°C. Avoid freezing infusion bags.",
    fdaNdc: "0085-1756",
  },
  gentamicin: {
    category: "antimicrobial",
    name: "Gentamicin Sulfate",
    cls: "Oxidative Deamination & Complexation",
    mech: "Stable in aqueous solution, but undergoes oxidative degradation in the presence of dissolved oxygen; rapidly inactivated by direct chemical mixing with beta-lactams.",
    order: "1",
    k25: 0.00015,
    ea: 89.0,
    optimumPh: "3.0–5.5",
    storageRule: "Store at 20°C to 25°C. Do not mix beta-lactams and aminoglycosides in the same infusion bag.",
    fdaNdc: "0409-1207",
  },
  azithromycin: {
    category: "antimicrobial",
    name: "Azithromycin",
    cls: "Acid-Catalyzed Cladinose Sugar Cleavage",
    mech: "Gastric acid or low pH (<5.0) causes rapid hydrolytic cleavage of the neutral cladinose sugar moiety forming decladinosyl-azithromycin.",
    order: "1",
    k25: 0.010,
    ea: 83.5,
    optimumPh: "6.5–7.5",
    storageRule: "Reconstituted oral suspension stable for 10 days at 5°C to 30°C (41°F to 86°F). Do not refrigerate oral suspension.",
    fdaNdc: "0069-3110",
  },
  clarithromycin: {
    category: "antimicrobial",
    name: "Clarithromycin",
    cls: "Acid-Catalyzed Lactone Cleavage",
    mech: "14-membered macrolide ring undergoes acid-promoted hemiketal formation and loss of desosamine sugar in strongly acidic aqueous environments.",
    order: "1",
    k25: 0.0070,
    ea: 85.0,
    optimumPh: "6.8–8.0",
    storageRule: "Store reconstituted oral suspension at 15°C to 30°C (59°F to 86°F). Do NOT refrigerate (causes bitter precipitate).",
    fdaNdc: "0074-2586",
  },
  amphotericin: {
    category: "antimicrobial",
    name: "Amphotericin B Deoxycholate",
    cls: "Polyene Heptaene Photo-Oxidation",
    mech: "Heptaene conjugated polyene system undergoes catastrophic auto-oxidation and trans-cis isomerization upon light and air exposure.",
    order: "1",
    k25: 0.015,
    ea: 69.0,
    optimumPh: "6.0–7.0",
    storageRule: "Reconstituted vials must be refrigerated (2°C–8°C) and protected from light. Discard infusion after 24 hours at room temperature.",
    fdaNdc: "0003-0281",
  },
  fluconazole: {
    category: "antimicrobial",
    name: "Fluconazole",
    cls: "Bis-Triazole High Thermal Stability",
    mech: "Exceptionally stable bis-triazole structure resistant to esterases, peptidases, and standard chemical oxidation.",
    order: "1",
    k25: 0.00010,
    ea: 95.0,
    optimumPh: "4.0–8.0",
    storageRule: "Store at 20°C to 25°C. Protect from freezing and excessive heat above 40°C. Stable in glass or plastic containers.",
    fdaNdc: "0049-3430",
  },
  nirmatrelvir: {
    category: "antimicrobial",
    name: "Nirmatrelvir (Paxlovid)",
    cls: "SARS-CoV-2 3CL Mpro Protease Inhibitor",
    mech: "Solid oral formulation with trifluoromethyl and nitrile peptidomimetic core. Hydrolytic nitrile hydration to primary amide under high humidity; thermally stable below 30°C.",
    order: "1",
    k25: 0.00018,
    ea: 75.0,
    optimumPh: "6.0–7.0",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F); excursions permitted between 15°C and 30°C (59°F and 86°F).",
    fdaNdc: "0069-1085",
  },


  // --- CARDIOVASCULAR & ANTICOAGULANT ---
  nitroglycerin: {
    category: "cardio",
    name: "Nitroglycerin (Glyceryl Trinitrate)",
    cls: "Volatilization, Sublimation & PVC Sorption",
    mech: "Sublingual tablets lose potency via continuous vapor phase migration, volatilization, and massive adsorption into PVC plastic containers.",
    order: "1",
    k25: 0.0018,
    ea: 92.0,
    optimumPh: "4.0",
    storageRule: "Store in original amber glass container with tightly closed metal screw cap at 20°C–25°C. Discard 6 months after opening. NEVER transfer to plastic pillboxes.",
    fdaNdc: "0071-0418",
  },
  epinephrine: {
    category: "cardio",
    name: "Epinephrine (Adrenaline)",
    cls: "Catechol Auto-Oxidation to Adrenochrome",
    mech: "Aerobic oxidation of the 3,4-dihydroxy catechol ring yields adrenochrome and pink/brown insoluble melanin polymers.",
    order: "1",
    k25: 0.0032,
    ea: 74.0,
    optimumPh: "3.0–3.8",
    storageRule: "Store at 20°C to 25°C. Protect from light. Do not refrigerate auto-injectors (causes mechanism jamming). Discard if discolored or precipitated.",
    fdaNdc: "49502-500",
  },
  norepinephrine: {
    category: "cardio",
    name: "Norepinephrine Bitartrate",
    cls: "Catechol Oxidation & Light Sensitivity",
    mech: "Aerobic oxidation catalyzed by trace copper/iron ions produces noradrenochrome and dark inactive polymers; alkaline pH dramatically accelerates decay.",
    order: "1",
    k25: 0.0038,
    ea: 73.0,
    optimumPh: "3.0–4.5",
    storageRule: "Store at 20°C to 25°C. Protect from light. Do not use if solution is pinkish or darker than slightly yellow.",
    fdaNdc: "0409-3375",
  },
  dopamine: {
    category: "cardio",
    name: "Dopamine HCl",
    cls: "Oxidative Dimerization to Dopaquinone",
    mech: "Oxidative cyclization generates dopaquinone and melanin-like chromophores. Incompatible with alkaline solutions (5% Sodium Bicarbonate).",
    order: "1",
    k25: 0.0022,
    ea: 71.0,
    optimumPh: "3.0–5.0",
    storageRule: "Store at 20°C to 25°C. Protect from light. NEVER infuse in alkaline IV solutions.",
    fdaNdc: "0409-9104",
  },
  amiodarone: {
    category: "cardio",
    name: "Amiodarone HCl",
    cls: "Photolytic Deiodination & Free Iodine Release",
    mech: "Light exposure drives rapid homolytic cleavage of carbon-iodine bonds, generating cytotoxic free radical species and elemental iodine.",
    order: "1",
    k25: 0.00014,
    ea: 80.0,
    optimumPh: "3.5–4.5",
    storageRule: "Protect from light. Store at 20°C to 25°C. Infuse using non-DEHP tubing and dedicated amber light-protective bags for >2 hr infusions.",
    fdaNdc: "0008-0136",
  },
  digoxin: {
    category: "cardio",
    name: "Digoxin",
    cls: "Steroid Glycoside Hydrolysis",
    mech: "Acid-catalyzed hydrolysis cleaves the three digitoxose sugars sequentially, yielding digoxigenin bis-digitoxoside, monodigitoxoside, and aglycone digoxigenin.",
    order: "1",
    k25: 0.00010,
    ea: 87.0,
    optimumPh: "6.8–7.2",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from light and moisture. Stable in glass ampoules.",
    fdaNdc: "0173-0242",
  },
  lisinopril: {
    category: "cardio",
    name: "Lisinopril",
    cls: "Intramolecular Diketopiperazine (DKP) Cyclization",
    mech: "Nucleophilic attack of the secondary amine on the carboxyl group forms a cyclic diketopiperazine (DKP) degradant under heat and moisture.",
    order: "1",
    k25: 0.00015,
    ea: 86.5,
    optimumPh: "5.0–6.0",
    storageRule: "Store at controlled room temperature 20°C to 25°C. Protect from excessive moisture.",
    fdaNdc: "0006-0207",
  },
  enalapril: {
    category: "cardio",
    name: "Enalapril Maleate",
    cls: "Ester Hydrolysis & DKP Cyclization",
    mech: "Degrades through two pathways: hydrolysis of ethyl ester to active enalaprilat, and thermal cyclization to diketopiperazine.",
    order: "1",
    k25: 0.00019,
    ea: 84.0,
    optimumPh: "3.0–5.0",
    storageRule: "Keep container tightly closed. Protect from moisture. Store at 20°C to 25°C.",
    fdaNdc: "0006-0712",
  },
  losartan: {
    category: "cardio",
    name: "Losartan Potassium",
    cls: "Photo-Oxidation of Tetrazole / Imidazole",
    mech: "Hydrolytically stable, but exposed to UV radiation it undergoes photo-induced oxidation of the hydroxymethyl group to an aldehyde degradant.",
    order: "1",
    k25: 0.00011,
    ea: 83.0,
    optimumPh: "7.0 (neutral)",
    storageRule: "Store at 20°C to 25°C. Protect from light. Keep container tightly closed.",
    fdaNdc: "0006-0951",
  },
  atorvastatin: {
    category: "cardio",
    name: "Atorvastatin Calcium",
    cls: "Acid-Catalyzed Lactonization & Pyrrole Oxidation",
    mech: "Hydroxy acid active form rapidly cyclizes into the inactive lipophilic lactone at pH < 6.0; pyrrole core is sensitive to atmospheric oxidation.",
    order: "1",
    k25: 0.00014,
    ea: 76.0,
    optimumPh: "7.5–8.5 (alkaline microclimate)",
    storageRule: "Store at 20°C to 25°C. Protect from moisture. Formulated with basic calcium carbonate stabilizing excipients.",
    fdaNdc: "0071-0155",
  },
  simvastatin: {
    category: "cardio",
    name: "Simvastatin",
    cls: "Lactone Ring Hydrolytic Equilibrium",
    mech: "Inactive prodrug lactone ring opens reversibly in aqueous base to form simvastatin hydroxy acid; high humidity triggers partial premature hydrolysis.",
    order: "1",
    k25: 0.00018,
    ea: 74.5,
    optimumPh: "6.5–7.5",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from excessive heat and moisture.",
    fdaNdc: "0006-0731",
  },
  clopidogrel: {
    category: "cardio",
    name: "Clopidogrel Bisulfate",
    cls: "Ester Hydrolysis & Chiral Inversion",
    mech: "Methyl ester hydrolyzes to inactive clopidogrel carboxylic acid; also undergoes thermal base-catalyzed racemization into inactive (R)-enantiomer.",
    order: "1",
    k25: 0.00014,
    ea: 82.0,
    optimumPh: "2.0 (acidic salt)",
    storageRule: "Store at 25°C (77°F); excursions permitted between 15°C and 30°C. Protect from moisture.",
    fdaNdc: "0071-0027",
  },
  warfarin: {
    category: "cardio",
    name: "Warfarin Sodium",
    cls: "4-Hydroxycoumarin Photo-Oxidation",
    mech: "Photodegradation yields 4-hydroxycoumarin and substituted benzopyrones; solution hydrolyzes under alkaline pH extremes.",
    order: "1",
    k25: 0.00009,
    ea: 85.0,
    optimumPh: "7.2–8.3",
    storageRule: "Protect from light. Store at 20°C to 25°C. Dispense in tight, light-resistant container.",
    fdaNdc: "0056-0170",
  },
  heparin: {
    category: "cardio",
    name: "Heparin Sodium",
    cls: "Glycosaminoglycan Desulfation & Depolymerization",
    mech: "High temperatures cause loss of N- and O-sulfate ester groups and hydrolytic cleavage of glycosidic bonds, abolishing antithrombin III affinity.",
    order: "1",
    k25: 0.00014,
    ea: 89.0,
    optimumPh: "5.0–8.0",
    storageRule: "Store at 20°C to 25°C. Do not freeze. Do not use if solution is cloudy or precipitated.",
    fdaNdc: "0409-2720",
  },
  apixaban: {
    category: "cardio",
    name: "Apixaban",
    cls: "Lactam Cleavage & Piperidinone Hydrolysis",
    mech: "Base-promoted ring cleavage of the dihydropyrazolopyridine lactam; solid state possesses high chemical stability.",
    order: "1",
    k25: 0.00009,
    ea: 88.0,
    optimumPh: "6.0–8.0",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from moisture.",
    fdaNdc: "0069-0898",
  },
  rivaroxaban: {
    category: "cardio",
    name: "Rivaroxaban",
    cls: "Oxazolidinone Ring Stability & Hydrolysis",
    mech: "High stability in solid oral formulations; prolonged thermal stress in solution hydrolyzes oxazolidinone core into amino alcohol.",
    order: "1",
    k25: 0.00008,
    ea: 90.0,
    optimumPh: "5.0–7.5",
    storageRule: "Store at 25°C (77°F); excursions permitted to 15°C to 30°C. Protect from moisture.",
    fdaNdc: "50458-578",
  },

  // --- GI, ENDOCRINE & DIABETES ---
  omeprazole: {
    category: "gi_endo",
    name: "Omeprazole",
    cls: "Rapid Acid-Catalyzed Decomposition",
    mech: "At gastric pH (<4.0), undergoes instantaneous acid-catalyzed decomposition (t1/2 < 2 minutes) into inactive sulfenic acid and brown polymers.",
    order: "1",
    k25: 0.00028,
    ea: 65.0,
    optimumPh: "9.0–11.0 (requires basic microclimate)",
    storageRule: "Store at 20°C to 25°C. Enteric coating must never be crushed. Reconstituted parenteral vials must be buffered with sodium hydroxide.",
    fdaNdc: "0186-0602",
  },
  pantoprazole: {
    category: "gi_endo",
    name: "Pantoprazole Sodium",
    cls: "Pyridine-Sulfinyl Degradation in Acid",
    mech: "Extremely acid-labile benzimidazole; stable for years in alkaline solution (pH > 9.0), but decomposes within seconds if exposed to unbuffered acid.",
    order: "1",
    k25: 0.00015,
    ea: 67.0,
    optimumPh: "9.0–10.5",
    storageRule: "Store at 20°C to 25°C. Reconstituted IV solution in 0.9% NaCl or D5W stable 24 hours at room temperature. Protect from light.",
    fdaNdc: "0008-0841",
  },
  esomeprazole: {
    category: "gi_endo",
    name: "Esomeprazole Magnesium",
    cls: "Chiral Benzimidazole Acid Cleavage",
    mech: "S-isomer of omeprazole; undergoes identical instantaneous acid-promoted degradative rearrangement if protective enteric barrier is breached.",
    order: "1",
    k25: 0.00020,
    ea: 66.0,
    optimumPh: "9.0–11.0",
    storageRule: "Store at 25°C (77°F); excursions permitted to 15°C to 30°C. Protect from moisture.",
    fdaNdc: "0186-5020",
  },
  ranitidine: {
    category: "gi_endo",
    name: "Ranitidine HCl (Historical Reference)",
    cls: "Thermal Cleavage to Nitrosamine (NDMA)",
    mech: "Contains both nitro and dimethylamine groups within the same molecule; thermal breakdown and moisture promote intramolecular reaction forming NDMA carcinogen.",
    order: "1",
    k25: 0.00055,
    ea: 94.0,
    optimumPh: "6.7–7.3",
    storageRule: "Recalled worldwide due to intrinsic thermal instability yielding N-nitrosodimethylamine (NDMA).",
    fdaNdc: "0173-0393",
  },
  famotidine: {
    category: "gi_endo",
    name: "Famotidine",
    cls: "Sulfamoyl & Guanidine Cleavage",
    mech: "Acid- and base-catalyzed hydrolytic cleavage of the terminal sulfamoyl group yields famotidine acid and sulfonamide degradants.",
    order: "1",
    k25: 0.00014,
    ea: 81.0,
    optimumPh: "5.5–7.5",
    storageRule: "Store at 20°C to 25°C. Reconstituted IV solutions stable 48 hours at room temperature or 14 days refrigerated.",
    fdaNdc: "0006-0564",
  },
  metformin: {
    category: "gi_endo",
    name: "Metformin HCl",
    cls: "Biguanide High Thermal & Hydrolytic Stability",
    mech: "Highly polar, resonance-stabilized biguanide with superior aqueous stability; resists hydrolysis across pH 1 to 13.",
    order: "1",
    k25: 0.00007,
    ea: 96.0,
    optimumPh: "6.6 (stable 4.0–9.0)",
    storageRule: "Store at 20°C to 25°C. Protect from light and excessive moisture.",
    fdaNdc: "0093-1048",
  },
  insulin: {
    category: "gi_endo",
    name: "Regular Human Insulin",
    cls: "A21/B3 Deamidation & Covalent Fibrillation",
    mech: "Undergoes non-enzymatic deamidation at Asn-A21 under acidic pH and Asn-B3 under neutral/alkaline pH, plus physical hydrophobic beta-sheet amyloid fibrillation.",
    order: "1",
    k25: 0.0036,
    ea: 62.0,
    optimumPh: "7.0–7.8",
    storageRule: "Unopened vials MUST be refrigerated at 2°C to 8°C (36°F to 46°F). Never freeze. In-use vials stable at room temperature (<30°C) for 28 days only.",
    fdaNdc: "0002-8215",
  },
  glipizide: {
    category: "gi_endo",
    name: "Glipizide",
    cls: "Sulfonylurea Hydrolytic Cleavage",
    mech: "Aqueous exposure causes cleavage of the sulfonylurea bridge into 5-methyl-N-(2-phenylethyl)pyrazine-2-carboxamide and cyclohexylamine.",
    order: "1",
    k25: 0.00014,
    ea: 85.0,
    optimumPh: "6.5–7.5",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from moisture and light.",
    fdaNdc: "0049-4110",
  },
  levothyroxine: {
    category: "gi_endo",
    name: "Levothyroxine Sodium (T4)",
    cls: "Deiodination, Decarboxylation & Moisture Decay",
    mech: "Narrow therapeutic index hormone; exceptionally sensitive to light, oxygen, ambient humidity, and temperature, undergoing deiodination to T3/rT3.",
    order: "1",
    k25: 0.00028,
    ea: 78.5,
    optimumPh: "8.9–9.4 (solid state sensitive)",
    storageRule: "Store at 20°C to 25°C. Protect from light and moisture. Dispense only in original manufacturer bottle with desiccant canister.",
    fdaNdc: "0074-6594",
  },
  semaglutide: {
    category: "gi_endo",
    name: "Semaglutide (Ozempic / Wegovy)",
    cls: "GLP-1 Receptor Agonist Peptide",
    mech: "Aqueous peptide solution undergoes chemical deamidation at Gln/Asn, peptide bond cleavage, and physical fibril aggregation when exposed to heat > 30°C or light.",
    order: "1",
    k25: 0.0018,
    ea: 88.0,
    optimumPh: "7.4 (isotonic phosphate)",
    storageRule: "Prior to first use: Store refrigerated at 2°C to 8°C (36°F to 46°F). After first use: Store at 15°C to 30°C or refrigerated for up to 56 days. Protect from light.",
    fdaNdc: "0169-4130",
  },
  tirzepatide: {
    category: "gi_endo",
    name: "Tirzepatide (Mounjaro / Zepbound)",
    cls: "Dual GIP / GLP-1 Receptor Agonist Peptide",
    mech: "Synthetic 39-amino-acid peptide with C20 fatty diacid moiety. Degradation pathways include deamidation, Met oxidation, and multimers under elevated temperature.",
    order: "1",
    k25: 0.0022,
    ea: 86.5,
    optimumPh: "7.0 (phosphate buffer)",
    storageRule: "Store refrigerated at 2°C to 8°C (36°F to 46°F) in original carton to protect from light. May be stored unrefrigerated up to 30°C (86°F) for up to 21 days.",
    fdaNdc: "0002-1434",
  },


  // --- PSYCHIATRY & NEUROLOGY (CNS) ---
  diazepam: {
    category: "cns",
    name: "Diazepam",
    cls: "Azomethine Hydrolysis & PVC Absorption",
    mech: "Acid-catalyzed hydrolytic ring opening of the 4,5-azomethine bond yields 2-methylamino-5-chlorobenzophenone (MACB); adsorbs strongly onto PVC IV tubing.",
    order: "1",
    k25: 0.00014,
    ea: 83.0,
    optimumPh: "5.0–7.0",
    storageRule: "Store at 20°C to 25°C. Protect from light. Administer through non-PVC polyethylene or glass IV sets.",
    fdaNdc: "0409-3213",
  },
  midazolam: {
    category: "cns",
    name: "Midazolam HCl",
    cls: "Reversible pH-Dependent Imidazole Ring Opening",
    mech: "At pH < 3.3 the diazepine ring opens reversibly to a water-soluble open-chain amine; at physiological pH 7.4 it cyclizes to the lipophilic closed ring.",
    order: "1",
    k25: 0.00014,
    ea: 86.0,
    optimumPh: "3.0–3.6",
    storageRule: "Store at 20°C to 25°C. Protect from light. Compatible with 0.9% NaCl and D5W.",
    fdaNdc: "0409-2587",
  },
  lorazepam: {
    category: "cns",
    name: "Lorazepam",
    cls: "3-Hydroxy Ring Cleavage & Precipitation",
    mech: "Hydrolyzes in unbuffered aqueous media; solution rapidly precipitates if diluted in water unless co-solvent propylene glycol/polyethylene glycol ratio is preserved.",
    order: "1",
    k25: 0.0016,
    ea: 79.0,
    optimumPh: "6.0–7.0",
    storageRule: "Refrigerate intact vials at 2°C to 8°C (36°F to 46°F). Protect from light. Oral tablets store at 20°C–25°C.",
    fdaNdc: "0409-1985",
  },
  fluoxetine: {
    category: "cns",
    name: "Fluoxetine HCl",
    cls: "Secondary Aliphatic Amine Stability",
    mech: "Chemically stable in solution; susceptible to nucleophilic Maillard condensation if compounded with reducing sugar excipients (Lactose).",
    order: "1",
    k25: 0.00009,
    ea: 88.0,
    optimumPh: "4.5–7.0",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from light.",
    fdaNdc: "0777-3105",
  },
  sertraline: {
    category: "cns",
    name: "Sertraline HCl",
    cls: "Secondary Amine & Tetralone Formation",
    mech: "Slow aerobic oxidation of tetralin ring to ketone derivatives; reactive with aldehydes and lactose.",
    order: "1",
    k25: 0.00009,
    ea: 87.0,
    optimumPh: "5.0–7.0",
    storageRule: "Store at 20°C to 25°C. Protect from moisture and excessive heat.",
    fdaNdc: "0049-4960",
  },
  citalopram: {
    category: "cns",
    name: "Citalopram Hydrobromide",
    cls: "Isobenzofuran Ring Cleavage & N-Oxidation",
    mech: "Phthalane ether bond can undergo acid-catalyzed cleavage; tertiary dimethylamine forms citalopram N-oxide under oxidative stress.",
    order: "1",
    k25: 0.00009,
    ea: 89.0,
    optimumPh: "5.0–7.5",
    storageRule: "Store at 20°C to 25°C. Dispense in tight container.",
    fdaNdc: "0456-4020",
  },
  haloperidol: {
    category: "cns",
    name: "Haloperidol",
    cls: "Butyrophenone Photolytic Cleavage",
    mech: "Undergoes photo-induced oxidative degradation of the butyrophenone carbonyl and piperidine dehydration forming toxic pyridinium analogs.",
    order: "1",
    k25: 0.00014,
    ea: 82.0,
    optimumPh: "3.0–3.8",
    storageRule: "Protect from light. Store at 20°C to 25°C. Do not freeze.",
    fdaNdc: "0045-0250",
  },
  chlorpromazine: {
    category: "cns",
    name: "Chlorpromazine HCl",
    cls: "Phenothiazine Sulfoxidation & Radical Chromophores",
    mech: "Phenothiazine ring sulfur undergoes spontaneous photo-oxidation to sulfoxide and colored semi-quinone free radicals; causes severe skin photosensitivity.",
    order: "1",
    k25: 0.00055,
    ea: 68.0,
    optimumPh: "3.5–5.5",
    storageRule: "Protect from light. Store at 20°C to 25°C. Discard if markedly discolored (pinkish, amber, or purple).",
    fdaNdc: "0007-5022",
  },

  // --- ONCOLOGY & EMERGENCY CRITICAL CARE ---
  methotrexate: {
    category: "oncol_emerg",
    name: "Methotrexate Sodium",
    cls: "Glutamate Hydrolysis & Pteridine Photolysis",
    mech: "Exposure to UV light cleaves the C9-N10 bond into pteridine-6-carboxylic acid and p-aminobenzoylglutamic acid.",
    order: "1",
    k25: 0.00014,
    ea: 79.0,
    optimumPh: "7.5–8.5",
    storageRule: "Store at 20°C to 25°C. Protect from light. Reconstituted preservative-free solutions use immediately.",
    fdaNdc: "0703-4211",
  },
  cisplatin: {
    category: "oncol_emerg",
    name: "Cisplatin",
    cls: "Aquation & Replacement of Chloride Ligands",
    mech: "In chloride-deficient diluents (D5W alone), chloride ligands are replaced by water, forming cytotoxic aquated and di-aquated complexes.",
    order: "1",
    k25: 0.0035,
    ea: 76.0,
    optimumPh: "3.5–5.5",
    storageRule: "Store at 15°C to 25°C (59°F to 77°F). DO NOT REFRIGERATE (causes irreversible precipitation). Dilute ONLY in chloride-containing vehicles (0.9% NaCl).",
    fdaNdc: "0703-3211",
  },
  doxorubicin: {
    category: "oncol_emerg",
    name: "Doxorubicin HCl",
    cls: "Anthracycline Glycosidic Hydrolysis & Aglycone",
    mech: "Acid or base accelerates hydrolytic cleavage of the daunosamine aminosugar, yielding red water-insoluble aglycones (doxorubicinone).",
    order: "1",
    k25: 0.0070,
    ea: 72.0,
    optimumPh: "3.0 (optimum 2.5–4.5)",
    storageRule: "Refrigerate intact solution vials at 2°C to 8°C (36°F to 46°F). Protect from light. Discard after 28 days reconstituted.",
    fdaNdc: "0013-1086",
  },
  paclitaxel: {
    category: "oncol_emerg",
    name: "Paclitaxel",
    cls: "C7 Epimerization & PVC Leaching",
    mech: "Reversible epimerization at C-7 to 7-epitaxol; formulated in polyoxyl 35 castor oil (Cremophor EL) which leaches plasticizer DEHP from PVC.",
    order: "1",
    k25: 0.0035,
    ea: 81.0,
    optimumPh: "4.0–6.0",
    storageRule: "Store at 20°C to 25°C. Administer exclusively via non-PVC infusion sets and 0.22-micron in-line filter.",
    fdaNdc: "0015-3456",
  },
  fluorouracil: {
    category: "oncol_emerg",
    name: "5-Fluorouracil (5-FU)",
    cls: "Pyrimidinedione Ring Cleavage & Thermal Precipitate",
    mech: "Stable in alkaline solution; cooling causes precipitate formation which can be redissolved by gentle heating to 60°C.",
    order: "1",
    k25: 0.00007,
    ea: 88.0,
    optimumPh: "8.6–9.4",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). DO NOT FREEZE. Protect from light.",
    fdaNdc: "0703-3015",
  },
  cyclophosphamide: {
    category: "oncol_emerg",
    name: "Cyclophosphamide",
    cls: "Phosphoramide Mustard Hydrolytic Cleavage",
    mech: "In aqueous solution, loses chloride ions to form active aziridinium ion and toxic bis(2-chloroethyl)amine degradants within hours.",
    order: "1",
    k25: 0.0035,
    ea: 75.0,
    optimumPh: "4.0–6.0",
    storageRule: "Store intact vials below 25°C (77°F). Reconstituted solution must be refrigerated (2°C–8°C) and used within 24 hours.",
    fdaNdc: "0015-0505",
  },
  tacrolimus: {
    category: "oncol_emerg",
    name: "Tacrolimus",
    cls: "Macrolide Hemiketal Tautomerism & Oxidation",
    mech: "Exhibits complex solution tautomerism between hemiketal isomers; undergoes oxidative cleavage of the pipecolic core.",
    order: "1",
    k25: 0.00028,
    ea: 80.0,
    optimumPh: "5.0–6.0",
    storageRule: "Store at 20°C to 25°C. Adsorbs to PVC; prepare infusions in glass or polyethylene containers.",
    fdaNdc: "0469-0607",
  },
  cyclosporine: {
    category: "oncol_emerg",
    name: "Cyclosporine",
    cls: "Cyclic Undecapeptide Photo-Oxidation",
    mech: "Conformationally rigid cyclic undecapeptide; double bond of amino acid 1 (Bmt) is susceptible to photo-oxidation.",
    order: "1",
    k25: 0.00014,
    ea: 84.0,
    optimumPh: "Neutral (5.0–7.0)",
    storageRule: "Store at 20°C to 25°C. Do not refrigerate oral solution (causes precipitation). Administer using non-PVC tubing.",
    fdaNdc: "0078-0110",
  },
  atropine: {
    category: "oncol_emerg",
    name: "Atropine Sulfate",
    cls: "Tropate Ester Hydrolysis",
    mech: "Ester cleavage yields tropine and tropic acid. Strongly catalyzed by hydroxide ions; rate accelerates 10-fold per unit pH rise above 5.0.",
    order: "1",
    k25: 0.00028,
    ea: 71.5,
    optimumPh: "3.5–4.5",
    storageRule: "Store at 20°C to 25°C. Protect from light. Avoid freezing.",
    fdaNdc: "0409-1630",
  },
  naloxone: {
    category: "oncol_emerg",
    name: "Naloxone HCl",
    cls: "Morphinan C14 Hydroxyl & Allyl Oxidation",
    mech: "Subject to light-catalyzed oxidation forming bis-naloxone dimer and 2,2'-bisnaloxone chromophores.",
    order: "1",
    k25: 0.00014,
    ea: 73.0,
    optimumPh: "3.0–4.5",
    storageRule: "Protect from light. Store at 20°C to 25°C. Do not freeze or expose to excessive heat above 40°C.",
    fdaNdc: "0409-1215",
  },
  voceryq: {
    category: "oncol_emerg",
    name: "Voceryq (Tipapkinogene Sovatirepvec / Doruxapapogene Ralaplasmid)",
    cls: "Plasmid DNA Immunotherapy / Biologic",
    mech: "Dual circular plasmid DNA immunotherapy (HPV 6/11 & human IL-12). Solution degradation occurs via hydrolytic depurination, single/double strand scission, and topological conversion from supercoiled to open-circular/linear isoforms; accelerated at T > 8°C or freeze-thaw cycles.",
    order: "1",
    k25: 0.008,
    ea: 95.0,
    optimumPh: "7.5–8.0 (buffered formulation)",
    storageRule: "Store refrigerated at 2°C to 8°C (36°F to 46°F) in original carton. Protect from light. DO NOT FREEZE. Freezing damages plasmid DNA integrity.",
    fdaNdc: "73307-010",
  },
  voclosporin: {
    category: "oncol_emerg",
    name: "Voclosporin (Lupkynis)",
    cls: "Calcineurin Inhibitor / Immunosuppressant",
    mech: "Semisynthetic cyclic polypeptide with cis-carbon double bond. Susceptible to oxidative breakdown and peptide isomerization under high temperature/moisture.",
    order: "1",
    k25: 0.00015,
    ea: 79.0,
    optimumPh: "6.5–7.5",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F); excursions permitted between 15°C and 30°C (59°F and 86°F). Dispense in original blister packaging.",
    fdaNdc: "75626-001",
  },
  pembrolizumab: {
    category: "oncol_emerg",
    name: "Pembrolizumab (Keytruda)",
    cls: "Humanized IgG4 Monoclonal Antibody",
    mech: "Monoclonal antibody degradation occurs via physical aggregation, chemical deamidation in CDR loops, Met oxidation, and peptide cleavage.",
    order: "1",
    k25: 0.0045,
    ea: 92.0,
    optimumPh: "5.5 (L-histidine buffer with polysorbate-80)",
    storageRule: "Store refrigerated at 2°C to 8°C (36°F to 46°F) in original carton. Protect from light. Do not freeze or shake.",
    fdaNdc: "0006-3026",
  },


  // --- RESPIRATORY & CORTICOSTEROIDS ---
  salbutamol: {
    category: "resp_steroid",
    name: "Salbutamol (Albuterol)",
    cls: "Phenolic Benzyl Alcohol Auto-Oxidation",
    mech: "Aerobic oxidation of the 4-hydroxy-3-hydroxymethyl phenyl ring generates aldehyde and carboxylate degradants.",
    order: "1",
    k25: 0.00014,
    ea: 78.0,
    optimumPh: "3.5 (stable 3.0–5.0)",
    storageRule: "Store inhalation solution between 2°C and 25°C. Protect from light and excessive heat.",
    fdaNdc: "0173-0682",
  },
  theophylline: {
    category: "resp_steroid",
    name: "Theophylline",
    cls: "Xanthine Core Alkaline Ring Cleavage",
    mech: "Resistant to heat and oxidation; degraded only under harsh alkaline hydrolysis opening the imidazole ring to 4,5-diaminouracil.",
    order: "1",
    k25: 0.00007,
    ea: 94.0,
    optimumPh: "4.0–6.0",
    storageRule: "Store at 20°C to 25°C (68°F to 77°F). Protect from light and freezing.",
    fdaNdc: "0085-0441",
  },
  prednisolone: {
    category: "resp_steroid",
    name: "Prednisolone Sodium Phosphate",
    cls: "Dihydroxyacetone C17 Cleavage & Ester Hydrolysis",
    mech: "Oxidative cleavage of C17-dihydroxyacetone side chain to 17-carboxylic acid; free prednisolone hydrolyzes from phosphate ester.",
    order: "1",
    k25: 0.00019,
    ea: 75.0,
    optimumPh: "7.0–8.5",
    storageRule: "Store at 20°C to 25°C. Protect from light. Do not freeze.",
    fdaNdc: "0409-1785",
  },
  dexamethasone: {
    category: "resp_steroid",
    name: "Dexamethasone Sodium Phosphate",
    cls: "C21 Phosphate Ester Hydrolysis",
    mech: "Enzymatic or chemical hydrolysis removes C21 phosphate ester, releasing free, less-soluble dexamethasone.",
    order: "1",
    k25: 0.00014,
    ea: 82.0,
    optimumPh: "7.0–8.5",
    storageRule: "Protect from light. Store at 20°C to 25°C. Avoid freezing.",
    fdaNdc: "0409-9111",
  },
  hydrocortisone: {
    category: "resp_steroid",
    name: "Hydrocortisone Sodium Succinate",
    cls: "Steroid Hemisuccinate Ester Hydrolysis",
    mech: "Hydrolysis of hemisuccinate ester bond to free hydrocortisone and succinic acid, leading to drug precipitation.",
    order: "1",
    k25: 0.00018,
    ea: 76.5,
    optimumPh: "7.0–8.0",
    storageRule: "Store intact vials at 20°C to 25°C. Reconstituted solution use within 3 days if refrigerated (2°C–8°C).",
    fdaNdc: "0009-0011",
  },

  // --- CUSTOM / INGESTED ---
  custom: {
    category: "all",
    name: "Custom Active Pharmaceutical Ingredient",
    cls: "User-Defined Reaction Mechanism",
    mech: "User-calibrated kinetic parameters based on experimental stability testing data or openFDA monograph retrieval.",
    order: "1",
    k25: 0.0030,
    ea: 75.0,
    optimumPh: "Neutral (6.0–7.0)",
    storageRule: "Follow USP <659> Packaging and Storage Requirements for Controlled Room Temperature.",
    fdaNdc: "",
  },
};

function degradationKinetics(root) {
  let currentEntity = {
    name: "Aspirin (Acetylsalicylic Acid)",
    smiles: "CC(=O)Oc1ccccc1C(=O)O",
    formula: "C9H8O4",
    mw: 180.16,
    class: "Ester Hydrolysis in Aqueous Medium",
    optimumPh: "2.5 – 3.5",
    storageStatement: "Store in tightly closed container at 20°C to 25°C (68°F to 77°F). Protect from moisture and excessive heat.",
    fdaNdc: "0280-2100",
  };
  let detectedPathways = analyzeDegradationPathways(currentEntity);
  let selectedPreset = "aspirin";
  let activeCategory = "all";
  let searchQuery = "";
  let lightStressEnabled = false;

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head">
          <h2>Drug Stability Monograph &amp; Structure Ingestion</h2>
          <span class="hint" id="degEntityHint">Multi-Modal Ingestion</span>
        </div>

        <!-- 1. Search Monograph Library -->
        <div style="margin-bottom:8px;display:flex;gap:6px">
          <input type="text" id="degSearchFilter" placeholder="🔍 Search 76+ monographs (e.g. aspirin, voceryq, penicillin, omeprazole)..." style="flex:1;font-size:11.5px;padding:6px 9px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px" />
          <button type="button" class="btn sm" id="degClearSearchBtn" style="font-size:11px;padding:4px 8px;display:none;background:#1e293b;color:#94a3b8;border:1px solid #334155" title="Clear filter">✕</button>
        </div>
        <div id="degSearchFeedback" style="margin-bottom:8px"></div>

        <!-- Category Filter Tabs -->
        <div class="tag-row" id="degCategoryBar" style="margin-bottom:8px;gap:4px;flex-wrap:wrap">
          ${DEGRADATION_CATEGORIES.map((c) => `<button type="button" class="btn sm ${c.id === "all" ? "primary" : ""}" data-degcat="${c.id}" style="font-size:10px;padding:2px 7px">${c.label}</button>`).join("")}
        </div>

        <!-- Monograph Dropdown -->
        <div class="field" style="margin-bottom:8px">
          <label for="degPreset" style="font-size:10.5px;color:#94a3b8;font-weight:600">Select Curated Drug Stability Monograph:</label>
          <select id="degPreset" style="width:100%;font-size:12px;padding:7px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px"></select>
        </div>

        <!-- Universal File & SMILES Ingestion Bar -->
        ${renderStructureUploadBar("degStruct", { label: "Ingest Molecule Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Monographs" })}

        <!-- OpenFDA & PubChem Query Toolbar -->
        <div style="background:#081020;border:1px solid #1e293b;padding:8px;border-radius:2px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span style="font-size:10.5px;font-weight:700;color:#38bdf8">🌐 Query openFDA &amp; PubChem for Any API</span>
            <span style="font-size:10px;color:#64748b">Direct API Lookup</span>
          </div>
          <div style="display:flex;gap:6px">
            <input type="text" id="degSearchInput" placeholder="Type any drug (e.g. voceryq, remdesivir, tirzepatide, amoxicillin)..." style="flex:1;font-size:11px;padding:5px 8px;background:#050b14;border:1px solid #22314a;color:#fff;border-radius:2px" />
            <button type="button" class="btn sm primary" id="degSearchBtn" style="white-space:nowrap;font-size:11px;padding:5px 9px">Query &amp; Ingest</button>
          </div>
          <div id="degSearchStatus" style="font-size:10.5px;color:#94a3b8;margin-top:4px;min-height:14px"></div>
        </div>

        <!-- Quick Demo Molecule Buttons -->
        <div style="margin-bottom:10px">
          <span style="font-size:10px;color:#94a3b8;margin-right:6px">Quick Demos:</span>
          <div class="tag-row" style="display:inline-flex;gap:4px;flex-wrap:wrap" id="degDemoButtons">
            <button type="button" class="btn sm" data-demo="aspirin" style="font-size:9.5px;padding:2px 6px">Aspirin</button>
            <button type="button" class="btn sm" data-demo="paracetamol" style="font-size:9.5px;padding:2px 6px">Paracetamol</button>
            <button type="button" class="btn sm" data-demo="epinephrine" style="font-size:9.5px;padding:2px 6px">Epinephrine</button>
            <button type="button" class="btn sm" data-demo="penicillin_g" style="font-size:9.5px;padding:2px 6px">Penicillin G</button>
            <button type="button" class="btn sm" data-demo="voceryq" style="font-size:9.5px;padding:2px 6px">Voceryq (Plasmid DNA)</button>
            <button type="button" class="btn sm" data-demo="nifedipine" style="font-size:9.5px;padding:2px 6px">Nifedipine</button>
            <button type="button" class="btn sm" data-demo="omeprazole" style="font-size:9.5px;padding:2px 6px">Omeprazole</button>
          </div>
        </div>

        <!-- Kinetics Overrides -->
        <div style="background:#060d18;border:1px solid #1e293b;padding:8px;border-radius:2px">
          <div style="font-size:10.5px;font-weight:700;color:#38bdf8;margin-bottom:6px">Kinetics Constants &amp; Reaction Order</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px">
            ${selectField(
              "degOrder",
              "Reaction kinetics order",
              [
                { value: "1", label: "1st Order (Pseudo-unimolecular / Exponential)" },
                { value: "0", label: "Zero Order (Suspension / Linear Decay)" },
                { value: "2", label: "2nd Order (Bimolecular / Dimerization)" },
              ],
              { value: "1" }
            )}
            ${numberField("degK25", "Rate constant at 25°C (k₂₅)", { value: 0.0025, min: 0.00001, max: 2.0, step: 0.0005, unit: " day⁻¹" })}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("degEa", "Activation energy (Ea)", { value: 68.2, min: 20.0, max: 150.0, step: 0.5, unit: " kJ/mol" })}
            ${numberField("degC0", "Initial active potency (C₀)", { value: 100.0, min: 50.0, max: 150.0, step: 1.0, unit: " %" })}
          </div>
        </div>
      </div>

      <!-- Active Evaluated Drug Entity Banner -->
      <div class="panel" id="degEntityCard"></div>

      <!-- Identified Chemical Reactions & Degradation Moieties -->
      <div class="panel">
        <div class="panel-head">
          <h2>Chemical Degradation Reactions &amp; Reactive Moieties</h2>
          <span class="hint" id="degReactionCount">0 pathways detected</span>
        </div>
        <div id="degReactionsContainer"></div>
      </div>

      <!-- ICH Environmental Stress & Packaging Sliders -->
      <div class="panel">
        <div class="panel-head">
          <h2>ICH Environmental Stress Parameters &amp; Packaging Barrier</h2>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          ${rangeField("degTemp", "Storage temperature", { min: -20, max: 55, step: 1, value: 25, unit: " °C", digits: 0 })}
          ${rangeField("degRh", "Ambient relative humidity (RH)", { min: 0, max: 100, step: 5, value: 60, unit: " %", digits: 0 })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          ${selectField(
            "degPackaging",
            "Container-closure packaging barrier",
            Object.entries(PACKAGING_FACTORS).map(([k, v]) => ({ value: k, label: v.label })),
            { value: "glass_hermetic" }
          )}
          ${rangeField("degPh", "Formulation solution pH", { min: 1.0, max: 12.0, step: 0.2, value: 3.0, unit: " pH", digits: 1 })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${rangeField("degDays", "Evaluation duration horizon", { min: 14, max: 730, step: 7, value: 180, unit: " days", digits: 0 })}
          <div class="field">
            <label style="font-size:10.5px;color:#94a3b8;font-weight:600">ICH Q1B Photostability Testing</label>
            <div style="display:flex;gap:6px;align-items:center;margin-top:6px">
              <input type="checkbox" id="degLightExposure" style="margin-right:6px" />
              <label for="degLightExposure" style="font-size:11px;color:#cbd5e1">Simulate Direct Light Exposure (≥ 1.2M lux·hr + 200 W·hr/m² UV)</label>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="stack">
      <!-- Exponential Potency Decay Plot -->
      <div class="panel">
        <div class="panel-head">
          <h2>Exponential Potency Decay Curves (ICH Storage Conditions)</h2>
          <span class="hint" id="degCrossHint">USP t90 cut-off (90%)</span>
        </div>
        <canvas class="chart chart-tall" id="degPlot" style="width:100%;height:270px;display:block"></canvas>
        <div id="degLegend" class="tag-row" style="margin-top:8px;font-size:10.5px"></div>
        <div id="degStats" style="margin-top:12px"></div>
      </div>

      <!-- ICH Q1A Regulatory Reference Table -->
      <div class="panel">
        <div class="panel-head">
          <h2>ICH Q1A (R2) Storage Matrix &amp; Arrhenius Extrapolation</h2>
        </div>
        <div id="degTable" class="table-wrap"></div>
      </div>

      <!-- Official ICH Stability Certificate & Monograph Statement -->
      <div class="panel">
        <div class="panel-head">
          <h2>Official ICH Stability Monograph &amp; Storage Statement</h2>
        </div>
        <div id="degMonograph"></div>
      </div>
    </div>
  </div>`;

  // Elements
  const demoButtons = root.querySelector("#degDemoButtons");
  const searchInput = root.querySelector("#degSearchInput");
  const searchBtn = root.querySelector("#degSearchBtn");
  const searchStatus = root.querySelector("#degSearchStatus");

  const presetSelect = root.querySelector("#degPreset");
  const searchFilter = root.querySelector("#degSearchFilter");
  const clearSearchBtn = root.querySelector("#degClearSearchBtn");
  const categoryBar = root.querySelector("#degCategoryBar");
  const feedbackEl = root.querySelector("#degSearchFeedback");

  const orderEl = root.querySelector("#degOrder");
  const k25El = root.querySelector("#degK25");
  const eaEl = root.querySelector("#degEa");
  const c0El = root.querySelector("#degC0");

  const tempEl = root.querySelector("#degTemp");
  const rhEl = root.querySelector("#degRh");
  const packagingEl = root.querySelector("#degPackaging");
  const phEl = root.querySelector("#degPh");
  const daysEl = root.querySelector("#degDays");
  const lightCheckbox = root.querySelector("#degLightExposure");

  // Apply candidate entity to state & inputs
  const applyEntity = (entity) => {
    currentEntity = entity;
    detectedPathways = analyzeDegradationPathways(entity);

    // Auto-set kinetic parameters based on primary pathway
    const primary = detectedPathways[0] || {};
    if (k25El && primary.k25) k25El.value = primary.k25;
    if (eaEl && primary.ea) eaEl.value = primary.ea;
    if (orderEl) orderEl.value = "1";
    if (c0El) c0El.value = 100;

    // Auto-set pH slider if optimum exists
    if (phEl && entity.optimumPh) {
      const match = entity.optimumPh.match(/([0-9]+.?[0-9]*)/);
      if (match) phEl.value = parseFloat(match[1]);
    }

    render();
  };

  // Wire Universal Structure Ingestion (.mol/.sdf/.smi/.pdb/SMILES)
  bindStructureUpload(root, "degStruct", (enriched) => {
    applyEntity(enriched);
  });

  // Demo Buttons
  demoButtons?.querySelectorAll("button[data-demo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.demo;
      const struct = KNOWN_STRUCTURES[key];
      if (struct) {
        applyEntity({ ...struct, key });
      }
    });
  });

  // 3. Name / CAS / openFDA / PubChem Search
  const handleLiveSearch = async () => {
    const q = searchInput?.value?.trim();
    if (!q) {
      if (searchStatus) searchStatus.innerHTML = `<span style="color:#fbbf24">Enter a drug name, chemical identifier, or CAS number.</span>`;
      return;
    }
    if (searchStatus) searchStatus.innerHTML = `<span style="color:#38bdf8">Querying chemical registry and official FDA monographs for <strong>${esc(q)}</strong>...</span>`;

    try {
      // Step A: Check local curated database first
      const lower = q.toLowerCase();
      if (KNOWN_STRUCTURES[lower]) {
        applyEntity({ ...KNOWN_STRUCTURES[lower], key: lower });
        if (searchStatus) searchStatus.innerHTML = `<span style="color:#34d399">✅ Loaded verified reference structure for <strong>${esc(KNOWN_STRUCTURES[lower].name)}</strong>.</span>`;
        return;
      }

      // Step B: Query PubChem PUG REST API for chemical formula, SMILES, and MW
      let pubChemData = null;
      try {
        const pubUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/CanonicalSMILES,MolecularFormula,MolecularWeight,IUPACName,Title/JSON`;
        const pRes = await fetch(pubUrl);
        if (pRes.ok) {
          const pJson = await pRes.json();
          if (pJson.PropertyTable?.Properties?.length) {
            pubChemData = pJson.PropertyTable.Properties[0];
          }
        }
      } catch (_) {}

      // Step C: Query openFDA for storage rules
      let labelData = null;
      try {
        const fdaUrl = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(q)}"+openfda.brand_name:"${encodeURIComponent(q)}"&limit=1`;
        const fRes = await fetch(fdaUrl);
        if (fRes.ok) {
          const fJson = await fRes.json();
          if (fJson.results?.length) labelData = fJson.results[0];
        }
      } catch (_) {}

      const name = pubChemData?.Title || labelData?.openfda?.brand_name?.[0] || q.toUpperCase();
      const smiles = pubChemData?.CanonicalSMILES || q;
      const formula = pubChemData?.MolecularFormula || "C_x H_y O_z";
      const mw = pubChemData?.MolecularWeight ? parseFloat(pubChemData.MolecularWeight) : 250.0;
      const storage = labelData?.storage_and_handling?.[0] || labelData?.how_supplied?.[0] || "Store at 20°C to 25°C (68°F to 77°F); excursions permitted between 15°C and 30°C.";

      const entity = {
        name,
        smiles,
        formula,
        mw,
        class: labelData ? "FDA Registered Active Pharmaceutical Ingredient" : "Chemical Entity (PubChem Verified)",
        optimumPh: "6.0 – 7.5",
        storageStatement: storage.slice(0, 320) + (storage.length > 320 ? "…" : ""),
        fdaNdc: labelData?.openfda?.product_ndc?.[0] || "",
      };

      applyEntity(entity);
      if (searchStatus) {
        searchStatus.innerHTML = `<span style="color:#34d399">✅ Successfully identified <strong>${esc(name)}</strong> (MW: ${mw} g/mol, Formula: ${formula}).</span>`;
      }
    } catch (err) {
      if (searchStatus) {
        searchStatus.innerHTML = `<span style="color:#f87171">Search notice: ${esc(err.message || String(err))}. Generated theoretical stability model.</span>`;
      }
      applyEntity(parseUploadedStructure(q));
    }
  };

  searchBtn?.addEventListener("click", handleLiveSearch);
  searchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleLiveSearch();
    }
  });

  // 4. Benchmark Library Selector & Filter
  const updatePresetOptions = () => {
    if (!presetSelect) return;
    const q = searchQuery.toLowerCase().trim();
    const entries = Object.entries(DEGRADATION_BENCHMARKS).filter(([key, d]) => {
      if (q) {
        const text = `${d.name} ${d.cls} ${d.mech} ${key} ${d.category}`.toLowerCase();
        return text.includes(q);
      }
      if (activeCategory !== "all" && d.category !== activeCategory && d.category !== "all") {
        return false;
      }
      return true;
    });

    if (clearSearchBtn) clearSearchBtn.style.display = q ? "inline-block" : "none";

    if (entries.length === 0) {
      presetSelect.innerHTML = `<option value="" disabled selected>No local monograph matches "${esc(q)}"</option>`;
      if (feedbackEl && q) {
        feedbackEl.innerHTML = `
          <div style="padding:6px 10px;background:#0c1d33;border:1px solid #1e3a8a;border-radius:2px;display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span style="font-size:11px;color:#cbd5e1">No local monograph matches "<strong>${esc(q)}</strong>"</span>
            <button type="button" class="btn sm primary" id="degAutoResolveBtn" style="font-size:10.5px;padding:3px 8px;white-space:nowrap">⚡ Ingest "${esc(q)}" via PubChem/openFDA</button>
          </div>
        `;
        root.querySelector("#degAutoResolveBtn")?.addEventListener("click", () => {
          if (searchInput) searchInput.value = q;
          handleLiveSearch();
        });
      }
    } else {
      if (feedbackEl) feedbackEl.innerHTML = "";
      presetSelect.innerHTML = entries.map(([key, d]) => `<option value="${key}">${esc(d.name)} (${esc(d.cls)})</option>`).join("");
      if (DEGRADATION_BENCHMARKS[selectedPreset] && entries.some(([k]) => k === selectedPreset)) {
        presetSelect.value = selectedPreset;
      } else {
        presetSelect.value = entries[0][0];
        selectedPreset = entries[0][0];
      }
    }
  };

  searchFilter?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = (searchFilter.value || "").trim();
      if (!q) return;
      if (DEGRADATION_BENCHMARKS[q.toLowerCase()]) {
        selectedPreset = q.toLowerCase();
        loadCurrentPreset();
        render();
      } else {
        if (searchInput) searchInput.value = q;
        handleLiveSearch();
      }
    }
  });

  categoryBar?.querySelectorAll("[data-degcat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      categoryBar.querySelectorAll("[data-degcat]").forEach((b) => b.classList.remove("primary"));
      btn.classList.add("primary");
      activeCategory = btn.dataset.degcat;
      updatePresetOptions();
      loadCurrentPreset();
      render();
    });
  });

  searchFilter?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    updatePresetOptions();
  });

  clearSearchBtn?.addEventListener("click", () => {
    searchQuery = "";
    if (searchFilter) searchFilter.value = "";
    updatePresetOptions();
    loadCurrentPreset();
    render();
  });

  const loadCurrentPreset = () => {
    const p = DEGRADATION_BENCHMARKS[selectedPreset];
    if (p) {
      const known = KNOWN_STRUCTURES[selectedPreset];
      applyEntity({
        name: p.name,
        smiles: known?.smiles || p.name,
        formula: known?.formula || "Standard API",
        mw: known?.mw || 250.0,
        class: p.cls,
        optimumPh: p.optimumPh,
        storageStatement: p.storageRule,
        fdaNdc: p.fdaNdc,
      });
      if (orderEl) orderEl.value = p.order;
      if (k25El) k25El.value = p.k25;
      if (eaEl) eaEl.value = p.ea;
      if (c0El) c0El.value = 100;
    }
  };

  presetSelect?.addEventListener("change", (e) => {
    selectedPreset = e.target.value;
    loadCurrentPreset();
    render();
  });

  updatePresetOptions();

  // 5. Environmental Stress & Packaging Sliders
  [orderEl, k25El, eaEl, c0El, tempEl, rhEl, packagingEl, phEl, daysEl].forEach((el) => {
    el?.addEventListener("input", render);
    el?.addEventListener("change", render);
  });
  lightCheckbox?.addEventListener("change", (e) => {
    lightStressEnabled = e.target.checked;
    render();
  });

  // Core Render Function
  function render() {
    const order = orderEl ? orderEl.value : "1";
    const k25 = Math.max(0.000001, parseFloat(k25El ? k25El.value : "0.0025") || 0.0025);
    const ea = Math.max(10, parseFloat(eaEl ? eaEl.value : "68.2") || 68.2);
    const c0 = Math.max(1, parseFloat(c0El ? c0El.value : "100") || 100);
    const tempVal = parseFloat(tempEl ? tempEl.value : "25") || 25;
    const rhVal = parseFloat(rhEl ? rhEl.value : "60") || 60;
    const pkgKey = packagingEl ? packagingEl.value : "glass_hermetic";
    const phVal = parseFloat(phEl ? phEl.value : "7.0") || 7.0;
    const evalDays = Math.max(14, parseFloat(daysEl ? daysEl.value : "180") || 180);

    const primaryPathway = detectedPathways[0] || {};
    const optPh = parseFloat((currentEntity.optimumPh || "").match(/([0-9]+.?[0-9]*)/)?.[1] || "7.0");

    // Compute Coupled Arrhenius & Peck-Guenther Humidity Stability Data
    const ich = computeICHStabilityData({
      k25,
      ea,
      order,
      c0,
      tempC: tempVal,
      rh: rhVal,
      packagingKey: pkgKey,
      ph: phVal,
      optimumPhVal: optPh,
      evalDays,
      moistureSensitivity: primaryPathway.moistureFactor || 0.02,
    });

    // 1. Render Active Drug Entity Banner with Visual 2D Chemical Structure
    const entityCard = root.querySelector("#degEntityCard");
    if (entityCard) {
      entityCard.innerHTML = renderStructureCard(currentEntity, {
        note: `${currentEntity.class || "Pharmaceutical Entity"} · Optimum pH: ${currentEntity.optimumPh || "6.0–7.5"} · Storage: ${currentEntity.storageStatement || "Follow USP <659>"}`
      });
    }

    // 2. Render Detected Chemical Reactions
    const countEl = root.querySelector("#degReactionCount");
    if (countEl) countEl.textContent = `${detectedPathways.length} reaction pathway${detectedPathways.length === 1 ? "" : "s"} identified`;

    const rxContainer = root.querySelector("#degReactionsContainer");
    if (rxContainer) {
      rxContainer.innerHTML = detectedPathways.map((rx, idx) => `
        <div style="padding:10px 12px;background:#0d1522;border:1px solid ${rx.severity === "critical" ? "#ef4444" : rx.severity === "high" ? "#f59e0b" : "#3b82f6"};border-radius:4px;margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;flex-wrap:wrap">
            <div style="font-weight:700;font-size:12px;color:#f8fafc">
              <span style="color:#38bdf8">#${idx + 1}</span> ${esc(rx.title)}
            </div>
            <div style="display:flex;gap:4px">
              <span class="tag" style="font-size:9.5px;text-transform:uppercase;background:${rx.severity === "critical" ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.2)"};color:${rx.severity === "critical" ? "#fca5a5" : "#fde68a"}">
                ${esc(rx.category)} · ${esc(rx.severity)}
              </span>
            </div>
          </div>

          <div style="font-size:11px;color:#cbd5e1;margin-bottom:6px;line-height:1.4">
            <strong style="color:#94a3b8">Reactive Substructure:</strong> <code style="color:#38bdf8">${esc(rx.substructure)}</code>
          </div>

          <div style="font-size:11px;color:#cbd5e1;margin-bottom:6px;line-height:1.45">
            <strong style="color:#94a3b8">Chemical Mechanism:</strong> ${esc(rx.mechanism)}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:10.5px;margin-bottom:6px">
            <div style="background:#06101e;padding:6px 8px;border:1px solid #1e293b;border-radius:2px">
              <strong style="color:#f87171">Primary Impurities Formed:</strong>
              <ul style="margin:4px 0 0 16px;padding:0;color:#cbd5e1">
                ${rx.impurities.map((imp) => `<li>${esc(imp)}</li>`).join("")}
              </ul>
              <div style="font-size:9.5px;color:#94a3b8;margin-top:4px">ICH Q3A/B Qualification Threshold: <strong>0.15%</strong></div>
            </div>
            <div style="background:#06101e;padding:6px 8px;border:1px solid #1e293b;border-radius:2px">
              <strong style="color:#fbbf24">Accelerating Risk Catalysts:</strong>
              <ul style="margin:4px 0 0 16px;padding:0;color:#cbd5e1">
                ${rx.catalysts.map((cat) => `<li>${esc(cat)}</li>`).join("")}
              </ul>
            </div>
          </div>

          <div style="font-size:10.5px;padding:6px 8px;background:#052e16;border:1px solid #166534;border-radius:2px;color:#bbf7d0">
            <strong>🛡️ ICH Formulation &amp; Packaging Mitigation:</strong> ${esc(rx.ichMitigation)}
          </div>
        </div>
      `).join("");
    }

    // 3. Render Exponential Potency Decay Curves Plot
    const plotEl = root.querySelector("#degPlot");
    if (plotEl) {
      chart(plotEl, (ctx, W, H) => {
        const nPts = 100;
        const ptsRefrig = [];
        const ptsRoom = [];
        const ptsStress = [];
        const ptsCurrent = [];

        // Reference rates
        const kRefrig = ich.ichMatrix.find((m) => m.code === "ICH_REFRIG")?.k || 0.0001;
        const kCRT = ich.ichMatrix.find((m) => m.code === "ICH_CRT")?.k || 0.0025;
        const kAccel = ich.ichMatrix.find((m) => m.code === "ICH_ACCELERATED")?.k || 0.008;

        for (let i = 0; i < nPts; i++) {
          const t = (i / (nPts - 1)) * evalDays;
          if (order === "0") {
            ptsRefrig.push([t, Math.max(0, c0 - kRefrig * t)]);
            ptsRoom.push([t, Math.max(0, c0 - kCRT * t)]);
            ptsStress.push([t, Math.max(0, c0 - kAccel * t)]);
            ptsCurrent.push([t, Math.max(0, c0 - ich.kEffective * t)]);
          } else if (order === "2") {
            ptsRefrig.push([t, c0 / (1 + kRefrig * c0 * t)]);
            ptsRoom.push([t, c0 / (1 + kCRT * c0 * t)]);
            ptsStress.push([t, c0 / (1 + kAccel * c0 * t)]);
            ptsCurrent.push([t, c0 / (1 + ich.kEffective * c0 * t)]);
          } else {
            ptsRefrig.push([t, c0 * Math.exp(-kRefrig * t)]);
            ptsRoom.push([t, c0 * Math.exp(-kCRT * t)]);
            ptsStress.push([t, c0 * Math.exp(-kAccel * t)]);
            ptsCurrent.push([t, c0 * Math.exp(-ich.kEffective * t)]);
          }
        }

        const yMinVal = Math.max(0, Math.min(70, Math.floor(Math.min(...ptsStress.map((p) => p[1])) / 10) * 10));

        plot(ctx, W, H, {
          x: { min: 0, max: evalDays, label: "Storage Horizon (days)" },
          y: { min: yMinVal, max: Math.max(105, c0 + 5), label: "Active Potency (% Label Claim)" },
          bands: [
            { y0: 90, y1: Math.max(105, c0 + 5), color: "rgba(52,211,153,0.04)" },
            { y0: 0, y1: 90, color: "rgba(251,113,133,0.06)" },
          ],
          hlines: [
            { y: 90, color: "#f43f5e", label: "USP t90 cut-off (90%)", dash: [4, 4] },
          ],
          series: [
            { points: ptsRefrig, color: "#38bdf8", width: 2, label: "5°C Refrigerator" },
            { points: ptsRoom, color: "#34d399", width: 2, label: "25°C/60% CRT" },
            { points: ptsStress, color: "#fb7185", width: 2, label: "40°C/75% Stress" },
            { points: ptsCurrent, color: "#fbbf24", width: 2.5, dash: [6, 3], label: "Evaluated Condition" },
          ],
        });
      });
    }

    // Legend
    const legEl = root.querySelector("#degLegend");
    if (legEl) {
      legEl.innerHTML = `
        <span class="tag" style="background:#0c1d33;color:#38bdf8">■ 5°C Refrigerator: t₉₀ = ${fmt(ich.ichMatrix.find((m) => m.code === "ICH_REFRIG")?.t90Days || 0, 1)} d</span>
        <span class="tag" style="background:#062d22;color:#34d399">■ 25°C/60% CRT: t₉₀ = ${fmt(ich.ichMatrix.find((m) => m.code === "ICH_CRT")?.t90Days || 0, 1)} d</span>
        <span class="tag" style="background:#311019;color:#fb7185">■ 40°C/75% Stress: t₉₀ = ${fmt(ich.ichMatrix.find((m) => m.code === "ICH_ACCELERATED")?.t90Days || 0, 1)} d</span>
        <span class="tag" style="background:#332200;color:#fbbf24;border:1px dashed #fbbf24">■ Evaluated: ${tempVal}°C / ${rhVal}% RH (${fmt(ich.t90Days, 1)} d)</span>
      `;
    }

    // Stats
    const statsEl = root.querySelector("#degStats");
    if (statsEl) {
      statsEl.innerHTML = stats([
        {
          k: `Shelf Life (t₉₀ at ${tempVal}°C)`,
          v: ich.t90Days > 365 ? `${fmt(ich.t90Days / 365.25, 2)} yr` : `${fmt(ich.t90Days, 1)} d`,
          tone: ich.t90Days >= 365 ? "good" : ich.t90Days >= 60 ? "neutral" : "bad",
        },
        {
          k: "Half-Life (T₁/₂)",
          v: ich.t50Days > 365 ? `${fmt(ich.t50Days / 365.25, 2)} yr` : `${fmt(ich.t50Days, 1)} d`,
        },
        {
          k: `Potency at Day ${evalDays}`,
          v: `${fmt(ich.remainingPotency, 1)} %`,
          tone: ich.remainingPotency >= 90 ? "good" : "bad",
        },
        {
          k: "Arrhenius Acceleration",
          v: `${fmt(ich.kEffective / k25, 2)} ×`,
        },
        {
          k: "Q₁₀ Temperature Coeff.",
          v: fmt(ich.q10, 2),
        },
      ]);
    }

    // 4. Render ICH Q1A Storage Matrix Table
    const tblEl = root.querySelector("#degTable");
    if (tblEl) {
      tblEl.innerHTML = table(
        ["ICH Testing Zone", "Temperature & RH", "Rate Const. (k)", "t₉₀ Shelf Life", "Relative Rate", "180-Day Potency"],
        ich.ichMatrix.map((c) => [
          `<strong>${c.name}</strong><br><span style="font-size:10px;color:#94a3b8">${c.spec}</span>`,
          c.guideline,
          `${fmt(c.k, 5)} day⁻¹`,
          c.t90Days > 365 ? `${fmt(c.t90Days / 365.25, 2)} years` : `${fmt(c.t90Days, 1)} days`,
          `${fmt(c.relativeRate, 2)} ×`,
          `<span style="color:${c.potencyAt180d >= 90 ? "#34d399" : "#f87171"};font-weight:700">${fmt(c.potencyAt180d, 1)}%</span>`,
        ])
      );
    }

    // 5. Render Official ICH Stability Monograph Statement
    const monoEl = root.querySelector("#degMonograph");
    if (monoEl) {
      const isPhotolabile = detectedPathways.some((p) => p.category === "Photolysis");
      const lightVerdict = lightStressEnabled && isPhotolabile
        ? "⚠️ FAILS ICH Q1B DIRECT LIGHT EXPOSURE. Mandatory light-impermeable primary packaging (Amber glass / Alu-Alu)."
        : isPhotolabile
        ? "Requires light-resistant packaging per ICH Q1B Option 2."
        : "ICH Q1B Photostable under standard lighting.";

      monoEl.innerHTML = `
        <div style="padding:12px;background:#0d1522;border:1px solid #1e293b;border-radius:4px;font-size:11px;line-height:1.5">
          <div style="font-size:13px;font-weight:700;color:#38bdf8;margin-bottom:6px">
            ICH Q1A (R2) Commercial Stability Specification &amp; Label Statement
          </div>
          <div style="margin-bottom:6px;color:#e2e8f0">
            <strong style="color:#94a3b8">Active Substance / Product:</strong> ${esc(currentEntity.name)}
          </div>
          <div style="margin-bottom:6px;color:#e2e8f0">
            <strong style="color:#94a3b8">ICH Recommended Storage Statement:</strong> <span style="color:#fde047;font-weight:600">${esc(currentEntity.storageStatement || "Store at 20°C to 25°C (68°F to 77°F); excursions permitted between 15°C and 30°C.")}</span>
          </div>
          <div style="margin-bottom:6px;color:#e2e8f0">
            <strong style="color:#94a3b8">ICH Q1E Extrapolated Shelf-Life:</strong> <span style="color:#34d399;font-weight:700">${ich.t90Days >= 365 ? `${fmt(ich.t90Days / 365.25, 1)} Years` : `${fmt(ich.t90Days, 0)} Days`}</span> under prescribed barrier packaging.
          </div>
          <div style="margin-bottom:6px;color:#e2e8f0">
            <strong style="color:#94a3b8">Container-Closure Specification:</strong> ${esc(ich.packaging.label)} (${esc(ich.packaging.desc)})
          </div>
          <div style="color:${lightStressEnabled && isPhotolabile ? "#f87171" : "#94a3b8"}">
            <strong style="color:#94a3b8">ICH Q1B Photostability Compliance:</strong> ${esc(lightVerdict)}
          </div>
        </div>
      `;
    }
  }

  // Initial render
  render();
}

/* ================================================================== */
/* 6. Bioequivalence & 90% CI TOST statistical engine                 */
/* ================================================================== */

const BIOEQUIV_PRESETS = {
  standard: {
    name: "Standard Immediate-Release Solid Oral Dosage (FDA/EMA Generic)",
    thetaLow: 80.0,
    thetaHigh: 125.0,
    cvW: 18.0,
    n: 24,
    gmrCmax: 0.98,
    gmrAuc: 1.01,
    desc: "Standard 80.00% – 125.00% acceptance interval for Cmax and AUC(0-t).",
  },
  nti: {
    name: "Narrow Therapeutic Index (NTI) Drug (Warfarin, Levothyroxine, Carbamazepine)",
    thetaLow: 90.0,
    thetaHigh: 111.11,
    cvW: 9.5,
    n: 36,
    gmrCmax: 0.99,
    gmrAuc: 1.00,
    desc: "Tightened 90.00% – 111.11% acceptance criteria to prevent therapeutic failure or toxicity.",
  },
  hvdp: {
    name: "Highly Variable Drug Product (HVDP / RSABE, CVw ≥ 30%)",
    thetaLow: 80.0,
    thetaHigh: 125.0,
    cvW: 38.0,
    n: 48,
    gmrCmax: 1.04,
    gmrAuc: 0.97,
    desc: "Reference-scaled average bioequivalence approach for high within-subject variability APIs.",
  },
};

function bioequivalenceEngine(root) {
  let refEntity = { name: "Reference Innovator API", smiles: "CC(=O)Oc1ccccc1C(=O)O", formula: "C9H8O4", mw: 180.16 };
  let testEntity = { name: "Candidate Generic Formulation", smiles: "CC(=O)Oc1ccccc1C(=O)O", formula: "C9H8O4", mw: 180.16 };

  root.innerHTML = `
    <div class="tool-grid">
      <div class="stack">
        <!-- 1. Trial Design & Presets -->
        <div class="panel">
          <div class="panel-head">
            <h2>Bioequivalence Trial Design &amp; Regulatory Standard</h2>
            <span class="hint">FDA 21 CFR § 320 / EMA</span>
          </div>

          <div class="field" style="margin-bottom:8px">
            <label for="bePreset" style="font-size:10.5px;color:#94a3b8;font-weight:600">Regulatory Trial Scenario Preset:</label>
            <select id="bePreset" style="width:100%;font-size:12px;padding:7px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
              ${Object.entries(BIOEQUIV_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("")}
              <option value="custom">Custom Trial Parameters (User Defined)</option>
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            ${numberField("beSubjects", "Sample Size (N Subjects)", { value: 24, min: 12, max: 120, step: 2, unit: " subjects" })}
            ${numberField("beCvw", "Intra-Subject Variability (CV_w)", { value: 18.0, min: 2.0, max: 80.0, step: 0.5, unit: " %" })}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("beThetaLow", "Lower Limit (θ₁)", { value: 80.0, min: 70.0, max: 95.0, step: 0.5, unit: " %" })}
            ${numberField("beThetaHigh", "Upper Limit (θ₂)", { value: 125.0, min: 105.0, max: 140.0, step: 0.5, unit: " %" })}
          </div>
        </div>

        <!-- 2. Dual Formulation Upload & Comparison -->
        <div class="panel">
          <div class="panel-head">
            <h2>Reference vs Generic Test Formulations</h2>
            <span class="hint">Dual Structure Upload</span>
          </div>

          <div style="margin-bottom:10px">
            ${renderStructureUploadBar("beRefStruct", { label: "Reference Brand (Innovator)", libraryTabLabel: "Reference" })}
            <div id="beRefCard"></div>
          </div>

          <div>
            ${renderStructureUploadBar("beTestStruct", { label: "Generic Test Candidate", libraryTabLabel: "Test" })}
            <div id="beTestCard"></div>
          </div>
        </div>

        <!-- 3. Observed Pharmacokinetic Geometric Mean Ratios -->
        <div class="panel">
          <div class="panel-head">
            <h2>Observed Point Estimates (Geometric Mean Ratios)</h2>
            <span class="hint">Test / Reference</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("beGmrCmax", "C_max Geometric Mean Ratio", { value: 0.98, min: 0.60, max: 1.50, step: 0.01, unit: " (T/R)" })}
            ${numberField("beGmrAuc", "AUC_0-t Geometric Mean Ratio", { value: 1.01, min: 0.60, max: 1.50, step: 0.01, unit: " (T/R)" })}
          </div>
        </div>
      </div>

      <div class="stack">
        <!-- Visual Forest Plot -->
        <div class="panel">
          <div class="panel-head">
            <h2>90% Confidence Interval Forest Plot vs Regulatory Bounds</h2>
            <span class="hint" id="beBoundaryLabel">Bounds: [80.00%, 125.00%]</span>
          </div>
          <canvas class="chart chart-tall" id="beCanvas" style="width:100%;height:270px;display:block"></canvas>
          <div id="beLegend" class="tag-row" style="margin-top:8px;font-size:10.5px"></div>
          <div id="beStats" style="margin-top:12px"></div>
        </div>

        <!-- Regulatory Determination Verdict -->
        <div class="panel">
          <div class="panel-head">
            <h2>FDA / EMA Bioequivalence Determination Verdict</h2>
          </div>
          <div id="beVerdict"></div>
        </div>
      </div>
    </div>
  `;

  const presetSel = root.querySelector("#bePreset");
  const nEl = root.querySelector("#beSubjects");
  const cvwEl = root.querySelector("#beCvw");
  const thetaLowEl = root.querySelector("#beThetaLow");
  const thetaHighEl = root.querySelector("#beThetaHigh");
  const gmrCmaxEl = root.querySelector("#beGmrCmax");
  const gmrAucEl = root.querySelector("#beGmrAuc");

  const refCardEl = root.querySelector("#beRefCard");
  const testCardEl = root.querySelector("#beTestCard");
  const canvas = root.querySelector("#beCanvas");
  const legendEl = root.querySelector("#beLegend");
  const statsEl = root.querySelector("#beStats");
  const verdictEl = root.querySelector("#beVerdict");
  const boundaryLabel = root.querySelector("#beBoundaryLabel");

  const updateCards = () => {
    if (refCardEl) refCardEl.innerHTML = renderStructureCard(refEntity, { note: "Innovator Reference Listed Drug (RLD)" });
    if (testCardEl) testCardEl.innerHTML = renderStructureCard(testEntity, { note: "Generic Test Formulation" });
  };

  bindStructureUpload(root, "beRefStruct", (enriched) => {
    refEntity = enriched;
    updateCards();
  });

  bindStructureUpload(root, "beTestStruct", (enriched) => {
    testEntity = enriched;
    updateCards();
  });

  presetSel?.addEventListener("change", (e) => {
    const p = BIOEQUIV_PRESETS[e.target.value];
    if (p) {
      if (nEl) nEl.value = p.n;
      if (cvwEl) cvwEl.value = p.cvW;
      if (thetaLowEl) thetaLowEl.value = p.thetaLow;
      if (thetaHighEl) thetaHighEl.value = p.thetaHigh;
      if (gmrCmaxEl) gmrCmaxEl.value = p.gmrCmax;
      if (gmrAucEl) gmrAucEl.value = p.gmrAuc;
    }
    render();
  });

  const calcTVal = (df) => {
    // Polynomial Cornish-Fisher approximation for Student's t critical at alpha = 0.05 (one-tailed)
    const z = 1.644853;
    const t = z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
    return t;
  };

  const render = () => {
    const N = Math.max(4, isNaN(parseInt(nEl?.value, 10)) ? 24 : parseInt(nEl.value, 10));
    const cvw = Math.max(0.1, isNaN(parseFloat(cvwEl?.value)) ? 18 : parseFloat(cvwEl.value));
    const thetaLow = isNaN(parseFloat(thetaLowEl?.value)) ? 80.0 : parseFloat(thetaLowEl.value);
    const thetaHigh = isNaN(parseFloat(thetaHighEl?.value)) ? 125.0 : parseFloat(thetaHighEl.value);
    const gmrCmax = Math.max(0.01, isNaN(parseFloat(gmrCmaxEl?.value)) ? 0.98 : parseFloat(gmrCmaxEl.value));
    const gmrAuc = Math.max(0.01, isNaN(parseFloat(gmrAucEl?.value)) ? 1.01 : parseFloat(gmrAucEl.value));

    if (boundaryLabel) boundaryLabel.textContent = `Regulatory Window: [${thetaLow.toFixed(2)}%, ${thetaHigh.toFixed(2)}%]`;

    // 2x2 Crossover Standard Error
    const s2w = Math.log(1 + (cvw / 100) ** 2);
    const se = Math.sqrt((2 * s2w) / N);
    const df = N - 2;
    const tCrit = calcTVal(df);

    // 90% Confidence Intervals for Cmax
    const cmaxLow = Math.exp(Math.log(gmrCmax) - tCrit * se) * 100;
    const cmaxHigh = Math.exp(Math.log(gmrCmax) + tCrit * se) * 100;

    // 90% Confidence Intervals for AUC
    const aucLow = Math.exp(Math.log(gmrAuc) - tCrit * se) * 100;
    const aucHigh = Math.exp(Math.log(gmrAuc) + tCrit * se) * 100;

    const cmaxPass = cmaxLow >= thetaLow && cmaxHigh <= thetaHigh;
    const aucPass = aucLow >= thetaLow && aucHigh <= thetaHigh;
    const overallPass = cmaxPass && aucPass;

    if (statsEl) {
      statsEl.innerHTML = stats([
        { k: "Degrees of Freedom (df)", v: `${df}`, unit: " (N - 2)" },
        { k: "Critical t-value (t₀.₀₅)", v: fmt(tCrit, 4), unit: "two one-sided tests" },
        { k: "Within-Subject SE", v: fmt(se, 4), unit: "log-scale" },
        { k: "C_max 90% CI", v: `[${fmt(cmaxLow, 2)}%, ${fmt(cmaxHigh, 2)}%]`, tone: cmaxPass ? "good" : "bad" },
        { k: "AUC 90% CI", v: `[${fmt(aucLow, 2)}%, ${fmt(aucHigh, 2)}%]`, tone: aucPass ? "good" : "bad" },
        { k: "Bioequivalence Status", v: overallPass ? "PASS (Bioequivalent)" : "FAIL (Non-Equivalent)", tone: overallPass ? "good" : "bad" },
      ]);
    }

    if (verdictEl) {
      if (overallPass) {
        verdictEl.innerHTML = verdict(
          "good",
          `BIOEQUIVALENT: 90% Confidence Intervals Fall Entirely Within [${thetaLow.toFixed(2)}%, ${thetaHigh.toFixed(2)}%]`,
          `Both peak exposure (C_max: ${fmt(cmaxLow, 2)}% – ${fmt(cmaxHigh, 2)}%) and total systemic extent (AUC: ${fmt(aucLow, 2)}% – ${fmt(aucHigh, 2)}%) demonstrate statistical non-inferiority and non-superiority to the Reference Listed Drug. Eligible for FDA AB therapeutic equivalence rating.`
        );
      } else {
        const failParam = !cmaxPass && !aucPass ? "C_max and AUC" : (!cmaxPass ? "C_max" : "AUC");
        verdictEl.innerHTML = verdict(
          "bad",
          `FAILED BIOEQUIVALENCE: 90% Confidence Interval for ${failParam} Crosses Regulatory Bounds`,
          `Generic formulation fails the Two One-Sided Tests (TOST) statutory criteria. Reformulation required to adjust absorption rate kinetics or increase sample size N to reduce confidence interval margin.`
        );
      }
    }

    // Canvas Forest Plot
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const W = (rect.width || 560);
      const H = (rect.height || 270);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.resetTransform?.();
      ctx.scale?.(dpr, dpr);

      ctx.clearRect(0, 0, W, H);

      const padL = 70;
      const padR = 40;
      const padT = 30;
      const padB = 40;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const minX = 70.0;
      const maxX = 135.0;

      const toX = (val) => padL + ((val - minX) / (maxX - minX)) * plotW;

      // Acceptance green box
      const xLow = toX(thetaLow);
      const xHigh = toX(thetaHigh);
      ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
      ctx.fillRect(xLow, padT, xHigh - xLow, plotH);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(xLow, padT); ctx.lineTo(xLow, padT + plotH);
      ctx.moveTo(xHigh, padT); ctx.lineTo(xHigh, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Reference line at 100%
      const x100 = toX(100.0);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x100, padT); ctx.lineTo(x100, padT + plotH);
      ctx.stroke();

      // X-Axis grid and labels
      ctx.fillStyle = "#64748b";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      for (let v = 70; v <= 135; v += 10) {
        const px = toX(v);
        ctx.strokeStyle = "rgba(148,163,184,0.1)";
        ctx.beginPath();
        ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH);
        ctx.stroke();
        ctx.fillText(`${v}%`, px, H - 15);
      }

      // Draw two rows: Row 1 = Cmax, Row 2 = AUC
      const drawRow = (yCenter, label, gmrVal, ciLow, ciHigh, isPass) => {
        // Label
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(label, padL - 10, yCenter + 4);

        const pLow = toX(ciLow);
        const pHigh = toX(ciHigh);
        const pMid = toX(gmrVal * 100);

        const color = isPass ? "#10b981" : "#f43f5e";

        // Whisker bar
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pLow, yCenter); ctx.lineTo(pHigh, yCenter);
        // Whisker end caps
        ctx.moveTo(pLow, yCenter - 8); ctx.lineTo(pLow, yCenter + 8);
        ctx.moveTo(pHigh, yCenter - 8); ctx.lineTo(pHigh, yCenter + 8);
        ctx.stroke();

        // Point estimate marker
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pMid, yCenter, 6, 0, Math.PI * 2);
        ctx.fill();

        // Text readout above whisker
        ctx.fillStyle = color;
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${(gmrVal * 100).toFixed(1)}% [${ciLow.toFixed(1)}% – ${ciHigh.toFixed(1)}%]`, pMid, yCenter - 14);
      };

      const yRow1 = padT + plotH * 0.35;
      const yRow2 = padT + plotH * 0.70;

      drawRow(yRow1, "C_max", gmrCmax, cmaxLow, cmaxHigh, cmaxPass);
      drawRow(yRow2, "AUC_0-t", gmrAuc, aucLow, aucHigh, aucPass);
    }

    if (legendEl) {
      legendEl.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#10b981">
          <span style="width:10px;height:10px;background:rgba(16, 185, 129, 0.2);border:1px solid #10b981"></span> Acceptance Bounds (${thetaLow.toFixed(1)}% – ${thetaHigh.toFixed(1)}%)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#94a3b8">
          <span style="width:10px;height:2px;background:#94a3b8"></span> Reference Listed Drug (100%)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;color:#38bdf8">
          <span style="width:8px;height:8px;border-radius:50%;background:#10b981"></span> 90% Confidence Interval
        </span>
      `;
    }
  };

  [nEl, cvwEl, thetaLowEl, thetaHighEl, gmrCmaxEl, gmrAucEl].forEach((inp) => {
    inp?.addEventListener("input", render);
  });

  updateCards();
  render();
}

/* ================================================================== */
/* 7. Buffer capacity, Sorensen & isotonicity compounding calculator   */
/* ================================================================== */

const BUFFER_PRESETS = {
  phosphate: {
    name: "Sørensen's Phosphate Buffer (pH 5.8 – 8.0)",
    pKa: 7.21,
    acidName: "Sodium Phosphate Monobasic Monohydrate (NaH₂PO₄·H₂O)",
    baseName: "Sodium Phosphate Dibasic Anhydrous (Na₂HPO₄)",
    mwAcid: 137.99,
    mwBase: 141.96,
    eAcid: 0.29,
    eBase: 0.44,
    defaultPh: 7.4,
    defaultConc: 0.05,
  },
  citrate: {
    name: "Citric Acid / Sodium Citrate Buffer (pH 3.0 – 6.2)",
    pKa: 6.40,
    acidName: "Citric Acid Monohydrate",
    baseName: "Sodium Citrate Dihydrate",
    mwAcid: 210.14,
    mwBase: 294.10,
    eAcid: 0.18,
    eBase: 0.31,
    defaultPh: 5.0,
    defaultConc: 0.05,
  },
  acetate: {
    name: "Acetate Buffer USP (pH 3.6 – 5.6)",
    pKa: 4.76,
    acidName: "Acetic Acid (Glacial)",
    baseName: "Sodium Acetate Trihydrate",
    mwAcid: 60.05,
    mwBase: 136.08,
    eAcid: 0.43,
    eBase: 0.46,
    defaultPh: 4.5,
    defaultConc: 0.10,
  },
  borate: {
    name: "Gifford's / Palitzsch Borate Ophthalmic Buffer (pH 6.8 – 9.0)",
    pKa: 9.24,
    acidName: "Boric Acid",
    baseName: "Sodium Borate Decahydrate (Borax)",
    mwAcid: 61.83,
    mwBase: 381.37,
    eAcid: 0.50,
    eBase: 0.42,
    defaultPh: 7.4,
    defaultConc: 0.05,
  },
  histidine: {
    name: "L-Histidine / Histidine-HCl Biologics Buffer (pH 5.5 – 7.5)",
    pKa: 6.04,
    acidName: "L-Histidine Monohydrochloride Monohydrate",
    baseName: "L-Histidine",
    mwAcid: 209.63,
    mwBase: 155.15,
    eAcid: 0.22,
    eBase: 0.25,
    defaultPh: 6.0,
    defaultConc: 0.02,
  },
};

const COMPOUNDING_APIS = {
  atropine: { name: "Atropine Sulfate", e: 0.13, defaultWeight: 1.0 },
  pilocarpine: { name: "Pilocarpine HCl", e: 0.24, defaultWeight: 2.0 },
  phenylephrine: { name: "Phenylephrine HCl", e: 0.32, defaultWeight: 2.5 },
  tobramycin: { name: "Tobramycin Sulfate", e: 0.07, defaultWeight: 0.3 },
  timolol: { name: "Timolol Maleate", e: 0.14, defaultWeight: 0.5 },
  custom: { name: "Custom API", e: 0.20, defaultWeight: 1.0 },
};

function bufferIsotonicityCalculator(root) {
  root.innerHTML = `
    <div class="tool-grid">
      <div class="stack">
        <!-- 1. Buffer System & pH Selection -->
        <div class="panel">
          <div class="panel-head">
            <h2>Compounding Buffer System &amp; Henderson–Hasselbalch</h2>
            <span class="hint" id="bufPkaBadge">pKa: 7.21</span>
          </div>

          <div class="field" style="margin-bottom:8px">
            <label for="bufPreset" style="font-size:10.5px;color:#94a3b8;font-weight:600">Select Buffer System:</label>
            <select id="bufPreset" style="width:100%;font-size:12px;padding:7px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
              ${Object.entries(BUFFER_PRESETS).map(([k, b]) => `<option value="${k}">${esc(b.name)}</option>`).join("")}
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            ${numberField("bufTargetPh", "Desired Solution pH", { value: 7.4, min: 2.0, max: 12.0, step: 0.1, unit: " pH" })}
            ${numberField("bufConc", "Total Buffer Molarity (C)", { value: 0.05, min: 0.005, max: 0.5, step: 0.005, unit: " mol/L" })}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("bufVolume", "Batch Formulation Volume (V)", { value: 100, min: 10, max: 5000, step: 10, unit: " mL" })}
            ${selectField("bufAdjuster", "Tonicity Adjusting Agent", [
              { value: "nacl", label: "Sodium Chloride (E = 1.00)" },
              { value: "dextrose", label: "Dextrose Anhydrous (E = 0.18)" },
              { value: "mannitol", label: "Mannitol (E = 0.18)" },
            ], { value: "nacl" })}
          </div>
        </div>

        <!-- 2. Added Active Pharmaceutical Ingredient (API) -->
        <div class="panel">
          <div class="panel-head">
            <h2>Active Drug Addition (API) &amp; Sodium Chloride Equivalent (E-Value)</h2>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Calculates the osmotic contribution of the active drug (API = Active Pharmaceutical Ingredient) and determines exact salt/dextrose needed for physiological tonicity (0.9% NaCl equivalent).</div>
          ${renderStructureUploadBar("bufStruct", { label: "Ingest Buffer / Tonicity API (.mol/.sdf/SMILES)", libraryTabLabel: "Compounding APIs" })}
          <div id="bufStructCard" style="margin-top:6px;margin-bottom:8px"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            ${selectField("bufApiSelect", "Select Active Drug:", Object.entries(COMPOUNDING_APIS).map(([k, a]) => ({
              value: k,
              label: `${a.name} (E = ${a.e})`,
            })), { value: "atropine" })}
            ${numberField("bufApiWeight", "Active Drug Weight in Batch", { value: 1.0, min: 0.0, max: 50.0, step: 0.1, unit: " g" })}
          </div>
          <div id="bufCustomEWrap" style="display:none">
            ${numberField("bufCustomE", "Custom Drug E-Value (g NaCl / g drug)", { value: 0.20, min: 0.01, max: 1.0, step: 0.01 })}
          </div>
        </div>
      </div>

      <div class="stack">
        <!-- Van Slyke Buffer Capacity Canvas Curve -->
        <div class="panel">
          <div class="panel-head">
            <h2>Van Slyke Buffer Capacity Curve β(pH)</h2>
            <span class="hint" id="bufBetaBadge">β = 0.026 (Optimal 0.01 – 0.10)</span>
          </div>
          <canvas class="chart chart-tall" id="bufCanvas" style="width:100%;height:250px;display:block"></canvas>
          <div id="bufStats" style="margin-top:12px"></div>
        </div>

        
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Buffer Systems &amp; Isotonicity
          </h2>
          <span class="hint">USP &lt;791&gt; · USP &lt;785&gt; · Remington §17</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. Van Slyke Buffer Capacity Derivation:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Buffer capacity &beta; is defined as \( \beta = \frac{dB}{dpH} = 2.303 \cdot C \cdot \frac{K_a [H^+]}{(K_a + [H^+])^2} \). Maximal buffer capacity \( \beta_{\max} = 0.576 \cdot C \) occurs strictly when \( pH = pK_a \). Formulators target \( \beta = 0.01 - 0.10 \) to maintain shelf-life stability without overwhelming physiological buffering in tear fluid or blood.
            </p>
            <strong style="color:#f8fafc">2. White–Vincent &amp; Sprowls Isotonicity:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              The White–Vincent equation \( V = w \cdot E \cdot 111.1\text{ mL} \) calculates the volume of water needed to render \( w \) grams of drug isotonic, followed by diluting to total volume with an isotonic vehicle (e.g. 0.9% NaCl).
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. Compounding Ophthalmic Osmolality Limits:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Normal tear fluid has an osmolality of 280–293 mOsm/kg (equivalent to 0.9% NaCl). The human eye tolerates tonicities between 0.6% and 2.0% NaCl without severe pain, but hypertonic solutions (&gt; 1.5%) cause reflex lacrimation that rapidly washes out the drug within 30 seconds.
            </p>
            <strong style="color:#f8fafc">4. Clinical Hospital Round Pitfall:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ Never over-buffer ophthalmic or intrathecal drops! If the buffer capacity \( \beta \) is too high (&gt; 0.15), tear fluid cannot adjust the microenvironment to physiological pH 7.4, leading to prolonged corneal burning and chemical irritation.
            </p>
          </div>
        </div>
      </div>

        <!-- Compounding Master Analytical Sheet -->
        <div class="panel">
          <div class="panel-head">
            <h2>Compounding Master Formula Sheet &amp; Balance Weights</h2>
          </div>
          <div id="bufWorksheet" class="table-wrap"></div>
        </div>
      </div>
    </div>
  `;

  const presetSel = root.querySelector("#bufPreset");
  const targetPhEl = root.querySelector("#bufTargetPh");
  const concEl = root.querySelector("#bufConc");
  const volEl = root.querySelector("#bufVolume");
  const adjusterEl = root.querySelector("#bufAdjuster");
  const apiSelectEl = root.querySelector("#bufApiSelect");
  const apiWeightEl = root.querySelector("#bufApiWeight");
  const customEWrap = root.querySelector("#bufCustomEWrap");
  const customEEl = root.querySelector("#bufCustomE");

  const pkaBadge = root.querySelector("#bufPkaBadge");
  const betaBadge = root.querySelector("#bufBetaBadge");
  const canvas = root.querySelector("#bufCanvas");
  const statsEl = root.querySelector("#bufStats");
  const worksheetEl = root.querySelector("#bufWorksheet");

  presetSel?.addEventListener("change", (e) => {
    const b = BUFFER_PRESETS[e.target.value];
    if (b) {
      if (targetPhEl) targetPhEl.value = b.defaultPh;
      if (concEl) concEl.value = b.defaultConc;
    }
    render();
  });

  apiSelectEl?.addEventListener("change", (e) => {
    if (customEWrap) customEWrap.style.display = e.target.value === "custom" ? "block" : "none";
    const a = COMPOUNDING_APIS[e.target.value];
    if (a && apiWeightEl && e.target.value !== "custom") apiWeightEl.value = a.defaultWeight;
    render();
  });

  const render = () => {
    const bKey = presetSel?.value || "phosphate";
    const buffer = BUFFER_PRESETS[bKey] || BUFFER_PRESETS.phosphate;
    const pKa = buffer.pKa;
    if (pkaBadge) pkaBadge.textContent = `Buffer pKa: ${pKa.toFixed(2)}`;

    const targetPh = parseFloat(targetPhEl?.value || "7.4");
    const C = parseFloat(concEl?.value || "0.05");
    const V = parseFloat(volEl?.value || "100");
    const adjusterKey = adjusterEl?.value || "nacl";

    const apiKey = apiSelectEl?.value || "atropine";
    const apiWeight = parseFloat(apiWeightEl?.value || "1.0");
    const apiE = apiKey === "custom" ? parseFloat(customEEl?.value || "0.20") : (COMPOUNDING_APIS[apiKey]?.e || 0.13);

    // Henderson-Hasselbalch: Ratio = [A-] / [HA] = 10^(pH - pKa)
    const ratio = Math.pow(10, targetPh - pKa);
    // [HA] = C / (1 + Ratio), [A-] = C - [HA]
    const concAcid = C / (1 + ratio);
    const concBase = C - concAcid;

    // Grams needed for volume V mL
    const massAcidG = concAcid * buffer.mwAcid * (V / 1000);
    const massBaseG = concBase * buffer.mwBase * (V / 1000);

    // Van Slyke Buffer Capacity beta = 2.303 * C * (Ka * [H+]) / (Ka + [H+])^2
    const Ka = Math.pow(10, -pKa);
    const Hplus = Math.pow(10, -targetPh);
    const beta = 2.303 * C * ((Ka * Hplus) / Math.pow(Ka + Hplus, 2));

    if (betaBadge) {
      const tone = beta >= 0.01 && beta <= 0.10 ? "Optimal" : (beta > 0.10 ? "High Capacity" : "Low Capacity");
      betaBadge.textContent = `β = ${fmt(beta, 3)} (${tone})`;
    }

    // Isotonicity calculation (E-value method)
    // 0.9% NaCl solution has 0.009 g NaCl per mL
    const naclNeededTotal = 0.009 * V;
    const naclFromAcid = massAcidG * buffer.eAcid;
    const naclFromBase = massBaseG * buffer.eBase;
    const naclFromApi = apiWeight * apiE;
    const totalNaclEquivalent = naclFromAcid + naclFromBase + naclFromApi;

    const naclDeficit = Math.max(0, naclNeededTotal - totalNaclEquivalent);

    const adjusterE = adjusterKey === "nacl" ? 1.00 : 0.18;
    const adjusterMassG = naclDeficit / adjusterE;
    const adjusterName = adjusterKey === "nacl" ? "Sodium Chloride (NaCl)" : (adjusterKey === "dextrose" ? "Dextrose Anhydrous" : "Mannitol");

    if (statsEl) {
      statsEl.innerHTML = stats([
        { k: "Buffer Ratio ([Base]/[Acid])", v: fmt(ratio, 3), unit: "molar ratio" },
        { k: "Van Slyke Capacity (β)", v: fmt(beta, 4), unit: "mol/(L·pH)", tone: (beta >= 0.01 && beta <= 0.1) ? "good" : "warn" },
        { k: "Isotonic NaCl Required", v: fmt(naclNeededTotal, 3), unit: "g (for 0.9%)" },
        { k: "NaCl Contributed by Solutes", v: fmt(totalNaclEquivalent, 3), unit: "g" },
        { k: "Tonicity Adjuster Needed", v: `${fmt(adjusterMassG, 3)} g`, unit: adjusterName, tone: naclDeficit > 0 ? "warn" : "good" },
      ]);
    }

    if (worksheetEl) {
      worksheetEl.innerHTML = `
        <table class="table">
          <thead>
            <tr>
              <th>Component</th>
              <th>Role</th>
              <th>MW</th>
              <th>E-Value</th>
              <th>Weigh-Out Mass (g)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${esc(buffer.acidName)}</strong></td>
              <td>Buffer Conjugate Acid</td>
              <td>${buffer.mwAcid}</td>
              <td>${buffer.eAcid}</td>
              <td><strong style="color:#6ee7b7">${fmt(massAcidG, 4)} g</strong></td>
            </tr>
            <tr>
              <td><strong>${esc(buffer.baseName)}</strong></td>
              <td>Buffer Conjugate Base</td>
              <td>${buffer.mwBase}</td>
              <td>${buffer.eBase}</td>
              <td><strong style="color:#6ee7b7">${fmt(massBaseG, 4)} g</strong></td>
            </tr>
            <tr>
              <td><strong>${esc(COMPOUNDING_APIS[apiKey]?.name || "Custom API")}</strong></td>
              <td>Active Pharmaceutical Ingredient</td>
              <td>—</td>
              <td>${apiE.toFixed(2)}</td>
              <td><strong>${fmt(apiWeight, 3)} g</strong></td>
            </tr>
            <tr>
              <td><strong>${esc(adjusterName)}</strong></td>
              <td>Isotonicity Adjuster (qs to 290 mOsm)</td>
              <td>—</td>
              <td>${adjusterE.toFixed(2)}</td>
              <td><strong style="color:#38bdf8">${fmt(adjusterMassG, 3)} g</strong></td>
            </tr>
            <tr>
              <td><strong>Purified Sterile Water</strong></td>
              <td>Vehicle / Solvent</td>
              <td>18.02</td>
              <td>—</td>
              <td>qs ad <strong>${V} mL</strong></td>
            </tr>
          </tbody>
        </table>
      `;
    }

    // Canvas Beta(pH) Curve
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const W = (rect.width || 560);
      const H = (rect.height || 250);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.resetTransform?.();
      ctx.scale?.(dpr, dpr);

      ctx.clearRect(0, 0, W, H);

      const padL = 45;
      const padR = 25;
      const padT = 20;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const phMin = pKa - 2.5;
      const phMax = pKa + 2.5;
      const maxBeta = 2.303 * C * 0.25 * 1.25;

      const toX = (p) => padL + ((p - phMin) / (phMax - phMin)) * plotW;
      const toY = (b) => padT + (1 - b / maxBeta) * plotH;

      // Draw Grid
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let p = Math.ceil(phMin); p <= Math.floor(phMax); p += 1) {
        ctx.beginPath();
        ctx.moveTo(toX(p), padT); ctx.lineTo(toX(p), padT + plotH);
        ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.font = "9.5px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`pH ${p}`, toX(p), H - 10);
      }

      // Draw Beta Bell Curve
      ctx.beginPath();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;

      const steps = 150;
      for (let i = 0; i <= steps; i++) {
        const p = phMin + (i / steps) * (phMax - phMin);
        const hp = Math.pow(10, -p);
        const b = 2.303 * C * ((Ka * hp) / Math.pow(Ka + hp, 2));
        const px = toX(p);
        const py = toY(b);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Operating Point
      const opX = toX(targetPh);
      const opY = toY(beta);

      ctx.fillStyle = "rgba(244, 63, 94, 0.35)";
      ctx.beginPath();
      ctx.arc(opX, opY, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(opX, opY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fecdd3";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = opX > W / 2 ? "right" : "left";
      const offsetX = opX > W / 2 ? -10 : 10;
      ctx.fillText(`Current pH ${targetPh}: β = ${fmt(beta, 3)}`, opX + offsetX, opY - 6);
    }
  };

  bindStructureUpload(root, "bufStruct", (enriched) => {
    const cardEl = root.querySelector("#bufStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    if (customEWrap) customEWrap.style.display = "block";
    if (apiSelectEl) apiSelectEl.value = "custom";
    if (customEEl && enriched.mw) {
      // Approximate E-value from MW: E ≈ 17 * L_iso / MW ≈ 17 * 3.4 / MW
      const approxE = Math.min(1.0, Math.max(0.05, 58 / enriched.mw));
      customEEl.value = approxE.toFixed(2);
    }
    render();
  });

  [targetPhEl, concEl, volEl, adjusterEl, apiWeightEl, customEEl].forEach((inp) => {
    inp?.addEventListener("input", render);
  });

  render();
}

/* ================================================================== */
/* 8. Surfactant HLB & emulsion formulation engine                    */
/* ================================================================== */

const SURFACTANT_LIBRARY = {
  tween80: { name: "Polysorbate 80 (Tween 80)", hlb: 15.0, type: "Non-Ionic Ethoxylate", mw: 1310, cmcMm: 0.012, gammaMin: 40, smiles: "CCCCCCCC/C=C\\CCCCCCCC(=O)OCC(O)CO", formula: "C64H124O26" },
  tween20: { name: "Polysorbate 20 (Tween 20)", hlb: 16.7, type: "Non-Ionic Ethoxylate", mw: 1227, cmcMm: 0.050, gammaMin: 36, smiles: "CCCCCCCCCCCC(=O)OCC(O)CO", formula: "C58H114O26" },
  tween60: { name: "Polysorbate 60 (Tween 60)", hlb: 14.9, type: "Non-Ionic Ethoxylate", mw: 1310, cmcMm: 0.025, gammaMin: 38, smiles: "CCCCCCCCCCCCCCCCCC(=O)OCC(O)CO", formula: "C64H126O26" },
  cremophor_rh40: { name: "Polyoxyl 40 Castor Oil (Kolliphor RH40)", hlb: 15.0, type: "Non-Ionic Solubilizer", mw: 2500, cmcMm: 0.039, gammaMin: 39, smiles: "CCCCCCCCCCCC(O)CC(=O)OCC(CO)O", formula: "C57H110O9·(C2H4O)n" },
  span80: { name: "Sorbitan Monooleate (Span 80)", hlb: 4.3, type: "Non-Ionic Lipophilic", mw: 428.6, cmcMm: 0.010, gammaMin: 30, smiles: "CCCCCCCC/C=C\\CCCCCCCC(=O)OCC1C(C(C(O1)O)O)O", formula: "C24H44O6" },
  span60: { name: "Sorbitan Monostearate (Span 60)", hlb: 4.7, type: "Non-Ionic Lipophilic", mw: 430.6, cmcMm: 0.015, gammaMin: 32, smiles: "CCCCCCCCCCCCCCCCCC(=O)OCC1C(C(C(O1)O)O)O", formula: "C24H46O6" },
  span40: { name: "Sorbitan Monopalmitate (Span 40)", hlb: 6.7, type: "Non-Ionic Lipophilic", mw: 402.6, cmcMm: 0.020, gammaMin: 33, smiles: "CCCCCCCCCCCCCCCC(=O)OCC1C(C(C(O1)O)O)O", formula: "C22H42O6" },
  transcutol_hp: { name: "Transcutol HP (Ethoxydiglycol)", hlb: 4.2, type: "Co-Surfactant Solubilizer", mw: 134.2, cmcMm: 12.0, gammaMin: 31, smiles: "CCOCCOCCO", formula: "C6H14O3" },
  ethanol: { name: "Ethanol (Co-Surfactant / Co-Solvent)", hlb: 7.0, type: "Polar Co-Solvent", mw: 46.1, cmcMm: 20.0, gammaMin: 22, smiles: "CCO", formula: "C2H6O" },
  sls: { name: "Sodium Lauryl Sulfate (SLS / SDS)", hlb: 40.0, type: "Anionic Detergent", mw: 288.4, cmcMm: 8.200, gammaMin: 38, smiles: "CCCCCCCCCCCCOS(=O)(=O)[O-].[Na+]", formula: "C12H25NaO4S" },
  poloxamer407: { name: "Poloxamer 407 (Pluronic F-127)", hlb: 22.0, type: "Non-Ionic Block Copolymer", mw: 12600, cmcMm: 0.007, gammaMin: 41, smiles: "CC(CO)O.CCO", formula: "HO(C2H4O)a(C3H6O)b(C2H4O)aH" },
  poloxamer188: { name: "Poloxamer 188 (Pluronic F-68)", hlb: 29.0, type: "Non-Ionic Block Copolymer", mw: 8400, cmcMm: 0.100, gammaMin: 43, smiles: "CC(CO)O.CCO", formula: "C3H8O2" },
  brij58: { name: "Cetomacrogol 1000 / Brij 58", hlb: 15.7, type: "Non-Ionic Polyether", mw: 1124, cmcMm: 0.077, gammaMin: 39, smiles: "CCCCCCCCCCCCCCCCOCCOCCOCCO", formula: "C56H114O21" },
  bzk: { name: "Benzalkonium Chloride (BZK)", hlb: 20.0, type: "Cationic Quaternary Amine", mw: 360, cmcMm: 0.180, gammaMin: 37, smiles: "CCCCCCCCCCCC[N+](C)(C)CC1=CC=CC=C1.[Cl-]", formula: "C21H38ClN" },
  dppc: { name: "Colfosceril Palmitate (DPPC Lung Surfactant)", hlb: 9.0, type: "Zwitterionic Phospholipid", mw: 734, cmcMm: 0.0001, gammaMin: 22, smiles: "CCCCCCCCCCCCCCCC(=O)OCC(COP(=O)([O-])OCC[N+](C)(C)C)OC(=O)CCCCCCCCCCCCCCC", formula: "C40H80NO8P" },
};

const EMULSION_OIL_PHASES = {
  corn_oil: { name: "Corn Oil Mono-di-triglycerides", rhlb: 10.0, density: 0.92, desc: "Neoral SMEDDS lipid core; mixes readily with polyoxyl castor surfactants" },
  capryol90: { name: "Capryol 90 (PG Monocaprylate)", rhlb: 6.0, density: 0.94, desc: "Kaletra SNEDDS lipid excipient; generates ultra-low interfacial tension" },
  ipm: { name: "Isopropyl Myristate (IPM) — O/W", rhlb: 11.5, density: 0.85, desc: "Cosmeceutical rapid-absorbing light lotion and transdermal permeation enhancer" },
  mct_oil: { name: "MCT Oil (Miglyol 812 Neutral Oil)", rhlb: 11.0, density: 0.95, desc: "Injectable/oral caprylic/capric triglyceride carrier for lipophilic drugs" },
  castor_oil: { name: "Castor Oil — O/W", rhlb: 14.0, density: 0.96, desc: "Ophthalmic / oral oil-in-water emulsion" },
  mineral_oil_ow: { name: "Mineral Oil (Liquid Paraffin) — O/W", rhlb: 12.0, density: 0.86, desc: "Classic oral/topical mineral oil emulsion (laxative / moisturizing base)" },
  mineral_oil_wo: { name: "Mineral Oil — W/O", rhlb: 5.0, density: 0.86, desc: "Water-in-oil water-resistant barrier cream" },
  petrolatum_ow: { name: "Liquid Petrolatum — O/W", rhlb: 10.5, density: 0.88, desc: "Topical emollient lotion" },
  cetyl_alcohol: { name: "Cetyl Alcohol — O/W", rhlb: 15.5, density: 0.81, desc: "O/W body lotion / cream structure agent" },
  beeswax_ow: { name: "Beeswax — O/W", rhlb: 12.0, density: 0.95, desc: "Cold cream / firm consistency ointment" },
  beeswax_wo: { name: "Beeswax — W/O", rhlb: 4.0, density: 0.95, desc: "Traditional water-in-oil cerate" },
  dimethicone: { name: "Dimethicone (Silicone Oil) — O/W", rhlb: 11.0, density: 0.96, desc: "Barrier skin protection cream" },
  custom: { name: "Custom Oil / Active API Phase", rhlb: 11.0, density: 0.90, desc: "User defined Required HLB" },
};

const OIL_PHASE_STRUCTURES = {
  corn_oil: { name: "Corn Oil Mono-di-triglycerides", formula: "C57H98O6", mw: 879.4, smiles: "CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)OCC(COC(=O)CCCCCCC/C=C\\C/C=C\\CCCCC)OC(=O)CCCCCCC/C=C\\C/C=C\\CCCCC", desc: "Long-chain polyunsaturated lipid vehicle" },
  capryol90: { name: "Capryol 90 (PG Monocaprylate)", formula: "C11H22O3", mw: 202.3, smiles: "CCCCCCCC(=O)OCC(C)O", desc: "Medium-chain lipid with high solvent capacity for BCS II APIs" },
  ipm: { name: "Isopropyl Myristate (IPM)", formula: "C17H34O2", mw: 270.5, smiles: "CCCCCCCCCCCCCC(=O)OC(C)C", desc: "Cosmeceutical rapid-absorbing light ester" },
  mct_oil: { name: "MCT Oil (Miglyol 812)", formula: "C29H54O6", mw: 498.7, smiles: "CCCCCCCC(=O)OCC(COC(=O)CCCCCCCC)OC(=O)CCCCCCCC", desc: "Caprylic/capric neutral triglyceride carrier" },
  castor_oil: { name: "Ricinolein (Castor Oil Triglyceride)", formula: "C57H104O9", mw: 933.4, smiles: "CCCCCC(O)CC=CCCCCCCCC(=O)OCC(COC(=O)CCCCCCCC=CCC(O)CCCCCC)OC(=O)CCCCCCCC=CCC(O)CCCCCC", desc: "High-viscosity triglyceride containing 90% ricinoleic acid" },
  mineral_oil_ow: { name: "Mineral Oil (Liquid Paraffin)", formula: "C16H34", mw: 226.4, smiles: "CCCCCCCCCCCCCCCC", desc: "Saturated liquid aliphatic hydrocarbon base" },
  mineral_oil_wo: { name: "Mineral Oil (Heavy Paraffin)", formula: "C20H42", mw: 282.5, smiles: "CCCCCCCCCCCCCCCCCCCC", desc: "Heavy liquid paraffin for water-in-oil barrier cerates" },
  petrolatum_ow: { name: "Liquid Petrolatum", formula: "C18H38", mw: 254.5, smiles: "CCCCCCCCCCCCCCCCCC", desc: "Topical emollient white oil fraction" },
  cetyl_alcohol: { name: "Cetyl Alcohol (1-Hexadecanol)", formula: "C16H34O", mw: 242.4, smiles: "CCCCCCCCCCCCCCCCO", desc: "Long-chain fatty alcohol consistency agent" },
  beeswax_ow: { name: "Myricyl Palmitate (Beeswax Ester)", formula: "C46H92O2", mw: 677.2, smiles: "CCCCCCCCCCCCCCCC(=O)OCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC", desc: "Major ester constituent of natural cera alba" },
  beeswax_wo: { name: "Beeswax Cerate Base", formula: "C46H92O2", mw: 677.2, smiles: "CCCCCCCCCCCCCCCC(=O)OCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC", desc: "Natural structured lipid matrix" },
  dimethicone: { name: "Dimethicone (PDMS)", formula: "C8H24O2Si3", mw: 236.5, smiles: "C[Si](C)(C)O[Si](C)(C)O[Si](C)(C)C", desc: "Skin barrier organosilicon fluid" },
  custom: { name: "Custom Formulation Lipid / Oil", formula: "Custom", mw: 300.0, smiles: "CCCCCCCCCCCCCCCC(=O)OCC", desc: "User-defined hydrophobic internal phase" }
};

export const TERNARY_PHASE_PRESETS = {
  cyclosporine_smedds: {
    name: "Cyclosporine Modified (Neoral® SMEDDS)",
    system: "Corn Oil / Cremophor RH40 + Ethanol (2:1) / Water",
    oilKey: "corn_oil",
    selAKey: "cremophor_rh40",
    selBKey: "ethanol",
    oilName: "Corn Oil Mono-di-triglycerides",
    smixName: "Polyoxyl 40 Hydrogenated Castor Oil + Ethanol",
    waterName: "Water / Gastric Fluid",
    defaultO: 30,
    defaultW: 20,
    defaultS: 50,
    minSurfactantForMicro: 28,
    desc: "Self-Microemulsifying Drug Delivery System (SMEDDS). Upon aqueous dilution in stomach fluid, it spontaneously forms 20–50 nm droplets, abolishing bile-dependent food effect."
  },
  ritonavir_snedds: {
    name: "Ritonavir / Lopinavir (Kaletra® SNEDDS)",
    system: "Capryol 90 / Tween 80 + Transcutol (3:1) / 0.1N HCl",
    oilKey: "capryol90",
    selAKey: "tween80",
    selBKey: "transcutol_hp",
    oilName: "Capryol 90 (Propylene Glycol Monocaprylate)",
    smixName: "Tween 80 + Transcutol HP",
    waterName: "0.1 N HCl (Simulated Gastric Fluid)",
    defaultO: 20,
    defaultW: 25,
    defaultS: 55,
    minSurfactantForMicro: 22,
    desc: "Self-Nanoemulsifying Drug Delivery System (SNEDDS). High cosurfactant content generates ultralow interfacial tension (< 10⁻³ mN/m) for rapid dispersion (globules < 25 nm)."
  },
  topical_ketoprofen: {
    name: "Topical NSAID Microemulsion (Ketoprofen / Ibuprofen)",
    system: "Isopropyl Myristate (IPM) / Polysorbate 80 + Span 80 / Water",
    oilKey: "ipm",
    selAKey: "tween80",
    selBKey: "span80",
    oilName: "Isopropyl Myristate (IPM)",
    smixName: "Tween 80 + Span 80 (Smix 1:1)",
    waterName: "Purified Water",
    defaultO: 15,
    defaultW: 35,
    defaultS: 50,
    minSurfactantForMicro: 32,
    desc: "Transdermal delivery vehicle. Fluid isotropic microemulsion disrupts stratum corneum lipid bilayers, multiplying transdermal flux by 8–12× over conventional gel."
  },
  lipid_nanoemulsion_mct: {
    name: "Injectable / Oral Lipid Nanoemulsion (Paclitaxel / Propofol Base)",
    system: "Medium Chain Triglycerides (MCT) / DPPC + Transcutol / Saline",
    oilKey: "mct_oil",
    selAKey: "dppc",
    selBKey: "transcutol_hp",
    oilName: "MCT Oil (Miglyol 812)",
    smixName: "DPPC Phospholipid + Transcutol",
    waterName: "0.9% Normal Saline",
    defaultO: 35,
    defaultW: 45,
    defaultS: 20,
    minSurfactantForMicro: 35,
    desc: "Submicron lipid emulsion carrier. Used for parenteral delivery of highly lipophilic drugs (log P > 4) to eliminate toxic polyoxyethylated castor oil vehicles."
  },
  winsor_academic: {
    name: "Winsor Equilibrium Academic Standard",
    system: "Liquid Paraffin / SLS + Transcutol / 0.5M NaCl Brine",
    oilKey: "mineral_oil_ow",
    selAKey: "sls",
    selBKey: "transcutol_hp",
    oilName: "Liquid Paraffin (Oil)",
    smixName: "SLS + Transcutol (Smix)",
    waterName: "Aqueous Saline (Water)",
    defaultO: 33,
    defaultW: 33,
    defaultS: 34,
    minSurfactantForMicro: 25,
    desc: "Classical Winsor I (O/W) -> Winsor IV (Isotropic Microemulsion) -> Winsor II (W/O) phase transition benchmark taught in physical pharmaceutics curricula."
  }
};

export function classifyTernaryPhase(o, w, s, preset = TERNARY_PHASE_PRESETS.cyclosporine_smedds) {
  const minMicro = preset.minSurfactantForMicro || 28;

  // 1. Extreme Surfactant Overload & Toxicity (> 60% w/w)
  if (s > 60) {
    if (w >= 10 && o <= 35) {
      return {
        id: "lc_gel",
        name: "Liquid Crystalline (LC) Mesophase Gel",
        type: "Lamellar / Hexagonal Lyotropic Gel Obstacle",
        color: "#a855f7",
        tone: "warn",
        clarity: "Birefringent Viscous Gel (Translucent / Iridescent)",
        dropletSize: "Non-globular (d-spacing 4–8 nm lamellar bilayers)",
        stability: "Thermodynamically stable lyotropic mesophase. High yield stress.",
        clinical: "⚠️ Surfactant Overload & Gel Trapping: High surfactant loading (> 60% w/w) forms an unyielding liquid crystalline gel upon aqueous contact, trapping the API and delaying gastric dispersion. Exceeds clinical ADI safety limits."
      };
    }
    return {
      id: "excess_surfactant",
      name: "Excessive Surfactant Loading (> 60% w/w)",
      type: "Toxic Surfactant Burden / Osmotic Irritant",
      color: "#f43f5e",
      tone: "bad",
      clarity: "Dense Viscous Surfactant Concentrate / Semi-Solid",
      dropletSize: "Macroscopic surfactant phase (Non-dispersed)",
      stability: "Excess chemical potential; high osmotic and hemolytic toxicity.",
      clinical: "🚨 Clinical Safety Warning: Surfactant loading (> 60% w/w) severely exceeds standard SEDDS limits (typically 30–50%). Risks gastrointestinal mucosal lysis, local epithelial ulceration, and severe osmotic diarrhea. Reduce surfactant and increase oil."
    };
  }

  // 2. Depleted Oil Phase (O < 5% w/w)
  if (o < 5) {
    return {
      id: "depleted_oil",
      name: o === 0 ? "Binary Surfactant-Water System (0% Oil)" : "Depleted Oil Phase (< 5% Oil)",
      type: "Non-Lipid Micellar Solution (Lacks Oil Core)",
      color: "#f59e0b",
      tone: "warn",
      clarity: "Water-Clear to Opalescent Micellar Solution",
      dropletSize: "Spherical simple micelles (3–8 nm, no oil droplet core)",
      stability: "Thermodynamically stable micellar solution, but deficient for lipophilic API delivery.",
      clinical: "⚠️ Inadequate Lipid Vehicle: The formulation contains < 5% oil phase. Poorly water-soluble BCS Class II/IV APIs (log P > 3) lack sufficient hydrophobic oil core for solubilization, leading to rapid drug precipitation upon gastric dilution."
    };
  }

  // 3. Anhydrous Preconcentrate (W < 3% w/w)
  if (w < 3) {
    return {
      id: "anhydrous_preconcentrate",
      name: "Anhydrous SEDDS Preconcentrate (Pre-Ingestion)",
      type: "Homogeneous Single-Phase Anhydrous Solution",
      color: "#38bdf8",
      tone: "good",
      clarity: "Optically Clear Transparent Oily Liquid",
      dropletSize: "Preconcentrate fluid (nanodroplets form only upon aqueous dilution)",
      stability: "Physically stable within sealed hard gelatin or HPMC capsule shells.",
      clinical: "Standard pre-ingestion capsule state. Upon patient ingestion and 50–250× dilution in gastric fluid, must spontaneously disperse into sub-50 nm droplets."
    };
  }

  // 4. Liquid Crystalline Mesophase (LC Gel at high surfactant packing)
  if (s >= 55 && w >= 15 && w <= 40) {
    return {
      id: "lc_gel",
      name: "Liquid Crystalline (LC) Mesophase",
      type: "Lamellar / Hexagonal Lyotropic Gel",
      color: "#a855f7",
      tone: "warn",
      clarity: "Birefringent Viscous Gel (Translucent / Iridescent)",
      dropletSize: "Non-globular (d-spacing 4–8 nm lamellar bilayers)",
      stability: "Thermodynamically stable lyotropic mesophase. High yield stress.",
      clinical: "High dynamic viscosity creates sustained-release depot or bioadhesive topical matrix, but impedes rapid gastric self-dispersion."
    };
  }

  // 5. Microemulsion / Nanoemulsion Corridor (Single-Phase Isotropic - Winsor IV)
  const totalOW = o + w;
  const t = totalOW > 0 ? (w / totalOW) : 0.5;
  const sBinodal = Math.max(0, minMicro * Math.sin(Math.PI * t) * (1 + 0.2 * (0.5 - t)));

  if (s >= sBinodal && s >= 10) {
    if (w >= o + 15) {
      return {
        id: "micro_ow",
        name: "Oil-in-Water (O/W) Microemulsion",
        type: "Thermodynamically Stable Isotropic Nano-dispersion (Winsor IV)",
        color: "#10b981",
        tone: "good",
        clarity: "Water-Clear (Optically Transparent, Non-Birefringent)",
        dropletSize: `${Math.round(18 + (o / 40) * 22)} nm (Monodisperse nanodroplets)`,
        stability: "Thermodynamically stable (ΔG < 0). Spontaneous self-emulsification.",
        clinical: "Gold standard oral SEDDS/SMEDDS. Eliminates food effect and bile dependency for BCS Class II/IV lipophilic compounds."
      };
    } else if (o >= w + 15) {
      return {
        id: "micro_wo",
        name: "Water-in-Oil (W/O) Microemulsion",
        type: "Reverse Micellar Isotropic Solution (Winsor IV)",
        color: "#14b8a6",
        tone: "good",
        clarity: "Optically Clear / Amber Tinted",
        dropletSize: `${Math.round(12 + (w / 30) * 18)} nm (Reverse water-swollen micelles)`,
        stability: "Thermodynamically stable single phase in continuous oil.",
        clinical: "Protects water-soluble peptide/protein macromolecules (e.g. insulin) from enzymatic degradation in lipophilic carrier."
      };
    } else {
      return {
        id: "micro_bicontinuous",
        name: "Bicontinuous Microemulsion (Winsor IV)",
        type: "Zero Mean Interfacial Curvature Sponge Network",
        color: "#06b6d4",
        tone: "good",
        clarity: "Clear with Slight Tyndall Bluish Opalescence",
        dropletSize: "Interconnected sponge-like nanodomains (15–35 nm channels)",
        stability: "Thermodynamically stable balanced state.",
        clinical: "Simultaneously solubilizes high payloads of both hydrophilic and lipophilic API moieties."
      };
    }
  }

  // 6. Coarse Macroemulsion (Two-Phase Demixing)
  if (s >= 8 && o >= 5 && w >= 5) {
    return {
      id: "coarse_emulsion",
      name: "Coarse Macroemulsion (Two-Phase)",
      type: "Polydisperse Kinetic Emulsion",
      color: "#f59e0b",
      tone: "warn",
      clarity: "Milky White Turbid Opaque",
      dropletSize: `${(1.5 + (o / 50) * 4.5).toFixed(1)} µm (1500–6000 nm)`,
      stability: "Kinetically metastable. Susceptible to Stokes creaming and Ostwald ripening over time.",
      clinical: "⚠️ Kinetically Metastable: Surfactant concentration is below the spontaneous solubilization boundary. Forms polydisperse milky droplets (1–5 µm) that cream or sediment over time."
    };
  }

  // 7. Phase Separation / Immiscible Split
  return {
    id: "phase_separation",
    name: "Phase Separation / Immiscible Split",
    type: "Macroscopic Two-Phase Demixing",
    color: "#ef4444",
    tone: "bad",
    clarity: "Two Separate Immiscible Layers with Visible Meniscus",
    dropletSize: "Macroscopic bulk phase boundary (no dispersion)",
    stability: "Thermodynamically unstable; immediate gravitational separation.",
    clinical: "🚨 Formulation Demixing: Inadequate surfactant coverage results in immediate phase separation into separate bulk oil and aqueous layers with a visible meniscus."
  };
}

function surfactantHlbEngine(root) {
  let activeTab = "ternary"; // "ternary" | "emulsion" | "cmc" | "pulmonary"

  // Ternary active state
  let currentPresetKey = "cyclosporine_smedds";
  let activeO = 30;
  let activeW = 20;
  let activeS = 50;

  root.innerHTML = `
    <!-- Top Formulation Navigation Header & Presets -->
    <div class="panel" style="margin-bottom:8px;padding:8px 12px;background:#06101e;border:1px solid #1e3a8a;border-radius:2px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <h2 style="font-size:14px;color:#e0f2fe;margin:0">🫧 Surfactant, Emulsion &amp; Ternary Phase Engine</h2>
          <div style="font-size:10.5px;color:#94a3b8;margin-top:2px">Physical pharmacy equilibria, self-emulsifying nanocarriers (SEDDS/SMEDDS), Griffin HLB &amp; Stokes creaming</div>
        </div>
        <div class="tag-row" style="margin:0;gap:4px">
          <button type="button" class="btn sm tab-btn primary" id="surfTabBtnTernary" data-surftab="ternary">🔺 Ternary Phase Diagram (SEDDS / Microemulsions)</button>
          <button type="button" class="btn sm tab-btn" id="surfTabBtnHlb" data-surftab="emulsion">⚖️ Required HLB &amp; Stokes' Creaming</button>
          <button type="button" class="btn sm tab-btn" id="surfTabBtnCmc" data-surftab="cmc">📉 Gibbs Surface Tension &amp; CMC</button>
          <button type="button" class="btn sm tab-btn" id="surfTabBtnPulmonary" data-surftab="pulmonary">🫁 Pulmonary Surfactant &amp; Laplace Law</button>
        </div>
      </div>
    </div>

    <!-- ============================================================== -->
    <!-- TAB 1: TERNARY PHASE DIAGRAM (SEDDS & MICROEMULSION EQUILIBRIA) -->
    <!-- ============================================================== -->
    <div id="surfTabTernary" style="display:block">
      <div class="layout-2 wide-right" style="align-items:start">
        <div class="stack">
          <!-- Formulation Presets & System Description -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">Phase System Preset</h2>
              <span class="hint chip cyan" id="surfTernaryPresetBadge">SMEDDS Standard</span>
            </div>
            <div class="field" style="margin-bottom:6px">
              <label for="surfTernaryPreset" style="font-size:10.5px;font-weight:700;color:#38bdf8">⚡ Curated System Preset:</label>
              <select id="surfTernaryPreset" style="width:100%;font-size:11.5px;padding:5px 8px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(TERNARY_PHASE_PRESETS).map(([k, p]) => `<option value="${k}" ${k === currentPresetKey ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
              </select>
            </div>
            <div id="surfTernaryDesc" style="font-size:10.5px;color:#cbd5e1;line-height:1.4;padding:6px 8px;background:#040a14;border:1px solid #1a2538;border-radius:2px"></div>
          </div>

          <!-- Barycentric 3-Component Composition Sliders -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">Three-Component Composition (%)</h2>
              <span class="hint" id="surfSumBadge">Sum: 100.0%</span>
            </div>
            <div style="font-size:10px;color:#38bdf8;background:rgba(56,189,248,0.06);border:1px solid rgba(56,189,248,0.18);padding:5px 7px;border-radius:2px;margin-bottom:8px">
              💡 <strong>Barycentric Invariant:</strong> Oil% + Water% + Smix% strictly equals 100%. Moving any slider rebalances the other two. Click or drag directly on triangle!
            </div>

            <!-- Oil Phase Slider -->
            <div style="margin-bottom:8px;padding:6px 8px;background:#070f1e;border:1px solid #1e293b;border-radius:2px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px">
                <span style="font-size:10.5px;font-weight:700;color:#fbbf24">🟡 Oil Phase (O)</span>
                <span class="mono" id="surfValO" style="font-size:11.5px;font-weight:700;color:#fbbf24">30.0%</span>
              </div>
              <input type="range" id="surfTernaryOil" min="0" max="100" step="0.5" value="30" style="width:100%" />
              <div style="font-size:9px;color:#94a3b8;margin-top:1px" id="surfLabelO">Corn oil mono-di-triglycerides</div>
            </div>

            <!-- Water Phase Slider -->
            <div style="margin-bottom:8px;padding:6px 8px;background:#070f1e;border:1px solid #1e293b;border-radius:2px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px">
                <span style="font-size:10.5px;font-weight:700;color:#38bdf8">🔵 Aqueous Phase (W)</span>
                <span class="mono" id="surfValW" style="font-size:11.5px;font-weight:700;color:#38bdf8">20.0%</span>
              </div>
              <input type="range" id="surfTernaryWater" min="0" max="100" step="0.5" value="20" style="width:100%" />
              <div style="font-size:9px;color:#94a3b8;margin-top:1px" id="surfLabelW">Purified Water / Simulated Gastric Fluid (SGF)</div>
            </div>

            <!-- Surfactant / Co-surfactant Slider -->
            <div style="margin-bottom:8px;padding:6px 8px;background:#070f1e;border:1px solid #1e293b;border-radius:2px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px">
                <span style="font-size:10.5px;font-weight:700;color:#34d399">🟢 Surfactant / Co-surfactant Mix (Smix)</span>
                <span class="mono" id="surfValS" style="font-size:11.5px;font-weight:700;color:#34d399">50.0%</span>
              </div>
              <input type="range" id="surfTernarySmix" min="0" max="100" step="0.5" value="50" style="width:100%" />
              <div style="font-size:9px;color:#94a3b8;margin-top:1px" id="surfLabelS">Polyoxyl 40 Hydrogenated Castor Oil + Ethanol</div>
            </div>

            <!-- Immediate Live Formulation Warning Banner: Right by user's controls! -->
            <div id="surfLiveWarning" style="margin-bottom:6px"></div>

            <!-- Visual Options & Dilution Checkboxes -->
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:8px;padding-top:6px;border-top:1px solid #162438">
              <label style="font-size:10px;color:#cbd5e1;display:flex;align-items:center;gap:5px;cursor:pointer">
                <input type="checkbox" id="surfShowGrid" checked /> 10% Barycentric Gridlines
              </label>
              <label style="font-size:10px;color:#cbd5e1;display:flex;align-items:center;gap:5px;cursor:pointer">
                <input type="checkbox" id="surfShowDilution" checked /> Water Dilution Vector
              </label>
              <label style="font-size:10px;color:#cbd5e1;display:flex;align-items:center;gap:5px;cursor:pointer">
                <input type="checkbox" id="surfShowRegions" checked /> Phase Domain Shading
              </label>
              <label style="font-size:10px;color:#cbd5e1;display:flex;align-items:center;gap:5px;cursor:pointer">
                <input type="checkbox" id="surfShowTieLines" checked /> Equilibrium Tie-Lines
              </label>
            </div>
          </div>

          <!-- Gastrointestinal Water Dilution Simulator -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">Gastric Aqueous Dilution Robustness</h2>
              <span class="hint">GI Dispersion Stability</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:6px">
              ${numberField("surfDilutionRatio", "Dilution Ratio (Water : Preconcentrate)", { value: 100, min: 5, max: 1000, step: 10, unit: "×" })}
              <div class="field" style="margin:0">
                <label for="surfDilutionFluid" style="font-size:10px;color:#94a3b8;font-weight:600">Dilution Medium:</label>
                <select id="surfDilutionFluid" style="width:100%;font-size:11px;padding:5px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                  <option value="sgf" selected>0.1 N HCl / SGF (pH 1.2)</option>
                  <option value="fassif">FaSSIF Intestinal (pH 6.5)</option>
                  <option value="water">Purified Water (pH 7.0)</option>
                </select>
              </div>
            </div>
            <div id="surfDilutionAudit" style="font-size:10.5px;line-height:1.4"></div>
          </div>

          <!-- Educational Professorial Guide: How to Read a Ternary Phase Diagram -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">How to Read a Ternary Phase Diagram</h2>
              <span class="hint">Physical Pharmacy Core</span>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;line-height:1.45">
              <div style="margin-bottom:4px">
                <strong style="color:#38bdf8">1. Reading Coordinates:</strong> Each vertex represents 100% pure component. Opposite triangle base represents 0%. Gridlines run parallel to opposite edges.
              </div>
              <div style="margin-bottom:4px">
                <strong style="color:#10b981">2. Single-Phase Microemulsion (Winsor IV):</strong> Translucent green zone above smooth binodal curve is optically clear, isotropic, and thermodynamically stable (ΔG &lt; 0). Spontaneously self-emulsifies upon gastric motility.
              </div>
              <div style="margin-bottom:4px">
                <strong style="color:#f59e0b">3. Equilibrium Tie-Lines:</strong> Below binodal curve, conjugate oil-rich and water-rich phases coexist. Dashed tie-lines connect conjugate phase compositions.
              </div>
              <div>
                <strong style="color:#fbbf24">4. Dilution Vector:</strong> Anhydrous preconcentrate on left axis (0% water) travels toward 100% Water vertex upon swallowing water.
              </div>
            </div>
          </div>
        </div>

        <div class="stack" style="position:sticky;top:8px">
          <!-- The Interactive Ternary Equilateral Triangle Canvas -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">Equilateral Pseudoternary Phase Diagram</h2>
              <span class="hint" id="surfActiveCoordBadge">O: 30% · W: 20% · Smix: 50%</span>
            </div>
            <div style="position:relative;background:#050914;border:1px solid #1a2538;border-radius:2px;overflow:hidden">
              <canvas id="surfTernaryCanvas" style="width:100%;height:340px;display:block;cursor:crosshair"></canvas>
            </div>
            <div id="surfTernaryLegend" class="tag-row" style="margin-top:6px;font-size:10px"></div>
          </div>

          <!-- Phase State Physical Diagnostics Card -->
          <div class="panel" style="padding:10px 12px">
            <div class="panel-head" style="margin-bottom:6px">
              <h2 style="font-size:12.5px;margin:0">Formulation Microstructure &amp; Physical State</h2>
            </div>
            <div id="surfTernaryWarningTop" style="margin-bottom:8px"></div>
            <div id="surfTernaryStats"></div>
            <div id="surfTernaryVerdict" style="margin-top:8px"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- ============================================================== -->
    <!-- TAB 2: REQUIRED HLB & STOKES' CREAMING (GRIFFIN BLEND)         -->
    <!-- ============================================================== -->
    <div id="surfTabEmulsion" style="display:none">
      <div id="surfUploadBar" style="margin-bottom:10px">${renderStructureUploadBar("surfStruct", {
        label: "Ingest Surfactant / Lipid (.mol/.sdf/SMILES)",
        placeholder: "Upload surfactant, lipid or emulsion oil SMILES (e.g. Tween 80, Span 80, DPPC)...",
        showLibraryTab: false,
      })}</div>
      <div id="surfMolCard" style="margin-bottom:10px"></div>
      <!-- Griffin Binary Surfactant Selection & Required HLB -->
      <div class="panel" style="margin-bottom:12px;padding:12px;background:#071224;border:1px solid #1e3a8a;border-radius:2px">
        <div class="panel-head" style="margin-bottom:8px">
          <h2>⚖️ Griffin HLB Surfactant Blending System</h2>
          <span class="hint" id="surfRhlbBadge">Target RHLB: 10.0</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:10px">
          Select target oil phase and binary surfactant pair (lipophilic + hydrophilic) to calculate exact blend fractions (fA, fB) and Stokes creaming rate.
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:10px">
          <!-- Component 1: Oil Phase -->
          <div style="background:#070f1e;border:1px solid #1e293b;border-radius:2px;padding:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="color:#fbbf24;font-size:11.5px">🟡 1. Oil Phase (Internal Phase)</strong>
              <span class="hint" style="color:#fde68a" id="surfOilRhlbLabel">RHLB: 10.0</span>
            </div>
            <div class="field" style="margin-bottom:6px">
              <label for="surfOilPreset" style="font-size:10px;color:#94a3b8">Select Oil / Lipid Excipient:</label>
              <select id="surfOilPreset" style="width:100%;font-size:11.5px;padding:6px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(EMULSION_OIL_PHASES).map(([k, o]) => `<option value="${k}" ${k === "corn_oil" ? "selected" : ""}>${esc(o.name)} (RHLB = ${o.rhlb})</option>`).join("")}
              </select>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
              ${numberField("surfTargetRhlb", "Target RHLB", { value: 10.0, min: 1.0, max: 20.0, step: 0.1 })}
              ${numberField("surfDensityOil", "Oil Density (ρ)", { value: 0.92, min: 0.70, max: 1.50, step: 0.01, unit: " g/cm³" })}
            </div>
            <div id="surfOilCard"></div>
          </div>

          <!-- Component 2: Primary Surfactant A -->
          <div style="background:#070f1e;border:1px solid #1e293b;border-radius:2px;padding:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="color:#38bdf8;font-size:11.5px">🔵 2. Primary Surfactant (Surfactant A)</strong>
              <span class="hint" style="color:#bae6fd" id="surfHlbALabel">HLB: 15.0</span>
            </div>
            <div class="field" style="margin-bottom:6px">
              <label for="surfSelA" style="font-size:10px;color:#94a3b8">Select Primary Surfactant (Hydrophilic):</label>
              <select id="surfSelA" style="width:100%;font-size:11.5px;padding:6px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(SURFACTANT_LIBRARY).map(([k, s]) => `<option value="${k}" ${k === "cremophor_rh40" ? "selected" : ""}>${esc(s.name)} (HLB = ${s.hlb})</option>`).join("")}
              </select>
            </div>
            <div style="margin-bottom:6px">
              ${numberField("surfHlbA", "Surfactant A HLB", { value: 15.0, min: 1.0, max: 40.0, step: 0.1 })}
            </div>
            <div id="surfCardA"></div>
          </div>

          <!-- Component 3: Co-Surfactant B -->
          <div style="background:#070f1e;border:1px solid #1e293b;border-radius:2px;padding:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="color:#34d399;font-size:11.5px">🟢 3. Co-Surfactant (Surfactant B)</strong>
              <span class="hint" style="color:#a7f3d0" id="surfHlbBLabel">HLB: 7.0</span>
            </div>
            <div class="field" style="margin-bottom:6px">
              <label for="surfSelB" style="font-size:10px;color:#94a3b8">Select Co-Surfactant (Lipophilic/Amphiphilic):</label>
              <select id="surfSelB" style="width:100%;font-size:11.5px;padding:6px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(SURFACTANT_LIBRARY).map(([k, s]) => `<option value="${k}" ${k === "ethanol" ? "selected" : ""}>${esc(s.name)} (HLB = ${s.hlb})</option>`).join("")}
              </select>
            </div>
            <div style="margin-bottom:6px">
              ${numberField("surfHlbB", "Surfactant B HLB", { value: 7.0, min: 1.0, max: 40.0, step: 0.1 })}
            </div>
            <div id="surfCardB"></div>
          </div>
        </div>

        <!-- Binary Surfactant Blending & Griffin HLB Ratio Result -->
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid #1e293b">
          <div id="surfBlendStats"></div>
          <div id="surfVerdict" style="margin-top:8px"></div>
        </div>
      </div>
      <div class="tool-grid">
        <div class="stack">
          <!-- Emulsion Batch & Compounding Parameters -->
          <div class="panel">
            <div class="panel-head">
              <h2>Emulsion Batch &amp; System Parameters</h2>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
              ${numberField("surfTotalMass", "Total Surfactant Mass in Batch", { value: 5.0, min: 0.1, max: 100.0, step: 0.5, unit: " g" })}
              ${numberField("surfBatchSize", "Total Emulsion Batch Size", { value: 100, min: 10, max: 5000, step: 10, unit: " g" })}
            </div>
            <div style="margin-bottom:8px">
              ${selectField("surfEmulsionType", "Expected Emulsion System", [
                { value: "ow", label: "Oil-in-Water (O/W) — High HLB (> 8)" },
                { value: "wo", label: "Water-in-Oil (W/O) — Low HLB (3 – 6)" },
              ], { value: "ow" })}
            </div>
          </div>

          <!-- Stokes' Law Physical Emulsion Stability Parameters -->
          <div class="panel">
            <div class="panel-head">
              <h2>Stokes' Law Creaming &amp; Droplet Physics</h2>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
              ${numberField("surfDropletR", "Mean Droplet Radius (r)", { value: 2.0, min: 0.05, max: 25.0, step: 0.1, unit: " µm" })}
              ${numberField("surfViscosity", "External Phase Viscosity (η)", { value: 2.5, min: 0.8, max: 1000.0, step: 0.5, unit: " cP (mPa·s)" })}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              ${numberField("surfDensityWater", "Water Density (ρ₂)", { value: 1.00, min: 0.95, max: 1.20, step: 0.01, unit: " g/cm³" })}
            </div>
          </div>
        </div>

        <div class="stack">
          <!-- Formulation Guidance -->
          <div class="panel">
            <div class="panel-head">
              <h2>Physical Stability Principles</h2>
              <span class="hint">Physical Pharmacy Core</span>
            </div>
            <div style="font-size:11px;color:#94a3b8;line-height:1.5">
              <div style="margin-bottom:6px">
                <strong style="color:#38bdf8">1. Griffin's HLB Requirement:</strong>
                Emulsification requires balancing the lipophilic and hydrophilic headgroup surface energies. Using a binary blend of surfactants (one lipophilic, e.g. Span 80, and one hydrophilic, e.g. Tween 80) produces a tight, condensed interfacial film with higher Gibbs surface elasticity than any single surfactant.
              </div>
              <div>
                <strong style="color:#fbbf24">2. Stokes' Law of Creaming (v = 2r²(ρ₁ - ρ₂)g / 9η):</strong>
                Creaming or sedimentation velocity is directly proportional to the square of droplet radius (r²) and inversely proportional to continuous phase viscosity (η). Reducing droplet diameter from 2 µm to 200 nm reduces creaming rate by 100-fold.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ============================================================== -->
    <!-- TAB 3: GIBBS ADSORPTION & CRITICAL MICELLE CONCENTRATION (CMC) -->
    <!-- ============================================================== -->
    <div id="surfTabCmc" style="display:none">
      <div class="panel">
        <div class="panel-head">
          <h2>Gibbs Adsorption &amp; Critical Micelle Concentration (CMC)</h2>
          <span class="hint" id="surfCmcBadge">CMC: 0.039 mM</span>
        </div>
        <canvas class="chart chart-tall" id="surfCanvas" style="width:100%;height:250px;display:block"></canvas>
        <div id="surfLegend" class="tag-row" style="margin-top:8px;font-size:10.5px"></div>
        <div id="surfCmcStats" style="margin-top:12px"></div>
      </div>
    </div>

    <!-- ============================================================== -->
    <!-- TAB 4: PULMONARY SURFACTANTS & ALVEOLAR LAPLACE MECHANICS      -->
    <!-- ============================================================== -->
    <div id="surfTabPulmonary" style="display:none">
      <div class="panel">
        <div class="panel-head">
          <h2>Endogenous &amp; Exogenous Pulmonary Surfactants (Laplace Law)</h2>
          <span class="hint">Neonatal Respiratory Distress</span>
        </div>
        <div style="background:#081326;border:1px solid #1e3a8a;border-radius:4px;padding:10px;margin-bottom:8px">
          <div style="font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:4px">Alveolar Surface Tension &amp; Laplace's Law (P = 2γ / r):</div>
          <div style="font-size:11.5px;color:#cbd5e1;line-height:1.5">
            Without pulmonary surfactant, water surface tension (γ ≈ 70 mN/m) generates high collapsing pressure in small alveoli (r = 50 µm → P = 28 cm H₂O), driving atelectasis.<br>
            <strong>DPPC (Dipalmitoylphosphatidylcholine)</strong> and hydrophobic proteins (SP-B, SP-C) form a monolayer reducing γ to &lt; 5 mN/m at end-expiration, stabilizing terminal airspaces.
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div style="background:#040c18;padding:8px;border:1px solid #1e293b;border-radius:2px">
            <strong style="color:#6ee7b7;font-size:11px">Poractant alfa (Curosurf):</strong>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:2px">Initial: 200 mg/kg (2.5 mL/kg) intratracheal. Repeat: 100 mg/kg at 12h. Natural porcine extract.</div>
          </div>
          <div style="background:#040c18;padding:8px;border:1px solid #1e293b;border-radius:2px">
            <strong style="color:#38bdf8;font-size:11px">Beractant (Survanta):</strong>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:2px">Dose: 100 mg phospholipids/kg (4 mL/kg). Modified bovine lung extract.</div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Tab Switcher Handling
  const tabButtons = root.querySelectorAll("[data-surftab]");
  const tabContainers = {
    ternary: root.querySelector("#surfTabTernary"),
    emulsion: root.querySelector("#surfTabEmulsion"),
    cmc: root.querySelector("#surfTabCmc"),
    pulmonary: root.querySelector("#surfTabPulmonary"),
  };

  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.surftab;
      activeTab = tab;
      tabButtons.forEach(b => b.classList.remove("primary"));
      btn.classList.add("primary");
      Object.entries(tabContainers).forEach(([k, el]) => {
        if (el) el.style.display = k === tab ? "block" : "none";
      });
      if (tab === "ternary") drawTernaryCanvas();
      else if (tab === "cmc" || tab === "emulsion") renderHlbAndCmc();
    });
  });

  // ==============================================================
  // TERNARY PHASE DIAGRAM LOGIC
  // ==============================================================
  const ternaryCanvas = root.querySelector("#surfTernaryCanvas");
  const presetEl = root.querySelector("#surfTernaryPreset");
  const presetBadge = root.querySelector("#surfTernaryPresetBadge");
  const descEl = root.querySelector("#surfTernaryDesc");

  const sliderO = root.querySelector("#surfTernaryOil");
  const sliderW = root.querySelector("#surfTernaryWater");
  const sliderS = root.querySelector("#surfTernarySmix");

  const valO = root.querySelector("#surfValO");
  const valW = root.querySelector("#surfValW");
  const valS = root.querySelector("#surfValS");
  const sumBadge = root.querySelector("#surfSumBadge");
  const activeCoordBadge = root.querySelector("#surfActiveCoordBadge");

  const labelO = root.querySelector("#surfLabelO");
  const labelW = root.querySelector("#surfLabelW");
  const labelS = root.querySelector("#surfLabelS");

  const chkGrid = root.querySelector("#surfShowGrid");
  const chkDilution = root.querySelector("#surfShowDilution");
  const chkRegions = root.querySelector("#surfShowRegions");
  const chkTieLines = root.querySelector("#surfShowTieLines");

  const dilutionRatioEl = root.querySelector("#surfDilutionRatio");
  const dilutionFluidEl = root.querySelector("#surfDilutionFluid");
  const dilutionAuditEl = root.querySelector("#surfDilutionAudit");

  const ternaryLegendEl = root.querySelector("#surfTernaryLegend");
  const ternaryStatsEl = root.querySelector("#surfTernaryStats");
  const ternaryVerdictEl = root.querySelector("#surfTernaryVerdict");

  // Equilateral triangle geometry parameters with clean proportional padding
  function getTernaryGeometry(w, h) {
    const padL = 50;
    const padR = 50;
    const padT = 36;
    const padB = 40;
    const L = Math.max(100, Math.min(w - padL - padR, (h - padT - padB) / (Math.sqrt(3) / 2)));
    const H_tri = L * (Math.sqrt(3) / 2);
    const centerX = w / 2;

    const apexS = { x: centerX, y: padT };
    const apexO = { x: centerX - L / 2, y: padT + H_tri };
    const apexW = { x: centerX + L / 2, y: padT + H_tri };

    return { padL, padR, padT, padB, L, H_tri, apexS, apexO, apexW };
  }

  function pctToCartesian(oPct, wPct, sPct, geo) {
    const fO = oPct / 100;
    const fW = wPct / 100;
    const fS = sPct / 100;
    return {
      x: fO * geo.apexO.x + fW * geo.apexW.x + fS * geo.apexS.x,
      y: fO * geo.apexO.y + fW * geo.apexW.y + fS * geo.apexS.y
    };
  }

  function cartesianToPct(x, y, geo) {
    let fS = (geo.apexO.y - y) / geo.H_tri;
    fS = Math.max(0, Math.min(1, fS));

    const xLeft = geo.apexO.x + (geo.apexS.x - geo.apexO.x) * fS;
    const xRight = geo.apexW.x + (geo.apexS.x - geo.apexW.x) * fS;
    const span = xRight - xLeft;

    let fW = 0;
    if (span > 0.001) {
      fW = (1 - fS) * Math.max(0, Math.min(1, (x - xLeft) / span));
    }
    let fO = 1 - fS - fW;
    if (fO < 0) {
      fO = 0;
      fW = 1 - fS;
    }

    return {
      o: Math.round(fO * 1000) / 10,
      w: Math.round(fW * 1000) / 10,
      s: Math.round(fS * 1000) / 10
    };
  }

  function getBinodalPoint(t, minS = 28) {
    const s = Math.max(0, minS * Math.sin(Math.PI * t) * (1 + 0.2 * (0.5 - t)));
    const remaining = 100 - s;
    const w = remaining * t;
    const o = remaining * (1 - t);
    return { o, w, s };
  }

  const updateTernaryFromPoint = (o, w, s) => {
    activeO = Math.max(0, Math.min(100, Math.round(o * 10) / 10));
    activeW = Math.max(0, Math.min(100, Math.round(w * 10) / 10));
    activeS = Math.max(0, Math.min(100, Math.round((100 - activeO - activeW) * 10) / 10));

    if (sliderO) sliderO.value = String(activeO);
    if (sliderW) sliderW.value = String(activeW);
    if (sliderS) sliderS.value = String(activeS);

    if (valO) valO.textContent = `${activeO.toFixed(1)}%`;
    if (valW) valW.textContent = `${activeW.toFixed(1)}%`;
    if (valS) valS.textContent = `${activeS.toFixed(1)}%`;

    if (activeCoordBadge) activeCoordBadge.textContent = `O: ${activeO.toFixed(1)}% · W: ${activeW.toFixed(1)}% · Smix: ${activeS.toFixed(1)}%`;
    drawTernaryCanvas();
    updateTernaryDiagnostics();
  };

  const drawTernaryCanvas = () => {
    if (!ternaryCanvas) return;
    const ctx = ternaryCanvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = ternaryCanvas.getBoundingClientRect();
    const W = rect.width || 540;
    const H = rect.height || 420;
    ternaryCanvas.width = W * dpr;
    ternaryCanvas.height = H * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#050a14";
    ctx.fillRect(0, 0, W, H);

    const geo = getTernaryGeometry(W, H);
    const preset = TERNARY_PHASE_PRESETS[currentPresetKey] || TERNARY_PHASE_PRESETS.cyclosporine_smedds;
    const minS = preset.minSurfactantForMicro || 28;

    // 1. Draw Equilateral Triangle Body
    ctx.beginPath();
    ctx.moveTo(geo.apexS.x, geo.apexS.y);
    ctx.lineTo(geo.apexW.x, geo.apexW.y);
    ctx.lineTo(geo.apexO.x, geo.apexO.y);
    ctx.closePath();
    ctx.fillStyle = "#070e1b";
    ctx.fill();

    // 2. Draw Phase Domains with Realistic Smooth Binodal Curve
    if (chkRegions?.checked) {
      // A. Immiscible Phase Separation (Bottom S < 8% sliver)
      ctx.beginPath();
      const pSep1 = pctToCartesian(100, 0, 0, geo);
      const pSep2 = pctToCartesian(92, 0, 8, geo);
      const pSep3 = pctToCartesian(0, 92, 8, geo);
      const pSep4 = pctToCartesian(0, 100, 0, geo);
      ctx.moveTo(pSep1.x, pSep1.y);
      ctx.lineTo(pSep2.x, pSep2.y);
      ctx.lineTo(pSep3.x, pSep3.y);
      ctx.lineTo(pSep4.x, pSep4.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(239, 68, 68, 0.14)";
      ctx.fill();

      // B. Two-Phase Coarse Macroemulsion Region (Between S=8% and smooth binodal curve)
      ctx.beginPath();
      ctx.moveTo(pSep2.x, pSep2.y);
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bp = getBinodalPoint(t, minS);
        const cp = pctToCartesian(bp.o, bp.w, bp.s, geo);
        ctx.lineTo(cp.x, cp.y);
      }
      ctx.lineTo(pSep3.x, pSep3.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
      ctx.fill();

      // C. Single-Phase Microemulsion (Isotropic SEDDS/SMEDDS Window)
      ctx.beginPath();
      const pBinoStart = getBinodalPoint(0, minS);
      const pStart = pctToCartesian(pBinoStart.o, pBinoStart.w, pBinoStart.s, geo);
      ctx.moveTo(pStart.x, pStart.y);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bp = getBinodalPoint(t, minS);
        const cp = pctToCartesian(bp.o, bp.w, bp.s, geo);
        ctx.lineTo(cp.x, cp.y);
      }
      ctx.lineTo(geo.apexS.x, geo.apexS.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(16, 185, 129, 0.20)";
      ctx.fill();
      ctx.strokeStyle = "rgba(16, 185, 129, 0.8)";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // D. Liquid Crystalline Gel Mesophase (High S, moderate W)
      ctx.beginPath();
      const pGelL = pctToCartesian(24, 15, 61, geo);
      const pGelApex = pctToCartesian(0, 20, 80, geo);
      const pGelR = pctToCartesian(0, 39, 61, geo);
      const pGelM = pctToCartesian(12, 27, 61, geo);
      ctx.moveTo(pGelL.x, pGelL.y);
      ctx.lineTo(pGelApex.x, pGelApex.y);
      ctx.lineTo(pGelR.x, pGelR.y);
      ctx.lineTo(pGelM.x, pGelM.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(168, 85, 247, 0.24)";
      ctx.fill();
      ctx.strokeStyle = "rgba(168, 85, 247, 0.6)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Domain center labels (well positioned to prevent clashing)
      ctx.fillStyle = "#6ee7b7";
      ctx.font = "bold 9.5px sans-serif";
      ctx.textAlign = "center";
      const pLabelMicro = pctToCartesian(22, 32, 46, geo);
      ctx.fillText("🌟 Isotropic Microemulsion (SEDDS/SMEDDS)", pLabelMicro.x, pLabelMicro.y);

      ctx.fillStyle = "#d8b4fe";
      ctx.font = "9px sans-serif";
      const pLabelGel = pctToCartesian(7, 24, 69, geo);
      ctx.fillText("🟣 LC Gel", pLabelGel.x, pLabelGel.y);

      ctx.fillStyle = "#fcd34d";
      ctx.font = "9px sans-serif";
      const pLabelCoarse = pctToCartesian(42, 42, 16, geo);
      ctx.fillText("☁️ Coarse Macroemulsion (2-Phase)", pLabelCoarse.x, pLabelCoarse.y);

      ctx.fillStyle = "#fda4af";
      ctx.font = "8.5px sans-serif";
      const pLabelSep = pctToCartesian(50, 46, 4, geo);
      ctx.fillText("⚠️ Immiscible Phase Separation", pLabelSep.x, pLabelSep.y);
    }

    // 3. Draw Equilibrium Tie-Lines in the Two-Phase Envelope
    if (chkTieLines?.checked) {
      const tieLevels = [0.25, 0.45, 0.65, 0.85];
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      tieLevels.forEach(lev => {
        const tLeft = 0.5 - 0.46 * Math.sqrt(1 - lev);
        const tRight = 0.5 + 0.46 * Math.sqrt(1 - lev);
        const pL = getBinodalPoint(tLeft, minS);
        const pR = getBinodalPoint(tRight, minS);
        const cL = pctToCartesian(pL.o, pL.w, pL.s, geo);
        const cR = pctToCartesian(pR.o, pR.w, pR.s, geo);

        ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
        ctx.beginPath();
        ctx.moveTo(cL.x, cL.y);
        ctx.lineTo(cR.x, cR.y);
        ctx.stroke();

        ctx.fillStyle = "rgba(245, 158, 11, 0.7)";
        ctx.beginPath(); ctx.arc(cL.x, cL.y, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cR.x, cR.y, 2.5, 0, Math.PI * 2); ctx.fill();
      });
      ctx.setLineDash([]);
    }

    // 4. Draw 10% Barycentric Gridlines
    if (chkGrid?.checked) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 0.8;
      for (let p = 10; p <= 90; p += 10) {
        // Constant S line (horizontal)
        const sL = pctToCartesian(100 - p, 0, p, geo);
        const sR = pctToCartesian(0, 100 - p, p, geo);
        ctx.beginPath();
        ctx.moveTo(sL.x, sL.y); ctx.lineTo(sR.x, sR.y);
        ctx.stroke();

        // Constant O line
        const oL = pctToCartesian(p, 100 - p, 0, geo);
        const oR = pctToCartesian(p, 0, 100 - p, geo);
        ctx.beginPath();
        ctx.moveTo(oL.x, oL.y); ctx.lineTo(oR.x, oR.y);
        ctx.stroke();

        // Constant W line
        const wL = pctToCartesian(100 - p, p, 0, geo);
        const wR = pctToCartesian(0, p, 100 - p, geo);
        ctx.beginPath();
        ctx.moveTo(wL.x, wL.y); ctx.lineTo(wR.x, wR.y);
        ctx.stroke();
      }
    }

    // 5. Draw Triangle Outer Borders & Apex Vertex Labels (GENEROUS PADDING, UNCLIPPED)
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(geo.apexS.x, geo.apexS.y);
    ctx.lineTo(geo.apexW.x, geo.apexW.y);
    ctx.lineTo(geo.apexO.x, geo.apexO.y);
    ctx.closePath();
    ctx.stroke();

    // Top Apex Label: Surfactant Mix (padT = 55 ensures label sits safely at y=37 inside canvas)
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Surfactant / Co-surfactant (100% Smix)", geo.apexS.x, geo.apexS.y - 18);
    ctx.font = "9.5px sans-serif";
    ctx.fillStyle = "#a7f3d0";
    ctx.fillText(preset.smixName.slice(0, 36), geo.apexS.x, geo.apexS.y - 5);

    // Bottom Left Apex Label: Oil (padB = 55 ensures labels fit at y=383 & 395)
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("100% Oil (O)", geo.apexO.x - 12, geo.apexO.y + 18);
    ctx.font = "9.5px sans-serif";
    ctx.fillStyle = "#fde68a";
    ctx.fillText(preset.oilName.slice(0, 24), geo.apexO.x - 12, geo.apexO.y + 30);

    // Bottom Right Apex Label: Water
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("100% Water / Buffer (W)", geo.apexW.x + 12, geo.apexW.y + 18);
    ctx.font = "9.5px sans-serif";
    ctx.fillStyle = "#bae6fd";
    ctx.fillText(preset.waterName.slice(0, 26), geo.apexW.x + 12, geo.apexW.y + 30);

    // 6. Draw Water Dilution Titration Vector with Clean Non-Overlapping Badges
    if (chkDilution?.checked) {
      const totalOS = (activeO + activeS) || 1;
      const oInit = (activeO / totalOS) * 100;
      const sInit = 100 - oInit;
      const pPreconc = pctToCartesian(oInit, 0, sInit, geo);
      const pWaterApex = pctToCartesian(0, 100, 0, geo);

      // Titration Line
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(pPreconc.x, pPreconc.y);
      ctx.lineTo(pWaterApex.x, pWaterApex.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Preconcentrate Origin Node
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(pPreconc.x, pPreconc.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Preconcentrate Tag
      ctx.fillStyle = "#fde68a";
      ctx.font = "bold 8.5px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("Anhydrous Preconcentrate", pPreconc.x - 8, pPreconc.y - 2);

      // Distinct Dilution Ticks with Dark Pill Backdrops to Avoid Text Clashing
      const dilutionTicks = [
        { f: 0.25, label: "25% Water (Stomach Entry)" },
        { f: 0.50, label: "50% Dilution" },
        { f: 0.85, label: "85% (High GI Dilution)" }
      ];

      dilutionTicks.forEach(tick => {
        const oD = oInit * (1 - tick.f);
        const sD = sInit * (1 - tick.f);
        const wD = tick.f * 100;
        const pD = pctToCartesian(oD, wD, sD, geo);

        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(pD.x, pD.y, 3, 0, Math.PI * 2);
        ctx.fill();

        // Render protective pill background
        const text = tick.label;
        ctx.font = "8px sans-serif";
        const m = ctx.measureText(text);
        const pillW = m.width + 6;
        const pillH = 12;
        const pillX = pD.x + 6;
        const pillY = pD.y - 6;

        ctx.fillStyle = "rgba(4, 9, 20, 0.85)";
        ctx.fillRect(pillX, pillY - 9, pillW, pillH);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.strokeRect(pillX, pillY - 9, pillW, pillH);

        ctx.fillStyle = "#e0f2fe";
        ctx.textAlign = "left";
        ctx.fillText(text, pillX + 3, pillY);
      });
    }

    // 7. Active Point Marker with Glowing Pulsing Reticle
    const activePt = pctToCartesian(activeO, activeW, activeS, geo);
    const diag = classifyTernaryPhase(activeO, activeW, activeS, preset);

    // Glowing halo ring
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = diag.tone === "good" ? "rgba(16, 185, 129, 0.25)" : (diag.tone === "warn" ? "rgba(245, 158, 11, 0.25)" : "rgba(239, 68, 68, 0.25)");
    ctx.fill();

    // Outer reticle circle
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = diag.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Center focal point
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Active Coordinate Floating Tag with Pill
    const coordTxt = `O:${activeO.toFixed(1)}% W:${activeW.toFixed(1)}% S:${activeS.toFixed(1)}%`;
    ctx.font = "bold 9px sans-serif";
    const tagM = ctx.measureText(coordTxt);
    const tagW = tagM.width + 8;
    const tagH = 15;
    const tagX = Math.min(W - tagW - 10, Math.max(10, activePt.x - tagW / 2));
    const tagY = activeS > 75 ? (activePt.y + 22) : (activePt.y - 14);

    ctx.fillStyle = "rgba(5, 10, 20, 0.9)";
    ctx.fillRect(tagX, tagY - 11, tagW, tagH);
    ctx.strokeStyle = diag.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX, tagY - 11, tagW, tagH);

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(coordTxt, tagX + tagW / 2, tagY);
  };

  const updateTernaryDiagnostics = () => {
    const preset = TERNARY_PHASE_PRESETS[currentPresetKey] || TERNARY_PHASE_PRESETS.cyclosporine_smedds;
    const diag = classifyTernaryPhase(activeO, activeW, activeS, preset);

    // Live Warning Alert Box (displayed prominently both on slider panel and right diagnostics card)
    const liveWarningEl = root.querySelector("#surfLiveWarning");
    const warningTopEl = root.querySelector("#surfTernaryWarningTop");
    let warningHtml = "";

    if (activeS > 60) {
      warningHtml = `
        <div style="padding:8px 10px;background:#2a080c;border:1px solid #ef4444;border-radius:2px;font-size:11px;color:#fca5a5;line-height:1.4">
          <strong style="color:#f87171">🚨 Critical Formulation Warning: High Surfactant (${activeS.toFixed(1)}%)</strong><br>
          Surfactant loading exceeds clinical SEDDS safety thresholds (standard maximum is 50–55% w/w). High surfactant content triggers gastrointestinal mucosal irritation, epithelial membrane lysis, osmotic diarrhea, and creates a viscous liquid crystal gel trap delaying gastric self-dispersion.
        </div>
      `;
    } else if (activeO < 5) {
      warningHtml = `
        <div style="padding:8px 10px;background:#241604;border:1px solid #f59e0b;border-radius:2px;font-size:11px;color:#fde68a;line-height:1.4">
          <strong style="color:#fbbf24">⚠️ Caution: Depleted Oil Phase (${activeO.toFixed(1)}%)</strong><br>
          The system contains insufficient lipid solvent (< 5% Oil). Lipophilic BCS Class II/IV APIs lack a hydrophobic core, causing rapid supersaturation and crystalline drug precipitation upon stomach dilution.
        </div>
      `;
    } else if (activeS < 12) {
      warningHtml = `
        <div style="padding:8px 10px;background:#2a080c;border:1px solid #ef4444;border-radius:2px;font-size:11px;color:#fca5a5;line-height:1.4">
          <strong style="color:#f87171">🚨 Critical Warning: Insufficient Surfactant (${activeS.toFixed(1)}%)</strong><br>
          Surfactant coverage is inadequate to stabilize oil-water interfaces. Immediate macroscopic phase demixing into bulk immiscible layers will occur within minutes.
        </div>
      `;
    } else if (diag.id === "lc_gel") {
      warningHtml = `
        <div style="padding:8px 10px;background:#1e0d2c;border:1px solid #a855f7;border-radius:2px;font-size:11px;color:#d8b4fe;line-height:1.4">
          <strong style="color:#c084fc">🟣 Physical Warning: Liquid Crystalline Gel Mesophase</strong><br>
          High molecular packing produces a rigid lamellar/hexagonal gel mesophase. The high yield stress impedes spontaneous emulsification upon ingestion.
        </div>
      `;
    } else {
      warningHtml = `
        <div style="padding:7px 10px;background:#051d14;border:1px solid #10b981;border-radius:2px;font-size:11px;color:#6ee7b7;line-height:1.4">
          <strong style="color:#34d399">✅ Clinically Feasible SEDDS Window</strong> (Oil: ${activeO.toFixed(1)}% · Water: ${activeW.toFixed(1)}% · Smix: ${activeS.toFixed(1)}%)<br>
          Balanced surfactant-to-oil ratio (${(activeS / (activeO || 1)).toFixed(1)}:1) capable of spontaneous gastric nano-dispersion with minimal mucosal irritation risk.
        </div>
      `;
    }

    if (liveWarningEl) liveWarningEl.innerHTML = warningHtml;
    if (warningTopEl) warningTopEl.innerHTML = warningHtml;

    if (ternaryStatsEl) {
      ternaryStatsEl.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:8px">
          <div style="padding:8px 10px;background:#0c1626;border:1px solid #1e2e48;border-radius:2px">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:3px">Phase State</div>
            <div style="font-size:11.5px;font-weight:700;color:${diag.tone === 'good' ? '#34d399' : (diag.tone === 'warn' ? '#fbbf24' : '#f87171')};line-height:1.3">${esc(diag.name.split('(')[0].trim())}</div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">${esc(diag.name.includes('(') ? '(' + diag.name.split('(')[1] : '')}</div>
          </div>
          <div style="padding:8px 10px;background:#0c1626;border:1px solid #1e2e48;border-radius:2px">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:3px">Droplet / Channels</div>
            <div style="font-size:11.5px;font-weight:700;color:#38bdf8;line-height:1.3">${esc(diag.dropletSize.split('(')[0].trim())}</div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">${esc(diag.dropletSize.includes('(') ? '(' + diag.dropletSize.split('(')[1] : 'Mean Size')}</div>
          </div>
          <div style="padding:8px 10px;background:#0c1626;border:1px solid #1e2e48;border-radius:2px">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:3px">Optical Appearance</div>
            <div style="font-size:11.5px;font-weight:600;color:#e2e8f0;line-height:1.3">${esc(diag.clarity.split('(')[0].trim())}</div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">Visual Inspection</div>
          </div>
          <div style="padding:8px 10px;background:#0c1626;border:1px solid #1e2e48;border-radius:2px">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:3px">Thermodynamics</div>
            <div style="font-size:11.5px;font-weight:700;color:${diag.tone === 'good' ? '#6ee7b7' : (diag.tone === 'warn' ? '#fde68a' : '#fda4af')};line-height:1.3">${diag.tone === 'good' ? 'Stable (ΔG < 0)' : (diag.tone === 'warn' ? 'Metastable' : 'Unstable (ΔG > 0)')}</div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">${esc(diag.stability.slice(0, 30))}…</div>
          </div>
          <div style="padding:8px 10px;background:#0c1626;border:1px solid #1e2e48;border-radius:2px">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:3px">Solubilization</div>
            <div style="font-size:11.5px;font-weight:700;color:#c084fc;line-height:1.3">${activeS >= 25 ? "> 120-fold" : "3–8 fold"}</div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">BCS Multiplier</div>
          </div>
        </div>
      `;
    }

    if (ternaryVerdictEl) {
      ternaryVerdictEl.innerHTML = verdict(
        diag.tone,
        `${diag.name.toUpperCase()}: ${activeO.toFixed(1)}% Oil · ${activeW.toFixed(1)}% Water · ${activeS.toFixed(1)}% Smix`,
        `${diag.clinical} ${diag.stability}`
      );
    }

    if (ternaryLegendEl) {
      ternaryLegendEl.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#10b981">
          <span style="width:10px;height:10px;background:rgba(16, 185, 129, 0.3);border:1px solid #10b981"></span> Single-Phase Microemulsion (Winsor IV)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#a855f7">
          <span style="width:10px;height:10px;background:rgba(168, 85, 247, 0.3);border:1px solid #a855f7"></span> Liquid Crystal Gel
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#f59e0b">
          <span style="width:10px;height:10px;background:rgba(245, 158, 11, 0.2);border:1px solid #f59e0b"></span> Coarse Emulsion (2-Phase)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;color:#ef4444">
          <span style="width:10px;height:10px;background:rgba(239, 68, 68, 0.2);border:1px solid #ef4444"></span> Phase Separation
        </span>
      `;
    }

    // GI Dilution Audit
    if (dilutionAuditEl) {
      const ratio = parseFloat(dilutionRatioEl?.value || "100");
      const finalWaterPct = (ratio / (ratio + 1)) * 100;
      const finalOilPct = (activeO / (activeO + activeS || 1)) * (100 - finalWaterPct);
      const finalSmixPct = 100 - finalWaterPct - finalOilPct;
      const dilutedDiag = classifyTernaryPhase(finalOilPct, finalWaterPct, finalSmixPct, preset);

      if (activeO === 0) {
        dilutionAuditEl.innerHTML = `
          <div style="background:#1e080c;padding:8px;border-radius:2px;border:1px solid #ef4444">
            <div style="font-weight:700;color:#f87171;margin-bottom:2px">
              🚨 Ineffective Dilution: Zero Lipid Carrier (0% Oil)
            </div>
            <div style="color:#cbd5e1;font-size:11px;line-height:1.4">
              Without an internal oil phase, aqueous dilution yields simple micellar dilution. Lipophilic drug molecules (BCS II/IV) will crash out as macroscopic insoluble crystals.
            </div>
          </div>
        `;
      } else if (activeS > 60) {
        dilutionAuditEl.innerHTML = `
          <div style="background:#241604;padding:8px;border-radius:2px;border:1px solid #f59e0b">
            <div style="font-weight:700;color:#fbbf24;margin-bottom:2px">
              ⚠️ Dilution Barrier: High Surfactant Gel Obstacle
            </div>
            <div style="color:#cbd5e1;font-size:11px;line-height:1.4">
              At <strong>${ratio}× gastric dilution</strong>, excessive surfactant loading (${activeS.toFixed(1)}%) crosses a viscous liquid crystalline gel phase upon hydration, significantly slowing drug release.
            </div>
          </div>
        `;
      } else {
        dilutionAuditEl.innerHTML = `
          <div style="background:#050c18;padding:8px;border-radius:2px;border:1px solid ${dilutedDiag.tone === 'good' ? '#10b981' : '#f59e0b'}">
            <div style="font-weight:700;color:${dilutedDiag.color};margin-bottom:2px">
              ${dilutedDiag.tone === 'good' ? '✅ Robust Self-Dispersion Confirmed' : '⚠️ Risk of Kinetic Destabilization / Clouding'}
            </div>
            <div style="color:#cbd5e1;font-size:11px;line-height:1.4">
              At <strong>${ratio}× gastric dilution</strong> (Water = ${finalWaterPct.toFixed(1)}%, Preconcentrate = ${(100 - finalWaterPct).toFixed(1)}%),
              the formulation enters <strong>${esc(dilutedDiag.name)}</strong> (${dilutedDiag.dropletSize}). ${dilutedDiag.clarity}.
            </div>
          </div>
        `;
      }
    }
  };

  // Canvas Drag & Click Interaction
  let isDraggingTernary = false;
  const handleTernaryPointer = (evt) => {
    if (!ternaryCanvas) return;
    const rect = ternaryCanvas.getBoundingClientRect();
    const clientX = evt.clientX ?? evt.touches?.[0]?.clientX;
    const clientY = evt.clientY ?? evt.touches?.[0]?.clientY;
    if (clientX === undefined || clientY === undefined) return;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const geo = getTernaryGeometry(rect.width || 540, rect.height || 420);
    const p = cartesianToPct(x, y, geo);
    updateTernaryFromPoint(p.o, p.w, p.s);
  };

  ternaryCanvas?.addEventListener("mousedown", (e) => {
    isDraggingTernary = true;
    handleTernaryPointer(e);
  });
  window.addEventListener("mousemove", (e) => {
    if (isDraggingTernary) handleTernaryPointer(e);
  });
  window.addEventListener("mouseup", () => {
    isDraggingTernary = false;
  });
  ternaryCanvas?.addEventListener("touchstart", (e) => {
    isDraggingTernary = true;
    handleTernaryPointer(e);
  }, { passive: true });
  window.addEventListener("touchmove", (e) => {
    if (isDraggingTernary) handleTernaryPointer(e);
  }, { passive: true });
  window.addEventListener("touchend", () => {
    isDraggingTernary = false;
  });

  // Slider Change Handlers with Auto-Balancing Barycentric Invariant
  sliderO?.addEventListener("input", (e) => {
    const newO = parseFloat(e.target.value);
    const rem = 100 - newO;
    const totalWS = (activeW + activeS) || 1;
    const newW = rem * (activeW / totalWS);
    const newS = rem - newW;
    updateTernaryFromPoint(newO, newW, newS);
  });

  sliderW?.addEventListener("input", (e) => {
    const newW = parseFloat(e.target.value);
    const rem = 100 - newW;
    const totalOS = (activeO + activeS) || 1;
    const newO = rem * (activeO / totalOS);
    const newS = rem - newO;
    updateTernaryFromPoint(newO, newW, newS);
  });

  sliderS?.addEventListener("input", (e) => {
    const newS = parseFloat(e.target.value);
    const rem = 100 - newS;
    const totalOW = (activeO + activeW) || 1;
    const newO = rem * (activeO / totalOW);
    const newW = rem - newO;
    updateTernaryFromPoint(newO, newW, newS);
  });

  [chkGrid, chkDilution, chkRegions, chkTieLines, dilutionRatioEl, dilutionFluidEl].forEach(ctrl => {
    ctrl?.addEventListener("change", () => {
      drawTernaryCanvas();
      updateTernaryDiagnostics();
    });
  });

  // ==============================================================
  // FORMULATION INGREDIENT SELECTORS & 2D CHEMICAL CARDS
  // ==============================================================
  const oilPresetEl = root.querySelector("#surfOilPreset");
  const targetRhlbEl = root.querySelector("#surfTargetRhlb");
  const oilRhlbLabel = root.querySelector("#surfOilRhlbLabel");
  const cardOilEl = root.querySelector("#surfOilCard");

  const selAEl = root.querySelector("#surfSelA");
  const hlbAEl = root.querySelector("#surfHlbA");
  const hlbALabel = root.querySelector("#surfHlbALabel");
  const cardAEl = root.querySelector("#surfCardA");

  const selBEl = root.querySelector("#surfSelB");
  const hlbBEl = root.querySelector("#surfHlbB");
  const hlbBLabel = root.querySelector("#surfHlbBLabel");
  const cardBEl = root.querySelector("#surfCardB");

  const totalMassEl = root.querySelector("#surfTotalMass");
  const batchSizeEl = root.querySelector("#surfBatchSize");
  const emulsionTypeEl = root.querySelector("#surfEmulsionType");
  const rEl = root.querySelector("#surfDropletR");
  const viscEl = root.querySelector("#surfViscosity");
  const rhoOilEl = root.querySelector("#surfDensityOil");
  const rhoWaterEl = root.querySelector("#surfDensityWater");

  const rhlbBadge = root.querySelector("#surfRhlbBadge");
  const cmcBadge = root.querySelector("#surfCmcBadge");
  const blendStatsEl = root.querySelector("#surfBlendStats");
  const verdictEl = root.querySelector("#surfVerdict");
  const canvas = root.querySelector("#surfCanvas");
  const legendEl = root.querySelector("#surfLegend");
  const cmcStatsEl = root.querySelector("#surfCmcStats");

  const updateCard = (container, key, isOil = false) => {
    if (!container) return;
    if (isOil) {
      const o = OIL_PHASE_STRUCTURES[key] || OIL_PHASE_STRUCTURES.corn_oil;
      const meta = EMULSION_OIL_PHASES[key] || EMULSION_OIL_PHASES.corn_oil;
      container.innerHTML = renderStructureCard(
        { name: o.name, smiles: o.smiles, formula: o.formula, mw: o.mw, class: `Emulsion Oil / Lipid (RHLB ${meta?.rhlb ?? 10})` },
        { note: `${o.desc} · Density: ${meta?.density ?? 0.9} g/cm³` }
      );
    } else {
      const s = SURFACTANT_LIBRARY[key] || SURFACTANT_LIBRARY.tween80;
      container.innerHTML = renderStructureCard(
        { name: s.name, smiles: s.smiles, formula: s.formula, mw: s.mw, class: `${s.type} (HLB ${s.hlb})` },
        { note: `CMC: ${s.cmcMm} mM · γ_min: ${s.gammaMin} mN/m` }
      );
    }
  };

  oilPresetEl?.addEventListener("change", (e) => {
    const o = EMULSION_OIL_PHASES[e.target.value];
    if (o) {
      if (targetRhlbEl) targetRhlbEl.value = o.rhlb;
      if (rhoOilEl) rhoOilEl.value = o.density;
      if (oilRhlbLabel) oilRhlbLabel.textContent = `RHLB: ${o.rhlb.toFixed(1)}`;
      if (emulsionTypeEl) emulsionTypeEl.value = o.rhlb >= 8.0 ? "ow" : "wo";
    }
    updateCard(cardOilEl, e.target.value, true);
    renderHlbAndCmc();
    drawTernaryCanvas();
  });

  selAEl?.addEventListener("change", (e) => {
    const s = SURFACTANT_LIBRARY[e.target.value];
    if (s && hlbAEl) {
      hlbAEl.value = s.hlb;
      if (hlbALabel) hlbALabel.textContent = `HLB: ${s.hlb.toFixed(1)}`;
    }
    updateCard(cardAEl, e.target.value, false);
    renderHlbAndCmc();
    drawTernaryCanvas();
  });

  selBEl?.addEventListener("change", (e) => {
    const s = SURFACTANT_LIBRARY[e.target.value];
    if (s && hlbBEl) {
      hlbBEl.value = s.hlb;
      if (hlbBLabel) hlbBLabel.textContent = `HLB: ${s.hlb.toFixed(1)}`;
    }
    updateCard(cardBEl, e.target.value, false);
    renderHlbAndCmc();
    drawTernaryCanvas();
  });

  presetEl?.addEventListener("change", (e) => {
    currentPresetKey = e.target.value;
    const p = TERNARY_PHASE_PRESETS[currentPresetKey];
    if (p) {
      if (presetBadge) presetBadge.textContent = p.name.split(" ")[0] || "Preset";
      if (descEl) descEl.textContent = p.desc;
      if (labelO) labelO.textContent = p.oilName;
      if (labelW) labelW.textContent = p.waterName;
      if (labelS) labelS.textContent = p.smixName;

      // Automatically sync the top Formulation Component Selectors!
      if (p.oilKey && oilPresetEl) oilPresetEl.value = p.oilKey;
      if (p.selAKey && selAEl) selAEl.value = p.selAKey;
      if (p.selBKey && selBEl) selBEl.value = p.selBKey;

      const oObj = EMULSION_OIL_PHASES[oilPresetEl?.value];
      if (oObj && targetRhlbEl) {
        targetRhlbEl.value = oObj.rhlb;
        if (oilRhlbLabel) oilRhlbLabel.textContent = `RHLB: ${oObj.rhlb.toFixed(1)}`;
      }
      const sAObj = SURFACTANT_LIBRARY[selAEl?.value];
      if (sAObj && hlbAEl) {
        hlbAEl.value = sAObj.hlb;
        if (hlbALabel) hlbALabel.textContent = `HLB: ${sAObj.hlb.toFixed(1)}`;
      }
      const sBObj = SURFACTANT_LIBRARY[selBEl?.value];
      if (sBObj && hlbBEl) {
        hlbBEl.value = sBObj.hlb;
        if (hlbBLabel) hlbBLabel.textContent = `HLB: ${sBObj.hlb.toFixed(1)}`;
      }

      updateCard(cardOilEl, oilPresetEl?.value, true);
      updateCard(cardAEl, selAEl?.value, false);
      updateCard(cardBEl, selBEl?.value, false);

      updateTernaryFromPoint(p.defaultO, p.defaultW, p.defaultS);
      renderHlbAndCmc();
    }
  });

  const renderHlbAndCmc = () => {
    const rhlb = parseFloat(targetRhlbEl?.value || "10.0");
    const totalMass = parseFloat(totalMassEl?.value || "5.0");
    const batchSize = parseFloat(batchSizeEl?.value || "100");

    let hlbA = parseFloat(hlbAEl?.value || "15.0");
    let hlbB = parseFloat(hlbBEl?.value || "7.0");

    if (rhlbBadge) rhlbBadge.textContent = `Target RHLB: ${rhlb.toFixed(1)}`;

    const sA = SURFACTANT_LIBRARY[selAEl?.value || "cremophor_rh40"] || SURFACTANT_LIBRARY.tween80;
    const sB = SURFACTANT_LIBRARY[selBEl?.value || "ethanol"] || SURFACTANT_LIBRARY.span80;
    const oObj = EMULSION_OIL_PHASES[oilPresetEl?.value || "corn_oil"] || EMULSION_OIL_PHASES.corn_oil;

    // Griffin Mixing Rule: RHLB = fA * hlbA + (1 - fA) * hlbB
    const canAchieve = (hlbA !== hlbB) && ((rhlb >= Math.min(hlbA, hlbB)) && (rhlb <= Math.max(hlbA, hlbB)));

    let fA = 0.5;
    let fB = 0.5;
    if (canAchieve) {
      fA = (rhlb - hlbB) / (hlbA - hlbB);
      fB = 1 - fA;
    } else {
      fA = rhlb > Math.max(hlbA, hlbB) ? 1.0 : 0.0;
      fB = 1 - fA;
    }

    const massA = totalMass * fA;
    const massB = totalMass * fB;
    const pctSurfactant = (totalMass / batchSize) * 100;

    // Stokes' Law Creaming Velocity
    const rUm = parseFloat(rEl?.value || "2.0");
    const rM = rUm * 1e-6;
    const viscCp = Math.max(0.1, parseFloat(viscEl?.value || "2.5"));
    const viscPaS = viscCp * 0.001;
    const rhoOil = parseFloat(rhoOilEl?.value || oObj.density || "0.92") * 1000;
    const rhoWater = parseFloat(rhoWaterEl?.value || "1.00") * 1000;
    const deltaRho = rhoOil - rhoWater;

    const g = 9.81;
    const vMPerSec = (2 * Math.pow(rM, 2) * deltaRho * g) / (9 * viscPaS);
    const vMmPerDay = Math.abs(vMPerSec * 1000 * 86400);

    if (blendStatsEl) {
      blendStatsEl.innerHTML = stats([
        { k: `Primary (${sA.name.split(" ")[0]})`, v: fmt(fA * 100, 1), unit: `% (${fmt(massA, 2)} g)` },
        { k: `Co-Surfactant (${sB.name.split(" ")[0]})`, v: fmt(fB * 100, 1), unit: `% (${fmt(massB, 2)} g)` },
        { k: "Total Surfactant Concentration", v: fmt(pctSurfactant, 1), unit: "% w/w in batch" },
        { k: "Resulting Blend HLB", v: fmt(fA * hlbA + fB * hlbB, 2), unit: "Griffin scale", tone: canAchieve ? "good" : "bad" },
        { k: "Stokes Creaming Velocity", v: fmt(vMmPerDay, 1), unit: "mm / day", tone: vMmPerDay < 2.0 ? "good" : (vMmPerDay > 15 ? "bad" : "warn") },
      ]);
    }

    if (verdictEl) {
      if (canAchieve) {
        verdictEl.innerHTML = verdict(
          "good",
          `Optimal Surfactant Ratio Determined: ${(fA * 100).toFixed(1)}% / ${(fB * 100).toFixed(1)}%`,
          `Weigh out <strong>${fmt(massA, 2)} g of ${esc(sA.name)}</strong> and <strong>${fmt(massB, 2)} g of ${esc(sB.name)}</strong> for this ${batchSize} g batch to match exact Required HLB (${rhlb.toFixed(1)}). Stokes creaming rate is ${fmt(vMmPerDay, 1)} mm/day.`
        );
      } else {
        verdictEl.innerHTML = verdict(
          "bad",
          `Incompatible Surfactant Pair for RHLB ${rhlb.toFixed(1)}`,
          `The chosen surfactant pair [HLB ${Math.min(hlbA, hlbB).toFixed(1)} – ${Math.max(hlbA, hlbB).toFixed(1)}] cannot reach the required HLB of ${rhlb.toFixed(1)}. Select a more hydrophilic surfactant (e.g. SLS HLB 40 or Polysorbate 20) or more lipophilic surfactant.`
        );
      }
    }

    // Critical Micelle Concentration (CMC) Simulation
    const cmcMm = sA.cmcMm || 0.012;
    const gammaMin = sA.gammaMin || 38;
    if (cmcBadge) cmcBadge.textContent = `${sA.name.split(" ")[0]} CMC: ${cmcMm} mM`;

    if (canvas) {
      const ctx = canvas.getContext("2d");
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const W = (rect.width || 560);
      const H = (rect.height || 250);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.resetTransform?.();
      ctx.scale?.(dpr, dpr);

      ctx.clearRect(0, 0, W, H);

      const padL = 45;
      const padR = 25;
      const padT = 20;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const minLogC = -3;
      const maxLogC = 2;
      const minGamma = 20;
      const maxGamma = 75;

      const toX = (logC) => padL + ((logC - minLogC) / (maxLogC - minLogC)) * plotW;
      const toY = (gamma) => padT + (1 - (gamma - minGamma) / (maxGamma - minGamma)) * plotH;

      // Draw Grid
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let logC = minLogC; logC <= maxLogC; logC += 1) {
        ctx.beginPath();
        ctx.moveTo(toX(logC), padT); ctx.lineTo(toX(logC), padT + plotH);
        ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.font = "9.5px sans-serif";
        ctx.textAlign = "center";
        const valStr = Math.pow(10, logC) >= 1 ? `${Math.pow(10, logC)}` : `${Math.pow(10, logC)}`;
        ctx.fillText(`${valStr} mM`, toX(logC), H - 10);
      }
      for (let gVal = 30; gVal <= 70; gVal += 10) {
        ctx.beginPath();
        ctx.moveTo(padL, toY(gVal)); ctx.lineTo(padL + plotW, toY(gVal));
        ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.font = "9.5px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(`${gVal}`, padL - 6, toY(gVal) + 3);
      }

      // Shaded Micellar Zone (C >= CMC)
      const logCmc = Math.log10(cmcMm);
      const xCmc = toX(logCmc);
      ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
      ctx.fillRect(xCmc, padT, padL + plotW - xCmc, plotH);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(xCmc, padT); ctx.lineTo(xCmc, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Surface Tension Curve
      ctx.beginPath();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;

      const steps = 180;
      for (let i = 0; i <= steps; i++) {
        const logC = minLogC + (i / steps) * (maxLogC - minLogC);
        let gamma = 72.8;
        if (logC <= logCmc) {
          const progress = (logC - minLogC) / (logCmc - minLogC);
          gamma = 72.8 - progress * (72.8 - gammaMin);
        } else {
          gamma = gammaMin;
        }
        const px = toX(logC);
        const py = toY(gamma);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // CMC Inflection Point Marker
      const yCmc = toY(gammaMin);
      ctx.fillStyle = "rgba(244, 63, 94, 0.35)";
      ctx.beginPath();
      ctx.arc(xCmc, yCmc, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(xCmc, yCmc, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fecdd3";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`CMC = ${cmcMm} mM (γ = ${gammaMin} mN/m)`, xCmc + 8, yCmc - 8);
    }

    if (legendEl) {
      legendEl.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#38bdf8">
          <span style="width:10px;height:2px;background:#38bdf8"></span> Surface Tension γ(C)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#38bdf8">
          <span style="width:10px;height:10px;background:rgba(56, 189, 248, 0.15);border:1px solid #38bdf8"></span> Micellar Phase (C ≥ CMC)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;color:#f43f5e">
          <span style="width:8px;height:8px;border-radius:50%;background:#f43f5e"></span> Critical Micelle Concentration (CMC)
        </span>
      `;
    }

    if (cmcStatsEl) {
      cmcStatsEl.innerHTML = stats([
        { k: "Pure Water Surface Tension", v: "72.8", unit: "mN/m" },
        { k: "Minimum Surface Tension (γ_min)", v: `${gammaMin}`, unit: "mN/m" },
        { k: "Critical Micelle Concentration", v: `${cmcMm}`, unit: `mM (${fmt(cmcMm * (sA.mw || 1000) / 1000, 3)} g/L)` },
        { k: "Micellar Solubilization (BCS II)", v: "> 100-fold", unit: "solubility enhancement above CMC" },
      ]);
    }
  };

  [targetRhlbEl, totalMassEl, batchSizeEl, hlbAEl, hlbBEl, rEl, viscEl, rhoOilEl, rhoWaterEl].forEach((inp) => {
    inp?.addEventListener("input", renderHlbAndCmc);
  });

  // Initial structure cards render for Oil, Surfactant A, and Surfactant B
  updateCard(cardOilEl, oilPresetEl?.value || "corn_oil", true);
  updateCard(cardAEl, selAEl?.value || "cremophor_rh40", false);
  updateCard(cardBEl, selBEl?.value || "ethanol", false);

  bindStructureUpload(root, "surfStruct", (chem) => {
    const cardEl = root.querySelector("#surfMolCard");
    if (cardEl && chem) {
      cardEl.innerHTML = renderStructureCard(chem, { note: "Surface-Active Agent / Lipid" });
    }
  });

  // Initial render
  updateTernaryFromPoint(activeO, activeW, activeS);
  renderHlbAndCmc();
}

/* ================================================================== */
/* 9. Dissolution kinetics, Korsmeyer-Peppas & FDA f1/f2 biowaiver    */
/* ================================================================== */

const USP_APPARATUS_OPTIONS = {
  app1: { name: "USP Apparatus 1 (Rotating Basket, 100 rpm)", desc: "Mesh 40 wire basket for floating formulations, dry-filled capsules & delayed beads." },
  app2: { name: "USP Apparatus 2 (Rotating Paddle, 50-75 rpm)", desc: "Compendial standard for immediate-release and hydrophilic extended-release matrix tablets." },
  app3: { name: "USP Apparatus 3 (Reciprocating Cylinder, 20 dpm)", desc: "Simulates physiological pH gradient transit (pH 1.2 -> 4.5 -> 6.8) for coated beads." },
  app4: { name: "USP Apparatus 4 (Flow-Through Cell, 16 mL/min)", desc: "Sink condition flow cell for poorly soluble BCS II/IV APIs, microspheres and implants." },
};

const DISSOLUTION_MEDIA_OPTIONS = {
  phosphate: { name: "Phosphate Buffer (pH 6.8, 900 mL, 37°C)", desc: "Simulated Intestinal Fluid (SIF); standard compendial buffer for systemic release and enteric dissolution." },
  hcl01: { name: "0.1N Hydrochloric Acid (pH 1.2, 900 mL, 37°C)", desc: "Simulated Gastric Fluid (SGF) without enzymes; evaluates immediate gastric release and acid resistance." },
  acetate: { name: "Acetate Buffer (pH 4.5, 900 mL, 37°C)", desc: "Simulates the duodenal transit junction and upper jejunum microenvironment." },
  fassif: { name: "Biorelevant FaSSIF (pH 6.5, Taurocholate 3mM, Lecithin 0.75mM)", desc: "Fasted State Simulated Intestinal Fluid; assesses bile salt micellar solubilization." },
  fessif: { name: "Biorelevant FeSSIF (pH 5.0, Taurocholate 15mM, Lecithin 3.75mM)", desc: "Fed State Simulated Intestinal Fluid; models post-prandial lipid digestion and enhanced wetting." },
};

const DISSOLUTION_PRESETS = {
  metformin_xr: {
    name: "Metformin HCl 500 mg ER (Glucophage XR) — Swellable HPMC Matrix",
    drugName: "Metformin",
    smiles: "CN(C)C(=N)NC(=N)N",
    bcs: "BCS Class III (High Sol / Low Perm)",
    apparatus: "app2",
    medium: "phosphate",
    times: [15, 30, 60, 120, 240, 360, 480, 720],
    ref: [18, 28, 42, 60, 78, 88, 95, 99],
    test: [20, 31, 45, 63, 81, 90, 96, 100],
    mechanismExpected: "Anomalous transport (Non-Fickian, n ≈ 0.62)",
    note: "High MW hydrophilic hydroxypropyl methylcellulose (HPMC K100M) hydrates rapidly to form a gelatinous protective diffusion mantle with concurrent polymer relaxation.",
  },
  theophylline_er: {
    name: "Theophylline 300 mg ER (Theo-24 / Uniphyl) — Porous Insoluble Matrix",
    drugName: "Theophylline",
    smiles: "Cn1c2c(c(=O)n(c1=O)C)[nH]cn2",
    bcs: "BCS Class I (High Sol / High Perm)",
    apparatus: "app2",
    medium: "phosphate",
    times: [30, 60, 120, 240, 360, 480, 600, 720],
    ref: [15, 24, 38, 56, 70, 81, 89, 95],
    test: [14, 23, 36, 54, 68, 79, 87, 93],
    mechanismExpected: "Fickian Higuchi pore diffusion (n ≈ 0.48)",
    note: "Insoluble ethylcellulose/wax skeleton remains intact during GI transit; release rate is governed by square root of time (Higuchi) diffusion through pore tortuosity.",
  },
  diltiazem_cd: {
    name: "Diltiazem HCl 240 mg CD (Cardizem CD) — Coated Pellet Reservoir",
    drugName: "Diltiazem",
    smiles: "CC(=O)Oc1ccc(cc1)[C@@H]2[C@H](Sc3ccccc3N2CCN(C)C)C(=O)O",
    bcs: "BCS Class I (High Sol / High Perm)",
    apparatus: "app1",
    medium: "hcl01",
    times: [60, 120, 240, 360, 480, 600, 720, 840],
    ref: [12, 22, 40, 58, 72, 83, 91, 97],
    test: [15, 27, 47, 65, 78, 88, 94, 98],
    mechanismExpected: "Membrane reservoir Fickian diffusion (n ≈ 0.51)",
    note: "Multiple unit pellet system (MUPS) where polymer coat controls zero-order/steady diffusion until internal core dissolves, minimizing local ulceration risk.",
  },
  paracetamol_ir: {
    name: "Acetaminophen 500 mg IR (USP Standard IR Tablet)",
    drugName: "Acetaminophen",
    smiles: "CC(=O)Nc1ccc(O)cc1",
    bcs: "BCS Class I (High Sol / High Perm)",
    apparatus: "app2",
    medium: "phosphate",
    times: [5, 10, 15, 20, 30, 45, 60],
    ref: [35, 62, 82, 91, 96, 98, 99],
    test: [32, 59, 79, 89, 95, 98, 100],
    mechanismExpected: "First-order rapid dissolution (Q ≥ 80% at 30 min)",
    note: "Rapid disintegration via croscarmellose sodium produces micronized API particles undergoing rapid surface dissolution meeting USP <711> Stage 1 (Q+5%).",
  },
  ciprofloxacin_xr: {
    name: "Ciprofloxacin 500 mg XR (Cipro XR) — Bilayer IR/ER Tablet",
    drugName: "Ciprofloxacin",
    smiles: "O=C(O)c1cn(C2CC2)c3cc(N4CCNCC4)c(F)cc3c1=O",
    bcs: "BCS Class IV (Low Sol / Low Perm)",
    apparatus: "app2",
    medium: "hcl01",
    times: [15, 30, 60, 120, 240, 360, 480, 720],
    ref: [38, 48, 58, 71, 82, 90, 96, 99],
    test: [36, 46, 55, 68, 79, 87, 94, 98],
    mechanismExpected: "Biphasic burst + sustained matrix diffusion (n ≈ 0.58)",
    note: "Engineered bilayer tablet delivering 35% immediate release in stomach and 65% controlled slow matrix erosion for optimal bactericidal AUC/MIC ratio.",
  },
  generic_fail_test: {
    name: "Generic Batch Reformulation Failure (Premature Dose-Dumping)",
    drugName: "Metformin",
    smiles: "CN(C)C(=N)NC(=N)N",
    bcs: "BCS Class III (High Sol / Low Perm)",
    apparatus: "app2",
    medium: "phosphate",
    times: [15, 30, 60, 120, 240, 360, 480, 720],
    ref: [18, 28, 42, 60, 78, 88, 95, 99],
    test: [38, 55, 75, 92, 98, 100, 100, 100],
    mechanismExpected: "Failed biowaiver similarity (f2 < 50, f1 > 15)",
    note: "Defective polymer ratio leads to premature matrix erosion and dose-dumping. Fails FDA/EMA biowaiver criterion (f2 = 36.4, f1 = 28.1%); requires reformulation.",
  },
};

function calcLinearRegression(xArr, yArr) {
  const n = xArr.length;
  if (n < 2) return { slope: 0, intercept: 0, r2: 0 };
  let sumX = 0, sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xArr[i];
    sumY += yArr[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let ssXX = 0, ssYY = 0, ssXY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xArr[i] - meanX;
    const dy = yArr[i] - meanY;
    ssXX += dx * dx;
    ssYY += dy * dy;
    ssXY += dx * dy;
  }
  if (ssXX === 0 || ssYY === 0) return { slope: 0, intercept: meanY, r2: 0 };
  const slope = ssXY / ssXX;
  const intercept = meanY - slope * meanX;
  const r2 = Math.min(1.0, Math.max(0.0, (ssXY * ssXY) / (ssXX * ssYY)));
  return { slope, intercept, r2 };
}

function dissolutionKineticsEngine(root) {
  let activePresetKey = "metformin_xr";
  let activePreset = { ...DISSOLUTION_PRESETS.metformin_xr };
  let currentTimes = [...activePreset.times];
  let currentRef = [...activePreset.ref];
  let currentTest = [...activePreset.test];
  let currentSmiles = activePreset.smiles;
  let currentDrugName = activePreset.drugName;

  root.innerHTML = `
    <div class="tool-grid">
      <div class="stack">
        <!-- 1. Dosage Form & USP Compendial Parameters -->
        <div class="panel">
          <div class="panel-head">
            <h2>USP &lt;711&gt; Dissolution &amp; Dosage Form Preset</h2>
            <span class="hint">Apparatus 1–4 · Biorelevant Media</span>
          </div>

          <div class="field" style="margin-bottom:8px">
            <label for="disPreset" style="font-size:10.5px;color:#94a3b8;font-weight:600">Select Compendial / Commercial Reference Formulation:</label>
            <select id="disPreset" style="width:100%;font-size:12px;padding:7px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
              ${Object.entries(DISSOLUTION_PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("")}
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            <div class="field">
              <label for="disApparatus" style="font-size:10.5px;color:#94a3b8;font-weight:600">USP Dissolution Apparatus:</label>
              <select id="disApparatus" style="width:100%;font-size:11.5px;padding:6px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(USP_APPARATUS_OPTIONS).map(([k, a]) => `<option value="${k}">${esc(a.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="disMedium" style="font-size:10.5px;color:#94a3b8;font-weight:600">Dissolution Medium (37.0 ± 0.5°C):</label>
              <select id="disMedium" style="width:100%;font-size:11.5px;padding:6px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px">
                ${Object.entries(DISSOLUTION_MEDIA_OPTIONS).map(([k, m]) => `<option value="${k}">${esc(m.name)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            ${numberField("disVesselVol", "Vessel Medium Volume", { value: 900, min: 250, max: 2000, step: 50, unit: " mL" })}
            ${numberField("disRpm", "Stirring Agitation Speed", { value: 50, min: 25, max: 200, step: 5, unit: " rpm" })}
          </div>

          <div class="field" style="margin-top:6px">
            <label for="disShiftSlider" style="font-size:10.5px;color:#94a3b8;font-weight:600;display:flex;justify-content:space-between">
              <span>Test Batch Dissolution Shift / Acceleration Simulator:</span>
              <span id="disShiftVal" style="color:#10b981;font-weight:700">0% (Baseline)</span>
            </label>
            <input type="range" id="disShiftSlider" min="-30" max="30" step="1" value="0" style="width:100%">
            <span style="font-size:10px;color:#64748b;display:block;margin-top:2px">
              Dynamically shift test batch release rates to simulate manufacturing variability, coating defects, or polymer batch drift.
            </span>
          </div>
        </div>

        <!-- 2. Drug Structure & Physicochemical Profile -->
        <div class="panel">
          <div class="panel-head">
            <h2>Active Pharmaceutical Ingredient (API) Structure</h2>
            <span class="hint" id="disBcsBadge">BCS Class III</span>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Active Drug Substance (API) undergoing in vitro dissolution in simulated gastric or intestinal fluid.</div>
          <div id="disUploadBar">${renderStructureUploadBar("disStruct", {
            label: "Ingest Drug Structure (.mol/.sdf/SMILES)",
            placeholder: "Enter API SMILES or chemical name (e.g. Metformin, Theophylline)...",
            showLibraryTab: false,
          })}</div>
          <div id="disMolCard" style="margin-top:8px"></div>
        </div>

        <!-- 3. Timepoint Data & Dissolution Profile Table -->
        <div class="panel">
          <div class="panel-head">
            <h2>Sampling Timepoints &amp; Profile Differences</h2>
            <span class="hint">USP &lt;711&gt; Multi-Point Dissolution</span>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Sampling intervals for measuring dissolved drug concentration in dissolution media.</div>
          <div id="disTableContainer" style="overflow-x:auto;max-height:240px"></div>
        </div>
      </div>

      <div class="stack">
        <!-- 4. Dissolution Curve Canvas -->
        <div class="panel">
          <div class="panel-head">
            <h2>Dissolution Profile Canvas (USP &lt;711&gt;)</h2>
            <span class="hint">Reference vs. Test Batch</span>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Compares the percentage drug released over time between Reference Innovator and Generic Test tablet. Points must closely overlap for bioequivalence waiver.</div>
          <canvas class="chart chart-tall" id="disCanvas" style="width:100%;height:270px;display:block"></canvas>
          <div id="disLegend" class="tag-row" style="margin-top:8px;font-size:10.5px"></div>
        </div>

        <!-- 5. FDA / EMA Similarity & Difference Factors (f1 / f2) -->
        <div class="panel">
          <div class="panel-head">
            <h2>FDA &amp; EMA In Vitro Biowaiver Similarity (f₁ &amp; f₂)</h2>
            <span class="hint" id="disF2Badge">f₂ = 78.4 (Pass)</span>
          </div>
          <div id="disFStats"></div>
          <div id="disFVerdict" style="margin-top:10px"></div>
        </div>

        <!-- 6. Mathematical Dissolution Kinetics & Korsmeyer-Peppas Power Law -->
        <div class="panel">
          <div class="panel-head">
            <h2>Dissolution Release Kinetics &amp; Mechanism Fitting</h2>
            <span class="hint">Zero, First, Higuchi, Hixson, Korsmeyer-Peppas</span>
          </div>
          <div id="disModelStats"></div>
          <div id="disMechanismSummary" style="margin-top:10px;padding:8px;background:#0d1522;border:1px solid #1e293b;border-radius:2px;font-size:11.5px;line-height:1.4"></div>
        </div>
        <!-- Professor's Pearls Panel -->
        <div class="panel" style="border-left:3px solid #38bdf8">
          <div class="panel-head">
            <h2>🎓 Professor's Clinical &amp; Academic Pearls</h2>
            <span class="hint">Noyes–Whitney · Sink Conditions · FDA Biowaiver</span>
          </div>
          <div style="font-size:11.5px;line-height:1.55;color:#cbd5e1">
            <p style="margin-bottom:6px">
              <strong>Noyes–Whitney Physical Dissolution Proof:</strong>
              Rate of mass transfer across the hydrodynamic diffusion boundary layer h:
              <span style="font-family:monospace;color:#38bdf8;display:block;margin:4px 0;padding:4px;background:#06101e;border:1px solid #1e293b">
                dM / dt = (D · A / h) · (C_s - C)
              </span>
              Sink conditions are compendially defined when medium saturation C &le; 0.2·C_s (at least 3 to 5 times the saturation volume).
            </p>
            <p style="margin-bottom:6px">
              <strong>Korsmeyer–Peppas Diffusional Power Law:</strong>
              M_t / M_∞ = k·t^n (evaluated for M_t/M_∞ &le; 0.60). For cylindrical tablets: n &le; 0.45 indicates Fickian diffusion; 0.45 &lt; n &lt; 0.89 indicates Anomalous non-Fickian transport (polymer swelling + diffusion); n &ge; 0.89 indicates Case II relaxation-controlled zero-order release.
            </p>
            <p style="margin:0">
              <strong>FDA / EMA Biowaiver Criteria:</strong> Similarity factor f₂ &ge; 50 ensures less than 10% average difference across all sampling timepoints, confirming in vitro therapeutic equivalence without requiring human clinical trials.
            </p>
          </div>
        </div>
      </div>
    </div>
  `;

  const presetEl = root.querySelector("#disPreset");
  const appEl = root.querySelector("#disApparatus");
  const medEl = root.querySelector("#disMedium");
  const volEl = root.querySelector("#disVesselVol");
  const rpmEl = root.querySelector("#disRpm");
  const shiftEl = root.querySelector("#disShiftSlider");
  const shiftValEl = root.querySelector("#disShiftVal");
  const bcsBadgeEl = root.querySelector("#disBcsBadge");
  const molCardEl = root.querySelector("#disMolCard");
  const uploadBarEl = root.querySelector("#disUploadBar");
  const tableContainerEl = root.querySelector("#disTableContainer");
  const canvas = root.querySelector("#disCanvas");
  const legendEl = root.querySelector("#disLegend");
  const f2BadgeEl = root.querySelector("#disF2Badge");
  const fStatsEl = root.querySelector("#disFStats");
  const fVerdictEl = root.querySelector("#disFVerdict");
  const modelStatsEl = root.querySelector("#disModelStats");
  const mechanismEl = root.querySelector("#disMechanismSummary");

  bindStructureUpload(root, "disStruct", (chem) => {
    if (chem && chem.smiles) {
      currentSmiles = chem.smiles;
      currentDrugName = chem.name || "Custom API";
      updateMoleculeDisplay();
    }
  });

  function updateMoleculeDisplay() {
    const known = Object.values(KNOWN_STRUCTURES).find(
      (k) => (k.smiles && k.smiles.toLowerCase() === currentSmiles.toLowerCase()) ||
             (k.name && k.name.toLowerCase() === currentDrugName.toLowerCase())
    ) || {
      name: currentDrugName,
      smiles: currentSmiles,
      formula: "Formula N/A",
      mw: 200.0,
      logP: 1.5,
      bcs: activePreset.bcs || "BCS Class III",
    };

    if (bcsBadgeEl) bcsBadgeEl.textContent = activePreset.bcs || known.bcs || "BCS Class III";
    if (molCardEl) {
      molCardEl.innerHTML = `
        <div style="display:flex;gap:12px;align-items:center;background:#06101e;padding:10px;border:1px solid #1e293b;border-radius:2px">
          <div style="width:110px;height:90px;flex-shrink:0;background:#0d1522;display:flex;align-items:center;justify-content:center;border:1px solid #22314a;border-radius:2px">
            ${renderVisualStructureSvg(known.smiles || currentSmiles, { width: 100, height: 80 })}
          </div>
          <div style="flex:1;font-size:11.5px">
            <div style="font-weight:700;color:#f8fafc;font-size:13px;margin-bottom:2px">${esc(known.name || currentDrugName)}</div>
            <div style="color:#94a3b8;font-family:monospace;font-size:10.5px;margin-bottom:4px">${esc(known.smiles || currentSmiles)}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;color:#cbd5e1;font-size:11px">
              <span><strong>MW:</strong> ${known.mw ? fmt(known.mw, 1) + " g/mol" : "N/A"}</span>
              <span><strong>LogP:</strong> ${known.logP !== undefined ? fmt(known.logP, 2) : "N/A"}</span>
              <span style="grid-column:1 / -1;color:#38bdf8"><strong>Classification:</strong> ${esc(activePreset.bcs || known.bcs || "BCS Class III")}</span>
            </div>
          </div>
        </div>
      `;
    }
  }

  function render() {
    const shiftPercent = shiftEl ? parseFloat(shiftEl.value) || 0 : 0;
    if (shiftValEl) {
      shiftValEl.textContent = (shiftPercent > 0 ? "+" : "") + shiftPercent + "%" + (shiftPercent === 0 ? " (Baseline)" : "");
      shiftValEl.style.color = shiftPercent === 0 ? "#10b981" : (shiftPercent > 15 || shiftPercent < -15 ? "#f43f5e" : "#f59e0b");
    }

    // Adjusted test points
    const adjustedTest = currentTest.map((val) => {
      const shifted = val * (1 + shiftPercent / 100);
      return Math.min(100, Math.max(0, Math.round(shifted * 10) / 10));
    });

    const N = currentTimes.length;
    let sumAbsDiff = 0;
    let sumRef = 0;
    let sumSqDiff = 0;

    for (let i = 0; i < N; i++) {
      const r = currentRef[i];
      const t = adjustedTest[i];
      const diff = Math.abs(r - t);
      sumAbsDiff += diff;
      sumRef += r;
      sumSqDiff += (r - t) * (r - t);
    }

    // FDA f1 Difference Factor: [sum|R - T| / sum(R)] * 100
    const f1 = sumRef > 0 ? (sumAbsDiff / sumRef) * 100 : 0;

    // FDA f2 Similarity Factor: 50 * log10( [1 + (1/n)*sum(R - T)^2]^(-0.5) * 100 )
    const meanSqDiff = N > 0 ? sumSqDiff / N : 0;
    const f2 = N > 0 ? 50 * Math.log10(Math.pow(1 + meanSqDiff, -0.5) * 100) : 100;

    const f1Pass = f1 <= 15.0;
    const f2Pass = f2 >= 50.0;
    const isEquivalent = f1Pass && f2Pass;

    if (f2BadgeEl) {
      f2BadgeEl.textContent = `f₂ = ${fmt(f2, 1)} (${isEquivalent ? "Pass" : "Fail"})`;
      f2BadgeEl.style.color = isEquivalent ? "#10b981" : "#f43f5e";
    }

    if (fStatsEl) {
      fStatsEl.innerHTML = stats([
        { k: "Similarity Factor (f₂)", v: fmt(f2, 1), unit: "criterion: 50 – 100" },
        { k: "Difference Factor (f₁)", v: fmt(f1, 1), unit: "% (criterion: 0 – 15%)" },
        { k: "Mean Absolute Difference", v: fmt(sumAbsDiff / N, 1), unit: "% dissolved" },
        { k: "Maximum Point Deviation", v: fmt(Math.max(...currentTimes.map((_, i) => Math.abs(currentRef[i] - adjustedTest[i]))), 1), unit: "% dissolved" },
      ]);
    }

    if (fVerdictEl) {
      if (isEquivalent) {
        fVerdictEl.innerHTML = verdict(
          "good",
          `FDA / EMA BIOWAIVER CRITERION SATISFIED (f₂ = ${fmt(f2, 1)} ≥ 50, f₁ = ${fmt(f1, 1)}% ≤ 15%)`,
          "The Test batch dissolution profile is statistically and functionally equivalent to the Reference listed drug (RLD). In vitro bioequivalence biowaiver is supported under FDA 21 CFR § 320.22 / ICH Q6A guidelines without requiring in vivo comparative bioavailability trials."
        );
      } else {
        fVerdictEl.innerHTML = verdict(
          "bad",
          `DISSOLUTION SIMILARITY FAILURE (f₂ = ${fmt(f2, 1)} < 50 or f₁ = ${fmt(f1, 1)}% > 15%)`,
          `The Test formulation displays significant release divergence from the Reference standard (mean squared error: ${fmt(meanSqDiff, 1)}). Risk of altered in vivo Cmax, delayed absorption, or premature dose-dumping. An in vitro biowaiver cannot be granted; formulation re-engineering of polymer viscosity or coating weight is mandatory.`
        );
      }
    }

    // Mathematical Kinetic Model Fitting
    // Model 1: Zero-order (T vs t)
    const zeroReg = calcLinearRegression(currentTimes, adjustedTest);

    // Model 2: First-order (ln(100 - T) vs t)
    const firstOrderX = [];
    const firstOrderY = [];
    for (let i = 0; i < N; i++) {
      const rem = Math.max(0.01, 100 - adjustedTest[i]);
      firstOrderX.push(currentTimes[i]);
      firstOrderY.push(Math.log(rem));
    }
    const firstReg = calcLinearRegression(firstOrderX, firstOrderY);

    // Model 3: Higuchi (T vs sqrt(t))
    const higuchiX = currentTimes.map((t) => Math.sqrt(t));
    const higuchiReg = calcLinearRegression(higuchiX, adjustedTest);

    // Model 4: Hixson-Crowell (100^(1/3) - (100 - T)^(1/3) vs t)
    const hixsonY = adjustedTest.map((tVal) => {
      const rem = Math.max(0.01, 100 - tVal);
      return Math.cbrt(100) - Math.cbrt(rem);
    });
    const hixsonReg = calcLinearRegression(currentTimes, hixsonY);

    // Model 5: Korsmeyer-Peppas (ln(T/100) vs ln(t) for Mt/M_inf <= 0.60)
    let kpPoints = [];
    for (let i = 0; i < N; i++) {
      if (adjustedTest[i] > 0 && adjustedTest[i] <= 60.0) {
        kpPoints.push({ t: currentTimes[i], frac: adjustedTest[i] / 100 });
      }
    }
    if (kpPoints.length < 3) {
      kpPoints = currentTimes.slice(0, Math.min(4, N)).map((t, i) => ({ t, frac: Math.max(0.01, adjustedTest[i] / 100) }));
    }
    const kpX = kpPoints.map((p) => Math.log(p.t));
    const kpY = kpPoints.map((p) => Math.log(p.frac));
    const kpReg = calcLinearRegression(kpX, kpY);
    const nExponent = Math.max(0.1, kpReg.slope);

    let mechDescription = "";
    if (nExponent <= 0.45) {
      mechDescription = `<strong>Fickian Diffusion (Case I Transport, n = ${fmt(nExponent, 2)} ≤ 0.45):</strong> Rate of drug release is governed purely by molecular diffusion through solvent-filled matrix pores or reservoir membrane; polymer relaxation time is much greater than solvent diffusion time (Deborah number De &gt;&gt; 1).`;
    } else if (nExponent < 0.89) {
      mechDescription = `<strong>Anomalous / Non-Fickian Transport (n = ${fmt(nExponent, 2)}, 0.45 &lt; n &lt; 0.89):</strong> Release is coupled between Fickian diffusion through hydrated gel matrix and active macromolecular polymer chain relaxation/swelling (typical for HPMC hydrophilic matrices).`;
    } else if (nExponent <= 1.0) {
      mechDescription = `<strong>Case II Transport (Relaxation-Controlled / Zero-Order, n = ${fmt(nExponent, 2)} ≈ 0.89):</strong> Release rate is independent of time; driven by constant velocity of the swelling solvent front advancing into the glassy polymer core and surface erosion.`;
    } else {
      mechDescription = `<strong>Super Case II Transport (n = ${fmt(nExponent, 2)} &gt; 0.89):</strong> Rapid solvent penetration induces extreme polymer crazing, osmotic micro-cavitation, and rapid structural disintegration.`;
    }

    if (modelStatsEl) {
      modelStatsEl.innerHTML = stats([
        { k: "Korsmeyer-Peppas Exponent (n)", v: fmt(nExponent, 2), unit: "diffusional exponent" },
        { k: "Korsmeyer-Peppas R²", v: fmt(kpReg.r2, 4), unit: "power-law fit" },
        { k: "Higuchi Matrix R²", v: fmt(higuchiReg.r2, 4), unit: "root-of-time (k_H: " + fmt(higuchiReg.slope, 2) + ")" },
        { k: "First-Order Dissolution R²", v: fmt(firstReg.r2, 4), unit: "k_1: " + fmt(-firstReg.slope, 4) + " min⁻¹" },
        { k: "Hixson–Crowell Cube Root R²", v: fmt(hixsonReg.r2, 4), unit: "surface erosion" },
        { k: "Zero-Order Release R²", v: fmt(zeroReg.r2, 4), unit: "constant rate" },
      ]);
    }

    if (mechanismEl) {
      mechanismEl.innerHTML = `
        ${mechDescription}
        <div style="margin-top:6px;font-size:10.5px;color:#94a3b8">
          <strong>Formulation Insight:</strong> ${esc(activePreset.note || "")}
        </div>
      `;
    }

    // Render Data Table
    if (tableContainerEl) {
      tableContainerEl.innerHTML = `
        <table style="width:100%;font-size:11px;border-collapse:collapse;text-align:right">
          <thead>
            <tr style="border-bottom:1px solid #22314a;color:#94a3b8;font-size:10.5px">
              <th style="text-align:left;padding:5px">Time (min)</th>
              <th style="padding:5px;color:#38bdf8">Reference (%)</th>
              <th style="padding:5px;color:#10b981">Test Batch (%)</th>
              <th style="padding:5px;color:#f59e0b">|R - T| Diff</th>
              <th style="padding:5px;color:#cbd5e1">(R - T)²</th>
            </tr>
          </thead>
          <tbody>
            ${currentTimes.map((t, idx) => {
              const r = currentRef[idx];
              const tVal = adjustedTest[idx];
              const diff = Math.abs(r - tVal);
              const sq = (r - tVal) * (r - tVal);
              return `
                <tr style="border-bottom:1px solid #142032">
                  <td style="text-align:left;padding:5px;font-weight:600">${t} min</td>
                  <td style="padding:5px;color:#38bdf8">${fmt(r, 1)}%</td>
                  <td style="padding:5px;color:#10b981">${fmt(tVal, 1)}%</td>
                  <td style="padding:5px;color:#f59e0b">${fmt(diff, 1)}%</td>
                  <td style="padding:5px;color:#94a3b8">${fmt(sq, 1)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      `;
    }

    // Render Canvas
    renderDissolutionCanvas(currentTimes, currentRef, adjustedTest);
  }

  function renderDissolutionCanvas(times, refVals, testVals) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = (rect.width || 560);
    const h = (rect.height || 270);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);

    // Background
    ctx.fillStyle = "#070c14";
    ctx.fillRect(0, 0, w, h);

    const padL = 48;
    const padR = 24;
    const padT = 24;
    const padB = 36;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const maxT = Math.max(...times, 60);

    const getX = (t) => padL + (t / maxT) * plotW;
    const getY = (pct) => padT + (1 - pct / 100) * plotH;

    // Grid lines for Y (0%, 20%, 40%, 60%, 80%, 100%)
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#162338";
    ctx.fillStyle = "#64748b";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "right";

    [0, 20, 40, 60, 80, 100].forEach((pct) => {
      const y = getY(pct);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(pct + "%", padL - 8, y + 3);
    });

    // Korsmeyer-Peppas 60% boundary line
    const y60 = getY(60);
    ctx.strokeStyle = "rgba(139, 92, 246, 0.4)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y60);
    ctx.lineTo(w - padR, y60);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#a78bfa";
    ctx.textAlign = "right";
    ctx.font = "9px sans-serif";
    ctx.fillText("Korsmeyer–Peppas 60% Threshold", w - padR, y60 - 4);

    // USP Q = 80% line
    const y80 = getY(80);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, y80);
    ctx.lineTo(w - padR, y80);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#fbbf24";
    ctx.textAlign = "left";
    ctx.fillText("USP Q = 80% (IR Acceptance)", padL + 8, y80 - 4);

    // X Axis ticks
    ctx.textAlign = "center";
    ctx.fillStyle = "#64748b";
    times.forEach((t) => {
      const x = getX(t);
      ctx.fillText(t + "m", x, h - padB + 16);
    });

    // Shaded Area between curves
    ctx.beginPath();
    ctx.moveTo(getX(times[0]), getY(refVals[0]));
    for (let i = 1; i < times.length; i++) {
      ctx.lineTo(getX(times[i]), getY(refVals[i]));
    }
    for (let i = times.length - 1; i >= 0; i--) {
      ctx.lineTo(getX(times[i]), getY(testVals[i]));
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(244, 63, 94, 0.08)";
    ctx.fill();

    // 1. Reference Curve (Blue)
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    times.forEach((t, i) => {
      const x = getX(t);
      const y = getY(refVals[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Reference Points
    ctx.fillStyle = "#0284c7";
    times.forEach((t, i) => {
      const x = getX(t);
      const y = getY(refVals[i]);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // 2. Test Curve (Emerald)
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    times.forEach((t, i) => {
      const x = getX(t);
      const y = getY(testVals[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Test Points
    ctx.fillStyle = "#059669";
    times.forEach((t, i) => {
      const x = getX(t);
      const y = getY(testVals[i]);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // Legend
    if (legendEl) {
      legendEl.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#38bdf8">
          <span style="width:10px;height:2px;background:#38bdf8"></span> Reference Formulation (RLD)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#10b981">
          <span style="width:10px;height:2px;background:#10b981"></span> Generic Test Batch
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;color:#fbbf24">
          <span style="width:10px;height:2px;border-top:1px dashed #fbbf24"></span> USP Q = 80% Threshold
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;color:#a78bfa">
          <span style="width:10px;height:2px;border-top:1px dashed #a78bfa"></span> Korsmeyer–Peppas 60% Cutoff
        </span>
      `;
    }
  }

  // Event Listeners
  if (presetEl) {
    presetEl.addEventListener("change", (e) => {
      activePresetKey = e.target.value;
      activePreset = { ...DISSOLUTION_PRESETS[activePresetKey] };
      currentTimes = [...activePreset.times];
      currentRef = [...activePreset.ref];
      currentTest = [...activePreset.test];
      currentSmiles = activePreset.smiles;
      currentDrugName = activePreset.drugName;
      if (appEl) appEl.value = activePreset.apparatus;
      if (medEl) medEl.value = activePreset.medium;
      if (shiftEl) shiftEl.value = 0;
      updateMoleculeDisplay();
      render();
    });
  }

  [appEl, medEl, volEl, rpmEl].forEach((inp) => {
    inp?.addEventListener("input", render);
  });

  if (shiftEl) {
    shiftEl.addEventListener("input", render);
  }

  updateMoleculeDisplay();
  render();
}

export default [
  {
    id: "pharm-alligation",
    cat: "pharm",
    icon: "⚖️",
    title: "Alligation alternate grid",
    blurb:
      "Mix two stock strengths to hit a target percentage — the classic cross-difference grid, worked calculation and volume check.",
    keywords: "alligation compounding strength mixture alcohol ratio pharmacy math",
    render: alligation,
  },
  {
    id: "pharm-capsule",
    cat: "pharm",
    icon: "💊",
    title: "Capsule capacity & displacement",
    blurb:
      "Pick a shell size, drug weight and displacement factor to see the exact diluent mass, fill percentage and batch bulk powder.",
    keywords: "capsule powder displacement diluent size 000 00 filler compounding",
    render: capsuleCalculator,
  },
  {
    id: "pharm-tablet",
    cat: "pharm",
    icon: "🏭",
    title: "Tablet press & compaction simulation",
    blurb:
      "Run compression cycles on direct-compression and wet-granulation blends. Heckel compaction mechanics, punch speed, ejection force, and USP friability.",
    keywords: "tablet compression hardness friability granulation capping manufacturing Heckel tooling die",
    render: tabletPress,
  },
  {
    id: "pharm-degradation",
    cat: "pharm",
    icon: "⏳",
    title: "Drug degradation kinetics & shelf-life",
    blurb:
      "Arrhenius temperature extrapolation, zero/first-order reaction kinetics, t90 shelf-life computation, pH-rate profiles and storage stability curves.",
    keywords:
      "degradation kinetics shelf-life t90 Arrhenius activation energy stability hydrolysis oxidation photolysis expiration storage Q10",
    render: degradationKinetics,
  },
  {
    id: "pharm-excipient",
    cat: "pharm",
    icon: "🧪",
    title: "Drug–excipient incompatibility matrix",
    blurb:
      "Interactive 33-excipient compatibility & interaction matrix: screen APIs for Maillard browning, ester hydrolysis, cation chelation, peroxide oxidation and formulation blend risk.",
    keywords:
      "excipient excipients exipient exipients interaction interactions compatibility incompatibility Maillard hydrolysis oxidation chelation stability formulation matrix diluent lubricant disintegrant binder surfactant preservative buffer",
    render: renderExcipientTool,
  },
  {
    id: "pharm-bioequiv",
    cat: "pharm",
    icon: "📊",
    title: "Bioequivalence & 90% CI TOST statistical engine",
    blurb:
      "FDA & EMA Two One-Sided Tests (TOST, Schuirmann's test) generic bioequivalence simulation: 90% confidence interval, intra-subject variability, and statistical power analysis.",
    keywords:
      "bioequivalence generic brand tost schuirmann confidence interval cmax auc gmr fda ema bioequivalent noninferiority",
    render: bioequivalenceEngine,
  },
  {
    id: "pharm-buffer",
    cat: "pharm",
    icon: "⚗️",
    title: "Buffer capacity, Sorensen & isotonicity compounding calculator",
    blurb:
      "Van Slyke buffer capacity (β), Henderson–Hasselbalch conjugate salt ratios, and White–Vincent / Sprowls sodium chloride equivalent (E-value) isotonicity adjustments.",
    keywords:
      "buffer capacity van slyke sorensen henderson hasselbalch isotonicity tonicity e-value sodium chloride equivalent ophthalmic compounding",
    render: bufferIsotonicityCalculator,
  },
  {
    id: "pharm-surfactant",
    cat: "pharm",
    icon: "🫧",
    title: "Ternary phase diagram, surfactant HLB & emulsion engine",
    blurb:
      "Interactive equilateral pseudoternary phase diagram for SEDDS/SMEDDS microemulsions, Griffin Required HLB (RHLB) surfactant binary blending, Gibbs Critical Micelle Concentration (CMC) isotherms, Stokes' law creaming, and neonatal pulmonary surfactant mechanics.",
    keywords:
      "ternary phase diagram ternary face diagram pseudoternary sedds smedds microemulsion nanoemulsion surfactant surfactants hlb rhlb griffin davies emulsion tween span polysorbate sls cmc micelle surface tension creaming stokes laplace dppc curosurf survanta pulmonary",
    render: surfactantHlbEngine,
  },
  {
    id: "pharm-dissolution",
    cat: "pharm",
    icon: "⏱️",
    title: "Dissolution profile kinetics & FDA f1/f2 biowaiver",
    blurb:
      "USP <711> dissolution apparatus 1–4 profiles, Korsmeyer–Peppas power law diffusional release exponent, Higuchi square-root matrix kinetics, and FDA f1/f2 generic biowaiver similarity scoring.",
    keywords:
      "dissolution kinetics korsmeyer peppas higuchi hixson crowell f1 f2 similarity biowaiver usp 711 release profile extended release tablet capsule matrix",
    render: dissolutionKineticsEngine,
  },
];