/**
 * 05 — Toxicology & emergency pharmacy
 * Antidote mapping dashboard and the Rumack–Matthew nomogram.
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

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";

/* ================================================================== */
/* 1. Antidote mapping dashboard                                       */
/* ================================================================== */

const TOXIDROMES = {
  opioid: "Opioid",
  cholinergic: "Cholinergic",
  anticholinergic: "Anticholinergic",
  sympathomimetic: "Sympathomimetic",
  sedative: "Sedative-hypnotic",
  serotonin: "Serotonergic",
};

const TOXINS = {
  opioid: {
    name: "Opioid overdose",
    toxidrome: "opioid",
    signs: "Pinpoint pupils · respiratory depression · obtundation",
    antidote: "Naloxone",
    dose: "0.04–0.4 mg IV/IM titrated every 2–3 min to restore respiration (not full consciousness). Infusion 2/3 of the arousal dose per hour for long-acting opioids.",
    mechanism: "Competitive µ-opioid receptor antagonism — displaces the agonist and reverses respiratory depression within 1–2 minutes.",
    caution: "Precipitates acute withdrawal in dependent patients (agitation, vomiting, pulmonary oedema). Duration is shorter than most opioids — expect re-sedation and monitor 4–6 h minimum.",
    color: "#ed456f",
  },
  benzo: {
    name: "Benzodiazepine overdose",
    toxidrome: "sedative",
    signs: "CNS depression · normal pupils · ataxia · respiratory depression (usually with co-ingestants)",
    antidote: "Flumazenil",
    dose: "0.2 mg IV over 30 s; repeat 0.3–0.5 mg to a maximum of 3 mg.",
    mechanism: "Competitive antagonist at the benzodiazepine site of the GABA-A receptor complex.",
    caution: "Contraindicated in mixed TCA overdose, chronic benzodiazepine use and seizure disorders — can trigger refractory seizures and withdrawal. Supportive care is usually enough.",
    color: "#c084fc",
  },
  apap: {
    name: "Paracetamol (acetaminophen)",
    toxidrome: null,
    signs: "Early: nausea/vomiting, often asymptomatic. Late (48–72 h): RUQ pain, jaundice, hepatic failure.",
    antidote: "N-acetylcysteine (NAC)",
    dose: "IV 21-h regimen: 150 mg/kg over 60 min → 50 mg/kg over 4 h → 100 mg/kg over 16 h. Oral: 140 mg/kg load then 70 mg/kg every 4 h × 17 doses.",
    mechanism: "Replenishes glutathione and acts as a direct substitute for NAPQI detoxification, sparing hepatocyte protein binding.",
    caution: "Most effective within 8 h of ingestion. Use the nomogram (see next tool) to decide. Continue NAC beyond 21 h if ALT is rising or INR is abnormal.",
    color: "#fbbf24",
  },
  op: {
    name: "Organophosphate / carbamate",
    toxidrome: "cholinergic",
    signs: "SLUDGE: salivation, lacrimation, urination, diarrhoea, GI cramps, emesis · bradycardia · miosis · bronchorrhoea · fasciculations",
    antidote: "Atropine + pralidoxime",
    dose: "Atropine 2 mg IV, double every 5 min until secretions clear and ventilation improves. Pralidoxime 30 mg/kg load over 30 min, then 8 mg/kg/h.",
    mechanism: "Atropine blocks muscarinic effects; pralidoxime reactivates acetylcholinesterase by removing the phosphate group before ageing occurs.",
    caution: "Atropine does not treat nicotinic effects (fasciculations, weakness). Decontaminate yourself and the patient first — rescuer poisoning is common.",
    color: "#fb7185",
  },
  iron: {
    name: "Iron overdose",
    toxidrome: null,
    signs: "Vomiting, GI bleeding, then a latent phase, then shock, metabolic acidosis and hepatic failure.",
    antidote: "Deferoxamine",
    dose: "15 mg/kg/h IV infusion; maximum 6–8 g/day. Continue until urine no longer turns 'vin rosé' and acidosis resolves.",
    mechanism: "Chelates free ferric iron into ferrioxamine, which is renally excreted.",
    caution: "Can cause hypotension and ARDS at high rates; infuse slowly. Use serum iron ≥500 µg/dL or clinically severe toxicity as the trigger.",
    color: "#fb923c",
  },
  warfarin: {
    name: "Warfarin / VKA overdose",
    toxidrome: null,
    signs: "Bleeding, bruising, elevated INR — may be asymptomatic if detected early.",
    antidote: "Vitamin K₁ ± 4-factor PCC",
    dose: "Vitamin K₁ 5–10 mg IV (slow). Major bleeding: 4-factor PCC 25–50 IU/kg based on INR and weight.",
    mechanism: "Vitamin K restores γ-carboxylation of factors II, VII, IX, X; PCC immediately replaces the depleted factors.",
    caution: "IV vitamin K can cause anaphylactoid reactions — give slowly. Do not give PCC without vitamin K, or the INR will rebound.",
    color: "#60a5fa",
  },
  heparin: {
    name: "Heparin overdose",
    toxidrome: null,
    signs: "Bleeding, elevated aPTT, heparin-induced thrombocytopenia if prolonged.",
    antidote: "Protamine sulfate",
    dose: "1 mg protamine per 100 units of heparin given in the previous 2–3 h (max 50 mg). Slow IV over 10 min.",
    mechanism: "Binds heparin electrostatically into an inactive complex.",
    caution: "Rapid infusion causes hypotension and histamine release; overdose can itself anticoagulate. Protamine has limited effect on fondaparinux.",
    color: "#34d399",
  },
  dabigatran: {
    name: "Dabigatran",
    toxidrome: null,
    signs: "Bleeding with prolonged dilute thrombin time / ecarin clotting time.",
    antidote: "Idarucizumab",
    dose: "5 g IV as two 2.5 g infusions.",
    mechanism: "Humanised monoclonal Fab fragment that binds dabigatran with ~350× the affinity of thrombin.",
    caution: "Reserved for life-threatening bleeding or emergency surgery. Dialysis also removes dabigatran.",
    color: "#818cf8",
  },
  digoxin: {
    name: "Digoxin toxicity",
    toxidrome: null,
    signs: "Nausea, visual halos (xanthopsia), confusion, bradyarrhythmias, bidirectional VT.",
    antidote: "Digoxin-specific Fab fragments",
    dose: "Empiric 10–20 vials; or vials = (serum level ng/mL × weight kg) / 100. One vial binds 0.5 mg digoxin.",
    mechanism: "Fab fragments bind digoxin in plasma and drag it out of tissue receptors.",
    caution: "Avoid calcium in digoxin toxicity. Hyperkalaemia >5.5 mmol/L is a marker of severe toxicity and may need treatment.",
    color: "#f472b6",
  },
  alcohol: {
    name: "Methanol / ethylene glycol",
    toxidrome: null,
    signs: "Osmolar gap, high anion gap metabolic acidosis, visual loss (methanol), oxalate crystals and renal failure (ethylene glycol).",
    antidote: "Fomepizole",
    dose: "15 mg/kg IV load, then 10 mg/kg every 12 h (increase frequency during dialysis).",
    mechanism: "Inhibits alcohol dehydrogenase, preventing formation of formate and glycolate.",
    caution: "Start empirically when the level is unavailable and acidosis is present. Add sodium bicarbonate and haemodialysis for severe acidosis.",
    color: "#ff9db2",
  },
  cyanide: {
    name: "Cyanide",
    toxidrome: null,
    signs: "Cellular hypoxia with normal PaO₂, lactic acidosis, cherry-red venous blood, seizures, cardiovascular collapse.",
    antidote: "Hydroxocobalamin",
    dose: "5 g IV over 15 min; may repeat 5 g.",
    mechanism: "Binds cyanide to form cyanocobalamin, restoring cytochrome c oxidase activity.",
    caution: "Interferes with colorimetric laboratory assays and causes red urine. Avoid nitrites if smoke inhalation with CO poisoning is possible.",
    color: "#fda4af",
  },
  co: {
    name: "Carbon monoxide",
    toxidrome: null,
    signs: "Headache, confusion, syncope, angina; cherry-red skin is a late and unreliable sign.",
    antidote: "100% oxygen ± hyperbaric oxygen",
    dose: "High-flow 100% oxygen via tight-fitting mask until COHb <5%; consider hyperbaric therapy for neuro deficits, syncope or pregnancy.",
    mechanism: "Displaces CO from haemoglobin and shortens the half-life from ~4 h to ~60–90 min.",
    caution: "Do not rely on pulse oximetry — it reads falsely normal. Treat seizures and acidosis concurrently.",
    color: "#9a9a9a",
  },
  betablocker: {
    name: "Beta-blocker overdose",
    toxidrome: null,
    signs: "Bradycardia, hypotension, hypoglycaemia, bronchospasm, seizures, cardiogenic shock.",
    antidote: "Glucagon + high-dose insulin",
    dose: "Glucagon 3–5 mg IV, then 1–5 mg/h infusion. High-dose insulin euglycaemia: 1 U/kg bolus with dextrose, then 0.5–1 U/kg/h.",
    mechanism: "Glucagon bypasses the β-receptor via Gs-adenylyl cyclase; insulin improves myocardial carbohydrate utilisation in shock.",
    caution: "Glucagon causes vomiting — protect the airway. Monitor glucose closely during insulin therapy.",
    color: "#22c55e",
  },
  ccb: {
    name: "Calcium-channel blocker overdose",
    toxidrome: null,
    signs: "Bradycardia, hypotension, non-cardiogenic pulmonary oedema, hyperglycaemia.",
    antidote: "Calcium + high-dose insulin",
    dose: "Calcium gluconate 10% 20–30 mL IV (or calcium chloride 10% 10–20 mL via central line), repeat to effect. HIET as above.",
    mechanism: "Calcium overcomes channel blockade; insulin improves inotropy and vasodilates.",
    caution: "Central access for calcium chloride — extravasation causes tissue necrosis. Vasopressors are often still required.",
    color: "#b02546",
  },
  tca: {
    name: "Tricyclic antidepressant overdose",
    toxidrome: "anticholinergic",
    signs: "Anticholinergic toxidrome plus wide QRS, QT prolongation, hypotension, seizures.",
    antidote: "Sodium bicarbonate",
    dose: "1–2 mEq/kg IV bolus of 8.4% sodium bicarbonate for QRS >100 ms or arrhythmia; repeat until QRS narrows, target pH 7.45–7.55.",
    mechanism: "Sodium loading overcomes Na⁺-channel blockade; alkalinisation reduces TCA binding to the channel.",
    caution: "Do not use class Ia/Ic antiarrhythmics or flumazenil. Intubate early — hyperventilation also helps.",
    color: "#fbbf24",
  },
  salicylate: {
    name: "Salicylate overdose",
    toxidrome: null,
    signs: "Tinnitus, tachypnoea, mixed respiratory alkalosis and metabolic acidosis, altered mentation, hypoglycaemia.",
    antidote: "Sodium bicarbonate + haemodialysis",
    dose: "1–2 mEq/kg IV bicarbonate, repeat to alkalinise urine (target urine pH 7.5–8). Dialyse if level >1000 mg/L, seizures or refractory acidosis.",
    mechanism: "Alkalinisation traps salicylate in the urine and keeps it ionised outside the CNS.",
    caution: "Check glucose early. Adults can be toxic while looking well; children with chronic ingestion may present late.",
    color: "#f59e0b",
  },
  methemoglobin: {
    name: "Methemoglobinemia",
    toxidrome: null,
    signs: "Cyanosis unresponsive to oxygen, chocolate-brown blood, sat gap on co-oximetry.",
    antidote: "Methylene blue",
    dose: "1–2 mg/kg IV over 5–10 min; repeat after 30–60 min if needed.",
    mechanism: "Reduces methaemoglobin back to haemoglobin via NADPH-dependent methaemoglobin reductase.",
    caution: "Contraindicated in G6PD deficiency and ineffective in NADPH deficiency. High doses can cause haemolysis.",
    color: "#3b82f6",
  },
  la: {
    name: "Local anaesthetic / bupivacaine",
    toxidrome: null,
    signs: "Perioral numbness, seizures, then wide-complex arrest and ventricular arrhythmia.",
    antidote: "Intravenous lipid emulsion",
    dose: "1.5 mL/kg 20% bolus over 1 min, then 0.25 mL/kg/min; repeat bolus up to two further times.",
    mechanism: "Lipid sink sequesters lipophilic anaesthetic away from cardiac sodium channels; also supplies myocardial energy.",
    caution: "Reduce CPR epinephrine doses (1 µg/kg) — standard doses can worsen arrhythmia. Continue prolonged resuscitation.",
    color: "#e879f9",
  },
  sulfonylurea: {
    name: "Sulfonylurea",
    toxidrome: null,
    signs: "Refractory hypoglycaemia persisting for hours to days.",
    antidote: "Octreotide",
    dose: "50 µg SC/IV, then 25–50 µg/h infusion. Keep dextrose running.",
    mechanism: "Blocks K-ATP channel-mediated insulin release, ending recurrent hypoglycaemia.",
    caution: "Long-acting agents may need 24–48 h of monitoring and repeat infusion.",
    color: "#34d399",
  },
  inh: {
    name: "Isoniazid",
    toxidrome: null,
    signs: "Seizures refractory to usual anticonvulsants, metabolic acidosis, coma.",
    antidote: "Pyridoxine (vitamin B6)",
    dose: "Same gram-for-gram dose as ingested isoniazid (up to 5 g IV over 30 min; if dose unknown give 5 g).",
    mechanism: "Restores cerebral GABA by bypassing pyridoxine antagonism.",
    caution: "Do not withhold benzodiazepines — use them alongside pyridoxine for seizures.",
    color: "#a78bfa",
  },
  anticholinergic: {
    name: "Anticholinergic (e.g. atropine, TCA, antihistamine)",
    toxidrome: "anticholinergic",
    signs: "Dry skin, flushing, mydriasis, delirium, urinary retention, tachycardia.",
    antidote: "Physostigmine",
    dose: "1–2 mg IV slowly over 5 min; repeat if needed.",
    mechanism: "CNS-penetrant acetylcholinesterase inhibitor, restoring acetylcholine at muscarinic synapses.",
    caution: "Avoid in TCA overdose or conduction abnormalities — may cause bradyarrhythmia and asthma. Supportive care is usually sufficient.",
    color: "#fb923c",
  },
  magnesium: {
    name: "Magnesium toxicity",
    toxidrome: null,
    signs: "Loss of reflexes, respiratory depression, bradycardia, arrest.",
    antidote: "Calcium gluconate",
    dose: "10–20 mL of 10% calcium gluconate IV over 10 min.",
    mechanism: "Directly antagonises magnesium at the neuromuscular junction and myocardium.",
    caution: "Dialysis is required for severe renal failure; stop the magnesium infusion immediately.",
    color: "#ff9db2",
  },
  custom: {
    name: "Pure Custom Toxin / Overdose",
    toxidrome: "custom",
    custom: true,
    signs: "User-defined clinical signs and toxidromic presentation.",
    antidote: "Custom Specific Antidote",
    dose: "15 mg/kg IV loading dose followed by titrated continuous infusion.",
    mechanism: "Competitive antagonism or chemical chelation / immunological neutralization.",
    caution: "Monitor vital signs and hemodynamic endpoints continuously.",
    color: "#38bdf8",
  },
};

function antidoteMap(root) {
  const keys = Object.keys(TOXINS);
  let active = "opioid";
  let filter = "";

  root.innerHTML = `
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Antidotes &amp; Poisoning Resuscitation
          </h2>
          <span class="hint">Goldfrank's Toxicologic Emergencies §11 · Olson Poisoning &amp; Drug Overdose</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. Resuscitation Precedes Antidotes (The "ABCDE" Rule):</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              No antidote compensates for an unsecured airway or untreated shock. Secure Airway, Breathing, and Circulation before attempting specific antidotal therapy. In obtunded patients with organophosphate toxicity, atropine must precede pralidoxime because pralidoxime does not relieve life-threatening bronchorrhea.
            </p>
            <strong style="color:#f8fafc">2. Digoxin Fab Stoichiometry:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              One vial of Digoxin Immune Fab (Digibind, 38 mg) equimolarly neutralizes exactly 0.5 mg of digoxin (affinity \( K_d \approx 10^{-10} \text{ M} \)). Empiric dosing is 10–20 vials for acute cardiac arrest or life-threatening hyperkalemia (&gt; 5.5 mEq/L).
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. The Naloxone Resedation Trap:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Naloxone has an elimination half-life of 60–90 minutes. Long-acting opioids (methadone, sustained-release oxycodone, transdermal fentanyl) persist for 24–72 hours. Patients waking up after naloxone WILL resedate and suffer respiratory arrest unless monitored for at least 4–6 hours or placed on a 2/3 hourly infusion.
            </p>
            <strong style="color:#f8fafc">4. Contraindications to Flumazenil:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ Never give flumazenil in undifferentiated coma, chronic benzodiazepine users (precipitates life-threatening withdrawal seizures), or co-ingestion with tricyclic antidepressants (removes GABA-mediated seizure suppression, triggering refractory status epilepticus and fatal arrhythmias).
            </p>
          </div>
        </div>
      </div>

  <div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Find the agent &amp; Structure Ingestion</h2></div>
        ${renderStructureUploadBar("txStruct", { label: "Ingest Toxicant / Antidote (.mol/.sdf/SMILES)", libraryTabLabel: "Toxin Presets" })}
        <div id="txStructCard" style="margin-top:8px"></div>

        <div class="field" style="margin-top:12px">
          <div class="field-label">Filter by toxidrome</div>
          <div id="txFilter" class="tag-row">
            <button type="button" class="chip cyan" data-tox="">All</button>
            ${Object.entries(TOXIDROMES)
              .map(([k, v]) => `<button type="button" class="chip gray" data-tox="${k}">${v}</button>`)
              .join("")}
          </div>
        </div>
        <div id="txList" class="steps-list" style="max-height:420px;overflow-y:auto"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Antidote map</h2><span class="hint" id="txHint"></span></div>
        <div id="txScene"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Protocol</h2></div>
        <div id="txDetail"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Stoichiometric Antidote Neutralization Dynamics</div>
          <canvas id="txCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
    </div>
  </div>`;

  const list = () =>
    keys
      .filter((k) => !filter || TOXINS[k].toxidrome === filter)
      .map(
        (k) => `<button type="button" class="step-item ${k === active ? "active" : ""}" data-tx="${k}" style="width:100%;text-align:left">
          <span class="idx" style="background:${TOXINS[k].color}22;color:${TOXINS[k].color}">⚗</span>
          <div><b style="color:${k === active ? "#e6f9ff" : "#c3d0e3"}">${TOXINS[k].name}</b>
          <div style="font-size:9.5px;color:#6f8099">${TOXINS[k].antidote}</div></div>
        </button>`
      )
      .join("");

  
  const drawTxCanvas = (canvas, t) => {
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

    const pad = { top: 25, bottom: 35, left: 45, right: 20 };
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

    // Draw stoichiometric neutralization sigmoid curve
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const ratio = (i / 100) * 3; // 0 to 3x molar ratio
      const neutPct = Math.min(100, (ratio / (1 + 0.3 * (3 - ratio))) * 100);
      const x = pad.left + (i / 100) * chartW;
      const y = pad.top + chartH - (neutPct / 100) * chartH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = t.color || "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 1.0x stoichiometric marker
    const stX = pad.left + (1 / 3) * chartW;
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(stX, pad.top);
    ctx.lineTo(stX, pad.top + chartH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("1.0× Equiv", stX, pad.top - 8);

    // Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "9.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Antidote : Toxicant Molar Dosing Ratio (0 to 3×)", pad.left + chartW / 2, pad.top + chartH + 26);
  };

  const scene = (t) => {
    const W = 660;
    const H = 270;
    const s = `
      <defs><marker id="txArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#4a4a4a"/></marker></defs>

      <rect x="14" y="52" width="176" height="118" rx="0" fill="rgba(251,113,133,0.07)" stroke="rgba(251,113,133,0.45)"/>
      <text x="102" y="74" text-anchor="middle" font-size="8" letter-spacing=".1em" fill="#fda4af">TOXIN</text>
      <text x="102" y="98" text-anchor="middle" font-size="11.5" fill="#ffe4e6">${t.name.length > 24 ? t.name.slice(0, 23) + "…" : t.name}</text>
      <text x="102" y="120" text-anchor="middle" font-size="8" fill="#a8a8a8">${t.toxidrome ? TOXIDROMES[t.toxidrome] + " toxidrome" : "Toxicological emergency"}</text>
      <text x="102" y="146" text-anchor="middle" font-size="7.6" fill="#8a8a8a">${t.signs.length > 46 ? t.signs.slice(0, 45) + "…" : t.signs}</text>

      <path d="M 194 111 L 246 111" stroke="#4a4a4a" stroke-width="2" marker-end="url(#txArr)"/>

      <rect x="250" y="52" width="176" height="118" rx="0" fill="rgba(237, 69, 111,0.07)" stroke="rgba(237, 69, 111,0.4)"/>
      <text x="338" y="74" text-anchor="middle" font-size="8" letter-spacing=".1em" fill="#c7d2fe">MECHANISM</text>
      <text x="338" y="98" text-anchor="middle" font-size="9.5" fill="#e0e7ff">${t.antidote}</text>
      <foreignObject x="264" y="106" width="148" height="58">
        <div xmlns="http://www.w3.org/1999/xhtml" style="font-size:7.6px;line-height:1.4;color:#a8a8a8;font-family:inherit">
          ${t.mechanism.length > 120 ? t.mechanism.slice(0, 119) + "…" : t.mechanism}
        </div>
      </foreignObject>

      <path d="M 430 111 L 482 111" stroke="#4a4a4a" stroke-width="2" marker-end="url(#txArr)"/>

      <rect x="486" y="52" width="160" height="118" rx="0" fill="rgba(52,211,153,0.07)" stroke="rgba(52,211,153,0.42)"/>
      <text x="566" y="74" text-anchor="middle" font-size="8" letter-spacing=".1em" fill="#a7f3d0">ANTIDOTE</text>
      <text x="566" y="100" text-anchor="middle" font-size="12" fill="#d1fae5">${t.antidote.split(" ")[0]}</text>
      <text x="566" y="122" text-anchor="middle" font-size="8" fill="#8b9bb3">${t.toxidrome ? "reversal" : "targeted therapy"}</text>
      <text x="566" y="150" text-anchor="middle" font-size="7.6" fill="#7a7a7a">${t.dose.length > 44 ? t.dose.slice(0, 43) + "…" : t.dose}</text>

      <line x1="14" y1="196" x2="646" y2="196" stroke="rgba(148,163,184,0.12)"/>
      <text x="14" y="216" font-size="8.5" fill="#8a8a8a">Resuscitation first · ABC · decontamination · then antidote</text>
      <rect x="14" y="228" width="632" height="1" fill="rgba(148,163,184,0.08)"/>
    `;
    return svg(s, W, 240);
  };

  const detail = (t) => {
    if (t.custom) {
      root.querySelector("#txDetail").innerHTML = `
        <div style="padding:12px;border:1px solid #1e293b;background:#081020;margin-bottom:12px">
          <div style="font-size:11.5px;color:#38bdf8;font-weight:700;margin-bottom:8px">Pure Custom Poisoning &amp; Antidote Protocol Editor</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="field">
              <label for="txCustomToxin">Toxin / Overdose Condition</label>
              <input type="text" id="txCustomToxin" value="${esc(t.name)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            <div class="field">
              <label for="txCustomAntidote">Antidote / Antagonist Name</label>
              <input type="text" id="txCustomAntidote" value="${esc(t.antidote)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
          </div>
          <div class="field" style="margin-top:6px">
            <label for="txCustomSigns">Clinical Signs / Toxidrome Presentation</label>
            <input type="text" id="txCustomSigns" value="${esc(t.signs)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <div class="field" style="margin-top:6px">
            <label for="txCustomDose">Dosing Protocol &amp; Infusion</label>
            <input type="text" id="txCustomDose" value="${esc(t.dose)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <div class="field" style="margin-top:6px">
            <label for="txCustomMech">Mechanism of Reversal</label>
            <input type="text" id="txCustomMech" value="${esc(t.mechanism)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
          <div class="field" style="margin-top:6px">
            <label for="txCustomCaution">High-Risk Precautions &amp; Red Flags</label>
            <input type="text" id="txCustomCaution" value="${esc(t.caution)}" style="padding:5px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff" />
          </div>
        </div>
        <p class="note warn">Contact your local poisons information service early. Antidote doses here are adult teaching values and must be checked against current protocols.</p>`;

      const syncCustom = () => {
        t.name = root.querySelector("#txCustomToxin")?.value || t.name;
        t.antidote = root.querySelector("#txCustomAntidote")?.value || t.antidote;
        t.signs = root.querySelector("#txCustomSigns")?.value || t.signs;
        t.dose = root.querySelector("#txCustomDose")?.value || t.dose;
        t.mechanism = root.querySelector("#txCustomMech")?.value || t.mechanism;
        t.caution = root.querySelector("#txCustomCaution")?.value || t.caution;
        root.querySelector("#txScene").innerHTML = scene(t);
        root.querySelector("#txList").innerHTML = list();
        root.querySelectorAll("[data-tx]").forEach((b) =>
          b.addEventListener("click", () => {
            active = b.dataset.tx;
            render();
          })
        );
      };

      ["txCustomToxin", "txCustomAntidote", "txCustomSigns", "txCustomDose", "txCustomMech", "txCustomCaution"].forEach((id) => {
        const el = root.querySelector(`#${id}`);
        if (el) {
          el.addEventListener("input", syncCustom);
          el.addEventListener("change", syncCustom);
        }
      });
      return;
    }

    root.querySelector("#txDetail").innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <span style="font-size:17px;font-weight:800;color:#e6f9ff">${t.antidote}</span>
        ${t.toxidrome ? `<span class="chip amber">${TOXIDROMES[t.toxidrome]} toxidrome</span>` : ""}
      </div>
      ${table(
        ["Field", "Detail"],
        [
          ["Recognise", t.signs],
          ["Dose &amp; route", `<b style="color:#e6f9ff">${t.dose}</b>`],
          ["Why it works", t.mechanism],
          ["Do not miss", `<span style="color:#fda4af">${t.caution}</span>`],
        ]
      )}
      <p class="note warn">Contact your local poisons information service early. Antidote doses here are adult teaching values and must be checked against current protocols.</p>`;
  };

  const render = () => {
    root.querySelector("#txList").innerHTML = list();
    root.querySelectorAll("[data-tx]").forEach((b) =>
      b.addEventListener("click", () => {
        active = b.dataset.tx;
        render();
      })
    );
    root.querySelectorAll("#txFilter [data-tox]").forEach((b) =>
      b.addEventListener("click", () => {
        filter = b.dataset.tox;
        root.querySelectorAll("#txFilter [data-tox]").forEach((x) => {
          x.className = `chip ${x.dataset.tox === filter ? "cyan" : "gray"}`;
        });
        render();
      })
    );
    const t = TOXINS[active] || Object.values(TOXINS)[0];
    root.querySelector("#txHint").textContent = t.toxidrome ? TOXIDROMES[t.toxidrome] : "specific antidote";
    root.querySelector("#txScene").innerHTML = scene(t);
    detail(t);
    drawTxCanvas(root.querySelector("#txCanvas"), t);
  };

  bindStructureUpload(root, "txStruct", (enriched) => {
    const cardEl = root.querySelector("#txStructCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    TOXINS.custom = {
      name: `${enriched.name || "Ingested Toxicant"} Poisoning`,
      toxidrome: "custom",
      signs: "Candidate xenobiotic exposure / acute toxicity profile",
      antidote: "Specific Antidote / Supportive Decontamination",
      dose: "Dose titrated to toxicological endpoint & vital signs",
      mechanism: `Targeted antidote reverses toxic effects of ${enriched.name || "agent"} (${enriched.formula || "Custom"})`,
      caution: "Monitor ECG, serum concentrations, and renal/hepatic indices.",
      color: "#38bdf8",
      custom: true,
      cid: enriched.cid,
      formula: enriched.formula,
      mw: enriched.mw,
      smiles: enriched.smiles,
    };
    active = "custom";
    render();
  });

  render();
}

/* ================================================================== */
/* 2. Rumack–Matthew nomogram                                          */
/* ================================================================== */

function nomogram(root) {
  const paracetamolEntity = {
    name: "Paracetamol (Acetaminophen)",
    cid: 1983,
    formula: "C8H9NO2",
    mw: 151.16,
    smiles: "CC(=O)Nc1ccc(cc1)O",
  };

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Presentation &amp; Analyte Ingestion</h2></div>
        ${renderStructureUploadBar("nmStruct", { label: "Ingest Paracetamol / Xenobiotic Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Nomogram Analytes" })}
        <div id="nmStructCard" style="margin-top:8px"></div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid #1e293b">
          ${numberField("nmTime", "Time since ingestion", { value: 4, min: 0, max: 36, step: 0.25, unit: "h" })}
          ${numberField("nmLevel", "Serum paracetamol", { value: 90, min: 0, max: 600, step: 1, unit: "µg/mL" })}
          ${numberField("nmDose", "Reported ingestion", { value: 12, min: 0, max: 60, step: 0.5, unit: "g" })}
          ${numberField("nmWeight", "Body weight", { value: 70, min: 30, max: 200, step: 1, unit: "kg" })}
          ${numberField("nmThreshold4h", "Treatment line at 4 h (Customizable)", { value: 150, min: 20, max: 300, step: 5, unit: "µg/mL", hint: "US standard: 150 µg/mL | High-risk: 100 µg/mL | Custom line" })}
        </div>
        <label class="check" style="margin-bottom:8px;margin-top:10px"><input type="checkbox" id="nmMr" /> Modified-release preparation</label>
        <label class="check" style="margin-bottom:8px"><input type="checkbox" id="nmChronic" /> Chronic supratherapeutic use / malnutrition</label>
        <label class="check"><input type="checkbox" id="nmLiver" /> Known liver disease or enzyme induction</label>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Decision</h2></div>
        <div id="nmVerdict"></div>
        <div id="nmStats" style="margin-top:12px"></div>
      </div>
    </div>
    <div class="stack">
      
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Rumack–Matthew Paracetamol Kinetics
          </h2>
          <span class="hint">Rumack &amp; Matthew Pediatrics 1975 · FDA Overdose Guidance · Goodman &amp; Gilman §26</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. The 150 &mu;g/mL Treatment Line Derivation:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              The original Rumack–Matthew line (1975) started at 200 &mu;g/mL at 4 hours. The U.S. FDA instituted the 150 &mu;g/mL line (25% safety margin) to account for potential 1–2 hour errors in patient-reported ingestion times. The threshold decays exponentially with a 4-hour half-life: \( C(t) = 150 \cdot (0.5)^{(t - 4)/4} = 150 \cdot e^{-0.1733(t - 4)} \).
            </p>
            <strong style="color:#f8fafc">2. NAPQI Glutathione Depletion Threshold:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              At therapeutic doses, 90% of paracetamol is safely conjugated via glucuronidation and sulfation; only 5–10% is oxidized via CYP2E1 to N-acetyl-p-benzoquinone imine (NAPQI). Severe centrilobular hepatic necrosis (Zone 3) occurs ONLY after hepatic glutathione reserves are depleted by &gt; 70%, allowing free electrophilic NAPQI to bind hepatocyte mitochondrial proteins.
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. The 4-Hour Post-Ingestion Invariant:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Levels drawn prior to 4 hours post-ingestion CANNOT be plotted on the nomogram. Drug absorption, gastric emptying, and hepatic distribution are incomplete before 4 hours; early levels falsely underestimate peak hepatotoxic risk. Always re-draw serum paracetamol at exactly 4 hours.
            </p>
            <strong style="color:#f8fafc">4. Limitations of the Nomogram:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ The Rumack–Matthew nomogram is valid ONLY for single, acute, immediate-release ingestions with known ingestion time &lt; 24 hours. It CANNOT be used for staggered supratherapeutic ingestions, extended-release formulations, or unknown ingestion times. In these cases, treat immediately if paracetamol level &gt; 10 &mu;g/mL or ALT is elevated.
            </p>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2>Rumack–Matthew nomogram</h2><span class="hint">treatment line = 150 µg/mL at 4 h, t½ 4 h</span></div>
        <canvas class="chart chart-tall" id="nmChart"></canvas>
        ${legend([
          { color: "#fb7185", label: "Treatment line — NAC if on/above" },
          { color: "#fcd34d", label: "Your patient" },
        ])}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Protocol &amp; caveats</h2></div>
        <div id="nmDetail"></div>
      </div>
    </div>
  </div>`;

  const render = () => {
    const baselineLine = Math.max(10, num(value(root, "nmThreshold4h"), 150));
    const thresholdAt = (hr) => baselineLine * Math.pow(0.5, (hr - 4) / 4);
    const t = clamp(num(value(root, "nmTime"), 4), 0, 36);
    const level = Math.max(0, num(value(root, "nmLevel"), 90));
    const dose = Math.max(0, num(value(root, "nmDose"), 12));
    const weight = Math.max(30, num(value(root, "nmWeight"), 70));
    const mr = root.querySelector("#nmMr").checked;
    const chronic = root.querySelector("#nmChronic").checked;
    const liver = root.querySelector("#nmLiver").checked;

    const threshold = t <= 4 ? baselineLine : thresholdAt(t);
    const mgkg = (dose * 1000) / weight;
    const above = t >= 4 && level >= threshold;
    const early = t < 4;
    const late = t > 24;

    const pts = [];
    for (let x = 4; x <= 24; x += 0.1) pts.push([x, thresholdAt(x)]);

    chart(root.querySelector("#nmChart"), (ctx, W, H) => {
      const yMax = 320;
      plot(ctx, W, H, {
        x: { min: 0, max: 24, label: "Hours since ingestion" },
        y: { min: 0, max: yMax, label: "Paracetamol (µg/mL)" },
        series: [{ points: pts, color: "#fb7185", width: 2.2 }],
        vlines: [{ x: 4, color: "rgba(148,163,184,0.3)", dash: [3, 4], label: "4 h" }],
        markers: t <= 24 ? [{ x: t, y: level, color: "#fcd34d", r: 6, label: `${fmt(level, 0)} µg/mL` }] : [],
      });
    });

    const tone = above ? "bad" : early ? "warn" : late ? "warn" : "good";
    const label = above ? "Treat with NAC" : early ? "Too early to interpret" : late ? "Nomogram not valid" : "Below treatment line";
    const text = above
      ? `Level is above the treatment line (${fmt(threshold, 1)} µg/mL at ${fmt(t, 1)} h). Start N-acetylcysteine now — do not wait for ALT.`
      : early
      ? `Draw a repeat level at 4 h or later; a level before 4 h cannot exclude toxicity.`
      : late
      ? `Beyond 24 h the nomogram does not apply — decide on ALT/INR and clinical status.`
      : `Level is below ${fmt(threshold, 1)} µg/mL. If ingestion time is reliable and no risk factors, NAC is not indicated.`;

    root.querySelector("#nmVerdict").innerHTML = verdict(tone, label, text);
    root.querySelector("#nmStats").innerHTML = stats([
      { k: "Treatment line", v: fmt(threshold, 1), unit: "µg/mL" },
      { k: "Patient level", v: fmt(level, 0), unit: "µg/mL", tone: above ? "bad" : "ok" },
      { k: "Margin", v: `${level >= threshold ? "+" : ""}${fmt(level - threshold, 0)}`, unit: "µg/mL", tone: above ? "bad" : "ok" },
      { k: "Dose ingested", v: fmt(mgkg, 0), unit: "mg/kg", tone: mgkg >= 150 ? "bad" : mgkg >= 75 ? "warn" : "ok" },
    ]);

    const nacWeight = Math.min(110, weight);
    const nacBag1 = nacWeight * 150;
    const nacBag2 = nacWeight * 50;
    const nacBag3 = nacWeight * 100;
    const nacTotal = nacWeight * 300;

    const flags = [];
    if (weight > 110) flags.push(`Patient weight (${weight} kg) exceeds clinical toxicological cap of 110 kg — NAC doses are capped at 110 kg (${fmt(nacTotal / 1000, 1)} g total) to avoid hyperosmolar solute overload.`);
    if (mr) flags.push("Modified-release: levels may rise late — repeat at 4 h and 8 h, and consider a longer NAC course.");
    if (chronic) flags.push("Chronic supratherapeutic ingestion: the nomogram does not apply; treat if ALT is elevated regardless of level.");
    if (liver) flags.push("Hepatic impairment or enzyme induction lowers the toxicity threshold and alters NAC handling.");
    if (mgkg >= 150) flags.push(`Ingested ${fmt(mgkg, 0)} mg/kg — above the 150 mg/kg threshold at which hepatotoxicity becomes likely.`);

    root.querySelector("#nmDetail").innerHTML =
      `${verdict(above ? "bad" : "info", above ? "N-acetylcysteine" : "Risk-stratified approach", above ? "Start now, before the level returns if the history is compelling" : "Observe and re-check")}
      ${table(
        ["Step", "Detail"],
        [
          ["1 · Decontaminate", "Activated charcoal 1 g/kg (max 50 g) if within 1–2 h and airway protected — not for modified-release beyond 4 h without advice."],
          ["2 · Nomogram", `Plot time from ingestion against level. Treatment line at 4 h = ${fmt(baselineLine, 0)} µg/mL, falling by half every 4 h (currently ${fmt(threshold, 1)} µg/mL at ${fmt(t, 1)} h).`],
          ["3 · Prescott 21-h NAC", `IV 3-bag protocol (${weight > 110 ? "capped at 110 kg" : `${weight} kg`}):<br>• <b>Bag 1:</b> ${fmt(nacBag1, 0)} mg (${fmt(nacBag1 / 1000, 2)} g) in 200 mL D5W over 60 min (150 mg/kg)<br>• <b>Bag 2:</b> ${fmt(nacBag2, 0)} mg (${fmt(nacBag2 / 1000, 2)} g) in 500 mL D5W over 4 h (50 mg/kg)<br>• <b>Bag 3:</b> ${fmt(nacBag3, 0)} mg (${fmt(nacBag3 / 1000, 2)} g) in 1000 mL D5W over 16 h (100 mg/kg)<br>Total NAC: <b>${fmt(nacTotal, 0)} mg (${fmt(nacTotal / 1000, 1)} g)</b>. Continue infusion if ALT or INR remains elevated.`],
          ["4 · Monitor", "ALT, INR, creatinine, glucose, lactate and venous blood gas. Refer for liver transplant evaluation (King's College Criteria) if arterial pH < 7.3 or INR > 6.5 with encephalopathy."],
        ]
      )}
      ${flags.length ? `<p class="note warn">${flags.join("<br><br>")}</p>` : ""}
      <p class="note">The nomogram applies to single acute immediate-release ingestion with a known time. It is a decision aid, not a substitute for the poisons service.</p>`;
  };

  ["nmTime", "nmLevel", "nmDose", "nmWeight", "nmThreshold4h", "nmMr", "nmChronic", "nmLiver"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });

  const cardEl = root.querySelector("#nmStructCard");
  if (cardEl) cardEl.innerHTML = renderStructureCard(paracetamolEntity);

  bindStructureUpload(root, "nmStruct", (enriched) => {
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    render();
  });

  render();
}

/* ================================================================== */
/* 3. Prescott 3-bag intravenous NAC infusion calculator               */
/* ================================================================== */


  const drawPcCanvas = (canvas, effWeight, b1Mg, b2Mg, b3Mg) => {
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

    const pad = { top: 25, bottom: 35, left: 45, right: 20 };
    const chartW = w - pad.left - pad.right;
    const chartH = h - pad.top - pad.bottom;
    const totalG = (b1Mg + b2Mg + b3Mg) / 1000;

    // Grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    [0, 5, 10, 15, 20, 25, 30, 35].filter(v => v <= Math.ceil(totalG / 5) * 5).forEach(v => {
      const y = pad.top + chartH - (v / Math.max(35, totalG * 1.1)) * chartH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + chartW, y);
      ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(v + " g", pad.left - 6, y + 3);
    });

    // Time axis ticks (0, 1h, 5h, 21h)
    [0, 1, 5, 10, 15, 21].forEach(t => {
      const x = pad.left + (t / 21) * chartW;
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + chartH);
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(t + "h", x, pad.top + chartH + 14);
    });

    // Draw cumulative delivery curve
    const maxG = Math.max(35, totalG * 1.1);
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top + chartH);
    
    // 0 to 1h: Bag 1 (b1Mg)
    const x1 = pad.left + (1 / 21) * chartW;
    const y1 = pad.top + chartH - (b1Mg / 1000 / maxG) * chartH;
    ctx.lineTo(x1, y1);

    // 1 to 5h: Bag 2 (b2Mg)
    const x2 = pad.left + (5 / 21) * chartW;
    const y2 = pad.top + chartH - ((b1Mg + b2Mg) / 1000 / maxG) * chartH;
    ctx.lineTo(x2, y2);

    // 5 to 21h: Bag 3 (b3Mg)
    const x3 = pad.left + chartW;
    const y3 = pad.top + chartH - (totalG / maxG) * chartH;
    ctx.lineTo(x3, y3);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Stage fill areas
    // Stage dots & labels
    [[x1, y1, "Bag 1 (150 mg/kg)", "#fb7185"], [x2, y2, "Bag 2 (50 mg/kg)", "#fbbf24"], [x3, y3, "Bag 3 (" + totalG.toFixed(1) + " g)", "#34d399"]].forEach(([x, y, lbl, col]) => {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = x > pad.left + chartW - 30 ? "right" : "left";
      ctx.fillText(lbl, x + (x > pad.left + chartW - 30 ? -8 : 8), y - 6);
    });

    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Prescott Infusion Elapsed Time (hours)", pad.left + chartW / 2, pad.top + chartH + 28);
  };

function prescottCalculator(root) {
  const nacEntity = {
    name: "Acetylcysteine (N-Acetyl-L-cysteine / NAC)",
    cid: 12035,
    formula: "C5H9NO3S",
    mw: 163.19,
    smiles: "CC(=O)N[C@@H](CS)C(=O)O",
  };

  root.innerHTML = `<div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Patient &amp; Protocol Parameters</h2></div>
        ${renderStructureUploadBar("pcStruct", { label: "Ingest N-Acetylcysteine / Antidote Structure (.mol/.sdf/SMILES)", libraryTabLabel: "NAC Formulations" })}
        <div id="pcStructCard" style="margin-top:8px"></div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid #1e293b">
          ${numberField("pcWeight", "Patient body weight", { value: 70, min: 20, max: 220, step: 1, unit: "kg" })}
          ${selectField("pcFluid", "Carrier IV infusion fluid", [
            { value: "d5w", label: "5% Dextrose in Water (D5W) — First line" },
            { value: "ns", label: "0.9% Sodium Chloride (Normal Saline) — Fluid restricted / Hyperglycaemic" },
            { value: "half_ns", label: "0.45% Sodium Chloride + 5% Dextrose" }
          ], { value: "d5w" })}
          ${selectField("pcIndication", "Clinical presentation", [
            { value: "acute_above", label: "Acute ingestion above nomogram treatment line" },
            { value: "staggered", label: "Staggered / repeated supratherapeutic ingestion (> 150 mg/kg)" },
            { value: "late", label: "Late presentation (> 24 h) with elevated ALT / liver injury" },
            { value: "fulminant", label: "Fulminant paracetamol-induced hepatic failure (ALF)" }
          ], { value: "acute_above" })}
        </div>
        <div style="margin-top:10px;padding:9px;border:1px solid #1e293b;background:#060f1d;font-size:10.5px;color:#cbd5e1;line-height:1.45">
          <strong style="color:#38bdf8">⚖️ 110 kg Toxicological Ceiling:</strong> Universal resuscitation guidelines cap patient weight at 110 kg (maximum 33 g total NAC) to prevent hyperosmolar solute overload, cerebral oedema and severe hyponatraemia.
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Total Protocol Requirements</h2></div>
        <div id="pcStats"></div>
        <div id="pcVerdict" style="margin-top:12px"></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">21-Hour Cumulative NAC Delivery Trajectory</div>
          <canvas id="pcCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
    </div>
    
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Prescott 21-Hour IV NAC Protocol
          </h2>
          <span class="hint">Prescott et al. Br Med J 1979 · Australian/NZ NAC Guidelines 2020</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. Prescott Three-Bag Kinetic Delivery Rationale:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Stage 1 delivers 150 mg/kg over 60 min to rapidly saturate depleted hepatocyte cysteine pools and outcompete NAPQI covalent binding. Stage 2 (50 mg/kg over 4 h) and Stage 3 (100 mg/kg over 16 h) maintain steady-state plasma NAC concentrations (&gt; 100 mg/L) through paracetamol elimination. Total: 300 mg/kg over 21 hours.
            </p>
            <strong style="color:#f8fafc">2. The 110 kg Toxicological Ceiling:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              Dosing is strictly capped at 110 kg (maximum 16.5 g Bag 1, 33 g total). Capping prevents cerebral edema and severe hyponatremic encephalopathy caused by excessive hypotonic fluid and hyperosmolar NAC administration in obese patients.
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. Managing Anaphylactoid Reactions:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Non-IgE-mediated histamine release occurs in up to 15% of patients (predominantly during rapid Bag 1 infusion). If flushing, urticaria, or mild pruritus occurs: pause infusion for 15–30 min, administer IV diphenhydramine/cetirizine, and restart at half rate (100 mL/h). Do NOT permanently discontinue NAC for cutaneous reactions!
            </p>
            <strong style="color:#f8fafc">4. Stopping Criteria at 21 Hours:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ Never stop NAC automatically at 21 hours! Before cessation, confirm: (1) Serum paracetamol &lt; 10 &mu;g/mL, (2) ALT &lt; 50 IU/L or clearly trending down, and (3) INR &le; 1.3. If ALT or INR remains abnormal, continue Bag 3 rate (100 mg/kg per 16 h) continuously until liver recovery.
            </p>
          </div>
        </div>
      </div>

    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Prescott 21-Hour 3-Bag Infusion Regimen</h2><span class="hint">Three sequential stages</span></div>
        <div id="pcBags"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Adverse Anaphylactoid Reactions &amp; Cessation Criteria</h2></div>
        <div id="pcSafety"></div>
      </div>
    </div>
  </div>`;

  const render = () => {
    const rawWeight = Math.max(20, num(value(root, "pcWeight"), 70));
    const isCapped = rawWeight > 110;
    const effWeight = Math.min(110, rawWeight);
    const fluidVal = value(root, "pcFluid");
    const fluidName = fluidVal === "ns" ? "0.9% Normal Saline" : fluidVal === "half_ns" ? "0.45% NaCl + 5% Dextrose" : "5% Dextrose (D5W)";

    // Bag 1: 150 mg/kg in 200 mL over 1 h
    const b1DoseMg = effWeight * 150;
    const b1VolMl = 200;
    const b1RateMlH = 200;
    const b1RateMgMin = Math.round((b1DoseMg / 60) * 10) / 10;

    // Bag 2: 50 mg/kg in 500 mL over 4 h
    const b2DoseMg = effWeight * 50;
    const b2VolMl = 500;
    const b2RateMlH = 125;
    const b2RateMgMin = Math.round((b2DoseMg / 240) * 10) / 10;

    // Bag 3: 100 mg/kg in 1000 mL over 16 h
    const b3DoseMg = effWeight * 100;
    const b3VolMl = 1000;
    const b3RateMlH = 62.5;
    const b3RateMgMin = Math.round((b3DoseMg / 960) * 10) / 10;

    const totalMg = b1DoseMg + b2DoseMg + b3DoseMg;
    const totalG = totalMg / 1000;
    const totalVolMl = b1VolMl + b2VolMl + b3VolMl;

    const statsEl = root.querySelector("#pcStats");
    if (statsEl) {
      statsEl.innerHTML = stats([
        { k: "Effective Weight", v: `${effWeight} kg`, tone: isCapped ? "warn" : "ok" },
        { k: "Total NAC Dose", v: fmt(totalG, 1), unit: "g (300 mg/kg)", tone: "ok" },
        { k: "Total Infusion Fluid", v: `${totalVolMl} mL`, unit: fluidName },
        { k: "Protocol Duration", v: "21", unit: "hours" }
      ]);
    }

    const verdictEl = root.querySelector("#pcVerdict");
    if (verdictEl) {
      const vText = isCapped
        ? `Actual weight is ${rawWeight} kg. NAC dosing is capped at 110 kg (${fmt(totalG, 1)} g) to prevent cerebral fluid overload.`
        : `Full 3-bag Prescott IV protocol calculated for ${effWeight} kg. Infuse continuously without interruption between bags.`;
      verdictEl.innerHTML = verdict(isCapped ? "warn" : "good", isCapped ? "Weight Capped at 110 kg" : "Protocol Validated", vText);
    }

    const bagsEl = root.querySelector("#pcBags");
    drawPcCanvas(root.querySelector("#pcCanvas"), effWeight, b1DoseMg, b2DoseMg, b3DoseMg);

    if (bagsEl) {
      bagsEl.innerHTML = table(
        ["Bag / Stage", "Dose", "Dilution & Fluid", "Duration", "Pump Rate"],
        [
          [
            "<strong>Bag 1 (Loading)</strong>",
            `<strong>${fmt(b1DoseMg, 0)} mg</strong> (${fmt(b1DoseMg / 1000, 2)} g)<br><span style="font-size:10px;color:#94a3b8">150 mg/kg</span>`,
            `${b1VolMl} mL in ${fluidName}`,
            "<strong>60 min</strong>",
            `<strong style="color:#34d399">${b1RateMlH} mL/h</strong><br><span style="font-size:10px;color:#94a3b8">${b1RateMgMin} mg/min</span>`
          ],
          [
            "<strong>Bag 2 (Second)</strong>",
            `<strong>${fmt(b2DoseMg, 0)} mg</strong> (${fmt(b2DoseMg / 1000, 2)} g)<br><span style="font-size:10px;color:#94a3b8">50 mg/kg</span>`,
            `${b2VolMl} mL in ${fluidName}`,
            "<strong>4 hours</strong>",
            `<strong style="color:#38bdf8">${b2RateMlH} mL/h</strong><br><span style="font-size:10px;color:#94a3b8">${b2RateMgMin} mg/min</span>`
          ],
          [
            "<strong>Bag 3 (Maintenance)</strong>",
            `<strong>${fmt(b3DoseMg, 0)} mg</strong> (${fmt(b3DoseMg / 1000, 2)} g)<br><span style="font-size:10px;color:#94a3b8">100 mg/kg</span>`,
            `${b3VolMl} mL in ${fluidName}`,
            "<strong>16 hours</strong>",
            `<strong style="color:#a78bfa">${b3RateMlH} mL/h</strong><br><span style="font-size:10px;color:#94a3b8">${b3RateMgMin} mg/min</span>`
          ]
        ]
      );
    }

    const safetyEl = root.querySelector("#pcSafety");
    if (safetyEl) {
      safetyEl.innerHTML = `
        <div style="font-size:11px;line-height:1.6;color:#cbd5e1">
          <div style="margin-bottom:8px;padding:8px;background:#1e141d;border:1px solid #701a75">
            <strong style="color:#f472b6">⚠️ Non-IgE Mediated Anaphylactoid Reactions (Flushing / Urticaria / Bronchospasm):</strong><br>
            Occurs in 10–15% of patients, predominantly during the first 60 minutes (Bag 1).<br>
            <strong>Management:</strong> Temporarily stop infusion for 15 minutes. Administer IV Chlorphenamine / Diphenhydramine (25–50 mg) ± nebulised Salbutamol for wheeze. Once flushing resolves, <em>restart Bag 1 at half the rate (100 mL/h)</em> over 2 hours. Do not discontinue NAC permanently unless severe refractory shock occurs.
          </div>
          <div style="padding:8px;background:#0d1c2e;border:1px solid #1e3a8a">
            <strong style="color:#38bdf8">🛑 Protocol Completion &amp; Termination Criteria (End of Bag 3):</strong><br>
            Draw bloods 2 hours before Bag 3 completes. Cease NAC only if <em>ALL THREE</em> conditions are satisfied:<br>
            1. Serum paracetamol concentration is &lt; 10 µg/mL (66 µmol/L).<br>
            2. Serum ALT / AST is normal or demonstrably trending downward.<br>
            3. INR is &le; 1.3 and patient is clinically asymptomatic.<br>
            <em>If ALT or INR remains abnormal:</em> Continue Bag 3 infusion rate (100 mg/kg over 16 h) continuously until criteria are met.
          </div>
        </div>
      `;
    }
  };

  ["pcWeight", "pcFluid", "pcIndication"].forEach((id) => {
    const el = root.querySelector(`#${id}`);
    el?.addEventListener("input", render);
    el?.addEventListener("change", render);
  });

  const cardEl = root.querySelector("#pcStructCard");
  if (cardEl) cardEl.innerHTML = renderStructureCard(nacEntity);

  bindStructureUpload(root, "pcStruct", (enriched) => {
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    render();
  });

  render();
}

/* ================================================================== */

export default [
  {
    id: "tox-antidote",
    cat: "tox",
    icon: "☣️",
    title: "Antidote mapping dashboard",
    blurb:
      "Twenty-one toxins and toxidromes mapped to the right antidote, exact dose, mechanism and the trap that catches people out.",
    keywords: "antidote poisoning overdose naloxone n-acetylcysteine atropine deferoxamine fomepizole toxidrome",
    render: antidoteMap,
  },
  {
    id: "tox-nomogram",
    cat: "tox",
    icon: "📈",
    title: "Rumack–Matthew nomogram",
    blurb:
      "Plot a paracetamol level against hours post-ingestion and see instantly whether the patient sits above the NAC treatment line.",
    keywords: "paracetamol acetaminophen nomogram rumack matthew nac hepatotoxicity overdose",
    render: nomogram,
  },
  {
    id: "tox-prescott",
    cat: "tox",
    icon: "💉",
    title: "Prescott 3-bag IV NAC infusion calculator",
    blurb:
      "Exact 21-hour intravenous N-acetylcysteine resuscitation protocol: 150/50/100 mg/kg dosing, 110 kg ceiling, pump rates, fluid volumes, and anaphylactoid management.",
    keywords: "prescott nac acetylcysteine antidote paracetamol acetaminophen infusion iv resuscitation overdose",
    render: prescottCalculator,
  },
];
