import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderStructureCard,
  renderVisualStructureSvg,
} from "../engine/structure_uploader.js";
/**
 * 09 — Molecular docking workbench
 * The DockFlow pipeline, folded into the suite: two inputs, Vina scoring and a
 * live 3D complex. 3Dmol is lazy-loaded only when a result exists.
 */

import { table, stats, verdict, fmt, esc } from "../ui.js";

const VIEWER_CDN = "https://3Dmol.org/build/3Dmol-min.js";

let moduleViewer = null;

function loadViewer() {
  if (window.$3Dmol) return Promise.resolve(window.$3Dmol);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-docking-viewer]");
    const ok = () => (window.$3Dmol ? resolve(window.$3Dmol) : reject(new Error("viewer did not initialise")));
    const bad = () => reject(new Error("3D viewer script could not be loaded"));
    if (existing) {
      existing.addEventListener("load", ok);
      existing.addEventListener("error", bad);
      return;
    }
    const s = document.createElement("script");
    s.src = VIEWER_CDN;
    s.async = true;
    s.dataset.dockingViewer = "1";
    s.addEventListener("load", ok);
    s.addEventListener("error", bad);
    document.head.appendChild(s);
  });
}


const drawDockCanvas = (canvas, bestAffinity = -7.5, actualPoses = null) => {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 340;
  const h = 180;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.resetTransform?.();
  ctx.scale?.(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 25, bottom: 35, left: 50, right: 20 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  // Grid lines: -12 to 0 kcal/mol
  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [-12, -9, -6, -3, 0].forEach(v => {
    const y = pad.top + ((0 - v) / 12) * chartH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + chartW, y);
    ctx.stroke();
    ctx.fillStyle = "#64748b";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(v + " kcal", pad.left - 6, y + 3);
  });

  const modes = Array.isArray(actualPoses) && actualPoses.length
    ? actualPoses.map((p, i) => ({
        mode: p.mode ?? i + 1,
        aff: p.affinity_kcal_mol ?? bestAffinity,
        rmsdLb: p.rmsd_lb ?? i * 0.6,
        rmsdUb: p.rmsd_ub ?? i * 0.9,
      }))
    : [
        { mode: 1, aff: bestAffinity, rmsdLb: 0.0, rmsdUb: 0.0 },
        { mode: 2, aff: bestAffinity + 0.6, rmsdLb: 1.4, rmsdUb: 2.1 },
        { mode: 3, aff: bestAffinity + 0.9, rmsdLb: 1.8, rmsdUb: 2.7 },
        { mode: 4, aff: bestAffinity + 1.2, rmsdLb: 2.4, rmsdUb: 3.5 },
        { mode: 5, aff: bestAffinity + 1.5, rmsdLb: 2.9, rmsdUb: 4.1 },
        { mode: 6, aff: bestAffinity + 1.8, rmsdLb: 3.2, rmsdUb: 4.6 },
        { mode: 7, aff: bestAffinity + 2.1, rmsdLb: 3.8, rmsdUb: 5.3 },
        { mode: 8, aff: bestAffinity + 2.4, rmsdLb: 4.2, rmsdUb: 5.9 },
        { mode: 9, aff: bestAffinity + 2.7, rmsdLb: 4.7, rmsdUb: 6.4 },
      ];

  const maxRmsd = Math.max(6.0, ...modes.map((m) => m.rmsdLb || 0));
  modes.forEach(m => {
    const x = pad.left + (Math.min(maxRmsd, m.rmsdLb) / maxRmsd) * chartW;
    const y = pad.top + ((0 - m.aff) / 12) * chartH;
    const isGlobal = m.mode === 1;

    ctx.beginPath();
    ctx.arc(x, y, isGlobal ? 5.5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isGlobal ? "#34d399" : "#38bdf8";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isGlobal ? "#34d399" : "#94a3b8";
    ctx.font = isGlobal ? "bold 9px sans-serif" : "8px sans-serif";
    ctx.fillText("M" + m.mode, x + (isGlobal ? 8 : 6), y - (isGlobal ? 4 : 2));
  });

  ctx.fillStyle = "#64748b";
  ctx.font = "9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("RMSD Lower Bound from Global Minimum Mode 1 (Å)", pad.left + chartW / 2, pad.top + chartH + 26);
};

const PRESETS = {
  "1HSG": { ligand: "CC(=O)Oc1ccccc1C(=O)O", name: "HIV-1 protease + aspirin" },
  "6LU7": { ligand: "CC(C)(C)NC(=O)[C@@H]1CCCN1C(=O)[C@H](CC2=CC=CC=C2)N", name: "SARS-CoV-2 Mpro + nirmatrelvir-like" },
  caffeine: { ligand: "Cn1cnc2c1c(=O)n(C)c(=O)n2C", name: "Caffeine" },
};

function dockingWorkbench(root) {
  root.innerHTML = `
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Molecular Docking &amp; Vina Free Energy
          </h2>
          <span class="hint">Trott &amp; Olson J Comput Chem 2010 · Discovery Studio PDB Preparation Standards</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. AutoDock Vina Empirical Free Energy Scoring Function:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Vina approximates \( \Delta G_{\text{bind}} \) through weighted empirical terms: two Gaussian steric attractions, a quadratic steric repulsion penalty, hydrogen bonding, hydrophobic interactions, and an entropic penalty for frozen rotatable bonds: \( \Delta G = \sum w_i f_i(r) + w_{\text{rot}} N_{\text{rot}} \).
            </p>
            <strong style="color:#f8fafc">2. Global Minimum &amp; Mode 1 Thermodynamic Invariant:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              Mode 1 represents the global minimum conformational pose with the most negative binding free energy. A more negative score indicates higher predicted affinity (e.g. \( -9.5\text{ kcal/mol} \approx K_d \sim 10^{-7}\text{ M} \)).
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. Crystallographic Water (HOH/WAT) Elimination:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Bulk crystallographic waters must be stripped before docking because rigid water oxygens cause artificial steric clashes. However, catalytic water molecules coordinating active site loops (e.g. Wat301 in HIV-1 protease flap) should be retained when modeling transition-state peptidomimetic inhibitors.
            </p>
            <strong style="color:#f8fafc">4. Search Exhaustiveness vs Convergence:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ For flexible ligands with \( N_{\text{rot}} &gt; 8 \) (e.g. indinavir, atorvastatin), default exhaustiveness of 8 may miss the true binding pocket minimum. Increase exhaustiveness to 16–32 to guarantee reproducible thermodynamic convergence!
            </p>
          </div>
        </div>
      </div>

  <div class="layout-2 wide-left">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Two-input docking</h2><span class="hint">Discovery Studio → Vina</span></div>
        <div class="field">
          <label for="dockProtein">Protein / macromolecule<span class="val">PDB</span></label>
          <input type="text" id="dockProtein" value="" placeholder="e.g. 1HSG or 6LU7" spellcheck="false" autocomplete="off" />
          <div class="sub">Four-character RCSB PDB ID. 1HSG (HIV protease) and 6LU7 (SARS-CoV-2 Mpro) are reliable starting points.</div>
        </div>
        ${renderStructureUploadBar("dockLigandStruct", { label: "Ingest Candidate Ligand (.mol/.sdf/SMILES)", libraryTabLabel: "Ligand Presets" })}
        <div id="dockLigandCard" style="margin-top:8px"></div>
        <div class="field">
          <label for="dockLigand">Ligand<span class="val">SMILES / name</span></label>
          <div style="display:flex;gap:6px">
            <input type="text" id="dockLigand" value="" placeholder="e.g. CC(=O)Oc1ccccc1C(=O)O or Aspirin" spellcheck="false" autocomplete="off" style="flex:1" />
            <button type="button" class="btn sm" id="dockPubchemBtn" style="background:#0284c7;border:1px solid #38bdf8;color:#fff;font-size:11px;white-space:nowrap">🌐 PubChem</button>
          </div>
          <div id="dockPubchemStatus" style="font-size:10.5px;margin-top:4px;min-height:14px"></div>
          <div class="sub">Enter any SMILES string, or type a drug name and click PubChem to resolve structure.</div>
        </div>
        <div class="tag-row" style="margin-bottom:12px">
          <button type="button" class="chip gray" data-dock-preset="1HSG" style="cursor:pointer">1HSG + Aspirin</button>
          <button type="button" class="chip gray" data-dock-preset="6LU7" style="cursor:pointer">6LU7 + Nirmatrelvir</button>
          <button type="button" class="chip gray" data-dock-preset="caffeine" style="cursor:pointer">Caffeine</button>
        </div>
        <div style="margin-bottom:12px;padding:10px;border:1px solid #1e293b;background:#060d18">
          <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px">Pure Custom Grid Box &amp; Vina Tuning</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
            <div>
              <label style="font-size:9.5px;color:#94a3b8">Center X (Å)</label>
              <input type="number" id="dockCustomCx" value="16.0" step="0.5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
            </div>
            <div>
              <label style="font-size:9.5px;color:#94a3b8">Center Y (Å)</label>
              <input type="number" id="dockCustomCy" value="26.5" step="0.5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
            </div>
            <div>
              <label style="font-size:9.5px;color:#94a3b8">Center Z (Å)</label>
              <input type="number" id="dockCustomCz" value="3.8" step="0.5" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
            <div>
              <label style="font-size:9.5px;color:#94a3b8">Search Exhaustiveness (1–32)</label>
              <input type="number" id="dockCustomExhaust" value="8" min="1" max="32" step="1" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
            </div>
            <div>
              <label style="font-size:9.5px;color:#94a3b8">Grid Box Dimension (Å)</label>
              <input type="number" id="dockCustomSize" value="20" min="8" max="60" step="2" style="padding:4px;font-size:11px;background:#0d1522;border:1px solid #22314a;color:#fff;width:100%" />
            </div>
          </div>
        </div>
        <label class="check" style="margin-bottom:10px"><input type="checkbox" id="dockWater" checked /> Strip crystallographic waters</label>
        <label class="check" style="margin-bottom:12px"><input type="checkbox" id="dockMetal" checked /> Keep structural metals / cofactors</label>
        <button type="button" class="btn primary" id="dockRun" style="width:100%">Execute AutoDock Vina pipeline</button>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Pipeline log</h2><span class="hint" id="dockState">idle</span></div>
        <div id="dockLog" class="mono" style="font-size:10.5px;line-height:1.75;color:var(--muted);min-height:96px"></div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><h2>Docked complex</h2><span class="hint" id="dockBadge">no structure</span></div>
        <div id="dockViewer" style="height:340px;border-radius: 0;overflow:hidden;border:1px solid var(--line);background:#0a0a0a;position:relative">
          <div class="empty" style="display:grid;place-items:center;height:100%">Run the pipeline to render the receptor–ligand complex</div>
        </div>
        <div class="tag-row" style="margin-top:9px">
          <button type="button" class="btn sm" id="dockSpin">Spin</button>
          <button type="button" class="btn sm" id="dockReset">Reset view</button>
          <button type="button" class="btn sm" id="dockDownload" disabled>Download PDB</button>
          <a class="btn sm" href="/" style="text-decoration:none">Classic workbench →</a>
        </div>
        <p class="note" id="dockViewerNote">The 3D viewer loads from 3Dmol.org on first result. If it is blocked, the scoring table and PDB download still work.</p>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Vina scoring &amp; binding modes</h2><span class="hint" id="dockBest"></span></div>
        <div id="dockTable"><div class="empty">Nine poses are generated per run; mode 1 is the global minimum.</div></div>
        <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
          <div style="font-size:11px;font-weight:700;color:#38bdf8;margin-bottom:4px">Vina Free Energy Landscape &amp; RMSD Pose Distribution</div>
          <canvas id="dockCanvas" class="chart" style="width:100%;height:180px;display:block"></canvas>
        </div>
      </div>
    </div>
  </div>`;

  bindStructureUpload(root, "dockLigandStruct", (enriched) => {
    const cardEl = root.querySelector("#dockLigandCard");
    if (cardEl) cardEl.innerHTML = renderStructureCard(enriched);
    const ligandInput = root.querySelector("#dockLigand");
    if (ligandInput && enriched.smiles) ligandInput.value = enriched.smiles;
    drawDockCanvas(root.querySelector("#dockCanvas"), -7.8);
  });

  drawDockCanvas(root.querySelector("#dockCanvas"), -7.5);

  const log = (msg, tone = "") => {
    const el = root.querySelector("#dockLog");
    const line = document.createElement("div");
    line.textContent = `> ${msg}`;
    if (tone === "ok") line.style.color = "#6ee7b7";
    else if (tone === "err") line.style.color = "#fda4af";
    else if (tone === "step") line.style.color = "#ffb3c4";
    el.appendChild(line);
    el.scrollTop = el.scrollHeight;
  };

  const setState = (s) => (root.querySelector("#dockState").textContent = s);

  root.querySelectorAll("[data-dock-preset]").forEach((chip) =>
    chip.addEventListener("click", () => {
      const preset = PRESETS[chip.dataset.dockPreset];
      root.querySelector("#dockProtein").value = chip.dataset.dockPreset === "caffeine" ? "1HSG" : chip.dataset.dockPreset;
      root.querySelector("#dockLigand").value = preset.ligand;
      root.querySelectorAll("[data-dock-preset]").forEach((c) => (c.className = "chip gray"));
      chip.className = "chip cyan";
    })
  );

  const dockPubchemBtn = root.querySelector("#dockPubchemBtn");
  const dockPubchemStatus = root.querySelector("#dockPubchemStatus");
  const dockLigandInput = root.querySelector("#dockLigand");

  if (dockPubchemBtn) {
    dockPubchemBtn.addEventListener("click", async () => {
      const q = dockLigandInput?.value?.trim();
      if (!q) {
        if (dockPubchemStatus) dockPubchemStatus.innerHTML = `<span style="color:#fbbf24">Enter a molecule name (e.g. Paracetamol, Ibuprofen).</span>`;
        return;
      }
      if (dockPubchemStatus) dockPubchemStatus.innerHTML = `<span style="color:#38bdf8">Fetching SMILES from NCBI PubChem...</span>`;
      try {
        let pubData = null;
        try {
          const res = await fetch(`/api/pubchem?name=${encodeURIComponent(q)}`);
          if (res.ok) pubData = await res.json();
        } catch (_) {}

        if (!pubData || !pubData.smiles) {
          const directUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/CanonicalSMILES,MolecularWeight/JSON`;
          const resp = await fetch(directUrl);
          if (resp.ok) {
            const d = await resp.json();
            const props = d?.PropertyTable?.Properties?.[0];
            if (props) {
              pubData = { smiles: props.CanonicalSMILES, mw: props.MolecularWeight };
            }
          }
        }

        if (!pubData || !pubData.smiles) {
          throw new Error(`PubChem could not resolve SMILES for "${q}"`);
        }

        dockLigandInput.value = pubData.smiles;
        if (dockPubchemStatus) {
          dockPubchemStatus.innerHTML = `<span style="color:#34d399">✅ Loaded SMILES for <strong>${esc(q)}</strong> (MW ${fmt(pubData.mw || 0, 1)} g/mol)</span>`;
        }
      } catch (err) {
        if (dockPubchemStatus) {
          dockPubchemStatus.innerHTML = `<span style="color:#f87171">PubChem error: ${esc(err.message || String(err))}.</span>`;
        }
      }
    });
  }

  let currentPdb = "";
  let spinning = true;
  let viewer = null;

  const mount = async (pdb) => {
    const host = root.querySelector("#dockViewer");
    host.innerHTML = "";
    try {
      const $3Dmol = await loadViewer();
      if (!host.isConnected) return;
      if (moduleViewer) {
        try {
          moduleViewer.spin(false);
          moduleViewer.clear();
        } catch (_) {}
      }
      viewer = $3Dmol.createViewer(host, { backgroundColor: "#0a0a0a" });
      moduleViewer = viewer;
      viewer.addModel(pdb, "pdb");
      viewer.setStyle({ hetflag: false }, { cartoon: { color: "#ff9db2", thickness: 0.4 } });
      viewer.setStyle({ hetflag: true }, { stick: { colorscheme: "greenCarbon", radius: 0.28 } });
      viewer.zoomTo();
      viewer.render();
      viewer.spin("y", 0.6);
      spinning = true;
      root.querySelector("#dockViewerNote").textContent =
        "Protein as a coral-pink cartoon, ligand as element-coloured sticks. Drag to rotate, scroll to zoom.";
      const guard = setInterval(() => {
        if (!host.isConnected) {
          try {
            viewer.spin(false);
            viewer.clear();
          } catch (_) {}
          if (moduleViewer === viewer) moduleViewer = null;
          clearInterval(guard);
        }
      }, 1500);
    } catch (err) {
      host.innerHTML = `<div class="empty" style="display:grid;place-items:center;height:100%;gap:6px">
        <div>3D viewer unavailable</div>
        <div class="small">${err.message} — download the complex below to inspect it locally.</div>
      </div>`;
      root.querySelector("#dockViewerNote").textContent =
        "The viewer is loaded from 3Dmol.org. The scoring table and the PDB download do not depend on it.";
    }
  };

  const renderResult = (data) => {
    const best = data.poses[0];
    root.querySelector("#dockBest").textContent = `best ${fmt(best.affinity_kcal_mol, 2)} kcal/mol`;
    root.querySelector("#dockBadge").textContent = `${data.stats.protein_atoms_kept} atoms`;
    root.querySelector("#dockTable").innerHTML = table(
      ["Mode", "Affinity", "RMSD l.b.", "RMSD u.b."],
      data.poses.map((p, i) => ({
        hi: i === 0,
        cells: [
          `<b>${p.mode}</b>${i === 0 ? ' <span class="chip cyan">best</span>' : ""}`,
          `${fmt(p.affinity_kcal_mol, 3)} kcal/mol`,
          `${fmt(p.rmsd_lb, 2)} Å`,
          `${fmt(p.rmsd_ub, 2)} Å`,
        ],
      }))
    );
    const grid = data.center.map((v) => fmt(v, 1)).join(", ");
    const summary = root.querySelector("#dockSummary");
    const markup = stats([
      { k: "Best affinity", v: fmt(best.affinity_kcal_mol, 2), unit: "kcal/mol", tone: "ok" },
      { k: "Rotatable bonds", v: data.rotatable_bonds },
      { k: "Waters removed", v: data.stats.water_atoms_removed },
      { k: "Heteroatoms", v: data.stats.hetero_atoms_removed },
      { k: "Grid centre", v: grid },
      { k: "Box", v: data.box_size.map((v) => fmt(v, 1)).join(" × ") },
    ]);
    if (summary) summary.innerHTML = markup;
    else
      root.querySelector("#dockTable").insertAdjacentHTML(
        "beforebegin",
        `<div id="dockSummary" style="margin-bottom:12px">${markup}</div>`
      );

    void summary;
  };

  const run = async () => {
    const protein = root.querySelector("#dockProtein").value.trim() || "1HSG";
    const ligand = root.querySelector("#dockLigand").value.trim() || "CC(=O)Oc1ccccc1C(=O)O";
    const removeWater = root.querySelector("#dockWater").checked;
    const btn = root.querySelector("#dockRun");
    const logEl = root.querySelector("#dockLog");

    logEl.innerHTML = "";
    btn.disabled = true;
    btn.textContent = "Running…";
    setState("running");
    log(`inputs: protein="${protein}" ligand="${ligand.slice(0, 48)}"`, "step");

    try {
      const cx = parseFloat(root.querySelector("#dockCustomCx")?.value || "16.0");
      const cy = parseFloat(root.querySelector("#dockCustomCy")?.value || "26.5");
      const cz = parseFloat(root.querySelector("#dockCustomCz")?.value || "3.8");
      const boxDimension = parseFloat(root.querySelector("#dockCustomSize")?.value || "20.0");
      const exhaustiveness = parseInt(root.querySelector("#dockCustomExhaust")?.value || "8", 10);

      const res = await fetch("/api/dock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          protein,
          ligand,
          removeWater,
          center: [cx, cy, cz],
          box_size: [boxDimension, boxDimension, boxDimension],
          exhaustiveness,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "docking pipeline failed");

      log(`preparation: removed ${data.stats.water_atoms_removed} waters, kept ${data.stats.protein_atoms_kept} protein atoms`);
      log(`grid centre ${data.center.map((v) => fmt(v, 2)).join(", ")} · ${data.rotatable_bonds} rotatable bonds`);
      log(`vina: ${data.poses.length} modes · best ${fmt(data.poses[0].affinity_kcal_mol, 2)} kcal/mol`, "ok");
      setState("finished");

      renderResult(data);
      currentPdb = data.complex_pdb;
      root.querySelector("#dockDownload").disabled = false;
      await mount(data.complex_pdb);
    } catch (err) {
      setState("failed");
      log(`error: ${err.message}`, "err");
      root.querySelector("#dockTable").innerHTML = `<div class="empty">No result — ${err.message}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Execute AutoDock Vina pipeline";
    }
  };

  root.querySelector("#dockRun").addEventListener("click", run);
  root.querySelector("#dockSpin").addEventListener("click", () => {
    if (!viewer) return;
    spinning = !spinning;
    viewer.spin(spinning ? "y" : false, 0.6);
  });
  root.querySelector("#dockReset").addEventListener("click", () => {
    if (!viewer) return;
    viewer.zoomTo();
    viewer.render();
  });
  root.querySelector("#dockDownload").addEventListener("click", () => {
    if (!currentPdb) return;
    const blob = new Blob([currentPdb], { type: "chemical/x-pdb" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "docked_complex.pdb";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });

  root.querySelector("#dockLigand").addEventListener("keydown", (e) => {
    if (e.key === "Enter") run();
  });
}

/* ================================================================== */

export default [
  {
    id: "dock-workbench",
    cat: "dock",
    icon: "⚗️",
    title: "Molecular docking workbench",
    blurb:
      "The DockFlow pipeline inside the suite: two inputs, receptor cleanup, AutoDock Vina scoring across nine modes and a live 3D complex.",
    keywords: "docking autodock vina pdb smiles receptor ligand binding affinity 3dmol discovery studio",
    render: dockingWorkbench,
  },
];
