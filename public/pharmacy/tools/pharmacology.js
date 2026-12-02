/**
 * 02 — Pharmacology & molecular mechanisms
 * Receptor binding, signalling cascades, structure-activity relationships.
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
  verdict,
  fmt,
  clamp,
  num,
  segmented,
  bindSegmented,
  svg,
  arrowDefs,
  esc,
} from "../ui.js";

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";

const LN2 = Math.log(2);

/* ================================================================== */
/* 1. Receptor–ligand binding                                          */
/* ================================================================== */

const LIGANDS = {
  epinephrine: {
    name: "Epinephrine (Full Agonist)",
    kd: 0.15,
    emax: 1.0,
    color: "#34d399",
    shape: "●",
    text: "Endogenous catecholamine agonist targeting α/β-adrenergic GPCRs (α = 1.0, Kd = 0.15 µM). Full intrinsic efficacy.",
    cid: 5816,
    formula: "C9H13NO3",
    mw: 183.2,
    smiles: "CNC[C@H](c1ccc(c(c1)O)O)O",
  },
  salbutamol: {
    name: "Salbutamol / Albuterol (Partial Agonist)",
    kd: 0.65,
    emax: 0.60,
    color: "#fbbf24",
    shape: "◐",
    text: "Selective β₂-adrenergic partial agonist (α = 0.60, Kd = 0.65 µM). Submaximal bronchodilator stimulus.",
    cid: 2083,
    formula: "C13H21NO3",
    mw: 239.31,
    smiles: "CC(C)(C)NCC(c1ccc(c(c1)CO)O)O",
  },
  propranolol: {
    name: "Propranolol (Competitive Antagonist)",
    kd: 0.08,
    emax: 0,
    color: "#fb7185",
    shape: "▲",
    text: "Non-selective β-blocker; high orthosteric affinity (Kd = 0.08 µM) and zero intrinsic efficacy (α = 0).",
    cid: 4946,
    formula: "C16H21NO2",
    mw: 259.34,
    smiles: "CC(C)NCC(COc1cccc2ccccc12)O",
  },
  naloxone: {
    name: "Naloxone (Competitive Antagonist)",
    kd: 0.02,
    emax: 0,
    color: "#f43f5e",
    shape: "▲",
    text: "Pure competitive μ-opioid receptor antagonist (Kd = 0.02 µM, α = 0). Displaces opioids rapidly.",
    cid: 5284596,
    formula: "C19H21NO4",
    mw: 327.37,
    smiles: "C=CCN1CCC23C4C(=O)CCC2(C1Cc5ccc(c34)O)O",
  },
  agonist: {
    name: "Full agonist (Benchmark)",
    kd: 0.6,
    emax: 1.0,
    color: "#34d399",
    shape: "●",
    text: "Binds the orthosteric site and stabilises the active conformation — full intrinsic efficacy (α = 1).",
  },
  partial: {
    name: "Partial agonist (Benchmark)",
    kd: 0.6,
    emax: 0.45,
    color: "#fbbf24",
    shape: "◐",
    text: "Occupies the same site but produces a submaximal response even at full occupancy (α ≈ 0.45).",
  },
  antagonist: {
    name: "Competitive antagonist (Benchmark)",
    kd: 0.25,
    emax: 0,
    color: "#fb7185",
    shape: "▲",
    text: "Binds with high affinity and zero efficacy — shifts the agonist curve right without lowering the maximum.",
  },
  inverse: {
    name: "Inverse agonist (Benchmark)",
    kd: 0.5,
    emax: -0.5,
    color: "#c084fc",
    shape: "▼",
    text: "Prefers the inactive receptor state and suppresses constitutive activity below basal tone.",
  },
  custom: {
    name: "Pure Custom / Ingested Molecule",
    kd: 0.4,
    emax: 0.75,
    color: "#38bdf8",
    shape: "◆",
    text: "Fully customizable candidate molecule with user-calibrated Kd and intrinsic efficacy.",
  },
};

function receptorBinding(root) {
  let activeLigandEntity = LIGANDS.epinephrine;

  root.innerHTML = `<div class="layout-2">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Ligand Selection &amp; Molecular Ingestion</h2></div>
        ${selectField("rbLigand", "Select or Drag a ligand", Object.entries(LIGANDS).map(([k, v]) => ({ value: k, label: v.name })), { value: "epinephrine" })}
        ${renderStructureUploadBar("rbStruct", { label: "Ingest Ligand Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Ligand Presets" })}
        <div id="rbStructCard" style="margin-top:8px"></div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid #1e293b">
          ${rangeField("rbConc", "Ligand concentration [L]", { min: 0.01, max: 20, step: 0.01, value: 1, unit: " µM", digits: 2 })}
          ${rangeField("rbReceptors", "Receptor density", { min: 20, max: 100, step: 1, value: 100, unit: "%", digits: 0 })}
        </div>
        <div id="rbCustomFields" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:600;margin-bottom:6px">Pure Custom Molecule Parameters</div>
          ${numberField("rbCustomKd", "Custom Kd", { value: 0.4, min: 0.001, max: 100, step: 0.01, unit: "µM" })}
          ${numberField("rbCustomEmax", "Custom Intrinsic Efficacy (α)", { value: 0.75, min: -1.0, max: 1.5, step: 0.05, unit: "α" })}
        </div>
        <div class="field">
          <div class="field-label">Occupancy</div>
          <div style="height:12px;border-radius: 0;background:#0a1322;overflow:hidden;border:1px solid #17233a">
            <div id="rbOccBar" style="height:100%;background:linear-gradient(90deg,#b02546,#34d399);border-radius: 0;transition:width .18s"></div>
          </div>
          <div class="sub" id="rbOccLabel">θ = [L] / ([L] + Kd)</div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Ligand tray</h2></div>
        <div id="rbTray" class="stack" style="gap:8px"></div>
        <p class="note">Drag a ligand onto the receptor, or click it to select.</p>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Receptor &amp; signalling</h2><span class="hint">GPCR → adenylyl cyclase → cAMP</span></div>
        <div id="rbScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Concentration–response</h2></div>
        <canvas class="chart" id="rbChart"></canvas>
        <div id="rbStats" style="margin-top:10px"></div>
        <div id="rbVerdict" style="margin-top:10px"></div>
        <p class="note" id="rbNote"></p>
      </div>
    </div>
  </div>`;

  let selected = "agonist";
  let dropped = false;

  const trayMarkup = () =>
    Object.entries(LIGANDS)
      .map(
        ([k, l]) => `<div class="chip ${k === selected ? "cyan" : "gray"}" data-lig="${k}" draggable="true"
          style="cursor:grab;justify-content:space-between;padding:9px 11px;font-size:11.5px;border-radius: 0">
          <span>${l.shape} ${l.name}</span>
          <span class="mono" style="opacity:.7">Kd ${l.kd} µM</span>
        </div>`
      )
      .join("");

  const sceneMarkup = (occ, lig) => {
    const occupied = occ > 0.06;
    const signal = lig.emax * occ;
    const camp = clamp(0.5 + signal * 0.5, 0, 1);
    return svg(
      `${arrowDefs("rbArr", "#4a4a4a")}
      <rect x="18" y="20" width="150" height="150" rx="0" fill="rgba(237, 69, 111,0.05)" stroke="rgba(237, 69, 111,0.22)"/>
      <text x="93" y="38" text-anchor="middle" font-size="9" fill="#ff9db2">extracellular</text>
      <path d="M 56 62 C 56 96 130 96 130 62" fill="none" stroke="#3b82f6" stroke-width="3" opacity=".7"/>
      <path d="M 56 62 C 56 40 130 40 130 62" fill="none" stroke="#60a5fa" stroke-width="3"/>
      <path d="M 74 96 C 74 122 112 122 112 96" fill="none" stroke="#3b82f6" stroke-width="3" opacity=".55"/>
      <text x="93" y="164" text-anchor="middle" font-size="8.5" fill="#8a8a8a">7TM receptor</text>
      ${
        occupied
          ? `<circle cx="93" cy="52" r="9" fill="${lig.color}" opacity="0.95">
               <animate attributeName="r" values="8.5;11;8.5" dur="1.8s" repeatCount="indefinite"/>
             </circle>
             <circle cx="93" cy="52" r="15" fill="none" stroke="${lig.color}" stroke-opacity="0.35"/>
             <text x="93" y="28" text-anchor="middle" font-size="8" fill="${lig.color}">bound</text>`
          : `<circle cx="93" cy="52" r="10" fill="none" stroke="#3f5578" stroke-dasharray="3 3"/>
             <text x="93" y="30" text-anchor="middle" font-size="8" fill="#7a7a7a">empty site</text>`
      }

      <path d="M 168 95 L 210 95" stroke="#4a4a4a" stroke-width="1.6" marker-end="url(#rbArr)"/>
      <text x="189" y="86" text-anchor="middle" font-size="7.5" fill="#8a8a8a">Gαs</text>

      <rect x="212" y="58" width="104" height="74" rx="0" fill="rgba(237, 69, 111,0.08)" stroke="rgba(237, 69, 111,0.35)"/>
      <text x="264" y="86" text-anchor="middle" font-size="8.5" fill="#c7d2fe">adenylyl</text>
      <text x="264" y="98" text-anchor="middle" font-size="8.5" fill="#c7d2fe">cyclase</text>
      <text x="264" y="118" text-anchor="middle" font-size="10" fill="${lig.color}" font-family="monospace">${fmt(occ * 100, 0)}%</text>

      <path d="M 318 95 L 360 95" stroke="#4a4a4a" stroke-width="1.6" marker-end="url(#rbArr)"/>
      <text x="339" y="86" text-anchor="middle" font-size="7.5" fill="#8a8a8a">ATP→cAMP</text>

      <rect x="362" y="34" width="86" height="122" rx="0" fill="#081020" stroke="#25405c"/>
      <rect x="364.5" y="${154 - 116 * camp}" width="81" height="${116 * camp}" rx="7" fill="rgba(52,211,153,0.35)"/>
      <text x="405" y="26" text-anchor="middle" font-size="8.5" fill="#6ee7b7">cAMP</text>

      <path d="M 450 95 L 492 95" stroke="#4a4a4a" stroke-width="1.6" marker-end="url(#rbArr)"/>
      <text x="471" y="86" text-anchor="middle" font-size="7.5" fill="#8a8a8a">PKA</text>

      <rect x="494" y="62" width="96" height="66" rx="0" fill="rgba(52,211,153,0.07)" stroke="rgba(52,211,153,0.3)"/>
      <text x="542" y="86" text-anchor="middle" font-size="8.5" fill="#a7f3d0">cellular</text>
      <text x="542" y="98" text-anchor="middle" font-size="8.5" fill="#a7f3d0">response</text>
      <text x="542" y="118" text-anchor="middle" font-size="11" fill="${lig.color}" font-family="monospace">${signal >= 0 ? "+" : ""}${fmt(signal * 100, 0)}%</text>

      <line x1="18" y1="190" x2="600" y2="190" stroke="rgba(148,163,184,0.12)"/>
      <text x="18" y="208" font-size="8.5" fill="#8a8a8a">
        ${lig.name} · Kd ${lig.kd} µM · α = ${lig.emax}
      </text>
      <text x="600" y="208" text-anchor="end" font-size="8.5" fill="#8a8a8a">basal tone = 50%</text>`,
      610,
      218
    );
  };

  const render = () => {
    if (selected === "custom") {
      LIGANDS.custom.kd = Math.max(0.001, num(value(root, "rbCustomKd"), 0.4));
      LIGANDS.custom.emax = num(value(root, "rbCustomEmax"), 0.75);
    }
    const customPanel = root.querySelector("#rbCustomFields");
    if (customPanel) customPanel.style.display = selected === "custom" ? "block" : "none";

    const lig = LIGANDS[selected] || LIGANDS.agonist;
    const conc = num(value(root, "rbConc"), 1);
    const density = num(value(root, "rbReceptors"), 100) / 100;
    const occ = conc / (conc + lig.kd);
    const response = lig.emax * occ * density;

    root.querySelector("#rbTray").innerHTML = trayMarkup();
    root.querySelector("#rbOccBar").style.width = `${occ * 100}%`;
    root.querySelector("#rbOccLabel").textContent = `θ = ${fmt(conc, 2)} / (${fmt(conc, 2)} + ${lig.kd}) = ${fmt(occ * 100, 1)}% occupied`;
    root.querySelector("#rbScene").innerHTML = sceneMarkup(occ, lig);

    // concentration-response for all four ligand classes
    const curves = Object.entries(LIGANDS).map(([k, l]) => {
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const c = Math.pow(10, -2 + (i / 120) * 3.3); // 0.01 → 20 µM
        pts.push([c, l.emax * (c / (c + l.kd)) * density]);
      }
      return { points: pts, color: l.color, width: k === selected ? 2.6 : 1.1, dash: k === selected ? undefined : [3, 4] };
    });

    chart(root.querySelector("#rbChart"), (ctx, W, H) => {
      plot(ctx, W, H, {
        x: { min: 0.01, max: 20, label: "Ligand concentration (µM)" },
        y: { min: -0.6, max: 1.1, label: "Fractional response" },
        hlines: [
          { y: 0, color: "rgba(148,163,184,0.4)", dash: [3, 4] },
          { y: 0.5, color: "rgba(52,211,153,0.35)", dash: [2, 5], label: "EC₅₀" },
        ],
        series: curves,
        markers: [{ x: conc, y: response, color: "#fcd34d", label: "now" }],
      });
    });

    root.querySelector("#rbStats").innerHTML = stats([
      { k: "Occupancy θ", v: fmt(occ * 100, 1), unit: "%" },
      { k: "Response", v: fmt(response * 100, 1), unit: "%" },
      { k: "Intrinsic efficacy α", v: fmt(lig.emax, 2) },
      { k: "Kd", v: fmt(lig.kd, 2), unit: "µM" },
      { k: "Spare receptors", v: fmt(clamp(1 - occ, 0, 1) * 100, 0), unit: "%" },
    ]);

    let tone = "info";
    let label = "Receptor occupied — active signalling";
    let text = `${lig.name} at ${fmt(conc, 2)} µM gives ${fmt(occ * 100, 0)}% occupancy and ${fmt(response * 100, 0)}% of maximal tissue response.`;
    if (lig.emax === 0) {
      tone = "warn";
      label = "Blockade, zero efficacy";
      text = `${fmt(occ * 100, 0)}% of receptors are silenced — an agonist must now compete for the remaining sites.`;
    } else if (lig.emax < 0) {
      tone = "bad";
      label = "Inverse agonism";
      text = `Constitutive activity is suppressed to ${fmt(response * 100, 0)}% — below the basal tone of an unoccupied receptor.`;
    } else if (lig.emax < 0.6) {
      tone = "warn";
      label = "Partial efficacy ceiling";
      text = `Even at saturating concentration this ligand cannot exceed ${fmt(lig.emax * 100, 0)}% of the full agonist response.`;
    }
    root.querySelector("#rbVerdict").innerHTML = verdict(tone, label, text);
    root.querySelector("#rbNote").innerHTML =
      lig.text +
      ` <br><br>Occupancy follows θ = [L]/([L] + Kd): affinity sets how much of the receptor pool is filled, intrinsic efficacy sets how loudly each filled receptor shouts. ` +
      `Receptor reserve explains why a maximal response can occur at low occupancy.`;
  };

  const wireTray = () => {
    const tray = root.querySelector("#rbTray");
    tray.querySelectorAll("[data-lig]").forEach((chip) => {
      chip.addEventListener("click", () => {
        selected = chip.dataset.lig;
        root.querySelector("#rbLigand").value = selected;
        render();
      });
      chip.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", chip.dataset.lig);
        e.dataTransfer.effectAllowed = "copy";
      });
    });
  };

  const sceneHost = root.querySelector("#rbScene");
  sceneHost.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    sceneHost.classList.add("dropzone-over");
  });
  sceneHost.addEventListener("dragleave", () => sceneHost.classList.remove("dropzone-over"));
  sceneHost.addEventListener("drop", (e) => {
    e.preventDefault();
    sceneHost.classList.remove("dropzone-over");
    const k = e.dataTransfer.getData("text/plain");
    if (LIGANDS[k]) {
      selected = k;
      root.querySelector("#rbLigand").value = k;
      dropped = true;
      render();
      wireTray();
    }
  });

  // rewire tray after every innerHTML swap
  const origRender = render;
  const renderWithTray = () => {
    origRender();
    wireTray();
  };

  const updateLigandCard = (lig) => {
    activeLigandEntity = lig;
    const cardEl = root.querySelector("#rbStructCard");
    if (cardEl) {
      if (lig.smiles || lig.cid) {
        cardEl.innerHTML = renderStructureCard(lig);
      } else {
        cardEl.innerHTML = "";
      }
    }
  };

  root.querySelector("#rbLigand").addEventListener("change", () => {
    selected = value(root, "rbLigand");
    const lig = LIGANDS[selected];
    if (lig) updateLigandCard(lig);
    renderWithTray();
  });
  root.querySelectorAll("#rbConc, #rbReceptors, #rbCustomKd, #rbCustomEmax").forEach((el) => el.addEventListener("input", renderWithTray));

  bindStructureUpload(root, "rbStruct", (enriched) => {
    LIGANDS.custom = {
      name: enriched.name || "Custom Ingested Ligand",
      kd: 0.35,
      emax: 0.80,
      color: "#38bdf8",
      shape: "◆",
      text: `Ingested molecular entity (${enriched.formula || "Structure Ingested"}, MW: ${enriched.mw || "N/A"} g/mol). Intrinsic efficacy calibrated.`,
      cid: enriched.cid,
      formula: enriched.formula,
      mw: enriched.mw,
      smiles: enriched.smiles,
    };
    selected = "custom";
    const ligEl = root.querySelector("#rbLigand");
    if (ligEl) ligEl.value = "custom";
    updateLigandCard(LIGANDS.custom);
    renderWithTray();
  });

  updateLigandCard(activeLigandEntity);
  renderWithTray();
}

/* ================================================================== */
/* 2. Biochemical cascade timeline                                     */
/* ================================================================== */

const CASCADES = {
  insulin: {
    name: "Insulin → GLUT-4 translocation",
    drug: "Insulin / insulin analogues",
    disease: "Type 2 diabetes",
    outcome: "Glucose uptake into muscle and adipose tissue ↑",
    steps: [
      { t: "0 s", title: "Insulin binds insulin receptor (IR)", body: "The α-subunits of the tetrameric receptor capture insulin; the β-subunit autophosphorylates on tyrosine residues." },
      { t: "~10 s", title: "IRS-1/2 phosphorylation", body: "Insulin receptor substrate proteins dock onto phosphotyrosines and are phosphorylated, creating SH2 docking sites." },
      { t: "~30 s", title: "PI3K → PIP₃", body: "PI3K converts PIP₂ to PIP₃ at the membrane, recruiting PDK1 and Akt via their pleckstrin-homology domains." },
      { t: "~1 min", title: "Akt activation", body: "PDK1 and mTORC2 phosphorylate Akt at Thr308 and Ser473 — the central metabolic switch." },
      { t: "~2 min", title: "AS160 inhibition", body: "Akt phosphorylates AS160, relieving its Rab-GAP activity so Rab8/10 stay GTP-bound." },
      { t: "~5 min", title: "GLUT-4 vesicle exocytosis", body: "GLUT-4 storage vesicles traffic to and fuse with the plasma membrane, inserting glucose transporters." },
      { t: "minutes–hours", title: "Glucose influx", body: "Muscle and fat take up glucose down its gradient; hepatic gluconeogenesis is simultaneously suppressed." },
    ],
  },
  beta2: {
    name: "β₂-agonist → cAMP → bronchodilation",
    drug: "Salbutamol / formoterol",
    disease: "Asthma, COPD",
    outcome: "Airway smooth-muscle relaxation",
    steps: [
      { t: "0 s", title: "β₂ receptor binding", body: "The agonist stabilises the active conformation of the Gs-coupled receptor." },
      { t: "~5 s", title: "Gαs exchanges GDP for GTP", body: "Gαs dissociates from Gβγ and diffuses along the membrane." },
      { t: "~15 s", title: "Adenylyl cyclase activation", body: "Gαs activates AC isoforms, converting ATP to 3′,5′-cyclic AMP." },
      { t: "~30 s", title: "PKA activation", body: "cAMP binds the regulatory subunits of PKA, releasing catalytic subunits." },
      { t: "~1 min", title: "Phosphorylation of targets", body: "PKA phosphorylates MLCK (reducing contraction), phospholamban and BK channels." },
      { t: "~2 min", title: "Smooth-muscle relaxation", body: "Reduced myosin light-chain phosphorylation plus K⁺ efflux hyperpolarisation relaxes the airway." },
      { t: "minutes", title: "Functional bronchodilation", body: "FEV₁ rises; tremor and tachycardia reflect β₂ actions in skeletal muscle and heart." },
    ],
  },
  raas: {
    name: "ACE inhibitor → RAAS suppression",
    drug: "Lisinopril / ramipril",
    disease: "Hypertension, heart failure",
    outcome: "Vasodilation, reduced aldosterone, lower preload/afterload",
    steps: [
      { t: "0 s", title: "ACE inhibition", body: "The drug chelates the zinc ion in angiotensin-converting enzyme's catalytic site." },
      { t: "seconds", title: "Angiotensin I accumulates", body: "The inactive decapeptide can no longer be cleaved to angiotensin II." },
      { t: "minutes", title: "AT₁ receptor stimulation falls", body: "Reduced angiotensin II removes Gq-mediated vasoconstriction and aldosterone drive." },
      { t: "minutes", title: "Bradykinin rises", body: "ACE also degrades bradykinin; its accumulation releases NO and prostacyclin — and causes cough." },
      { t: "hours", title: "Aldosterone falls", body: "Renal sodium and water retention decrease, lowering preload; potassium rises." },
      { t: "days", title: "Vascular remodelling", body: "Reduced smooth-muscle proliferation and fibrosis improve arterial compliance." },
      { t: "weeks", title: "Sustained blood-pressure control", body: "Persistent afterload reduction plus natriuresis lowers BP and improves cardiac output." },
    ],
  },
  statin: {
    name: "Statin → HMG-CoA reductase blockade",
    drug: "Atorvastatin / rosuvastatin",
    disease: "Hyperlipidaemia",
    outcome: "LDL-receptor upregulation, plasma LDL ↓",
    steps: [
      { t: "0 s", title: "Competitive inhibition of HMG-CoA reductase", body: "The statin's HMG-like moiety occupies the substrate site, blocking the rate-limiting step of cholesterol synthesis." },
      { t: "minutes", title: "Hepatic cholesterol falls", body: "Reduced de novo synthesis depletes the regulatory sterol pool in hepatocytes." },
      { t: "hours", title: "SREBP-2 activation", body: "Low sterols release SREBP-2 from SCAP/INSIG retention; it enters the nucleus." },
      { t: "hours–days", title: "LDL receptor transcription ↑", body: "More hepatic LDL-R is expressed on the sinusoidal surface." },
      { t: "days", title: "LDL clearance ↑", body: "Circulating LDL is endocytosed faster, lowering plasma LDL-C by 30–55%." },
      { t: "weeks", title: "Plaque stabilisation", body: "Pleiotropic effects — reduced inflammation and improved endothelial function — stabilise atheroma." },
      { t: "months", title: "Cardiovascular risk ↓", body: "Each 1 mmol/L LDL reduction corresponds to roughly a 22% drop in major vascular events." },
    ],
  },
};

function cascadeTool(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Pathway &amp; Trigger Drug</h2><span class="hint" id="casGeneBadge">Signaling Cascade</span></div>
        ${selectField("casPath", "Signalling cascade", [...Object.entries(CASCADES).map(([k, v]) => ({ value: k, label: v.name })), { value: "custom", label: "Pure Custom Pathway" }], { value: "insulin" })}
        <div id="casCustomWrap" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Cascade Pathway</div>
          <div class="field">
            <label for="casCustomName">Pathway Name</label>
            <input type="text" id="casCustomName" value="" placeholder="e.g. GLP-1R → PKA / Insulin Exocytosis" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="field">
              <label for="casCustomDrug">Trigger / Agonist</label>
              <input type="text" id="casCustomDrug" value="" placeholder="e.g. Semaglutide / Tirzepatide" />
            </div>
            <div class="field">
              <label for="casCustomTarget">Target Receptor / Effector</label>
              <input type="text" id="casCustomTarget" value="" placeholder="e.g. GLP-1 Receptor (GPCR-Gs)" />
            </div>
          </div>
          <div class="field" style="margin-top:6px">
            <label for="casCustomOutcome">Clinical Physiological Endpoint</label>
            <input type="text" id="casCustomOutcome" value="" placeholder="e.g. Glucose-dependent insulin release &amp; satiety induction" />
          </div>
        </div>
        <div id="casUploadBar" style="margin-top:8px">${renderStructureUploadBar("casStruct", { label: "Ingest Trigger Drug (.mol/.sdf/SMILES)", placeholder: "Upload trigger drug structure or enter SMILES...", showLibraryTab: false })}</div>
        <div id="casMolCard" style="margin-top:8px"></div>
        <div id="casMeta" style="margin-top:8px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Steps</h2><span class="hint" id="casProgress"></span></div>
        <div class="steps-list" id="casSteps"></div>
        <div class="tag-row" style="margin-top:12px">
          <button class="btn sm" id="casPlay" type="button">▶ Play cascade</button>
          <button class="btn sm" id="casReset" type="button">Reset</button>
        </div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Signal Amplification &amp; Kinetic Trajectory</h2><span class="hint">Log₁₀ Intracellular Cascade Multiplier</span></div>
        <canvas class="chart" id="casAmpCanvas" style="width:100%;height:190px;display:block"></canvas>
        <div id="casAmpLegend" class="tag-row" style="margin-top:8px;font-size:10.5px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Molecular timeline</h2></div>
        <div id="casScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Detail</h2><span class="hint" id="casTime"></span></div>
        <div id="casDetail"></div>
      </div>
      <!-- Professor's Pearls Panel -->
      <div class="panel" style="border-left:3px solid #38bdf8">
        <div class="panel-head">
          <h2>🎓 Professor's Clinical &amp; Academic Pearls</h2>
          <span class="hint">Amplification · Tachyphylaxis</span>
        </div>
        <div style="font-size:11.5px;line-height:1.55;color:#cbd5e1">
          <p style="margin-bottom:6px">
            <strong>Second Messenger Cascade Amplification:</strong> A single occupied GPCR recruits up to 100 G_α subunits. Each adenylyl cyclase enzyme synthesizes ~1,000 cAMP molecules per second, leading to a >10⁶-fold biological amplification at the substrate phosphorylation level.
          </p>
          <p style="margin-bottom:6px">
            <strong>Tachyphylaxis &amp; β-Arrestin Homologous Desensitization:</strong> Continuous high-dose agonist stimulation triggers G-protein receptor kinase (GRK2/3) phosphorylation of the C-terminal tail, recruiting β-arrestin-1/2. This sterically blocks further G-protein coupling and targets the receptor for clathrin-coated endocytosis (explaining rapid tolerance to bronchodilators in acute status asthmaticus).
          </p>
          <p style="margin:0">
            <strong>Biased Agonism (Functional Selectivity):</strong> Conformation-selective ligands preferentially direct signaling towards either G-protein-dependent therapeutic pathways or arrestin-mediated adverse pathways (e.g., biased μ-opioid ligands reducing respiratory depression while conserving analgesia).
          </p>
        </div>
      </div>
    </div>
  </div>`;

  let idx = 0;
  let timer = null;
  let customSmiles = "";
  let customDrugName = "";

  const cascade = () => {
    const selected = value(root, "casPath");
    if (selected === "custom") {
      const name = value(root, "casCustomName") || "Custom Signaling Pathway";
      const drug = customDrugName || value(root, "casCustomDrug") || "Investigational Agent";
      const target = value(root, "casCustomTarget") || "Target Receptor / Kinase";
      const outcome = value(root, "casCustomOutcome") || "Target Transcriptional & Functional Response";
      return {
        name,
        drug,
        smiles: customSmiles || "CC(=O)Nc1ccc(O)cc1",
        formula: "Custom",
        mw: 250.0,
        disease: "Custom Indication",
        outcome,
        steps: [
          { t: "0 s", title: `Ligand binding to ${target}`, body: `${drug} binds with high affinity to ${target}, initiating conformational state transition.` },
          { t: "200 ms", title: "Second messenger coupling", body: `G-protein nucleotide exchange or autophosphorylation occurs, elevating cytosolic second messengers.` },
          { t: "10 s", title: "Intermediate kinase cascade", body: "Sequential kinase activation amplifies the intracellular signaling magnitude by orders of magnitude." },
          { t: "minutes", title: "Effector phosphorylation", body: "Direct phosphorylation of functional transporter or metabolic enzyme modulates acute organ physiology." },
          { t: "hours", title: "Nuclear gene transcription", body: "Transcription factors bind promoter response elements to modify protein expression profile." },
          { t: "chronic", title: "Phenotypic physiological shift", body: outcome }
        ]
      };
    }
    const base = CASCADES[selected] || CASCADES.insulin;
    return {
      ...base,
      smiles: customSmiles || base.smiles || "CC(C)(C)NCC(c1ccc(c(c1)CO)O)O",
      drug: customDrugName || base.drug
    };
  };

  bindStructureUpload(root, "casStruct", (chem) => {
    if (chem && chem.smiles) {
      customSmiles = chem.smiles;
      customDrugName = chem.name || "Custom Trigger Ligand";
      renderMoleculeCard();
    }
  });

  function renderMoleculeCard() {
    const c = cascade();
    const smiles = customSmiles || c.smiles || "CC(C)(C)NCC(c1ccc(c(c1)CO)O)O";
    const name = customDrugName || c.drug || "Trigger Drug";
    const molCard = root.querySelector("#casMolCard");
    if (molCard) {
      molCard.innerHTML = renderStructureCard(
        {
          name,
          smiles,
          formula: c.formula,
          mw: c.mw,
          category: c.receptor || "Signaling Ligand",
          clinicalNote: c.summary || "Pharmacological trigger agent initiating intracellular cascade."
        },
        { note: "Cascade Initiating Agonist / Trigger Ligand" }
      );
    }
  }

  const renderAmplificationCanvas = () => {
    const canvas = root.querySelector("#casAmpCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = (rect.width || 420);
    const h = (rect.height || 190);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.resetTransform?.();
    ctx.scale?.(dpr, dpr);

    ctx.fillStyle = "#070c14";
    ctx.fillRect(0, 0, w, h);

    const padL = 42;
    const padR = 20;
    const padT = 20;
    const padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const c = cascade();
    const numSteps = c.steps.length;

    const baseAmpLogs = [0, Math.log10(15), Math.log10(180), Math.log10(2400), Math.log10(48000), 6.0];
    const maxLog = 6.0;
    const logVals = Array.from({ length: numSteps }, (_, i) => {
      if (numSteps <= 1) return 0;
      if (i === numSteps - 1) return maxLog;
      if (numSteps === baseAmpLogs.length) return baseAmpLogs[i];
      return (i / (numSteps - 1)) * maxLog;
    });

    ctx.strokeStyle = "#162338";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#64748b";
    ctx.font = "9.5px sans-serif";
    ctx.textAlign = "right";

    [0, 2, 4, 6].forEach((p) => {
      const y = padT + (1 - p / maxLog) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText("10^" + p, padL - 6, y + 3);
    });

    const getX = (i) => padL + (i / Math.max(1, numSteps - 1)) * plotW;
    const getY = (logVal) => padT + (1 - logVal / maxLog) * plotH;

    ctx.beginPath();
    ctx.moveTo(getX(0), padT + plotH);
    for (let i = 0; i < numSteps; i++) {
      ctx.lineTo(getX(i), getY(logVals[i]));
    }
    ctx.lineTo(getX(numSteps - 1), padT + plotH);
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
    ctx.fill();

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < numSteps; i++) {
      const x = getX(i);
      const y = getY(logVals[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    for (let i = 0; i < numSteps; i++) {
      const x = getX(i);
      const y = getY(logVals[i]);
      const isActive = i === idx;
      ctx.beginPath();
      ctx.arc(x, y, isActive ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? "#fbbf24" : (i <= idx ? "#38bdf8" : "#334155");
      ctx.fill();
      ctx.strokeStyle = isActive ? "#fff" : "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = isActive ? "#fbbf24" : "#64748b";
      ctx.font = isActive ? "bold 10px sans-serif" : "9px sans-serif";
      ctx.fillText("S" + (i + 1), x, h - padB + 14);
    }

    const legendEl = root.querySelector("#casAmpLegend");
    if (legendEl) {
      legendEl.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;color:#38bdf8">
          <span style="width:10px;height:2px;background:#38bdf8"></span> Intracellular Amplification (10⁶-fold)
        </span>
        <span style="display:inline-flex;align-items:center;gap:4px;color:#fbbf24">
          <span style="width:8px;height:8px;border-radius:50%;background:#fbbf24"></span> Active Step (Step ${idx + 1}: ${c.steps[idx]?.t || ""})
        </span>
      `;
    }
  };

  const wrapWords = (text, maxChars = 13, maxLines = 3) => {
    const words = text.split(/\s+/);
    const lines = [];
    let cur = "";
    for (const rawWord of words) {
      const w = rawWord.length > maxChars ? rawWord.slice(0, maxChars - 1) + "…" : rawWord;
      if ((cur + " " + w).trim().length <= maxChars) {
        cur = (cur + " " + w).trim();
      } else {
        if (cur) lines.push(cur);
        cur = w;
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  };

  const scene = () => {
    const c = cascade();
    const n = c.steps.length;
    const W = 720;
    const nodeW = 90;
    const nodeH = 82;
    const gap = (W - 40 - n * nodeW) / Math.max(1, n - 1);

    let s = `<svg viewBox="0 0 ${W} 120" class="timeline-svg" style="max-width:100%;height:auto">`;
    s += arrowDefs("casArr", "#3b4f70");
    for (let i = 0; i < n; i++) {
      const x = 20 + i * (nodeW + gap);
      const act = i <= idx;
      const isCur = i === idx;
      const fill = isCur ? "#0e2a3a" : act ? "#091724" : "#080c14";
      const stroke = isCur ? "#00c853" : act ? "#0284c7" : "#1e293b";
      s += `<rect x="${x}" y="10" width="${nodeW}" height="${nodeH}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="${isCur ? 2 : 1}" />`;
      s += `<text x="${x + 8}" y="24" fill="${isCur ? "#00c853" : "#667"}" font-size="9" font-family="monospace">[${c.steps[i].t}]</text>`;
      const lines = wrapWords(c.steps[i].title, 12, 3);
      lines.forEach((line, li) => {
        s += `<text x="${x + 8}" y="${40 + li * 14}" fill="${act ? "#e6f9ff" : "#556"}" font-size="10.5" font-weight="${isCur ? "bold" : "normal"}">${esc(line)}</text>`;
      });
      if (i < n - 1) {
        const ax = x + nodeW;
        const col = i < idx ? "#0284c7" : "#1e293b";
        s += `<line x1="${ax + 2}" y1="51" x2="${ax + gap - 6}" y2="51" stroke="${col}" stroke-width="2" marker-end="url(#casArr)" />`;
      }
    }
    s += `</svg>`;
    return s;
  };

  const render = () => {
    const c = cascade();
    root.querySelector("#casMeta").innerHTML = stats([
      { k: "Trigger drug", v: c.drug },
      { k: "Therapeutic area", v: c.disease },
      { k: "Endpoint", v: c.outcome },
    ]);
    const stepsHtml = c.steps
      .map(
        (st, i) =>
          `<div class="step-row ${i === idx ? "current" : i < idx ? "done" : ""}" data-step="${i}">
            <div class="step-time">${st.t}</div>
            <div class="step-title">${st.title}</div>
          </div>`
      )
      .join("");
    root.querySelector("#casSteps").innerHTML = stepsHtml;
    root.querySelectorAll(".step-row").forEach((el) =>
      el.addEventListener("click", () => {
        stop();
        idx = parseInt(el.dataset.step, 10);
        render();
      })
    );
    root.querySelector("#casScene").innerHTML = scene();
    const st = c.steps[idx];
    root.querySelector("#casTime").textContent = st.t;
    root.querySelector("#casDetail").innerHTML = `<div style="font-size:13px;font-weight:700;color:#e6f9ff;margin-bottom:6px">${st.title}</div>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#d4d4d4">${st.body}</p>
      <p class="note">${c.drug} acts upstream; this step is where the pharmacological effect becomes mechanical. ` +
      `${idx === c.steps.length - 1 ? "<b>Cascade complete — the clinical outcome appears here.</b>" : "Advance to the next node to see what happens downstream."}</p>`;
    root.querySelector("#casProgress").textContent = `${idx + 1} of ${c.steps.length}`;
    renderMoleculeCard();
    renderAmplificationCanvas();
  };

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const play = () => {
    stop();
    idx = 0;
    render();
    timer = setInterval(() => {
      if (idx >= cascade().steps.length - 1) {
        stop();
        return;
      }
      idx += 1;
      render();
    }, 950);
  };

  root.querySelector("#casPlay").addEventListener("click", play);
  root.querySelector("#casReset").addEventListener("click", () => {
    stop();
    idx = 0;
    render();
  });

  const pathSel = root.querySelector("#casPath");
  if (pathSel) {
    pathSel.addEventListener("change", (e) => {
      stop();
      idx = 0;
      customSmiles = "";
      customDrugName = "";
      const wrap = root.querySelector("#casCustomWrap");
      if (wrap) wrap.style.display = e.target.value === "custom" ? "block" : "none";
      render();
    });
  }

  ["#casCustomName", "#casCustomDrug", "#casCustomTarget", "#casCustomOutcome"].forEach((sel) => {
    root.querySelector(sel)?.addEventListener("input", () => {
      render();
    });
  });

  render();
}

/* ================================================================== */
/* 3. Structure–activity relationship toggles                          */
/* ================================================================== */

const SUBSTITUENTS = {
  Cl: { name: "Chloro", logP: 0.71, mw: 35.45, tpsa: 0, potency: 0.55, note: "Lipophilic, metabolically stable; ↑CNS penetration, ↑CYP oxidation at the ring." },
  CH3: { name: "Methyl", logP: 0.5, mw: 15.03, tpsa: 0, potency: 0.25, note: "Small lipophilic bulk; blocks metabolic soft spots but can slow clearance." },
  OH: { name: "Hydroxyl", logP: -0.67, mw: 17.01, tpsa: 20.2, potency: -0.15, note: "Hydrogen-bond donor — lowers logP, can add Phase II glucuronidation." },
  OCH3: { name: "Methoxy", logP: -0.02, mw: 31.03, tpsa: 9.2, potency: 0.3, note: "Modest lipophilicity with an acceptor; common in kinase inhibitors." },
  NH2: { name: "Amino", logP: -1.23, mw: 16.02, tpsa: 26.0, potency: -0.1, note: "Basic centre — ionised at pH 7.4, reduces passive permeability." },
  NO2: { name: "Nitro", logP: -0.28, mw: 46.01, tpsa: 45.8, potency: 0.65, note: "Strong electron withdrawal; can raise potency but also mutagenicity flags." },
  CF3: { name: "Trifluoromethyl", logP: 0.88, mw: 69.01, tpsa: 0, potency: 0.9, note: "Metabolically inert lipophilic group — increases potency and half-life." },
  F: { name: "Fluoro", logP: 0.14, mw: 19.0, tpsa: 0, potency: 0.35, note: "Blocks aromatic hydroxylation; small size preserves binding." },
};

function sarTool(root) {
  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Scaffold &amp; Molecular Lead Ingestion</h2></div>
        ${selectField(
          "sarScaffold",
          "Core structure",
          [
            { value: "benzamide", label: "Benzamide core" },
            { value: "salicylate", label: "Salicylate core" },
            { value: "sulfonamide", label: "Sulfonamide core" },
            { value: "custom", label: "Pure Custom Scaffold" },
          ],
          { value: "benzamide" }
        )}
        ${renderStructureUploadBar("sarStruct", { label: "Ingest Lead Molecule Structure (.mol/.sdf/SMILES)", libraryTabLabel: "SAR Presets" })}
        <div id="sarStructCard" style="margin-top:8px"></div>

        <div id="sarCustomWrap" style="display:none;margin-top:10px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Scaffold Parameters</div>
          <div class="field">
            <label for="sarCustomName">Scaffold name</label>
            <input type="text" id="sarCustomName" value="" placeholder="e.g. Quinoline Scaffold" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${numberField("sarCustomMw", "Base MW", { value: 145.2, min: 10, max: 2000, step: 0.1, unit: "Da" })}
            ${numberField("sarCustomLogP", "Base cLogP", { value: 1.4, min: -5, max: 10, step: 0.05, unit: "" })}
            ${numberField("sarCustomTpsa", "Base TPSA", { value: 38.5, min: 0, max: 500, step: 0.5, unit: "Å²" })}
            ${numberField("sarCustomPotency", "Base Potency", { value: 1.2, min: 0.01, max: 50, step: 0.05, unit: "×" })}
          </div>
        </div>
        <div class="field" style="margin-top:10px">
          <div class="field-label">Ring substituents</div>
          <div id="sarSubs" class="tag-row"></div>
          <div class="sub">Click a position to cycle: none → Cl → CH₃ → OH → OCH₃ → NH₂ → NO₂ → CF₃ → F</div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Predicted properties</h2></div>
        <div id="sarStats"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>2D structure</h2><span class="hint">click a substituent badge to remove it</span></div>
        <div id="sarScene"></div>
        <div id="sarLegend" class="tag-row" style="margin-top:8px"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Property radar &amp; interpretation</h2></div>
        <canvas class="chart chart-short" id="sarChart"></canvas>
        <div id="sarVerdict" style="margin-top:12px"></div>
        <p class="note" id="sarNote"></p>
      </div>
    </div>
  </div>`;

  const SCAFFOLDS = {
    benzamide: { baseLogP: 0.64, baseMw: 121.14, baseTpsa: 43.1, basePotency: 1.0, name: "Benzamide" },
    salicylate: { baseLogP: 1.19, baseMw: 138.12, baseTpsa: 57.5, basePotency: 0.85, name: "Salicylic acid" },
    sulfonamide: { baseLogP: 0.28, baseMw: 157.19, baseTpsa: 68.3, basePotency: 0.7, name: "Benzenesulfonamide" },
  };

  const subKeys = Object.keys(SUBSTITUENTS);
  let subs = {};

  const cycle = (pos) => {
    const cur = subs[pos];
    if (!cur) {
      subs[pos] = subKeys[0];
      return;
    }
    const next = subKeys.indexOf(cur) + 1;
    if (next >= subKeys.length) delete subs[pos];
    else subs[pos] = subKeys[next];
  };

  const getScaffold = () => {
    const scafKey = value(root, "sarScaffold");
    if (scafKey === "custom") {
      const customName = value(root, "sarCustomName") || "Custom Scaffold";
      const customMw = num(value(root, "sarCustomMw"), 145.2);
      const customLogP = num(value(root, "sarCustomLogP"), 1.4);
      const customTpsa = num(value(root, "sarCustomTpsa"), 38.5);
      const customPotency = num(value(root, "sarCustomPotency"), 1.2);
      return { baseLogP: customLogP, baseMw: customMw, baseTpsa: customTpsa, basePotency: customPotency, name: customName };
    }
    return SCAFFOLDS[scafKey] || SCAFFOLDS.benzamide;
  };

  const scene = () => {
    const pos = { 1: [254, 152], 2: [214, 88], 3: [140, 88], 4: [100, 152], 5: [140, 216], 6: [214, 216] };
    const cx = 254;
    const cy = 152;
    let s = arrowDefs("sarArr", "#3b4f70");
    s += `<rect x="18" y="18" width="664" height="268" rx="0" fill="rgba(17, 17, 17,0.5)" stroke="#262626"/>`;

    // ring
    const ringPts = [1, 2, 3, 4, 5, 6].map((p) => pos[p]);
    s += `<polygon points="${ringPts.map((p) => p.join(",")).join(" ")}" fill="rgba(56, 189, 248, 0.05)" stroke="#38bdf8" stroke-width="1.6"/>`;
    s += `<circle cx="177" cy="152" r="46" fill="none" stroke="rgba(56, 189, 248, 0.25)" stroke-dasharray="4 5"/>`;

    // scaffold anchor
    const scaf = getScaffold();
    s += `<path d="M ${cx} ${cy} L 320 152" stroke="#3f5578" stroke-width="1.6"/>
      <text x="324" y="156" font-size="10" fill="#a0a0a0">${esc(scaf.name)}</text>`;

    [1, 2, 3, 4, 5, 6].forEach((p) => {
      const [x, y] = pos[p];
      const key = subs[p];
      const bonded = key ? 1 : 0;
      const col = key ? "#38bdf8" : "#2b3c56";
      s += `<line x1="${cx + (x - cx) * 0.55}" y1="${cy + (y - cy) * 0.55}" x2="${x}" y2="${y}" stroke="${col}" stroke-width="${bonded ? 1.6 : 1}" opacity="${bonded ? 0.9 : 0.4}"/>`;
      if (key) {
        const sub = SUBSTITUENTS[key];
        const ox = x + (x - cx) * 0.45;
        const oy = y + (y - cy) * 0.45;
        s += `<circle cx="${ox}" cy="${oy}" r="17" fill="rgba(56, 189, 248, 0.15)" stroke="rgba(56, 189, 248, 0.7)" stroke-width="1.2"/>
          <text x="${ox}" y="${oy + 3.5}" text-anchor="middle" font-size="10" fill="#38bdf8" font-family="monospace">${key}</text>`;
      } else {
        s += `<circle cx="${x}" cy="${y}" r="9" fill="#081020" stroke="#3a3a3a" stroke-width="1"/>
          <text x="${x}" y="${y + 3}" text-anchor="middle" font-size="8" fill="#7a7a7a">${p}</text>`;
      }
    });

    // clickable zone labels
    [1, 2, 3, 4, 5, 6].forEach((p) => {
      const [x, y] = pos[p];
      s += `<circle cx="${x}" cy="${y}" r="24" fill="transparent" style="cursor:pointer" data-pos="${p}"/>`;
    });

    s += `<text x="20" y="40" font-size="8.5" fill="#7a7a7a">SUBSTITUENT MAP · ring positions 2–6 (click to add/cycle)</text>`;
    return svg(s, 700, 302);
  };

  const render = () => {
    const isCustom = value(root, "sarScaffold") === "custom";
    const customWrap = root.querySelector("#sarCustomWrap");
    if (customWrap) customWrap.style.display = isCustom ? "block" : "none";

    const sc = getScaffold();
    const entries = Object.entries(subs);
    let logP = sc.baseLogP;
    let mw = sc.baseMw;
    let tpsa = sc.baseTpsa;
    let potency = sc.basePotency;
    entries.forEach(([p, k]) => {
      const s = SUBSTITUENTS[k];
      logP += s.logP;
      mw += s.mw;
      tpsa += s.tpsa;
      potency += s.potency;
    });

    // Medicinal chemistry rules: Lipinski Rule of 5, Veber filter & Pfizer CNS MPO
    const baseHbd = sc.name === "Benzamide" ? 1 : sc.name === "Salicylic acid" ? 1 : sc.name === "Benzenesulfonamide" ? 1 : 0;
    const baseHba = sc.name === "Benzamide" ? 2 : sc.name === "Salicylic acid" ? 3 : sc.name === "Benzenesulfonamide" ? 3 : 1;
    const subHbd = entries.reduce((acc, [, k]) => acc + (k === "OH" ? 1 : k === "NH2" ? 2 : 0), 0);
    const subHba = entries.reduce((acc, [, k]) => acc + (k === "OH" || k === "OCH3" ? 1 : k === "NH2" ? 1 : k === "NO2" ? 2 : 0), 0);
    const totalHbd = baseHbd + subHbd;
    const totalHba = baseHba + subHba;

    let lipinskiViolations = 0;
    if (mw > 500) lipinskiViolations++;
    if (logP > 5.0) lipinskiViolations++;
    if (totalHbd > 5) lipinskiViolations++;
    if (totalHba > 10) lipinskiViolations++;

    const veberPass = tpsa <= 140;

    // Pfizer CNS MPO calculation (scale 0 - 4)
    const mpoLogP = logP >= 1.0 && logP <= 3.0 ? 1.0 : logP > 3.0 ? Math.max(0, 1 - (logP - 3.0) / 2.0) : Math.max(0, logP / 1.0);
    const mpoMw = mw <= 360 ? 1.0 : Math.max(0, 1 - (mw - 360) / 140);
    const mpoTpsa = tpsa >= 40 && tpsa <= 90 ? 1.0 : tpsa > 90 ? Math.max(0, 1 - (tpsa - 90) / 30) : Math.max(0, tpsa / 40);
    const mpoHbd = totalHbd <= 1 ? 1.0 : totalHbd === 2 ? 0.5 : 0.0;
    const cnsMpo = mpoLogP + mpoMw + mpoTpsa + mpoHbd;
    const cnsLikely = cnsMpo >= 3.0 && logP >= 1.0 && logP <= 3.5 && tpsa <= 90;

    const subsEl = root.querySelector("#sarSubs");
    if (subsEl) {
      subsEl.innerHTML = [2, 3, 4, 5, 6]
        .map(
          (p) =>
            `<button type="button" class="chip ${subs[p] ? "cyan" : "gray"}" data-subpos="${p}" style="cursor:pointer">
              ${p}′${subs[p] ? ` · ${subs[p]}` : " · empty"}
            </button>`
        )
        .join("") + (entries.length ? ` <button type="button" class="btn sm" id="sarClearSubs" style="margin-left:8px;padding:3px 9px;font-size:10px;background:#1e293b;border:1px solid #334155;color:#94a3b8">Clear all</button>` : "");
      root.querySelectorAll("[data-subpos]").forEach((b) =>
        b.addEventListener("click", () => {
          cycle(parseInt(b.dataset.subpos, 10));
          render();
        })
      );
      root.querySelector("#sarClearSubs")?.addEventListener("click", () => {
        subs = {};
        render();
      });
    }

    const sceneEl = root.querySelector("#sarScene");
    if (sceneEl) {
      sceneEl.innerHTML = scene();
      sceneEl.querySelectorAll("[data-pos]").forEach((el) =>
        el.addEventListener("click", () => {
          cycle(parseInt(el.dataset.pos, 10));
          render();
        })
      );
    }

    const legendEl = root.querySelector("#sarLegend");
    if (legendEl) {
      legendEl.innerHTML = entries.length
        ? entries
            .map(
              ([p, k]) =>
                `<span class="chip indigo" style="cursor:pointer" data-removesub="${p}" title="Click to remove">${p}′ ${SUBSTITUENTS[k].name} <span style="opacity:.6">ΔlogP ${SUBSTITUENTS[k].logP > 0 ? "+" : ""}${SUBSTITUENTS[k].logP}</span> ✕</span>`
            )
            .join("")
        : `<span style="color:#64748b;font-size:11px">Clean unsubstituted core scaffold. Click ring positions 2′–6′ or the 2D diagram above to attach functional groups.</span>`;
      root.querySelectorAll("[data-removesub]").forEach((el) => {
        el.addEventListener("click", () => {
          delete subs[parseInt(el.dataset.removesub, 10)];
          render();
        });
      });
    }

    const statsEl = root.querySelector("#sarStats");
    if (statsEl) {
      statsEl.innerHTML = stats([
        { k: "Mol. weight", v: fmt(mw, 1), unit: "Da", tone: mw > 500 ? "warn" : "" },
        { k: "cLogP", v: fmt(logP, 2), tone: logP > 5 ? "bad" : logP < 0 ? "warn" : "ok" },
        { k: "TPSA", v: fmt(tpsa, 1), unit: "Å²", tone: tpsa > 140 ? "warn" : "ok" },
        { k: "Lipinski Rule of 5", v: lipinskiViolations === 0 ? "Pass (0 viol.)" : `${lipinskiViolations} violation${lipinskiViolations > 1 ? "s" : ""}`, tone: lipinskiViolations > 1 ? "bad" : lipinskiViolations === 1 ? "warn" : "ok" },
        { k: "Veber Filter", v: veberPass ? "Pass (TPSA ≤ 140)" : "Fail (> 140 Å²)", tone: veberPass ? "ok" : "warn" },
        { k: "CNS MPO Score", v: `${fmt(cnsMpo, 1)} / 4.0`, tone: cnsLikely ? "ok" : "warn" },
        { k: "CNS Penetration", v: cnsLikely ? "Likely" : "Poor", tone: cnsLikely ? "ok" : "warn" },
        { k: "H-Bond Donors / Acc", v: `${totalHbd} / ${totalHba}` },
      ]);
    }

    // radar-ish bar chart
    const chartEl = root.querySelector("#sarChart");
    if (chartEl) {
      chartEl._chartKey = "";
      chart(chartEl, (ctx, W, H) => {
        const bars = [
          { label: "Lipophilicity", v: clamp((logP + 1) / 7, 0, 1), color: "#38bdf8" },
          { label: "Polar surface", v: clamp(tpsa / 140, 0, 1), color: "#c084fc" },
          { label: "Potency", v: clamp(potency / 3, 0, 1), color: "#34d399" },
          { label: "Size", v: clamp(mw / 600, 0, 1), color: "#fbbf24" },
          { label: "Permeability", v: clamp(1 - tpsa / 160, 0, 1), color: "#60a5fa" },
        ];
        ctx.save();
        ctx.font = '10px ui-monospace, Menlo, monospace';
        const padL = 96;
        const padR = 44;
        const bw = (W - padL - padR);
        bars.forEach((b, i) => {
          const y = 14 + i * ((H - 24) / bars.length);
          ctx.fillStyle = "#a0a0a0";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(b.label, 4, y + 8);
          ctx.fillStyle = "rgba(148,163,184,0.12)";
          ctx.fillRect(padL, y, bw, 13);
          ctx.fillStyle = b.color;
          ctx.fillRect(padL, y, Math.max(2, bw * b.v), 13);
          ctx.fillStyle = "#d9f6ff";
          ctx.textAlign = "right";
          ctx.fillText(`${Math.round(b.v * 100)}`, W - 4, y + 8);
        });
        ctx.restore();
      });
    }

    const worst = entries
      .map(([p, k]) => ({ p, ...SUBSTITUENTS[k] }))
      .sort((a, b) => Math.abs(b.potency) - Math.abs(a.potency))[0];

    const verdEl = root.querySelector("#sarVerdict");
    if (verdEl) {
      const tone = lipinskiViolations > 1 ? "bad" : lipinskiViolations === 1 ? "warn" : "good";
      const title = lipinskiViolations === 0
        ? "Lipinski & Veber Compliant (Drug-Like Space)"
        : lipinskiViolations === 1
        ? "Borderline Drug-Likeness (1 Lipinski Violation)"
        : `Non-Drug-Like Profile (${lipinskiViolations} Lipinski Violations)`;
      const desc = lipinskiViolations === 0
        ? `cLogP (${fmt(logP, 2)}), MW (${fmt(mw, 1)} Da), and TPSA (${fmt(tpsa, 0)} Å²) satisfy Lipinski's Rule of 5 and Veber criteria. Oral absorption is predicted favorable. ${cnsLikely ? "Pfizer CNS MPO score indicates favorable blood-brain barrier permeability." : "Polarity or MW restricts passive blood-brain barrier penetration."}`
        : `${mw > 500 ? "MW > 500 Da impedes transcellular epithelial flux. " : ""}${logP > 5.0 ? "cLogP > 5.0 drives high non-specific protein binding and metabolic clearance. " : ""}${!veberPass ? "TPSA > 140 Å² breaches Veber guideline for oral bioavailability. " : ""}`;
      verdEl.innerHTML = verdict(tone, title, desc);
    }
    const noteEl = root.querySelector("#sarNote");
    if (noteEl) {
      noteEl.innerHTML =
        (worst ? `<b>Dominant change:</b> ${worst.name} at position ${worst.p}. ${worst.note}<br><br>` : "") +
        `These are fragment-additivity estimates (roughly Wildman–Crippen logP increments), not quantum calculations. ` +
        `SAR is context-dependent: the same substituent can raise potency in one pocket and abolish it in another.`;
    }
  };

  root.querySelector("#sarScaffold")?.addEventListener("change", render);
  ["sarCustomName", "sarCustomMw", "sarCustomLogP", "sarCustomTpsa", "sarCustomPotency"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  });

  bindStructureUpload(root, "sarStruct", (enriched) => {
    const cardEl = root.querySelector("#sarStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    const scafSel = root.querySelector("#sarScaffold");
    if (scafSel) scafSel.value = "custom";
    const nameEl = root.querySelector("#sarCustomName");
    if (nameEl) nameEl.value = enriched.name || "Custom Scaffold";
    if (enriched.mw && root.querySelector("#sarCustomMw")) root.querySelector("#sarCustomMw").value = enriched.mw;
    if (enriched.logp && root.querySelector("#sarCustomLogP")) root.querySelector("#sarCustomLogP").value = enriched.logp;
    if (enriched.tpsa && root.querySelector("#sarCustomTpsa")) root.querySelector("#sarCustomTpsa").value = enriched.tpsa;
    render();
  });

  render();
}

/* ================================================================== */

export default [
  {
    id: "moa-receptor",
    cat: "moa",
    icon: "🎯",
    title: "Receptor–ligand binding lab",
    blurb:
      "Drag full, partial, inverse agonists or antagonists onto a GPCR and watch occupancy, cAMP and the downstream response change.",
    keywords: "agonist antagonist affinity kd efficacy occupancy gpcr camp pharmacology",
    render: receptorBinding,
  },
  {
    id: "moa-cascade",
    cat: "moa",
    icon: "⛓️",
    title: "Signalling cascade timeline",
    blurb:
      "Step through insulin/GLUT-4, β₂/cAMP, ACE/RAAS and statin/HMG-CoA pathways node by node with timing and mechanism.",
    keywords: "signal transduction insulin glut4 beta2 camp raas statin mechanism pathway",
    render: cascadeTool,
  },
  {
    id: "moa-sar",
    cat: "moa",
    icon: "🧩",
    title: "Structure–activity relationship toggles",
    blurb:
      "Click ring positions to add substituents and watch logP, TPSA, molecular weight, predicted potency and CNS penetration respond.",
    keywords: "sar logp tpsa lipinski substituent chemical structure potency",
    render: sarTool,
  },
];
