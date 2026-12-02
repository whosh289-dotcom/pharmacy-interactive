/**
 * 01 — Pharmacokinetics & Drug Metabolism
 * Half-life decay, first-pass journey, CYP interactions, compartment models.
 */

import {
  rangeField,
  selectField,
  numberField,
  bindRange,
  value,
  chart,
  plot,
  stats,
  legend,
  table,
  verdict,
  fmt,
  clamp,
  num,
  esc,
  segmented,
  bindSegmented,
} from "../ui.js";

import {
  PK_DRUG_CATEGORIES,
  PK_DRUG_PRESETS,
  findPkDrug,
} from "../data/pk_monographs.js";

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";

export { PK_DRUG_CATEGORIES, PK_DRUG_PRESETS, findPkDrug };

const LN2 = Math.log(2);

/* ================================================================== */
/* 1. Half-life & decay visualiser                                     */
/* ================================================================== */

function halfLife(root) {
  root.innerHTML = `
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: First-Pass Hepatic &amp; Gut Metabolism
          </h2>
          <span class="hint">Rowland &amp; Tozer Well-Stirred Model · Wilkinson &amp; Shand Clin Pharmacokinet</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. The Multiplicative Bioavailability Law:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Net oral bioavailability \( F = f_a \cdot F_g \cdot F_h = f_a \cdot (1 - E_g) \cdot (1 - E_h) \). Even with complete absorption from the intestinal lumen (\( f_a = 1.0 \)), a high hepatic extraction ratio (\( E_h = 0.80 \)) reduces systemic drug delivery to at most 20%.
            </p>
            <strong style="color:#f8fafc">2. The Rowland &amp; Tozer Well-Stirred Model:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              Hepatic extraction ratio is derived as \( E_h = \frac{f_u \cdot CL_{int}}{Q_h + f_u \cdot CL_{int}} \), where \( Q_h \approx 90\text{ L/h} \) (hepatic blood flow), \( f_u \) is unbound drug fraction, and \( CL_{int} \) is intrinsic clearance by CYP enzymes.
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. High vs Low Extraction Ratio Drugs:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              High-extraction drugs (\( E_h &gt; 0.70 \), e.g. propranolol, morphine, verapamil, lidocaine) have flow-dependent clearance (\( CL_h \approx Q_h \)). Their oral bioavailability fluctuates wildly with food, portal hypertension, or liver cirrhosis. Low-extraction drugs (\( E_h &lt; 0.30 \), warfarin, theophylline) are capacity-limited and insensitive to blood flow.
            </p>
            <strong style="color:#f8fafc">4. Clinical Route Switching Invariant:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ When switching routes from IV to oral for high-extraction drugs, the oral dose is MASSIVELY higher than IV (e.g. propranolol IV 1 mg vs oral 40 mg; morphine IV 10 mg vs oral 30 mg) to overcome the hepatic first-pass loss!
            </p>
          </div>
        </div>
      </div>

  <div class="layout-2 wide-left">
    <div class="stack">
      <!-- Monograph & Drug Chooser Panel -->
      <div class="panel">
        <div class="panel-head">
          <h2>Clinical Drug Chooser</h2>
          <span class="hint" id="hlPresetCount">80 Curated PK Monographs</span>
        </div>

        <!-- Real-Time Search & Clear -->
        <div style="display:flex;gap:6px;margin-bottom:8px">
          <input type="text" id="hlSearchInput" placeholder="🔍 Search 80+ monographs (e.g. Digoxin, Gentamicin, Warfarin, Amox)..." style="flex:1;font-size:11.5px;padding:6px 9px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px" />
          <button type="button" class="btn sm" id="hlClearSearchBtn" style="display:none;font-size:11px;padding:4px 8px;background:#1e293b;color:#94a3b8;border:1px solid #334155" title="Clear search">✕</button>
        </div>

        <!-- Category Filter Tabs -->
        <div class="tag-row" id="hlCategoryBar" style="margin-bottom:8px;gap:4px;flex-wrap:wrap">
          ${PK_DRUG_CATEGORIES.map((c) => `<button type="button" class="btn sm ${c.id === "all" ? "primary" : ""}" data-hlcat="${c.id}" style="font-size:10px;padding:2px 7px">${esc(c.label)}</button>`).join("")}
        </div>

        <!-- Curated Drug Monograph Dropdown -->
        <div class="field" style="margin-bottom:8px">
          <label for="hlPresetSelect" style="font-size:10.5px;color:#94a3b8;font-weight:600">Select Drug Pharmacokinetic Monograph:</label>
          <select id="hlPresetSelect" style="width:100%;font-size:12px;padding:7px;background:#0d1522;border:1px solid #22314a;color:#fff;border-radius:2px"></select>
        </div>

        <!-- Universal Structure Ingestion & SMILES Input Bar -->
        ${renderStructureUploadBar("hlStruct", { label: "Ingest Drug Structure (.mol/.sdf/.smi/.pdb / SMILES)", libraryTabLabel: "80 Monographs" })}

        <!-- OpenFDA Live Query Toolbar -->
        <div style="background:#081020;border:1px solid #1e293b;padding:8px;border-radius:2px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span style="font-size:10.5px;font-weight:700;color:#38bdf8">🌐 Search Official U.S. FDA Drug Package Inserts</span>
            <span style="font-size:10px;color:#64748b">Live openFDA Query</span>
          </div>
          <div style="font-size:9.5px;color:#94a3b8;margin-bottom:5px">Search any brand or generic medication to pull real FDA pharmacokinetic monograph parameters.</div>
          <div style="display:flex;gap:6px">
            <input type="text" id="hlOpenFdaInput" placeholder="Type any drug (e.g. tirzepatide, apixaban, voceryq)..." style="flex:1;font-size:11px;padding:5px 8px;background:#050b14;border:1px solid #22314a;color:#fff;border-radius:2px" />
            <button type="button" class="btn sm primary" id="hlOpenFdaBtn" style="white-space:nowrap;font-size:11px;padding:5px 9px">Search FDA</button>
          </div>
          <div id="hlOpenFdaStatus" style="font-size:10.5px;color:#94a3b8;margin-top:4px;min-height:14px"></div>
        </div>

        <!-- Active Monograph Card -->
        <div id="hlDrugCard" style="background:#0b1320;border:1px solid #1e2e48;padding:10px;border-radius:3px"></div>
      </div>

      <!-- Regimen & Patient Parameters -->
      <div class="panel">
        <div class="panel-head"><h2>Regimen &amp; kinetic parameters</h2><span class="hint">interactive overrides</span></div>
        ${numberField("hlDose", "Dose per administration", { value: 0.25, min: 0.001, max: 10000, step: 0.001, unit: "mg" })}
        ${numberField("hlVd", "Volume of distribution", { value: 450, min: 1, max: 6000, step: 1, unit: "L" })}
        ${rangeField("hlT", "Elimination half-life (normal organ function)", { min: 0.1, max: 800, step: 0.1, value: 36, unit: " h", digits: 1 })}
        ${rangeField("hlTau", "Dosing interval (τ)", { min: 0.5, max: 168, step: 0.5, value: 24, unit: " h", digits: 1 })}
        ${rangeField("hlN", "Number of doses", { min: 1, max: 25, step: 1, value: 7, digits: 0 })}
        ${rangeField("hlF", "Oral bioavailability (F)", { min: 1, max: 100, step: 1, value: 75, unit: "%", digits: 0 })}
        <div style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Kinetic Constants</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            ${numberField("hlKa", "Absorption ka", { value: 1.2, min: 0.05, max: 25, step: 0.05, unit: " h⁻¹" })}
            ${numberField("hlDirectCl", "Direct Clearance (Cl)", { value: 0, min: 0, max: 300, step: 0.1, unit: " L/h", hint: "0 = auto" })}
          </div>
        </div>
      </div>

      <!-- Organ Function & Patient Physiology -->
      <div class="panel">
        <div class="panel-head"><h2>Organ function &amp; patient physiology</h2><span class="hint">clearance modifiers</span></div>
        ${rangeField("hlAge", "Age", { min: 18, max: 95, step: 1, value: 45, unit: " yr", digits: 0 })}
        ${rangeField("hlLiver", "Hepatic function", { min: 5, max: 100, step: 5, value: 100, unit: "%", digits: 0 })}
        ${rangeField("hlKidney", "Renal function (CrCl)", { min: 5, max: 100, step: 5, value: 100, unit: "%", digits: 0 })}
        ${rangeField("hlMec", "Minimum effective concentration", { min: 0.0001, max: 300, step: 0.0001, value: 0.0008, unit: " mg/L", digits: 4 })}
        ${rangeField("hlMtc", "Toxic threshold", { min: 0.0005, max: 600, step: 0.0005, value: 0.0020, unit: " mg/L", digits: 4 })}
        <div id="hlOrganBanner" style="margin-top:10px;padding:8px;font-size:11px;background:#081020;border:1px solid #1e293b;border-radius:2px;color:#cbd5e1"></div>
      </div>
    </div>

    <!-- Right Side: Visualization & Derived Kinetics -->
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Plasma concentration — multi-dose profile</h2><span class="hint" id="hlRegime"></span></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Simulates drug accumulation toward steady state (Css) over repeated doses. The green band shows the safe therapeutic window between minimum effective and toxic levels.</div>
        <canvas class="chart chart-tall" id="hlChart"></canvas>
        ${legend([
          { color: "#ed456f", label: "Plasma concentration" },
          { color: "rgba(52,211,153,0.22)", label: "Therapeutic window" },
          { color: "#fb7185", label: "Toxic threshold" },
        ])}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Derived parameters</h2></div>
        <div id="hlStats"></div>
        <div id="hlVerdict" style="margin-top:12px"></div>
        <p class="note" id="hlNote"></p>
      </div>
    </div>
  </div>`;

  const ids = ["hlDose", "hlVd", "hlT", "hlTau", "hlN", "hlF", "hlAge", "hlLiver", "hlKidney", "hlMec", "hlMtc", "hlKa", "hlDirectCl"];
  const state = { ke: 1, ka: 1.2, halfEff: 1, cmax: 0, tmax: 0, trough: 0, auc: 0, ratio: 1, tss: 0 };

  let currentDrugKey = "digoxin";
  let currentDrug = PK_DRUG_PRESETS["digoxin"];
  let activeCategory = "all";
  let searchQuery = "";

  const searchInput = root.querySelector("#hlSearchInput");
  const clearSearchBtn = root.querySelector("#hlClearSearchBtn");
  const categoryBar = root.querySelector("#hlCategoryBar");
  const presetSelect = root.querySelector("#hlPresetSelect");
  const presetCount = root.querySelector("#hlPresetCount");
  const drugCard = root.querySelector("#hlDrugCard");
  const organBanner = root.querySelector("#hlOrganBanner");
  const openFdaInput = root.querySelector("#hlOpenFdaInput");
  const openFdaBtn = root.querySelector("#hlOpenFdaBtn");
  const openFdaStatus = root.querySelector("#hlOpenFdaStatus");

  const formatHlConc = (v) => {
    if (!Number.isFinite(v)) return "—";
    if (v === 0) return "0";
    const abs = Math.abs(v);
    if (abs < 0.001) return `${fmt(v * 1000, 3)} µg/L`;
    if (abs < 0.01) return `${fmt(v * 1000, 2)} µg/L`;
    if (abs < 0.1) return fmt(v, 4);
    if (abs < 10) return fmt(v, 2);
    return fmt(v, 1);
  };

  const setVal = (id, v, min, max, step) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      if (min !== undefined && (parseFloat(el.min) > v || isNaN(parseFloat(el.min)))) el.min = min;
      if (max !== undefined && (parseFloat(el.max) < v || isNaN(parseFloat(el.max)))) el.max = max;
      if (step !== undefined) el.step = step;
      el.value = v;
    }
    const numInp = root.querySelector(`#${id}-num`);
    if (numInp) {
      if (min !== undefined && (parseFloat(numInp.min) > v || isNaN(parseFloat(numInp.min)))) numInp.min = min;
      if (max !== undefined && (parseFloat(numInp.max) < v || isNaN(parseFloat(numInp.max)))) numInp.max = max;
      if (step !== undefined) numInp.step = step;
      numInp.value = v;
    }
    const out = root.querySelector(`#${id}-out`);
    if (out && el) {
      const unit = el.dataset.unit || "";
      const digits = el.dataset.digits !== undefined ? parseInt(el.dataset.digits, 10) : 0;
      out.textContent = `${fmt(v, digits)}${unit}`;
    }
  };

  const renderDrugCard = (drug) => {
    if (!drug || drug.id === "custom") {
      return `<div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:20px">🧪</span>
        <div>
          <div style="font-weight:700;color:#38bdf8;font-size:12.5px">Custom Drug Formulation</div>
          <div style="font-size:11px;color:#94a3b8">Pure user-defined parameters. Adjust all dose, clearance, organ and window sliders freely.</div>
        </div>
      </div>`;
    }

    const fePct = Math.round((drug.fe ?? 0.5) * 100);
    const fhPct = 100 - fePct;
    const catObj = PK_DRUG_CATEGORIES.find((c) => c.id === drug.category);
    const catLabel = catObj ? catObj.label.replace(/\s*\(\d+\)/, "") : drug.category.toUpperCase();

    return `<div style="display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div style="flex:1">
          <div style="font-weight:800;color:#f8fafc;font-size:14px;letter-spacing:0.2px">
            ${esc(drug.name)} <span style="font-weight:400;color:#94a3b8;font-size:11.5px">(${esc(drug.brand)})</span>
          </div>
          <div style="display:flex;gap:4px;margin-top:3px;align-items:center;flex-wrap:wrap">
            <span class="chip cyan" style="font-size:9.5px;padding:2px 6px">${esc(catLabel)}</span>
            <span class="chip gray" style="font-size:9.5px;padding:2px 6px">${esc(drug.route)}</span>
            <span style="font-size:10.5px;color:#cbd5e1">Indication: <em>${esc(drug.indication)}</em></span>
          </div>
          <div style="display:flex;gap:8px;font-size:10.5px;color:#94a3b8;margin-top:4px">
            ${drug.formula ? `<span>Formula: <strong style="color:#e2e8f0">${esc(drug.formula)}</strong></span>` : ""}
            ${drug.mw ? `<span>MW: <strong style="color:#38bdf8">${fmt(drug.mw, 1)} g/mol</strong></span>` : ""}
            ${drug.cid ? `<span>PubChem: <strong style="color:#a78bfa">#${drug.cid}</strong></span>` : ""}
          </div>
        </div>
        <div style="width:105px;height:95px;background:#050a14;border:1px solid #1a2538;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
          ${renderVisualStructureSvg(drug)}
        </div>
      </div>

      ${drug.smiles ? `
        <div style="background:#050912;padding:4px 6px;border-radius:2px;border:1px solid #151f30;overflow-x:auto">
          <span style="font-size:8.5px;color:#64748b;font-weight:600;display:block;margin-bottom:1px">CANONICAL SMILES</span>
          <code style="font-size:10px;color:#34d399;font-family:monospace;word-break:break-all">${esc(drug.smiles)}</code>
        </div>
      ` : ""}

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#050b14;padding:6px 8px;border-radius:2px;border:1px solid #1a2538;font-size:11px">
        <div>
          <span style="color:#64748b">Target Window:</span>
          <div style="color:#34d399;font-weight:700">${esc(drug.targetWindow)}</div>
        </div>
        <div>
          <span style="color:#64748b">Normal Half-Life (t½):</span>
          <div style="color:#38bdf8;font-weight:700">${fmt(drug.tHalf, 1)} hours</div>
        </div>
      </div>

      <!-- Renal vs Hepatic Elimination Split Bar -->
      <div>
        <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:3px">
          <span style="color:#38bdf8;font-weight:600">Renal Clearance (fe): ${fePct}%</span>
          <span style="color:#f59e0b;font-weight:600">Hepatic Metabolism (fh): ${fhPct}%</span>
        </div>
        <div style="display:flex;height:6px;width:100%;border-radius:3px;overflow:hidden;background:#1e293b">
          <div style="width:${fePct}%;background:#38bdf8" title="Renal: ${fePct}%"></div>
          <div style="width:${fhPct}%;background:#f59e0b" title="Hepatic: ${fhPct}%"></div>
        </div>
      </div>

      <div style="font-size:11px;line-height:1.4;color:#94a3b8;border-left:2px solid #38bdf8;padding-left:8px;margin-top:2px">
        <strong style="color:#e2e8f0">Clinical PK Pearl:</strong> ${esc(drug.clinicalNote)}
      </div>
    </div>`;
  };

  const updateOrganBanner = () => {
    if (!organBanner) return;
    const age = num(value(root, "hlAge"), 45);
    const liver = num(value(root, "hlLiver"), 100);
    const kidney = num(value(root, "hlKidney"), 100);
    const fe = currentDrug ? (currentDrug.fe ?? 0.5) : 0.5;
    const fh = 1 - fe;

    const ageMul = Math.max(0.4, 1 - Math.max(0, age - 40) * 0.008);
    const renFrac = fe * (kidney / 100) * ageMul;
    const hepFrac = fh * (liver / 100);
    const totalCap = Math.max(0.04, renFrac + hepFrac);

    const drugName = currentDrug ? currentDrug.name : "Active formulation";
    organBanner.innerHTML = `<strong>Clearance Modifiers for ${esc(drugName)}:</strong> ` +
      `Fractional renal elimination = <code>${Math.round(fe * 100)}%</code>, hepatic = <code>${Math.round(fh * 100)}%</code>. ` +
      `Current organ function retains <code>${Math.round(totalCap * 100)}%</code> of baseline clearance ` +
      `(effective elimination t½ scaled ×${fmt(1 / totalCap, 2)}).`;
  };

  const selectDrugPreset = (key) => {
    if (key === "custom" || !PK_DRUG_PRESETS[key]) {
      currentDrugKey = "custom";
      currentDrug = null;
      if (drugCard) drugCard.innerHTML = renderDrugCard(null);
      updateOrganBanner();
      draw();
      return;
    }
    currentDrugKey = key;
    currentDrug = PK_DRUG_PRESETS[key];

    setVal("hlDose", currentDrug.dose, 0.001, 10000, 0.001);
    setVal("hlVd", currentDrug.vd, 1, 6000, 1);
    setVal("hlT", currentDrug.tHalf, 0.1, 1000, 0.1);
    setVal("hlTau", currentDrug.tau, 0.5, 168, 0.5);
    setVal("hlN", currentDrug.n, 1, 25, 1);
    setVal("hlF", currentDrug.f, 1, 100, 1);
    setVal("hlKa", currentDrug.ka, 0.05, 25, 0.05);
    setVal("hlDirectCl", currentDrug.directCl || 0, 0, 300, 0.1);
    setVal("hlMec", currentDrug.mec, 0.0001, 300, 0.0001);
    setVal("hlMtc", currentDrug.mtc, 0.0005, 600, 0.0005);

    if (drugCard) drugCard.innerHTML = renderDrugCard(currentDrug);
    updateOrganBanner();
    draw();
  };

  const updatePresetOptions = () => {
    const q = searchQuery.trim().toLowerCase();
    let entries = Object.entries(PK_DRUG_PRESETS);

    if (activeCategory !== "all" && activeCategory !== "custom") {
      entries = entries.filter(([_, d]) => d.category === activeCategory);
    }

    if (q) {
      entries = entries.filter(([k, d]) =>
        d.name.toLowerCase().includes(q) ||
        d.brand.toLowerCase().includes(q) ||
        d.indication.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      );
    }

    if (presetCount) presetCount.textContent = `${entries.length} Curated PK Monographs`;
    if (clearSearchBtn) clearSearchBtn.style.display = q ? "inline-block" : "none";

    let html = "";
    if (activeCategory === "custom") {
      html = `<option value="custom" selected>🧪 Pure Custom Drug Formulation</option>`;
    } else if (entries.length === 0) {
      html = `<option value="" disabled selected>No monograph matches "${esc(q)}" — Use openFDA Query</option>`;
    } else {
      html = entries
        .map(([k, d]) => {
          const catBadge = d.category === "nti" ? " [NTI]" : "";
          return `<option value="${k}">${esc(d.name)} (${esc(d.brand)})${catBadge} — t½ ${fmt(d.tHalf, 1)}h, ${d.dose}mg q${fmt(d.tau, 0)}h</option>`;
        })
        .join("") + `<option value="custom">🧪 Custom Drug Formulation...</option>`;
    }

    if (presetSelect) {
      presetSelect.innerHTML = html;
      if (entries.some(([k]) => k === currentDrugKey)) {
        presetSelect.value = currentDrugKey;
      } else if (entries.length > 0) {
        presetSelect.value = entries[0][0];
        selectDrugPreset(entries[0][0]);
      }
    }
  };

  const queryOpenFdaPk = async (q) => {
    if (!q || !q.trim()) {
      if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#f87171">Please enter a drug name to query openFDA.</span>`;
      return;
    }
    const cleanQ = q.trim();
    if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#38bdf8">Querying official openFDA labeling for "${esc(cleanQ)}"...</span>`;

    try {
      const localMatch = findPkDrug(cleanQ);
      if (localMatch) {
        if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#34d399">✓ Found in curated PK library: <strong>${esc(localMatch.name)}</strong> (${esc(localMatch.brand)})</span>`;
        if (presetSelect) presetSelect.value = localMatch.id;
        selectDrugPreset(localMatch.id);
        return;
      }

      let labelData = null;
      try {
        const resp = await fetch(`https://api.fda.gov/drug/label.json?search=(openfda.generic_name:"${encodeURIComponent(cleanQ)}"+openfda.brand_name:"${encodeURIComponent(cleanQ)}"+openfda.substance_name:"${encodeURIComponent(cleanQ)}")&limit=1`);
        if (resp.ok) {
          const json = await resp.json();
          if (json.results && json.results.length > 0) labelData = json.results[0];
        }
      } catch (_) {}

      if (!labelData) {
        try {
          const resp = await fetch(`https://api.fda.gov/drug/label.json?search="${encodeURIComponent(cleanQ)}"&limit=1`);
          if (resp.ok) {
            const json = await resp.json();
            if (json.results && json.results.length > 0) labelData = json.results[0];
          }
        } catch (_) {}
      }

      if (labelData) {
        const gName = labelData.openfda?.generic_name?.[0] || cleanQ.toUpperCase();
        const bName = labelData.openfda?.brand_name?.[0] || "FDA Approved";
        const route = labelData.openfda?.route?.[0] || "Oral";
        const cpText = labelData.clinical_pharmacology?.[0] || labelData.pharmacokinetics?.[0] || labelData.description?.[0] || "";

        let tHalfParsed = 6.0;
        const thMatch = cpText.match(/(?:half-life|t1\/2|t½)[^\d]{1,20}(\d+(?:\.\d+)?)\s*(?:hour|hr|h\b)/i);
        if (thMatch) {
          tHalfParsed = parseFloat(thMatch[1]);
        }

        const fdaDrug = {
          id: "fda_" + cleanQ.toLowerCase().replace(/[^a-z0-9]/g, "_"),
          name: gName,
          brand: bName,
          category: "custom",
          dose: 100,
          vd: 50,
          tHalf: tHalfParsed,
          tau: tHalfParsed > 20 ? 24 : (tHalfParsed > 8 ? 12 : 8),
          n: 6,
          f: route.toLowerCase().includes("iv") || route.toLowerCase().includes("inject") ? 100 : 70,
          ka: 1.2,
          directCl: 0,
          mec: 1.0,
          mtc: 10.0,
          fe: 0.50,
          route: route,
          targetWindow: "Standard FDA therapeutic range",
          indication: labelData.indications_and_usage?.[0]?.slice(0, 140) + "..." || "FDA Approved Indication",
          clinicalNote: (cpText.slice(0, 240) + "...") || "Parsed from official U.S. FDA Drug Labeling.",
        };

        currentDrug = fdaDrug;
        currentDrugKey = fdaDrug.id;
        setVal("hlDose", fdaDrug.dose);
        setVal("hlVd", fdaDrug.vd);
        setVal("hlT", fdaDrug.tHalf);
        setVal("hlTau", fdaDrug.tau);
        setVal("hlN", fdaDrug.n);
        setVal("hlF", fdaDrug.f);
        setVal("hlMec", fdaDrug.mec);
        setVal("hlMtc", fdaDrug.mtc);

        if (drugCard) drugCard.innerHTML = renderDrugCard(fdaDrug);
        if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#34d399">✓ Loaded openFDA Label: <strong>${esc(gName)}</strong> (${esc(bName)})</span>`;
        updateOrganBanner();
        draw();
      } else {
        if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#fbbf24">No direct FDA label match found for "${esc(cleanQ)}". You can tune kinetics manually.</span>`;
      }
    } catch (err) {
      if (openFdaStatus) openFdaStatus.innerHTML = `<span style="color:#fbbf24">Could not reach openFDA API. Please check connection or use local presets.</span>`;
    }
  };

  const concAt = (t, n, D, Vd, F, tau, ke, ka) => {
    let c = 0;
    const diff = ka - ke;
    for (let i = 0; i < n; i++) {
      const dt = t - i * tau;
      if (dt < 0) continue;
      if (Math.abs(diff) < 1e-4) {
        c += ((F * D * ka) / Vd) * dt * Math.exp(-ka * dt);
      } else {
        c += ((F * D * ka) / (Vd * diff)) * (Math.exp(-ke * dt) - Math.exp(-ka * dt));
      }
    }
    return Math.max(0, c);
  };

  const draw = () => {
    const D = Math.max(0.0001, num(value(root, "hlDose"), 0.25));
    const Vd = Math.max(0.1, num(value(root, "hlVd"), 450));
    const tHalf = Math.max(0.05, num(value(root, "hlT"), 36));
    const tau = Math.max(0.2, num(value(root, "hlTau"), 24));
    const n = Math.round(clamp(num(value(root, "hlN"), 7), 1, 30));
    const F = clamp(num(value(root, "hlF"), 75) / 100, 0.01, 1);
    const age = num(value(root, "hlAge"), 45);
    const liver = num(value(root, "hlLiver"), 100) / 100;
    const kidney = num(value(root, "hlKidney"), 100) / 100;
    const mec = Math.max(0.00001, num(value(root, "hlMec"), 0.0008));
    const mtc = Math.max(mec * 1.05, num(value(root, "hlMtc"), 0.0020));

    // Pharmacokinetically authentic organ scaling:
    const fe = currentDrug ? (currentDrug.fe ?? 0.5) : 0.5;
    const fh = 1 - fe;
    const ageMul = Math.max(0.4, 1 - Math.max(0, age - 40) * 0.008);
    const renFrac = fe * kidney * ageMul;
    const hepFrac = fh * liver;
    const totalCap = Math.max(0.04, renFrac + hepFrac);

    const directCl = num(value(root, "hlDirectCl"), 0);
    let halfEff = 1;
    let ke = 1;
    if (directCl > 0) {
      ke = directCl / Vd;
      halfEff = clamp(LN2 / ke, 0.1, 800);
    } else {
      halfEff = clamp(tHalf / totalCap, 0.1, 800);
      ke = LN2 / halfEff;
    }
    const ka = Math.max(0.05, num(value(root, "hlKa"), 1.2));

    const tMaxPlot = (n + 0.8) * tau;
    const N = 620;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * tMaxPlot;
      pts.push([t, concAt(t, n, D, Vd, F, tau, ke, ka)]);
    }

    let cmax = 0;
    let tmax = 0;
    pts.forEach(([t, c]) => {
      if (c > cmax) {
        cmax = c;
        tmax = t;
      }
    });

    const peakOfInterval = (k) => {
      let best = 0;
      for (let s = 0; s <= 120; s++) {
        const t = (k - 1) * tau + (s / 120) * tau;
        best = Math.max(best, concAt(t, n, D, Vd, F, tau, ke, ka));
      }
      return best;
    };
    const firstPeak = peakOfInterval(1);
    const lastPeak = peakOfInterval(n);
    const ratio = firstPeak > 0 ? lastPeak / firstPeak : 1;

    const trough = concAt(n * tau, n, D, Vd, F, tau, ke, ka);
    let auc = 0;
    const a0 = (n - 1) * tau;
    const steps = 160;
    let prev = concAt(a0, n, D, Vd, F, tau, ke, ka);
    for (let s = 1; s <= steps; s++) {
      const t = a0 + (s / steps) * tau;
      const c = concAt(t, n, D, Vd, F, tau, ke, ka);
      auc += ((prev + c) / 2) * (tau / steps);
      prev = c;
    }

    Object.assign(state, { ke, halfEff, cmax, tmax, trough, auc, ratio, tss: 5 * halfEff });

    const yMax = Math.max(cmax * 1.18, mtc * 1.25, mec * 2.2, 0.0001);

    chart(root.querySelector("#hlChart"), (ctx, W, H) => {
      plot(ctx, W, H, {
        x: { min: 0, max: tMaxPlot, label: "Time (h)" },
        y: { min: 0, max: yMax, label: cmax < 0.05 ? "Concentration (mg/L)" : "Concentration (mg/L)" },
        bands: [
          { y0: 0, y1: Math.min(mec, yMax), color: "rgba(96,165,250,0.055)" },
          { y0: Math.min(mec, yMax), y1: Math.min(mtc, yMax), color: "rgba(52,211,153,0.07)" },
          { y0: Math.min(mtc, yMax), y1: yMax, color: "rgba(251,113,133,0.075)" },
        ],
        vlines: Array.from({ length: Math.max(0, n - 1) }, (_, i) => ({
          x: (i + 1) * tau,
          color: "rgba(148,163,184,0.22)",
          dash: [2, 4],
          width: 1,
        })),
        hlines: [
          { y: mtc, color: "#fb7185", label: `MTC ${formatHlConc(mtc)}` },
          { y: mec, color: "#34d399", label: `MEC ${formatHlConc(mec)}` },
        ],
        series: [{ points: pts, color: "#ed456f", width: 2.2, fill: "rgba(237, 69, 111,0.22)" }],
        markers: [
          { x: tmax, y: cmax, color: "#ff9db2", label: `Cmax ${formatHlConc(cmax)}` },
        ],
      });
    });

    const totalCl = ke * Vd;
    const renCl = totalCl * (renFrac / totalCap);
    const hepCl = Math.max(0, totalCl - renCl);

    const doseLabel = D < 0.1 ? `${fmt(D * 1000, 0)} µg` : `${fmt(D, D < 1 ? 2 : 0)} mg`;
    const regEl = root.querySelector("#hlRegime");
    if (regEl) regEl.textContent = `${n} × ${doseLabel} every ${fmt(tau, 1)} h (${currentDrug ? currentDrug.name : "Custom"})`;

    const statsEl = root.querySelector("#hlStats");
    if (statsEl) {
      statsEl.innerHTML = stats([
        { k: "Effective t½", v: fmt(halfEff, 1), unit: "h", tone: halfEff > tHalf * 1.5 ? "warn" : "" },
        { k: "ke (elimination)", v: fmt(ke, 3), unit: "h⁻¹" },
        { k: "Cmax (peak)", v: formatHlConc(cmax), unit: "", tone: cmax > mtc ? "bad" : "good" },
        { k: "Tmax", v: fmt(tmax, 1), unit: "h" },
        { k: "Cmin (trough)", v: formatHlConc(trough), unit: "", tone: trough < mec ? "warn" : (trough > mtc ? "bad" : "good") },
        { k: "AUCτ", v: formatHlConc(auc), unit: "mg·h/L" },
        { k: "Accumulation (R)", v: fmt(ratio, 2), unit: "×" },
        { k: "Total Cl", v: fmt(totalCl, 1), unit: "L/h" },
        { k: "Renal Cl (CLR)", v: fmt(renCl, 1), unit: "L/h" },
        { k: "Hepatic Cl (CLH)", v: fmt(hepCl, 1), unit: "L/h" },
        { k: "Time to SS (5×t½)", v: fmt(state.tss, 1), unit: "h" },
      ]);
    }

    let tone = "good";
    let label = "Within therapeutic window";
    let title = "Peaks and troughs both sit inside the therapeutic window";
    if (cmax > mtc && trough < mec) {
      tone = "bad";
      label = "Wide swings";
      title = "Peaks exceed the toxic threshold and troughs fall sub-therapeutic — shorten τ";
    } else if (cmax > mtc) {
      tone = "bad";
      label = "Supratherapeutic peak";
      title = `Peak (${formatHlConc(cmax)}) exceeds the toxic threshold (${formatHlConc(mtc)}) — reduce dose or extend τ`;
    } else if (trough < mec) {
      tone = "warn";
      label = "Sub-therapeutic trough";
      title = `Trough (${formatHlConc(trough)}) falls below MEC (${formatHlConc(mec)}) before next dose — shorten τ`;
    }

    const verdEl = root.querySelector("#hlVerdict");
    if (verdEl) verdEl.innerHTML = verdict(tone, label, title);

    const noteEl = root.querySelector("#hlNote");
    if (noteEl) {
      noteEl.innerHTML =
        `Half-life is scaled by organ capacity: renal fraction <code>fe=${Math.round(fe * 100)}%</code> ` +
        `and hepatic fraction <code>fh=${Math.round(fh * 100)}%</code> yield total capacity factor <code>${fmt(totalCap, 2)}</code>, ` +
        `giving effective ke = ln2 / ${fmt(halfEff, 1)} h = ${fmt(ke, 3)} h⁻¹. Steady state is reached after ~5 half-lives (${fmt(state.tss, 1)} h). ` +
        `Theoretical accumulation factor R = 1 / (1 − e<sup>−ke·τ</sup>) = ${fmt(1 / (1 - Math.exp(-ke * tau)), 2)}×.`;
    }
  };

  // Bind input listeners
  ids.forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", () => {
        updateOrganBanner();
        draw();
      });
    }
    const numEl = root.querySelector(`#${id}-num`);
    if (numEl) {
      numEl.addEventListener("input", () => {
        updateOrganBanner();
        draw();
      });
    }
  });

  // Category tab clicks
  categoryBar?.querySelectorAll("[data-hlcat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      categoryBar.querySelectorAll("[data-hlcat]").forEach((b) => b.classList.remove("primary"));
      btn.classList.add("primary");
      activeCategory = btn.dataset.hlcat;
      updatePresetOptions();
    });
  });

  // Search input filter
  searchInput?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    updatePresetOptions();
  });

  clearSearchBtn?.addEventListener("click", () => {
    searchQuery = "";
    if (searchInput) searchInput.value = "";
    updatePresetOptions();
  });

  // Preset dropdown change
  presetSelect?.addEventListener("change", (e) => {
    selectDrugPreset(e.target.value);
  });

  // openFDA query button
  openFdaBtn?.addEventListener("click", () => {
    queryOpenFdaPk(openFdaInput?.value || "");
  });

  openFdaInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      queryOpenFdaPk(openFdaInput?.value || "");
    }
  });

  // Bind multi-modal structure upload and SMILES ingestion
  bindStructureUpload(root, "hlStruct", (enriched) => {
    if (enriched.pkDrug) {
      selectDrugPreset(enriched.pkDrug.id);
    } else {
      currentDrugKey = "custom";
      currentDrug = {
        name: enriched.name || "Custom Ingested Molecule",
        brand: enriched.brand || "Uploaded",
        category: "custom",
        dose: 100,
        vd: 50,
        tHalf: 12,
        tau: 12,
        nDoses: 7,
        f: 100,
        route: "Oral / IV",
        indication: "Custom PK Assessment",
        therapeuticRange: "10 – 20 mg/L",
        targetWindow: "10.0 – 20.0 mg/L",
        mec: 10,
        mtc: 20,
        fe: 0.5,
        clinicalNote: `Ingested from ${enriched.format || "structure file"}. Formula: ${enriched.formula || "N/A"}, MW: ${fmt(enriched.mw || 0, 1)} g/mol.`,
        formula: enriched.formula,
        mw: enriched.mw,
        cid: enriched.cid,
        smiles: enriched.smiles,
      };
      if (presetSelect) presetSelect.value = "custom";
      if (drugCard) drugCard.innerHTML = renderDrugCard(currentDrug);
      updateOrganBanner();
      draw();
    }
  });

  // Initialize UI
  updatePresetOptions();
  selectDrugPreset("digoxin");
}

/* ================================================================== */
/* 2. First-pass effect journey                                        */
/* ================================================================== */

const FP_PRESETS = {
  propranolol: { label: "Propranolol 80 mg PO", name: "Propranolol", brand: "Inderal", fa: 90, eg: 15, eh: 65, note: "Extensive hepatic extraction (≈65%) leaves only ~25% systemic.", cid: 4946, formula: "C16H21NO2", mw: 259.3, smiles: "CC(C)NCC(O)COc1cccc2ccccc12" },
  morphine: { label: "Morphine 30 mg PO", name: "Morphine", brand: "MS Contin", fa: 90, eg: 10, eh: 60, note: "High hepatic extraction; oral:IV potency ≈ 1:3.", cid: 5288826, formula: "C17H19NO3", mw: 285.34, smiles: "CN1CCC23C4C1CC5=C2C(=C(C=C5)O)OC3C(C=C4)O" },
  lidocaine: { label: "Lidocaine 100 mg PO", name: "Lidocaine", brand: "Xylocaine", fa: 95, eg: 20, eh: 70, note: "First pass so severe that oral lidocaine is not used.", cid: 3676, formula: "C14H22N2O", mw: 234.34, smiles: "CCN(CC)CC(=O)Nc1c(C)cccc1C" },
  amoxicillin: { label: "Amoxicillin 500 mg PO", name: "Amoxicillin", brand: "Amoxil", fa: 80, eg: 5, eh: 20, note: "Low extraction — oral bioavailability is high (~70–80%).", cid: 33613, formula: "C16H19N3O5S", mw: 365.4, smiles: "CC1(C(N2C(S1)C(C2=O)NC(=O)C(c3ccc(cc3)O)N)C(=O)O)C" },
  metformin: { label: "Metformin 500 mg PO", name: "Metformin", brand: "Glucophage", fa: 55, eg: 0, eh: 0, note: "No metabolism at all; low F comes from incomplete absorption.", cid: 4091, formula: "C4H11N5", mw: 129.16, smiles: "CN(C)C(=N)N=C(N)N" },
  simvastatin: { label: "Simvastatin 40 mg PO", name: "Simvastatin", brand: "Zocor", fa: 85, eg: 10, eh: 60, note: "Extensive first-pass metabolism; active metabolite drives effect.", cid: 54454, formula: "C25H38O5", mw: 418.6, smiles: "CCC(C)(C)C(=O)OC1CC(C=C2C1C(C(C=C2)C)CCC3CC(CC(=O)O3)O)C" },
};


  const drawFpCanvas = (canvas, fa, eg, eh, F) => {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 340;
    const h = 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 25, bottom: 40, left: 45, right: 20 };
    const chartW = w - pad.left - pad.right;
    const chartH = h - pad.top - pad.bottom;

    // Grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    [0, 25, 50, 75, 100].forEach(pct => {
      const y = pad.top + chartH - (pct / 100) * chartH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + chartW, y);
      ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(pct + "%", pad.left - 6, y + 3);
    });

    const stages = [
      { name: "Oral Dose", val: 100, col: "#38bdf8" },
      { name: "Absorbed (Fa)", val: fa * 100, col: "#818cf8" },
      { name: "Post-Gut (Fg)", val: fa * (1 - eg) * 100, col: "#c084fc" },
      { name: "Systemic (F)", val: F * 100, col: "#34d399" },
    ];

    const barW = Math.min(48, chartW / stages.length - 12);
    stages.forEach((st, idx) => {
      const x = pad.left + idx * (chartW / stages.length) + (chartW / stages.length - barW) / 2;
      const barH = (st.val / 100) * chartH;
      const y = pad.top + chartH - barH;

      ctx.fillStyle = st.col + "33";
      ctx.fillRect(x, y, barW, barH);
      ctx.strokeStyle = st.col;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, barW, barH);

      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(st.val.toFixed(1) + "%", x + barW / 2, y - 5);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px sans-serif";
      ctx.fillText(st.name, x + barW / 2, pad.top + chartH + 15);
    });
  };

function firstPass(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Absorption &amp; extraction</h2></div>
        ${selectField("fpPreset", "Drug preset", [{ value: "", label: "Custom" }, ...Object.entries(FP_PRESETS).map(([k, v]) => ({ value: k, label: v.label }))], { value: "propranolol" })}
        ${renderStructureUploadBar("fpStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Presets" })}
        <div id="fpStructCard"></div>
        ${rangeField("fpFa", "Fraction absorbed from lumen (Fa)", { min: 0, max: 100, step: 1, value: 90, unit: "%", digits: 0 })}
        ${rangeField("fpEg", "Gut-wall metabolism (Eg)", { min: 0, max: 100, step: 1, value: 15, unit: "%", digits: 0 })}
        ${rangeField("fpEh", "Hepatic extraction ratio (Eh)", { min: 0, max: 100, step: 1, value: 65, unit: "%", digits: 0 })}
        <div style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Decimal Parameters</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
            ${numberField("fpExactFa", "Exact Fa", { value: 0.90, min: 0.0, max: 1.0, step: 0.01, unit: "" })}
            ${numberField("fpExactEg", "Exact Eg", { value: 0.15, min: 0.0, max: 1.0, step: 0.01, unit: "" })}
            ${numberField("fpExactEh", "Exact Eh", { value: 0.65, min: 0.0, max: 1.0, step: 0.01, unit: "" })}
          </div>
        </div>
        <div class="field" style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#081020">
          <div class="field-label" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span style="font-weight:700;color:#38bdf8;font-size:11px">Animation Transit Speed</span>
            <span class="mono" id="fpSpeedBadge" style="font-size:11px;font-weight:700;color:#fcd34d">1.0×</span>
          </div>
          <div class="tag-row" id="fpSpeedPresets" style="margin-bottom:8px">
            <button class="chip gray" type="button" data-fpspeed="0.3" style="cursor:pointer;padding:4px 8px;font-size:10.5px">0.3×</button>
            <button class="chip gray" type="button" data-fpspeed="0.5" style="cursor:pointer;padding:4px 8px;font-size:10.5px">0.5×</button>
            <button class="chip cyan" type="button" data-fpspeed="1.0" style="cursor:pointer;padding:4px 8px;font-size:10.5px">1.0×</button>
            <button class="chip gray" type="button" data-fpspeed="1.5" style="cursor:pointer;padding:4px 8px;font-size:10.5px">1.5×</button>
            <button class="chip gray" type="button" data-fpspeed="2.0" style="cursor:pointer;padding:4px 8px;font-size:10.5px">2.0×</button>
          </div>
          ${numberField("fpSpeedCustom", "Custom Speed Multiplier", { value: 1.0, min: 0.1, max: 10.0, step: 0.1, unit: "×" })}
        </div>
        <div class="field" style="margin-top:8px">
          <div class="field-label">Journey</div>
          <div class="tag-row">
            <button class="btn primary sm" id="fpRun" type="button">▶ Run journey</button>
            <button class="btn sm" id="fpReset" type="button">Reset</button>
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Bioavailability waterfall</h2></div>
        <div id="fpBars"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Organ Extraction &amp; Bioavailability Waterfall</div>
          <canvas id="fpCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Oral → portal → systemic</h2><span class="hint">animated transit</span></div>
        <div id="fpStage"></div>
        <div id="fpLog" class="steps-list" style="margin-top:12px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>What the numbers mean</h2></div>
        <div id="fpVerdict"></div>
        <p class="note" id="fpNote"></p>
      </div>
    </div>
  </div>`;

  const SVG_W = 660;
  const SVG_H = 280;
  const pathD =
    "M 56 40 L 56 98 C 56 124 40 128 62 138 C 92 152 98 164 120 172 C 142 180 152 154 172 172 " +
    "C 192 190 206 154 226 172 C 246 190 260 156 280 174 C 300 192 314 162 334 176 C 354 190 368 168 392 162 " +
    "L 406 156 L 418 118 C 426 90 438 82 458 76 L 486 68";

  root.querySelector("#fpStage").innerHTML = `
    <div class="svg-wrap"><svg viewBox="0 0 ${SVG_W} ${SVG_H}" width="100%" role="img" aria-label="First-pass metabolism journey">
      <defs>
        <linearGradient id="fpGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ff9db2"/><stop offset="1" stop-color="#818cf8"/>
        </linearGradient>
      </defs>
      <ellipse cx="56" cy="34" rx="0" ry="12" fill="rgba(96,165,250,0.18)" stroke="#3b82f6" stroke-width="1.2"/>
      <text x="56" y="38" text-anchor="middle" font-size="9" fill="#93c5fd">dose</text>
      <ellipse cx="66" cy="142" rx="34" ry="26" fill="rgba(237, 69, 111,0.10)" stroke="rgba(237, 69, 111,0.5)" stroke-width="1.2"/>
      <text x="66" y="145" text-anchor="middle" font-size="8.5" fill="#ff9db2">stomach</text>
      <path d="M 206 214 Q 232 152 262 214 T 318 214 T 374 204" fill="none" stroke="rgba(251,146,60,0.45)" stroke-width="7" stroke-linecap="round"/>
      <text x="288" y="236" text-anchor="middle" font-size="8.5" fill="#fdba74">small intestine (absorption)</text>
      <rect x="386" y="120" width="16" height="66" rx="6" fill="rgba(192,132,252,0.16)" stroke="rgba(192,132,252,0.55)" stroke-width="1.2"/>
      <text x="394" y="200" text-anchor="middle" font-size="8" fill="#d8b4fe">gut wall</text>
      <path d="M 402 152 C 418 120 424 96 446 84" fill="none" stroke="rgba(59,130,246,0.45)" stroke-width="6" stroke-linecap="round"/>
      <text x="418" y="72" text-anchor="middle" font-size="8" fill="#93c5fd" transform="rotate(-24 418 72)">portal vein</text>
      <path d="M 470 42 C 500 34 528 46 520 66 C 512 88 486 96 464 88 C 448 82 444 54 470 42 Z" fill="rgba(251,113,133,0.15)" stroke="rgba(251,113,133,0.6)" stroke-width="1.3"/>
      <text x="482" y="68" text-anchor="middle" font-size="9" fill="#fda4af">liver</text>
      <path d="M 522 66 L 590 66" stroke="rgba(52,211,153,0.5)" stroke-width="6" stroke-linecap="round" marker-end="url(#fpArrow)"/>
      <defs><marker id="fpArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="rgba(52,211,153,0.8)"/></marker></defs>
      <text x="592" y="46" text-anchor="end" font-size="8.5" fill="#6ee7b7">systemic circulation</text>
      <circle cx="596" cy="96" r="14" fill="rgba(52,211,153,0.12)" stroke="rgba(52,211,153,0.4)" stroke-width="1"/>
      <text x="596" y="99" text-anchor="middle" font-size="7.5" fill="#6ee7b7">effect</text>
      <path id="fpPath" d="${pathD}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="2" stroke-dasharray="4 4"/>
      <circle id="fpDot" cx="56" cy="40" r="6.5" fill="url(#fpGlow)" opacity="0.95"/>
      <circle id="fpHalo" cx="56" cy="40" r="12" fill="none" stroke="rgba(255, 157, 178,0.45)" stroke-width="1"/>
    </svg></div>
    <div id="fpLive" class="mono" style="font-size:10.5px;color:#ff9db2;margin-top:6px">fraction remaining: 100%</div>`;

  const pathEl = root.querySelector("#fpPath");
  const dot = root.querySelector("#fpDot");
  const halo = root.querySelector("#fpHalo");
  const total = (pathEl && typeof pathEl.getTotalLength === "function") ? pathEl.getTotalLength() : 500;

  const STAGES = [
    { at: 0.0, name: "Swallowed", text: "Dose enters the GI tract; tablet must disintegrate and dissolve." },
    { at: 0.2, name: "Stomach", text: "Acid and gastric emptying determine how fast drug reaches the absorbing surface." },
    { at: 0.42, name: "Intestinal lumen", text: "Dissolved drug crosses enterocyte membranes — this fixes the absorbed fraction Fa." },
    { at: 0.58, name: "Gut wall", text: "Enterocyte CYP3A4 and P-gp remove drug before it ever reaches the portal blood (Eg)." },
    { at: 0.74, name: "Portal vein", text: "Everything absorbed now passes straight to the liver — no systemic exposure yet." },
    { at: 0.88, name: "Hepatic first pass", text: "Liver extraction (Eh) metabolises drug before it reaches the systemic circulation." },
    { at: 1.0, name: "Systemic circulation", text: "Only the surviving fraction F reaches target tissue and produces effect." },
  ];

  let raf = null;
  let lastStage = -1;

  const totals = () => {
    const fa = clamp(num(value(root, "fpFa"), 90) / 100, 0, 1);
    const eg = clamp(num(value(root, "fpEg"), 15) / 100, 0, 1);
    const eh = clamp(num(value(root, "fpEh"), 65) / 100, 0, 1);
    return { fa, eg, eh, F: fa * (1 - eg) * (1 - eh) };
  };

  const renderBars = () => {
    const { fa, eg, eh, F } = totals();
    const rows = [
      { label: "Administered dose", v: 1, color: "#60a5fa" },
      { label: "Absorbed (Fa)", v: fa, color: "#ed456f" },
      { label: `Survives gut wall (×${(1 - eg).toFixed(2)})`, v: fa * (1 - eg), color: "#c084fc" },
      { label: `Survives liver (×${(1 - eh).toFixed(2)})`, v: F, color: "#34d399" },
    ];
    root.querySelector("#fpBars").innerHTML = rows
      .map(
        (r) => `<div style="margin-bottom:9px">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#d4d4d4;margin-bottom:4px">
            <span>${r.label}</span><span class="mono" style="color:${r.color}">${(r.v * 100).toFixed(1)}%</span>
          </div>
          <div style="height:7px;border-radius: 0;background:#0a1322;overflow:hidden">
            <div style="height:100%;width:${(r.v * 100).toFixed(1)}%;background:${r.color};border-radius: 0;transition:width .3s"></div>
          </div>
        </div>`
      )
      .join("");

    const qhLh = 90; // Standard human physiological hepatic blood flow = 1500 mL/min = 90 L/h
    const clH = qhLh * eh;
    const clInt = eh < 0.99 ? (qhLh * eh) / (1 - eh) : 9999;
    const extractionClass = eh >= 0.70 ? "High (Flow-limited)" : eh >= 0.30 ? "Intermediate" : "Low (Capacity-limited)";

    root.querySelector("#fpVerdict").innerHTML = verdict(
      F < 0.2 ? "bad" : F < 0.5 ? "warn" : "good",
      `Systemic bioavailability F = ${(F * 100).toFixed(1)}% · Extraction: ${extractionClass}`,
      F < 0.2
        ? "Severe first-pass hepatic/gut extraction — oral dosing requires substantially higher doses than IV or alternate delivery route."
        : F < 0.5
        ? "Moderate-to-high first-pass clearance; oral:IV dose ratio reflects significant pre-systemic elimination."
        : "Good systemic exposure from the oral route; low pre-systemic extraction."
    );
    root.querySelector("#fpNote").innerHTML =
      `Bioavailability: F = Fa × (1 − Eg) × (1 − Eh) = ${fa.toFixed(2)} × ${(1 - eg).toFixed(2)} × ${(1 - eh).toFixed(2)} = <b>${F.toFixed(3)}</b> (${(F * 100).toFixed(1)}%). ` +
      `Rowland–Matin model: Hepatic blood flow Qh ≈ 90 L/h (1500 mL/min) yields Hepatic Clearance CL_H = Qh × Eh = <b>${clH.toFixed(1)} L/h</b> (${(clH * 1000 / 60).toFixed(0)} mL/min). ` +
      (eh >= 0.70
        ? "High extraction drugs (Eh ≥ 0.7) have flow-dependent clearance; systemic exposure is heavily influenced by portocaval shunting and cardiac output."
        : "Low extraction drugs (Eh &lt; 0.3) have capacity-dependent clearance; systemic exposure is insensitive to blood flow but sensitive to CYP induction/inhibition and protein binding.");

    drawFpCanvas(root.querySelector("#fpCanvas"), fa, eg, eh, F);
  };

  const setSlider = (id, v) => {
    const el = root.querySelector(`#${id}`);
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const resetJourney = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    dot.setAttribute("cx", 56);
    dot.setAttribute("cy", 40);
    halo.setAttribute("cx", 56);
    halo.setAttribute("cy", 40);
    lastStage = -1;
    root.querySelector("#fpLog").innerHTML = "";
    const live = root.querySelector("#fpLive");
    if (live) live.textContent = "fraction remaining: 100%";
  };

  let journeySpeed = 1.0;

  const updateSpeedUI = (spd) => {
    journeySpeed = Math.max(0.05, Math.min(10.0, spd));
    const badge = root.querySelector("#fpSpeedBadge");
    if (badge) badge.textContent = `${journeySpeed.toFixed(1)}×`;
    const inp = root.querySelector("#fpSpeedCustom");
    if (inp && Math.abs(num(inp.value, 1.0) - journeySpeed) > 0.01) {
      inp.value = journeySpeed.toFixed(1);
    }
    root.querySelectorAll("#fpSpeedPresets button[data-fpspeed]").forEach((b) => {
      const bSpeed = parseFloat(b.dataset.fpspeed);
      b.className = `chip ${Math.abs(bSpeed - journeySpeed) < 0.05 ? "cyan" : "gray"}`;
    });
  };

  root.querySelectorAll("#fpSpeedPresets button[data-fpspeed]").forEach((b) => {
    b.addEventListener("click", () => {
      updateSpeedUI(parseFloat(b.dataset.fpspeed) || 1.0);
    });
  });

  root.querySelector("#fpSpeedCustom")?.addEventListener("input", (e) => {
    const val = parseFloat(e.target.value);
    if (!isNaN(val) && val > 0) updateSpeedUI(val);
  });

  const moveTo = (frac) => {
    if (pathEl && typeof pathEl.getPointAtLength === "function") {
      const p = pathEl.getPointAtLength(total * frac);
      dot?.setAttribute("cx", p.x);
      dot?.setAttribute("cy", p.y);
      halo?.setAttribute("cx", p.x);
      halo?.setAttribute("cy", p.y);
    } else {
      const x = 56 + (596 - 56) * frac;
      const y = 40 + Math.sin(frac * Math.PI) * 30;
      dot?.setAttribute("cx", x);
      dot?.setAttribute("cy", y);
      halo?.setAttribute("cx", x);
      halo?.setAttribute("cy", y);
    }
  };

  const run = () => {
    resetJourney();
    const log = root.querySelector("#fpLog");
    const { fa, eg, eh, F } = totals();
    const start = performance.now();
    const dur = Math.round(5200 / journeySpeed);
    const fracAt = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    const step = (now) => {
      const raw = clamp((now - start) / dur, 0, 1);
      const frac = fracAt(raw);
      moveTo(frac);

      let stageIdx = 0;
      STAGES.forEach((s, i) => {
        if (frac >= s.at - 0.001) stageIdx = i;
      });
      if (stageIdx !== lastStage) {
        lastStage = stageIdx;
        const s = STAGES[stageIdx];
        const div = document.createElement("div");
        div.className = "step-item active";
        div.innerHTML = `<span class="idx">${stageIdx + 1}</span><div><b style="color:#e6f9ff">${s.name}</b><div style="font-size:11px;color:#a8a8a8;margin-top:2px">${s.text}</div></div>`;
        if (log && typeof log.appendChild === "function") {
          log.appendChild(div);
          if (log.children) {
            Array.from(log.children).forEach((c, i) => {
              const isLast = (i === log.children.length - 1);
              if (c.classList && typeof c.classList.toggle === "function") {
                c.classList.toggle("active", isLast);
                c.classList.toggle("done", !isLast);
              }
            });
          }
          log.scrollTop = log.scrollHeight;
        }
      }

      // live survival readout in the SVG caption
      let alive = 1;
      if (frac >= 0.42) alive = fa;
      if (frac >= 0.58) alive = fa * (1 - eg);
      if (frac >= 0.88) alive = F;
      const cap = root.querySelector("#fpLive");
      if (cap) cap.textContent = `fraction remaining: ${(alive * 100).toFixed(1)}%`;

      if (raw < 1) raf = requestAnimationFrame(step);
      else raf = null;
    };
    raf = requestAnimationFrame(step);
  };

  const structCard = root.querySelector("#fpStructCard");
  let activeDrugObj = FP_PRESETS.propranolol;

  const updateStructCard = (drug) => {
    if (!structCard) return;
    if (!drug) {
      structCard.innerHTML = "";
      return;
    }
    structCard.innerHTML = renderStructureCard(drug, { note: drug.note });
  };

  root.querySelector("#fpRun").addEventListener("click", run);
  root.querySelector("#fpReset").addEventListener("click", resetJourney);
  root.querySelector("#fpPreset").addEventListener("change", () => {
    const key = value(root, "fpPreset");
    if (!FP_PRESETS[key]) {
      updateStructCard(activeDrugObj);
      renderBars();
      return;
    }
    const p = FP_PRESETS[key];
    activeDrugObj = p;
    updateStructCard(p);
    setSlider("fpFa", p.fa);
    setSlider("fpEg", p.eg);
    setSlider("fpEh", p.eh);
    resetJourney();
    run();
  });

  // Bind structure upload and SMILES input
  bindStructureUpload(root, "fpStruct", (enriched) => {
    const key = enriched.key;
    if (key && FP_PRESETS[key]) {
      const p = FP_PRESETS[key];
      activeDrugObj = p;
      const sel = root.querySelector("#fpPreset");
      if (sel) sel.value = key;
      setSlider("fpFa", p.fa);
      setSlider("fpEg", p.eg);
      setSlider("fpEh", p.eh);
      updateStructCard(p);
    } else {
      activeDrugObj = {
        name: enriched.name || "Custom Ingested Molecule",
        brand: enriched.brand || "Uploaded Structure",
        formula: enriched.formula,
        mw: enriched.mw,
        cid: enriched.cid,
        smiles: enriched.smiles,
        note: `Ingested active substance. Gut-wall and hepatic clearance can be simulated interactively.`,
      };
      const sel = root.querySelector("#fpPreset");
      if (sel) sel.value = "";
      updateStructCard(activeDrugObj);
    }
    resetJourney();
    renderBars();
    run();
  });

  ["fpFa", "fpEg", "fpEh"].forEach((id) => {
    root.querySelector(`#${id}`).addEventListener("input", (e) => {
      const v = parseFloat(e.target.value) / 100;
      const exactId = id === "fpFa" ? "fpExactFa" : id === "fpEg" ? "fpExactEg" : "fpExactEh";
      const exactEl = root.querySelector(`#${exactId}`);
      if (exactEl) exactEl.value = v.toFixed(2);
      resetJourney();
      renderBars();
    });
  });

  ["fpExactFa", "fpExactEg", "fpExactEh"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", (e) => {
        const v = clamp(parseFloat(e.target.value) || 0, 0, 1);
        const sliderId = id === "fpExactFa" ? "fpFa" : id === "fpExactEg" ? "fpEg" : "fpEh";
        const sliderEl = root.querySelector(`#${sliderId}`);
        if (sliderEl) {
          sliderEl.value = Math.round(v * 100);
          const outEl = root.querySelector(`#${sliderId}-out`);
          if (outEl) outEl.textContent = `${Math.round(v * 100)}%`;
        }
        resetJourney();
        renderBars();
      });
    }
  });

  updateStructCard(activeDrugObj);
  renderBars();
  run();
}

/* ================================================================== */
/* 3. CYP inhibition & induction                                       */
/* ================================================================== */

const CYP_VICTIMS = {
  midazolam: { name: "Midazolam", enzyme: "CYP3A4", fm: 0.95, narrow: false, note: "Pure CYP3A4 probe substrate.", cid: 4192, formula: "C18H13ClFN3", mw: 325.77, smiles: "CN1C=NC2=C1C3=C(C=C(C=C3)Cl)C(=NC2)C4=CC=CC=C4F" },
  simvastatin: { name: "Simvastatin", enzyme: "CYP3A4", fm: 0.9, narrow: true, note: "High first-pass 3A4 metabolism; myopathy risk when exposure climbs.", cid: 54454, formula: "C25H38O5", mw: 418.6, smiles: "CCC(C)(C)C(=O)OC1CC(C=C2C1C(C(C=C2)C)CCC3CC(CC(=O)O3)O)C" },
  tacrolimus: { name: "Tacrolimus", enzyme: "CYP3A4", fm: 0.92, narrow: true, note: "Narrow index transplant immunosuppressant.", cid: 445643, formula: "C44H69NO12", mw: 804.0, smiles: "CC1CC(=O)C(C(C1)O)CC(=O)C2=CC(=CC3=C2OC(C(=O)C(CC(C(C(C(C=C(C(C(C=CC=C(C(CC(C3)O)O)C)C)O)OC)C)OC)OC(=O)C4CCCCN4C(=O)C(=O)O1)O)C)C" },
  warfarin: { name: "Warfarin (S-enantiomer)", enzyme: "CYP2C9", fm: 0.9, narrow: true, note: "S-warfarin is 3–5× more potent; INR rises with 2C9 inhibition.", cid: 54678486, formula: "C19H16O4", mw: 308.33, smiles: "CC(=O)CC(c1ccccc1)c2c(c3ccccc3oc2=O)O" },
  theophylline: { name: "Theophylline", enzyme: "CYP1A2", fm: 0.85, narrow: true, note: "Narrow index; seizures and arrhythmias above 20 mg/L.", cid: 2153, formula: "C7H8N4O2", mw: 180.16, smiles: "Cn1c(=O)c2c(ncn2C)n(C)c1=O" },
  metoprolol: { name: "Metoprolol", enzyme: "CYP2D6", fm: 0.8, narrow: false, note: "2D6 substrates show large inter-patient variability.", cid: 4171, formula: "C15H25NO3", mw: 267.36, smiles: "COCCc1ccc(OCC(O)CNC(C)C)cc1" },
  clopidogrel: { name: "Clopidogrel", enzyme: "CYP2C19", fm: 0.85, narrow: false, prodrug: true, note: "A prodrug: 2C19 inhibition reduces the active thiol metabolite — less antiplatelet effect.", cid: 60606, formula: "C16H16ClNO2S", mw: 321.82, smiles: "COC(=O)C(c1ccccc1Cl)N2CCc3sccc3C2" },
  cyclosporine: { name: "Cyclosporine", enzyme: "CYP3A4", fm: 0.9, narrow: true, note: "Nephrotoxic when troughs drift upward.", cid: 5284373, formula: "C62H111N11O12", mw: 1202.6, smiles: "CCC1C(=O)N(CC(=O)N(C(C(=O)NC(C(=O)N(C(C(=O)NC(C(=O)NC(C(=O)N(C(C(=O)N(C(C(=O)N(C(C(=O)N(C1=O)C)C(C)C)C)CC(C)C)C)CC(C)C)C)C)C)CC(C)C)C)C(C)C)CC(C)C)C)C(C(C)CC=CC)O" },
  custom: { name: "Pure Custom Substrate", enzyme: "CYP3A4", fm: 0.90, narrow: false, note: "User-defined substrate with customizable fraction metabolized fm." },
};

const CYP_PERPETRATORS = {
  ketoconazole: { name: "Ketoconazole", enzyme: "CYP3A4", kind: "inhibitor", potency: 15, note: "Strong azole inhibitor — classic 3A4 precipitator.", cid: 3823, formula: "C26H28Cl2N4O4", mw: 531.4, smiles: "CC(=O)N1CCN(CC1)c2ccc(cc2)OCC3COC(O3)(Cn4cncn4)c5ccc(cc5Cl)Cl" },
  clarithromycin: { name: "Clarithromycin", enzyme: "CYP3A4", kind: "inhibitor", potency: 4.5, note: "Strong 3A4 inhibitor; also prolongs QT.", cid: 84029, formula: "C38H69NO13", mw: 748.0, smiles: "CCC1C(C(C(C(=O)C(CC(C(C(C(C(=O)O1)C)OC2CC(C(C(O2)C)O)(C)OC)C)OC3C(C(CC(O3)C)N(C)C)O)(C)OC)C)C)O" },
  itraconazole: { name: "Itraconazole", enzyme: "CYP3A4", kind: "inhibitor", potency: 8, note: "Strong inhibitor with nonlinear kinetics.", cid: 55283, formula: "C35H38Cl2N8O4", mw: 705.6, smiles: "CCC(C)n1ncn(c1=O)c2ccc(cc2)N3CCN(CC3)c4ccc(cc4)OCC5COC(O5)(Cn6cncn6)c7ccc(cc7Cl)Cl" },
  fluconazole: { name: "Fluconazole", enzyme: "CYP2C9", kind: "inhibitor", potency: 2.2, note: "Moderate 2C9 (and 3A4) inhibitor.", cid: 3365, formula: "C13H12F2N6O", mw: 306.27, smiles: "OC(Cn1cncn1)(Cn2cncn2)c3ccc(F)cc3F" },
  amiodarone: { name: "Amiodarone", enzyme: "CYP2C9", kind: "inhibitor", potency: 1.8, note: "Long half-life; interaction persists for weeks after stopping.", cid: 2157, formula: "C25H29I2NO3", mw: 645.3, smiles: "CCCCc1oc2ccccc2c1C(=O)c3cc(I)c(OCCN(CC)CC)c(I)c3" },
  omeprazole: { name: "Omeprazole", enzyme: "CYP2C19", kind: "inhibitor", potency: 1.6, note: "Competitive 2C19 inhibition.", cid: 4594, formula: "C17H19N3O3S", mw: 345.42, smiles: "COc1ccc2[nH]c(S(=O)Cc3ncc(C)c(OC)c3C)nc2c1" },
  fluvoxamine: { name: "Fluvoxamine", enzyme: "CYP1A2", kind: "inhibitor", potency: 5, note: "Potent 1A2 inhibitor.", cid: 5324346, formula: "C15H21F3N2O2", mw: 318.33, smiles: "COCCCC(=NOCCN)c1ccc(C(F)(F)F)cc1" },
  paroxetine: { name: "Paroxetine", enzyme: "CYP2D6", kind: "inhibitor", potency: 6, note: "Mechanism-based 2D6 inhibitor.", cid: 43815, formula: "C19H20FNO3", mw: 329.37, smiles: "Fc1ccc(cc1)C2CCNCC2COc3ccc4OCOc4c3" },
  rifampin: { name: "Rifampin", enzyme: "CYP3A4", kind: "inducer", potency: 5, note: "Strong PXR-mediated inducer; effect takes 1–2 weeks.", cid: 135398735, formula: "C43H58N4O12", mw: 822.9, smiles: "CC(=O)OC1C(C)C(C)C(C)C=CC=C(C)C(=O)NC2=C(O)C3=C(C(=C2O)C=NN4CCN(C)CC4)C(=O)C5=C(C3=O)C(C)=CC(OC)=C5O1" },
  carbamazepine: { name: "Carbamazepine", enzyme: "CYP3A4", kind: "inducer", potency: 2.6, note: "Autoinducer — its own levels fall over the first weeks.", cid: 2554, formula: "C15H12N2O", mw: 236.27, smiles: "NC(=O)N1c2ccccc2C=Cc3ccccc13" },
  stjohnswort: { name: "St John's wort", enzyme: "CYP3A4", kind: "inducer", potency: 2.2, note: "Herbal inducer; often missed on medication history.", cid: 441298, formula: "C35H52O4", mw: 536.8, smiles: "CC(C)=CCC1(C(=O)C2=C(C(=O)C1(CC=C(C)C)C(=O)C3C(C)(C)CCC3C)C(=O)CC2(C)CC=C(C)C)C" },
  phenytoin: { name: "Phenytoin", enzyme: "CYP2C9", kind: "inducer", potency: 2.0, note: "Induces 2C9/3A4 and is itself saturable.", cid: 1775, formula: "C15H12N2O2", mw: 252.27, smiles: "O=C1NC(=O)C(N1)(c2ccccc2)c3ccccc3" },
  custom: { name: "Pure Custom Perpetrator", enzyme: "CYP3A4", kind: "inhibitor", potency: 5.0, note: "User-defined perpetrator with customizable potency ratio [I]/Ki." },
};

function cypInteraction(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Substrate &amp; perpetrator</h2></div>
        ${selectField("cypVictim", "Victim drug (substrate)", Object.entries(CYP_VICTIMS).map(([k, v]) => ({ value: k, label: `${v.name} · ${v.enzyme}` })), { value: "midazolam" })}
        ${renderStructureUploadBar("cypVictimStruct", { label: "Substrate Ingestion (.mol/.sdf/SMILES)", libraryTabLabel: "Victim Presets", compact: true })}
        <div id="cypVictimCard"></div>

        ${selectField("cypPerp", "Perpetrator drug", Object.entries(CYP_PERPETRATORS).map(([k, v]) => ({ value: k, label: `${v.name} · ${v.enzyme} ${v.kind}` })), { value: "ketoconazole" })}
        ${renderStructureUploadBar("cypPerpStruct", { label: "Perpetrator Ingestion (.mol/.sdf/SMILES)", libraryTabLabel: "Perpetrator Presets", compact: true })}
        <div id="cypPerpCard"></div>

        ${rangeField("cypExp", "Perpetrator exposure", { min: 10, max: 250, step: 5, value: 100, unit: "%", digits: 0 })}
        <div id="cypCustomWrap" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:600;margin-bottom:6px">Pure Custom CYP Parameters</div>
          ${numberField("cypCustomFm", "Custom Fraction Metabolized (fm)", { value: 0.90, min: 0.05, max: 1.0, step: 0.01, unit: "0–1" })}
          ${numberField("cypCustomPotency", "Custom Perpetrator Potency ([I] / Ki)", { value: 5.0, min: 0.1, max: 50.0, step: 0.1, unit: "ratio" })}
        </div>
        <p class="note" id="cypPair"></p>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Enzyme activity</h2></div>
        <div id="cypGauge"></div>
        <div id="cypStats" style="margin-top:12px"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Exposure over 14 days of co-therapy</h2><span class="hint">% of baseline AUC</span></div>
        <canvas class="chart chart-tall" id="cypChart"></canvas>
        ${legend([
          { color: "#ed456f", label: "Victim exposure" },
          { color: "#fb7185", label: "Toxicity-relevant ceiling" },
          { color: "#34d399", label: "Efficacy floor" },
        ])}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Clinical interpretation</h2></div>
        <div id="cypVerdict"></div>
        <p class="note" id="cypNote"></p>
      </div>
    </div>
  </div>`;

  const render = () => {
    const vicKey = value(root, "cypVictim");
    const perpKey = value(root, "cypPerp");
    const isCustom = vicKey === "custom" || perpKey === "custom";
    const customWrap = root.querySelector("#cypCustomWrap");
    if (customWrap) customWrap.style.display = isCustom ? "block" : "none";

    const v = CYP_VICTIMS[vicKey] || CYP_VICTIMS.midazolam;
    const p = CYP_PERPETRATORS[perpKey] || CYP_PERPETRATORS.ketoconazole;
    const exp = num(value(root, "cypExp"), 100) / 100;

    const vCard = root.querySelector("#cypVictimCard");
    if (vCard) vCard.innerHTML = renderStructureCard(v);
    const pCard = root.querySelector("#cypPerpCard");
    if (pCard) pCard.innerHTML = renderStructureCard(p);

    const sameEnzyme = isCustom ? true : v.enzyme === p.enzyme;
    const fm = vicKey === "custom" ? clamp(num(value(root, "cypCustomFm"), 0.9), 0.05, 1.0) : v.fm;
    const effPotency = perpKey === "custom" ? Math.max(0.1, num(value(root, "cypCustomPotency"), 5.0)) : p.potency;

    let ratio = 1; // steady-state AUC ratio vs baseline
    let activity = 100;
    let onsetTau = 0.5;
    let direction = "none";

    if (sameEnzyme) {
      if (p.kind === "inhibitor") {
        const ik = effPotency * exp;
        ratio = 1 / (fm / (1 + ik) + (1 - fm));
        activity = 100 / (1 + ik);
        direction = "up";
        onsetTau = 0.5;
      } else {
        const fold = 1 + (effPotency - 1) * exp;
        ratio = 1 / (1 + fm * (fold - 1));
        activity = fold * 100;
        direction = "down";
        onsetTau = 30; // enzyme turnover half-life, hours
      }
    }

    const effectMultiplier = v.prodrug ? 1 / ratio : ratio;
    const days = 14;
    const pts = [];
    let plateau = 1;
    for (let d = 0; d <= days; d += 0.1) {
      const t = d * 24;
      let r;
      if (direction === "down") {
        const ramp = 1 - Math.exp((-LN2 * t) / onsetTau);
        const fold = 1 + (effPotency - 1) * exp * ramp;
        r = 1 / (1 + fm * (fold - 1));
      } else if (direction === "up") {
        const ramp = 1 - Math.exp((-LN2 * t) / onsetTau);
        const ik = effPotency * exp * ramp;
        r = 1 / (fm / (1 + ik) + (1 - fm));
      } else {
        r = 1;
      }
      if (d === 0) plateau = r;
      pts.push([d, r * 100]);
    }

    const newLevel = ratio * 100;
    const ceiling = v.narrow ? 200 : 400;
    const floor = 40;

    chart(root.querySelector("#cypChart"), (ctx, W, H) => {
      plot(ctx, W, H, {
        x: { min: 0, max: days, label: "Days of co-administration" },
        y: { min: 0, max: Math.max(450, newLevel * 1.2), label: "Relative AUC (%)" },
        bands: [
          { y0: 0, y1: floor, color: "rgba(251,113,133,0.06)" },
          { y0: Math.min(ceiling, 400), y1: 4000, color: "rgba(251,113,133,0.07)" },
        ],
        hlines: [
          { y: 100, color: "rgba(148,163,184,0.5)", label: "baseline" },
          { y: ceiling, color: "#fb7185", label: v.narrow ? "narrow-TI ceiling" : "high-exposure flag" },
          { y: floor, color: "#fbbf24", label: "sub-therapeutic" },
        ],
        series: [
          { points: [[0, 100], [days, 100]], color: "rgba(148,163,184,0.45)", dash: [5, 5], width: 1.4 },
          { points: pts, color: "#ed456f", width: 2.3, fill: "rgba(237, 69, 111,0.16)" },
        ],
      });
    });

    root.querySelector("#cypGauge").innerHTML = `
      <div style="font-size:11px;color:#d4d4d4;display:flex;justify-content:space-between;margin-bottom:5px">
        <span>${v.enzyme} activity</span><span class="mono" style="color:${activity > 140 ? "#fcd34d" : activity < 60 ? "#fda4af" : "#7ce8bf"}">${fmt(activity, 0)}%</span>
      </div>
      <div style="height:9px;border-radius: 0;background:#0a1322;overflow:hidden;border:1px solid #17233a">
        <div style="height:100%;width:${clamp(activity, 2, 100)}%;background:linear-gradient(90deg,#b02546,#ed456f);opacity:${activity < 100 ? 0.8 : 1};transition:width .25s;border-radius: 0"></div>
        <div style="height:100%;width:${clamp(activity - 100, 0, 120) / 2}%;background:linear-gradient(90deg,#f59e0b,#fbbf24);margin-top:-9px;margin-left:100%;border-radius: 0"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:9px;color:#7a7a7a;margin-top:4px"><span>blocked</span><span>baseline</span><span>induced</span></div>`;

    root.querySelector("#cypPair").innerHTML =
      `<b>${v.name}</b> is cleared mainly by ${v.enzyme} (fm = ${fm}). <b>${p.name}</b> is a ${p.kind} of ${p.enzyme}.` +
      (sameEnzyme ? "" : ` <span style="color:#fcd34d">Different enzymes — no meaningful direct interaction in this model.</span>`);

    root.querySelector("#cypStats").innerHTML = stats([
      { k: "AUC ratio", v: fmt(ratio, 2), unit: "×", tone: ratio > 2 ? "bad" : ratio < 0.6 ? "warn" : "" },
      { k: "Victim exposure", v: fmt(newLevel, 0), unit: "%" },
      { k: "Enzyme activity", v: fmt(activity, 0), unit: "%" },
      { k: "Effect", v: fmt(effectMultiplier, 2), unit: "×" },
    ]);

    const severe = sameEnzyme && (newLevel > 400 || newLevel < 25);
    const moderate = sameEnzyme && (newLevel > 200 || newLevel < 50);
    let tone = "good";
    let label = "No significant interaction";
    let title = "Enzyme pathways do not overlap — exposure stays near baseline";
    if (severe) {
      tone = "bad";
      label = v.prodrug ? "Loss of efficacy" : "Severe exposure change";
      title = v.prodrug
        ? `Active metabolite falls to ~${fmt(newLevel, 0)}% — antiplatelet effect is likely lost`
        : `Exposure ${newLevel > 100 ? "rises" : "falls"} to ~${fmt(newLevel, 0)}% of baseline — dose adjustment required`;
    } else if (moderate) {
      tone = "warn";
      label = v.prodrug ? "Reduced activation" : "Moderate interaction";
      title = `Model predicts ~${fmt(newLevel, 0)}% of baseline exposure — monitor closely`;
    }
    root.querySelector("#cypVerdict").innerHTML = verdict(tone, label, title);

    let math = "";
    if (sameEnzyme && p.kind === "inhibitor") {
      const ik = effPotency * exp;
      math = `AUC<sub>i</sub>/AUC = 1 / [ f<sub>m</sub>/(1 + I/K<sub>i</sub>) + (1 − f<sub>m</sub>) ] = 1 / [ ${fm}/(1 + ${fmt(ik, 1)}) + ${fmt(1 - fm, 2)} ] = <b>${fmt(ratio, 2)}×</b>.`;
    } else if (sameEnzyme) {
      math = `Induction multiplies intrinsic clearance: AUC ratio = 1 / [1 + f<sub>m</sub>(fold − 1)] = 1 / [1 + ${fm}(${fmt(effPotency * exp, 1)} − 1)] = <b>${fmt(ratio, 2)}×</b>.`;
    } else {
      math = "Because the two drugs act on different enzymes, the modelled AUC ratio is 1.00× — a reminder that not every co-prescription is an interaction.";
    }
    root.querySelector("#cypNote").innerHTML =
      math +
      `<br><br>${v.note} ${p.note} ` +
      (p.kind === "inducer"
        ? `Induction develops over days as enzyme protein turns over (assumed t½ 30 h), and resolves equally slowly after the inducer stops.`
        : `Inhibition is competitive and rapid; the effect disappears as the inhibitor is cleared.`) +
      (v.prodrug ? ` <b>Because the victim is a prodrug, lower exposure means less active metabolite — the arrow reverses.</b>` : "");
  };

  ["cypVictim", "cypPerp", "cypExp", "cypCustomFm", "cypCustomPotency"].forEach((id) => {
    root.querySelector(`#${id}`).addEventListener("input", render);
    root.querySelector(`#${id}`).addEventListener("change", render);
  });
  // Ingest substrate (victim) structure
  bindStructureUpload(root, "cypVictimStruct", (enriched) => {
    const key = enriched.key;
    if (key && CYP_VICTIMS[key]) {
      const sel = root.querySelector("#cypVictim");
      if (sel) sel.value = key;
    } else {
      CYP_VICTIMS.custom = {
        name: enriched.name || "Custom Ingested Substrate",
        enzyme: "CYP3A4",
        fm: 0.90,
        narrow: false,
        note: `Ingested substrate. Formula: ${enriched.formula || "N/A"}, MW: ${fmt(enriched.mw || 0, 1)} g/mol.`,
        cid: enriched.cid,
        formula: enriched.formula,
        mw: enriched.mw,
        smiles: enriched.smiles,
      };
      const sel = root.querySelector("#cypVictim");
      if (sel) sel.value = "custom";
    }
    render();
  });

  // Ingest perpetrator structure
  bindStructureUpload(root, "cypPerpStruct", (enriched) => {
    const key = enriched.key;
    if (key && CYP_PERPETRATORS[key]) {
      const sel = root.querySelector("#cypPerp");
      if (sel) sel.value = key;
    } else {
      CYP_PERPETRATORS.custom = {
        name: enriched.name || "Custom Ingested Perpetrator",
        enzyme: "CYP3A4",
        kind: "inhibitor",
        potency: 5.0,
        note: `Ingested perpetrator. Formula: ${enriched.formula || "N/A"}, MW: ${fmt(enriched.mw || 0, 1)} g/mol.`,
        cid: enriched.cid,
        formula: enriched.formula,
        mw: enriched.mw,
        smiles: enriched.smiles,
      };
      const sel = root.querySelector("#cypPerp");
      if (sel) sel.value = "custom";
    }
    render();
  });

  render();
}

/* ================================================================== */
/* 4. Compartment model simulator                                      */
/* ================================================================== */

const CMP_PRESETS = {
  vancomycin: {
    label: "Vancomycin 1000 mg IV",
    name: "Vancomycin",
    brand: "Vancocin",
    dose: 1000,
    v1: 28,
    k10: 0.12,
    k12: 0.72,
    k21: 0.38,
    cid: 14969,
    formula: "C66H75Cl2N9O24",
    mw: 1449.3,
    smiles: "CC1C(C(CC(O1)OC2C(C(C(OC2OC3=C4C=C5C=C3OC6=C(C=C(C=C6)C(C(NC(=O)C7C(=O)NC(C8=C(C(=CC(=C8)O)OC9=C(C=CC(=C9)C(NC(=O)C(NC5=O)CC(=O)N)C(=O)NC7C(=O)O)Cl)O)NC(=O)C(C4=CC(=C2O)Cl)NC)O)O)CO)O)O)N)O",
    note: "Classic 2-compartment distribution with alpha distribution phase lasting 1–2 hours."
  },
  digoxin: {
    label: "Digoxin 0.5 mg IV",
    name: "Digoxin",
    brand: "Lanoxin",
    dose: 0.5,
    v1: 75,
    k10: 0.05,
    k12: 1.15,
    k21: 0.22,
    cid: 2724385,
    formula: "C41H64O14",
    mw: 780.9,
    smiles: "CC1C(C(CC(O1)OC2C(C(CC(O2)OC3C(C(CC(O3)OC4CCC5(C(C4)CCC6C5CC(C7(C6(CCC7C8=CC(=O)OC8)O)C)O)C)O)O)O)O)O)O",
    note: "Extensive tissue distribution into cardiac and skeletal muscle; tissue equilibrium requires 6–8 h."
  },
  lidocaine: {
    label: "Lidocaine 100 mg IV",
    name: "Lidocaine",
    brand: "Xylocaine",
    dose: 100,
    v1: 35,
    k10: 0.52,
    k12: 1.85,
    k21: 0.65,
    cid: 3676,
    formula: "C14H22N2O",
    mw: 234.34,
    smiles: "CCN(CC)CC(=O)Nc1c(C)cccc1C",
    note: "Rapid redistribution terminates initial antiarrhythmic action; prolonged infusion causes tissue accumulation."
  },
  theophylline: {
    label: "Theophylline 400 mg IV",
    name: "Theophylline",
    brand: "Theo-24",
    dose: 400,
    v1: 20,
    k10: 0.14,
    k12: 0.65,
    k21: 0.45,
    cid: 2153,
    formula: "C7H8N4O2",
    mw: 180.16,
    smiles: "Cn1c(=O)c2c(ncn2C)n(C)c1=O",
    note: "Narrow index bronchodilator; clearance influenced by hepatic CYP1A2 activity."
  },
  gentamicin: {
    label: "Gentamicin 350 mg IV",
    name: "Gentamicin",
    brand: "Garamycin",
    dose: 350,
    v1: 18,
    k10: 0.28,
    k12: 0.45,
    k21: 0.32,
    cid: 3467,
    formula: "C21H43N5O7",
    mw: 477.6,
    smiles: "CC(C1CCC(C(O1)OC2C(CC(C(C2O)OC3C(CC(C(O3)C)NC)O)N)N)N)NC",
    note: "Concentration-dependent bactericidal aminoglycoside; central volume approximates extracellular fluid volume."
  },
  custom: {
    label: "Pure Custom Formulation",
    name: "Pure Custom Molecule",
    brand: "Interactive PK",
    dose: 500,
    v1: 12,
    k10: 0.15,
    k12: 0.85,
    k21: 0.35,
    note: "Freely configurable two-compartment parameters."
  },
};

function compartments(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Model configuration</h2></div>
        ${segmented(["1-compartment", "2-compartment"], 1, "cmpMode")}
        <div style="height:12px"></div>
        ${selectField("cmpPreset", "Clinical drug preset", Object.entries(CMP_PRESETS).map(([k, v]) => ({ value: k, label: v.label })), { value: "vancomycin" })}
        ${renderStructureUploadBar("cmpStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Presets" })}
        <div id="cmpStructCard"></div>
        ${numberField("cmpDose", "IV bolus dose", { value: 1000, min: 1, max: 20000, step: 1, unit: "mg" })}
        ${numberField("cmpV1", "Central volume (V₁)", { value: 28, min: 0.1, max: 500, step: 0.1, unit: "L" })}
        ${rangeField("cmpK10", "Elimination k₁₀", { min: 0.01, max: 2.0, step: 0.01, value: 0.12, unit: " h⁻¹", digits: 2 })}
        ${rangeField("cmpK12", "Distribution k₁₂ (central → tissue)", { min: 0, max: 4, step: 0.05, value: 0.72, unit: " h⁻¹", digits: 2 })}
        ${rangeField("cmpK21", "Return k₂₁ (tissue → central)", { min: 0.01, max: 4, step: 0.05, value: 0.38, unit: " h⁻¹", digits: 2 })}
        ${rangeField("cmpT", "Time cursor", { min: 0, max: 24, step: 0.1, value: 1.2, unit: " h", digits: 1 })}
        
        <div style="margin-top:12px;padding:11px;border:1px solid #1e293b;background:#081020">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:8px">Pure Custom Pharmacokinetic Overrides</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("cmpCustomCl", "Direct Clearance (Cl)", { value: 1.8, min: 0.01, max: 100, step: 0.01, unit: "L/h" })}
            ${numberField("cmpCustomV2", "Peripheral V₂ override", { value: 29.1, min: 0.1, max: 1000, step: 0.1, unit: "L" })}
          </div>
          <div style="margin-top:8px">
            ${numberField("cmpCustomInfusion", "Continuous IV infusion rate (k₀)", { value: 0, min: 0, max: 1000, step: 5, unit: "mg/h" })}
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Derived parameters</h2></div>
        <div id="cmpStats"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Compartment Fluid &amp; Organ Model</h2><span class="hint">drag the time cursor</span></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Central tank = intravascular blood and highly perfused organs (heart, liver, kidneys). Peripheral tank = muscle, adipose tissue, and deep tissues.</div>
        <div id="cmpTanks"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Central &amp; Peripheral Concentration Curves</h2></div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Displays rapid alpha distribution phase (drug leaving plasma into tissue) followed by beta elimination phase (irreversible systemic clearance).</div>
        <canvas class="chart" id="cmpChart"></canvas>
        ${legend([
          { color: "#ed456f", label: "Central (plasma)" },
          { color: "#818cf8", label: "Peripheral (tissue)" },
        ])}
      </div>
    </div>
  </div>`;

  let mode = "2";

  const simulate = () => {
    const D = Math.max(1, num(value(root, "cmpDose"), 500));
    const V1 = Math.max(0.1, num(value(root, "cmpV1"), 12));
    const customCl = num(value(root, "cmpCustomCl"), 0);
    const k10 = customCl > 0 ? customCl / V1 : Math.max(0.001, num(value(root, "cmpK10"), 0.15));
    const k12 = mode === "2" ? num(value(root, "cmpK12"), 0.85) : 0;
    const k21 = mode === "2" ? Math.max(0.01, num(value(root, "cmpK21"), 0.35)) : 0.35;
    const k0 = Math.max(0, num(value(root, "cmpCustomInfusion"), 0));

    const T = 24;
    const dt = 0.005;
    let a1 = D;
    let a2 = 0;
    const series = [{ t: 0, a1, a2 }];
    for (let t = dt; t <= T + dt / 2; t += dt) {
      const d1 = -(k10 + k12) * a1 + k21 * a2 + k0;
      const d2 = k12 * a1 - k21 * a2;
      a1 += d1 * dt;
      a2 += d2 * dt;
      series.push({ t, a1, a2 });
    }
    const at = (t) => {
      const idx = clamp(Math.floor(t / dt), 0, series.length - 1);
      return series[idx];
    };
    const c = series.map((s) => [s.t, s.a1 / V1]);
    const periph = series.map((s) => [s.t, s.a2 / V1]);

    const sum = k12 + k21 + k10;
    const disc = Math.max(0, sum * sum - 4 * k21 * k10);
    const alpha = (sum + Math.sqrt(disc)) / 2;
    const beta = (sum - Math.sqrt(disc)) / 2;
    const vdss = V1 * (1 + (k21 > 0 ? k12 / k21 : 0));
    const mrt = 1 / Math.max(k10, 0.001);
    return { series, at, c, periph, alpha, beta, vdss, mrt, k10, k12, k21, V1, D, k0 };
  };

  const drawTanks = (sim) => {
    const t = num(value(root, "cmpT"), 1.2);
    const s = sim.at(t);
    const totalMass = Math.max(sim.D, s.a1 + s.a2);
    const centralPct = clamp((s.a1 / totalMass) * 100, 0, 100);
    const tissuePct = clamp((s.a2 / totalMass) * 100, 0, 100);
    root.querySelector("#cmpTanks").innerHTML = `
      <div class="svg-wrap"><svg viewBox="0 0 620 250" width="100%" role="img" aria-label="Two-compartment fluid model">
        <defs>
          <linearGradient id="tankC" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7a1730"/><stop offset="1" stop-color="#ed456f"/></linearGradient>
          <linearGradient id="tankP" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7a1730"/><stop offset="1" stop-color="#818cf8"/></linearGradient>
        </defs>

        <rect x="34" y="52" width="112" height="150" rx="0" fill="#081020" stroke="#25405c"/>
        <rect x="36.5" y="${200 - 146 * (centralPct / 100)}" width="107" height="${146 * (centralPct / 100)}" rx="0" fill="url(#tankC)" opacity="0.75"/>
        <text x="90" y="42" text-anchor="middle" font-size="10.5" fill="#ffd0da">Central · V₁ ${fmt(sim.V1, 0)} L</text>
        <text x="90" y="228" text-anchor="middle" font-size="11" fill="#ff9db2" font-family="monospace">${fmt(s.a1, 0)} mg</text>

        <rect x="296" y="52" width="112" height="150" rx="0" fill="#081020" stroke="#2f3569"/>
        <rect x="298.5" y="${200 - 146 * (tissuePct / 100)}" width="107" height="${146 * (tissuePct / 100)}" rx="0" fill="url(#tankP)" opacity="0.7"/>
        <text x="352" y="42" text-anchor="middle" font-size="10.5" fill="#c7d2fe">Peripheral · tissue</text>
        <text x="352" y="228" text-anchor="middle" font-size="11" fill="#a5b4fc" font-family="monospace">${fmt(s.a2, 0)} mg</text>

        <path d="M 148 108 L 292 108" stroke="rgba(237, 69, 111,0.55)" stroke-width="2" marker-end="url(#arrK12)"/>
        <path d="M 292 146 L 148 146" stroke="rgba(237, 69, 111,0.55)" stroke-width="2" marker-end="url(#arrK21)"/>
        <defs>
          <marker id="arrK12" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="rgba(237, 69, 111,0.8)"/></marker>
          <marker id="arrK21" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="rgba(237, 69, 111,0.8)"/></marker>
        </defs>
        <text x="220" y="100" text-anchor="middle" font-size="9" fill="#ffb3c4" font-family="monospace">k₁₂ ${fmt(sim.k12, 2)}</text>
        <text x="220" y="164" text-anchor="middle" font-size="9" fill="#b4bcfd" font-family="monospace">k₂₁ ${fmt(sim.k21, 2)}</text>

        <path d="M 90 202 L 90 240" stroke="rgba(251,113,133,0.55)" stroke-width="2" marker-end="url(#arrOut)"/>
        <defs><marker id="arrOut" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="rgba(251,113,133,0.8)"/></marker></defs>
        <text x="102" y="243" font-size="9" fill="#fda4af" font-family="monospace">k₁₀ ${fmt(sim.k10, 2)} · elimination</text>

        <circle cx="510" cy="120" r="34" fill="rgba(17, 17, 17,0.9)" stroke="#1f3350"/>
        <text x="510" y="116" text-anchor="middle" font-size="8.5" fill="#8a8a8a">t =</text>
        <text x="510" y="132" text-anchor="middle" font-size="13" fill="#ffe4ea" font-family="monospace">${fmt(t, 1)}h</text>
        <text x="510" y="176" text-anchor="middle" font-size="9" fill="#8a8a8a">${fmt((s.a1 / sim.V1), 2)} mg/L</text>
      </svg></div>`;
  };

  const syncOutputs = () => {
    ["cmpK10", "cmpK12", "cmpK21", "cmpT"].forEach((id) => {
      const inp = root.querySelector(`#${id}`);
      const out = root.querySelector(`#${id}-out`);
      if (inp && out) {
        const val = parseFloat(inp.value);
        const digits = id === "cmpT" ? 1 : 2;
        const unit = id === "cmpT" ? " h" : " h⁻¹";
        out.textContent = `${fmt(val, digits)}${unit}`;
      }
    });
  };

  const render = () => {
    syncOutputs();
    const sim = simulate();
    const t = num(value(root, "cmpT"), 1.2);

    const maxC = Math.max(1, ...sim.c.map((p) => p[1]));
    chart(root.querySelector("#cmpChart"), (ctx, W, H) => {
      plot(ctx, W, H, {
        x: { min: 0, max: 24, label: "Time (h)" },
        y: { min: 0, max: maxC * 1.15, label: "Concentration (mg/L)" },
        vbands: [{ x0: 0, x1: clamp(4 / Math.max(sim.alpha, 0.001), 0, 24), color: "rgba(192,132,252,0.05)" }],
        vlines: [{ x: t, color: "rgba(251,191,36,0.55)", dash: [4, 4], width: 1.2 }],
        series: [
          { points: sim.c, color: "#ed456f", width: 2.2, fill: "rgba(237, 69, 111,0.14)" },
          { points: sim.periph, color: "#818cf8", width: 1.6, dash: [5, 4] },
        ],
        markers: [{ x: t, y: sim.at(t).a1 / sim.V1, color: "#fcd34d" }],
      });
    });

    drawTanks(sim);

    const modeLabel = mode === "2" ? "Two-compartment" : "One-compartment";
    const tHalfAlpha = LN2 / Math.max(sim.alpha, 0.0001);
    const tHalfBeta = LN2 / Math.max(sim.beta, 0.0001);
    const items = [
      { k: "Model", v: mode === "2" ? "2-comp" : "1-comp" },
      { k: "α half-life", v: fmt(tHalfAlpha, 2), unit: "h", tone: "warn" },
      { k: "β half-life", v: fmt(tHalfBeta, 1), unit: "h" },
      { k: "AUC∞", v: fmt(sim.D / (sim.V1 * sim.k10), 0), unit: "mg·h/L" },
      { k: "Vd,ss", v: fmt(sim.vdss, 1), unit: "L" },
      { k: "Cl", v: fmt(sim.V1 * sim.k10, 2), unit: "L/h" },
      { k: "MRT", v: fmt(sim.mrt, 1), unit: "h" },
      { k: "Tissue at t", v: fmt(sim.at(t).a2, 0), unit: "mg" },
    ];
    const cmpStatsEl = root.querySelector("#cmpStats");
    if (cmpStatsEl) {
      cmpStatsEl.innerHTML = stats(items) + `<p class="note">${modeLabel} kinetics: after the rapid α (distribution) phase, the slope settles to β — the terminal elimination rate that actually governs dosing interval. Vd,ss is larger than V₁ because drug also occupies tissue.</p>`;
    }

    const k12El = root.querySelector("#cmpK12");
    const k21El = root.querySelector("#cmpK21");
    if (k12El) k12El.disabled = (mode === "1");
    if (k21El) k21El.disabled = (mode === "1");
  };

  const cmpCard = root.querySelector("#cmpStructCard");
  let activeCmpDrug = CMP_PRESETS.vancomycin;

  const updateCmpCard = (drug) => {
    if (!cmpCard) return;
    cmpCard.innerHTML = renderStructureCard(drug, { note: drug.note });
  };

  root.querySelector("#cmpPreset")?.addEventListener("change", (e) => {
    const k = e.target.value;
    if (CMP_PRESETS[k]) {
      const d = CMP_PRESETS[k];
      activeCmpDrug = d;
      const dEl = root.querySelector("#cmpDose");
      const vEl = root.querySelector("#cmpV1");
      const k10El = root.querySelector("#cmpK10");
      const k12El = root.querySelector("#cmpK12");
      const k21El = root.querySelector("#cmpK21");
      if (dEl) dEl.value = d.dose;
      if (vEl) vEl.value = d.v1;
      if (k10El) { k10El.value = d.k10; const out = root.querySelector("#cmpK10-out"); if (out) out.textContent = `${d.k10} h⁻¹`; }
      if (k12El) { k12El.value = d.k12; const out = root.querySelector("#cmpK12-out"); if (out) out.textContent = `${d.k12} h⁻¹`; }
      if (k21El) { k21El.value = d.k21; const out = root.querySelector("#cmpK21-out"); if (out) out.textContent = `${d.k21} h⁻¹`; }
      updateCmpCard(d);
      render();
    }
  });

  bindStructureUpload(root, "cmpStruct", (enriched) => {
    const key = enriched.key;
    if (key && CMP_PRESETS[key]) {
      const sel = root.querySelector("#cmpPreset");
      if (sel) { sel.value = key; sel.dispatchEvent(new Event("change")); }
    } else {
      activeCmpDrug = {
        name: enriched.name || "Custom Ingested Molecule",
        brand: enriched.brand || "Uploaded Structure",
        formula: enriched.formula,
        mw: enriched.mw,
        cid: enriched.cid,
        smiles: enriched.smiles,
        dose: num(value(root, "cmpDose"), 500),
        v1: num(value(root, "cmpV1"), 12),
        k10: num(value(root, "cmpK10"), 0.15),
        k12: num(value(root, "cmpK12"), 0.85),
        k21: num(value(root, "cmpK21"), 0.35),
        note: `Ingested active substance. Compartment kinetics can be simulated interactively.`,
      };
      const sel = root.querySelector("#cmpPreset");
      if (sel) sel.value = "custom";
      updateCmpCard(activeCmpDrug);
      render();
    }
  });

  bindSegmented(root, "cmpMode", (v) => {
    mode = String(v).startsWith("1") ? "1" : "2";
    render();
  });
  ["cmpDose", "cmpV1", "cmpK10", "cmpK12", "cmpK21", "cmpT", "cmpCustomCl", "cmpCustomV2", "cmpCustomInfusion"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) el.addEventListener("input", render);
  });

  updateCmpCard(activeCmpDrug);
  render();
}

/* ================================================================== */


/* ================================================================== */
import { swissAdmeTool, CHEMICAL_LIBRARIES, computeSwissADME } from "../engine/swissadme.js";
export { CHEMICAL_LIBRARIES, computeSwissADME };

export default [
  {
    id: "pk-swissadme",
    cat: "pk",
    icon: "🔬",
    title: "ADME & Chemical Libraries Profiler",
    blurb:
      "Physicochemical properties, Lipinski/Ghose/Veber/Egan/Muegge druglikeness filters, BOILED-Egg HIA/BBB model, CYP450 isozymes, and cross-references to PubChem, DrugBank, and ChEMBL.",
    keywords: "swissadme adme lipinski ghose veber egan muegge boiled egg cyp450 pubchem drugbank chembl tpsa logp",
    render: swissAdmeTool,
  },
  {
    id: "pk-half-life",
    cat: "pk",
    icon: "📉",
    title: "Half-life & decay visualiser",
    blurb:
      "Multi-dose plasma curves with organ-function and age modifiers, Cmax/Cmin, AUC, accumulation and a live therapeutic window.",
    keywords: "pharmacokinetics ADME clearance ke Vd bioavailability steady state trough peak",
    render: halfLife,
  },
  {
    id: "pk-first-pass",
    cat: "pk",
    icon: "🫀",
    title: "First-pass effect journey",
    blurb:
      "Animated oral-to-systemic transit: absorption, enterocyte metabolism, portal vein and hepatic extraction, with the F = Fa(1−Eg)(1−Eh) waterfall.",
    keywords: "bioavailability gut wall portal liver extraction metabolism presystemic",
    render: firstPass,
  },
  {
    id: "pk-cyp",
    cat: "pk",
    icon: "⚗️",
    title: "CYP inhibition & induction simulator",
    blurb:
      "Pick a victim and a perpetrator: watch enzyme activity, AUC ratio and a 14-day exposure curve, including the prodrug inversion.",
    keywords: "cyp3a4 cyp2c9 cyp2c19 cyp2d6 cyp1a2 ketoconazole rifampin interaction inducer inhibitor",
    render: cypInteraction,
  },
  {
    id: "pk-compartments",
    cat: "pk",
    icon: "🛢️",
    title: "Compartment model simulator",
    blurb:
      "Two-tank fluid model of drug distribution: tune k₁₀/k₁₂/k₂₁ and watch α and β half-lives, Vd,ss and tissue loading.",
    keywords: "two compartment distribution alpha beta vdss clearance redistribution",
    render: compartments,
  },
];
