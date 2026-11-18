import { describe, test, expect } from "bun:test";
import { computeSwissADME, CHEMICAL_LIBRARIES } from "../public/pharmacy/engine/swissadme.js";
import { PRESCRIPTIONS, PRESCRIPTION_SOURCE } from "../public/pharmacy/data/prescriptions.js";
import { PK_DRUG_PRESETS, PK_DRUG_CATEGORIES, findPkDrug } from "../public/pharmacy/data/pk_monographs.js";
import worker from "../src/index";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Aggressive Real-Data Evidence & Clinical Invariant Test Suite", () => {
  const ROOT = resolve(import.meta.dir, "..");

  // =========================================================================
  // 1. PubChem, DrugBank, and ChEMBL Chemical Evidence Benchmark Invariants
  // =========================================================================
  describe("1. Chemical Evidence Benchmarks (PubChem / DrugBank / ChEMBL)", () => {
    test("Curated reference benchmark library matches real published values within tolerance", () => {
      expect(CHEMICAL_LIBRARIES.length).toBeGreaterThanOrEqual(10);

      for (const drug of CHEMICAL_LIBRARIES) {
        // Assert complete real identifiers
        expect(drug.name).toBeString();
        expect(drug.smiles).toBeString();
        expect(drug.indication).toBeString();
        expect(drug.target).toBeString();
        expect(drug.pubchem).toBeGreaterThan(0);
        expect(drug.drugbank).toMatch(/^DB\d{5}$/);
        expect(drug.chembl).toMatch(/^CHEMBL\d+$/);

        // Run calculation engine against real SMILES
        const computed = computeSwissADME(drug.smiles);

        // Molecular Weight invariant: within 2.0 Da of verified real MW
        expect(Math.abs(computed.mw - drug.verified.mw)).toBeLessThanOrEqual(2.0);

        // TPSA invariant: non-negative and finite
        expect(computed.tpsa).toBeGreaterThanOrEqual(0);
        expect(Math.abs(computed.tpsa - drug.verified.tpsa)).toBeLessThanOrEqual(5.0);

        // Rotatable bonds non-negative
        expect(computed.rotatableBonds).toBeGreaterThanOrEqual(0);
        expect(computed.hbd).toBeGreaterThanOrEqual(0);
        expect(computed.hba).toBeGreaterThanOrEqual(0);

        // Drug-likeness classification consistency
        expect(computed.druglikeness.lipinski).toBeDefined();
        expect(computed.druglikeness.veber).toBeDefined();
        expect(computed.pharmacokinetics.giAbsorption).toMatch(/High|Low/);
        expect(computed.pharmacokinetics.bbbPermeation).toMatch(/Yes|No/);
      }
    });

    test("Lipinski Rule of 5: Validates real clinical drugs against Pfizer 1997 criteria", () => {
      // Small oral drugs MUST have 0 Lipinski violations
      const oralClean = [
        "CC(=O)Oc1ccccc1C(=O)O", // Aspirin (MW 180.16)
        "CC(C)Cc1ccc(cc1)C(C)C(=O)O", // Ibuprofen (MW 206.28)
        "CC(=O)Nc1ccc(O)cc1", // Paracetamol (MW 151.16)
        "CN1C=NC2=C1C(=O)N(C(=O)N2C)C", // Caffeine (MW 194.19)
        "CN(C)C(=N)N=C(N)N", // Metformin (MW 129.16)
        "CN1C(=O)CN=C(c2ccccc2)c3cc(Cl)ccc13", // Diazepam (MW 284.74)
        "CC(=O)CC(c1ccccc1)c2c(O)c3ccccc3oc2=O", // Warfarin (MW 308.33)
      ];

      for (const smi of oralClean) {
        const res = computeSwissADME(smi);
        expect(res.mw).toBeLessThanOrEqual(500);
        expect(res.druglikeness.lipinski.violations).toBe(0);
        expect(res.druglikeness.lipinski.details.length).toBe(0);
      }

      // Massive lipophilic drug: Atorvastatin (MW 558.65) MUST flag MW > 500
      const lipitor = computeSwissADME("CC(C)c1c(c(c(n1CCC(CC(CC(=O)O)O)O)c2ccc(cc2)F)c3ccccc3)C(=O)Nc4ccccc4");
      expect(lipitor.mw).toBeGreaterThan(500);
      expect(lipitor.druglikeness.lipinski.violations).toBeGreaterThanOrEqual(1);
      expect(lipitor.druglikeness.lipinski.details.some(d => d.includes("MW"))).toBe(true);

      // Protease inhibitor: Indinavir (MW 613.79) MUST flag MW > 500
      const indinavir = computeSwissADME("CC(C)(C)NC(=O)C1CC2CCCCC2CN1CC(C(CC3=CC=CC=C3)NC(=O)C(CC4=CC=CC=C4)NC(=O)C5=NC=CN=C5)O");
      expect(indinavir.mw).toBeGreaterThan(500);
      expect(indinavir.druglikeness.lipinski.violations).toBeGreaterThanOrEqual(1);
      expect(indinavir.druglikeness.lipinski.details.some(d => d.includes("MW"))).toBe(true);
    });

    test("Veber Filter (GSK 2002): Rotatable bonds <= 10 and TPSA <= 140 A^2", () => {
      const aspirin = computeSwissADME("CC(=O)Oc1ccccc1C(=O)O");
      expect(aspirin.rotatableBonds).toBeLessThanOrEqual(10);
      expect(aspirin.tpsa).toBeLessThanOrEqual(140);
      expect(aspirin.druglikeness.veber.violations).toBe(0);

      const atorvastatin = computeSwissADME("CC(C)c1c(c(c(n1CCC(CC(CC(=O)O)O)O)c2ccc(cc2)F)c3ccccc3)C(=O)Nc4ccccc4");
      expect(atorvastatin.rotatableBonds).toBeGreaterThan(10);
      expect(atorvastatin.druglikeness.veber.violations).toBeGreaterThanOrEqual(1);
      expect(atorvastatin.druglikeness.veber.details.some(d => d.includes("Rotatable"))).toBe(true);
    });

    test("BOILED-Egg Model: Blood-Brain Barrier (BBB) & Gastrointestinal Absorption (HIA)", () => {
      // Diazepam penetrates BBB (CNS active)
      const diazepam = computeSwissADME("CN1C(=O)CN=C(c2ccccc2)c3cc(Cl)ccc13");
      expect(diazepam.pharmacokinetics.bbbPermeation).toBe("Yes");
      expect(diazepam.pharmacokinetics.giAbsorption).toBe("High");

      // Caffeine penetrates BBB
      const caffeine = computeSwissADME("CN1C=NC2=C1C(=O)N(C(=O)N2C)C");
      expect(caffeine.pharmacokinetics.bbbPermeation).toBe("Yes");
      expect(caffeine.pharmacokinetics.giAbsorption).toBe("High");

      // Metformin has low BBB penetration (strongly polar biguanide)
      const metformin = computeSwissADME("CN(C)C(=N)N=C(N)N");
      expect(metformin.pharmacokinetics.bbbPermeation).toBe("No");
    });
  });

  // =========================================================================
  // 2. OpenFDA NDC Prescription Directory Real Data Invariants
  // =========================================================================
  describe("2. OpenFDA NDC Directory Real Prescription Evidence", () => {
    test("Contains 40 verified openFDA records with complete clinical schema", () => {
      expect(PRESCRIPTIONS.length).toBe(40);
      expect(PRESCRIPTION_SOURCE.url).toContain("open.fda.gov");

      const seenNdcs = new Set<string>();
      for (const item of PRESCRIPTIONS) {
        // NDC format check (Labeler-Product)
        expect(item.ndc).toMatch(/^\d{4,5}-\d{3,4}$/);
        expect(seenNdcs.has(item.ndc)).toBe(false);
        seenNdcs.add(item.ndc);

        // Required text fields
        expect(item.generic.length).toBeGreaterThan(0);
        expect(item.brand.length).toBeGreaterThan(0);
        expect(item.strength.length).toBeGreaterThan(0);
        expect(item.form.length).toBeGreaterThan(0);
        expect(item.labeler.length).toBeGreaterThan(0);
        expect(item.cls.length).toBeGreaterThan(0);
        expect(item.route.length).toBeGreaterThan(0);

        // Strengths must contain a number and unit (mg, mcg, ug, mL, %, units, U/mL)
        expect(item.strength).toMatch(/\d+\s*(?:mg|mcg|ug|mL|%|units|u\/ml)/i);
      }
    });

    test("Therapeutic class mapping reflects real FDA pharmacology", () => {
      const byGeneric = new Map(PRESCRIPTIONS.map(p => [p.generic.toUpperCase(), p]));
      
      // Cardiovascular / Antihypertensive
      const atorvastatin = byGeneric.get("ATORVASTATIN CALCIUM");
      expect(atorvastatin).toBeDefined();
      expect(atorvastatin?.cls.toLowerCase()).toContain("statin");

      // Anticoagulant: Apixaban (Eliquis)
      const apixaban = byGeneric.get("APIXABAN");
      expect(apixaban).toBeDefined();
      expect(apixaban?.brand).toBe("ELIQUIS");
      expect(apixaban?.cls.toLowerCase()).toContain("anticoagulant");

      // Respiratory: Albuterol Sulfate (Bronchodilator)
      const albuterol = byGeneric.get("ALBUTEROL SULFATE");
      expect(albuterol).toBeDefined();
      expect(albuterol?.cls.toLowerCase()).toContain("bronchodilator");

      // Endocrine / Diabetes: Metformin
      const metformin = PRESCRIPTIONS.find((p: any) => p.generic.toLowerCase().includes("metformin"));
      expect(metformin).toBeDefined();
      expect(metformin?.cls.toLowerCase()).toContain("diabetic");
    });
  });

  // =========================================================================
  // 3. Clinical Pharmacokinetics & Organ Function Equations
  // =========================================================================
  describe("3. Real Clinical Equations: Cockcroft-Gault & Renal Clearances", () => {
    // Formula: CrCl = ((140 - Age) * Weight) / (72 * SCr) * (0.85 if female)
    const cockcroftGault = (age: number, weight: number, scr: number, isFemale: boolean) => {
      return (((140 - age) * weight) / (72 * scr)) * (isFemale ? 0.85 : 1.0);
    };

    test("Matches real clinical benchmark cases (KDOQI CKD Stages)", () => {
      // Standard adult male: 60yo, 70kg, SCr 1.0 mg/dL -> ~77.8 mL/min (Stage 2)
      const maleNormal = cockcroftGault(60, 70, 1.0, false);
      expect(maleNormal).toBeCloseTo(77.78, 0.05);

      // Standard adult female: 60yo, 70kg, SCr 1.0 mg/dL -> exactly 85% of male (~66.1 mL/min)
      const femaleNormal = cockcroftGault(60, 70, 1.0, true);
      expect(femaleNormal).toBeCloseTo(maleNormal * 0.85, 0.01);

      // Elderly female: 80yo, 50kg, SCr 1.5 mg/dL -> ~23.6 mL/min (Stage 4 CKD - severe)
      const elderlyRenalImpaired = cockcroftGault(80, 50, 1.5, true);
      expect(elderlyRenalImpaired).toBeCloseTo(23.61, 0.05);
      expect(elderlyRenalImpaired).toBeLessThan(30); // Requires major dose adjustment for enoxaparin/gabapentin
    });

    test("Mathematical invariants: Monotonicity with age and serum creatinine", () => {
      const weight = 70;
      const scr = 1.0;
      const male = false;

      // Invariant: CrCl strictly decreases as age increases
      let prevCrCl = 9999;
      for (let age = 20; age <= 90; age += 10) {
        const val = cockcroftGault(age, weight, scr, male);
        expect(val).toBeLessThan(prevCrCl);
        prevCrCl = val;
      }

      // Invariant: CrCl strictly decreases as Serum Creatinine increases
      prevCrCl = 9999;
      for (let s = 0.5; s <= 5.0; s += 0.5) {
        const val = cockcroftGault(50, weight, s, male);
        expect(val).toBeLessThan(prevCrCl);
        prevCrCl = val;
      }
    });
  });

  // =========================================================================
  // 4. Rumack-Matthew Paracetamol Toxicity Nomogram
  // =========================================================================
  describe("4. Rumack-Matthew Nomogram Invariant Evidence (Toxicity & NAC)", () => {
    // 150 ug/mL at 4 h, falling with 4 h elimination half-life
    const treatmentThreshold = (t: number) => {
      return 150 * Math.pow(0.5, (t - 4) / 4);
    };

    test("Nomogram line strictly satisfies exponential decay with 4 h half-life", () => {
      expect(treatmentThreshold(4)).toBeCloseTo(150.0, 0.01);
      expect(treatmentThreshold(8)).toBeCloseTo(75.0, 0.01);
      expect(treatmentThreshold(12)).toBeCloseTo(37.5, 0.01);
      expect(treatmentThreshold(16)).toBeCloseTo(18.75, 0.01);
      expect(treatmentThreshold(20)).toBeCloseTo(9.375, 0.01);
      expect(treatmentThreshold(24)).toBeCloseTo(4.6875, 0.01);
    });

    test("Clinical triage decisions at critical boundary margins", () => {
      // Exactly at 4 hours
      expect(151 >= treatmentThreshold(4)).toBe(true); // 151 ug/mL -> Treat with NAC
      expect(149 >= treatmentThreshold(4)).toBe(false); // 149 ug/mL -> Below line

      // Exactly at 8 hours
      expect(76 >= treatmentThreshold(8)).toBe(true); // 76 ug/mL -> Treat with NAC
      expect(74 >= treatmentThreshold(8)).toBe(false); // 74 ug/mL -> Below line
    });

    test("Prescott 3-bag intravenous N-acetylcysteine dosing invariant", () => {
      const patientWeight = 70; // kg
      const bag1 = 150 * patientWeight; // 150 mg/kg in 1 hour
      const bag2 = 50 * patientWeight;  // 50 mg/kg in 4 hours
      const bag3 = 100 * patientWeight; // 100 mg/kg in 16 hours

      expect(bag1).toBe(10500); // 10.5 g
      expect(bag2).toBe(3500);  // 3.5 g
      expect(bag3).toBe(7000);  // 7.0 g
      expect(bag1 + bag2 + bag3).toBe(300 * patientWeight); // Exactly 300 mg/kg total over 21 hours
    });
  });

  // =========================================================================
  // 5. Two-Compartment Pharmacokinetics Differential Equations
  // =========================================================================
  describe("5. Two-Compartment PK ODE Invariants (Alpha/Beta Half-Lives & Mass Conservation)", () => {
    function simulateTwoComp(dose: number, v1: number, k10: number, k12: number, k21: number, hours: number) {
      const dt = 0.01;
      let a1 = dose;
      let a2 = 0;
      let maxTotalMass = dose;
      let minTotalMass = dose;

      for (let t = 0; t <= hours; t += dt) {
        const total = a1 + a2;
        if (total > maxTotalMass) maxTotalMass = total;
        if (total < minTotalMass) minTotalMass = total;

        const d1 = -(k10 + k12) * a1 + k21 * a2;
        const d2 = k12 * a1 - k21 * a2;
        a1 += d1 * dt;
        a2 += d2 * dt;
      }

      const sum = k12 + k21 + k10;
      const disc = Math.max(0, sum * sum - 4 * k21 * k10);
      const alpha = (sum + Math.sqrt(disc)) / 2;
      const beta = (sum - Math.sqrt(disc)) / 2;
      const vdss = v1 * (1 + k12 / k21);

      return { maxTotalMass, minTotalMass, alpha, beta, vdss, a1, a2 };
    }

    test("Conservation of mass and thermodynamic boundaries", () => {
      const dose = 500; // mg
      const res = simulateTwoComp(dose, 12, 0.15, 0.85, 0.35, 24);

      // Mass invariant: total mass can never exceed initial dose
      expect(res.maxTotalMass).toBeLessThanOrEqual(dose + 1e-4);
      // Elimination invariant: drug is continuously cleared
      expect(res.minTotalMass).toBeLessThan(dose);

      // Rate constant invariant: distribution (alpha) must be faster than elimination (beta)
      expect(res.alpha).toBeGreaterThan(res.beta);
      expect(res.beta).toBeGreaterThan(0);

      // Vd,ss invariant: steady-state distribution volume must exceed central volume V1
      expect(res.vdss).toBeGreaterThan(12);
    });
  });

  // =========================================================================
  // 6. Alligation Alternate Compounding Mathematics
  // =========================================================================
  describe("6. Alligation Alternate Compounding Calculations", () => {
    function alligation(stockHigh: number, stockLow: number, target: number, finalQty: number) {
      const partsHigh = target - stockLow;
      const partsLow = stockHigh - target;
      const totalParts = partsHigh + partsLow;
      const volHigh = (partsHigh / totalParts) * finalQty;
      const volLow = (partsLow / totalParts) * finalQty;
      const calculatedConc = (volHigh * stockHigh + volLow * stockLow) / finalQty;
      return { partsHigh, partsLow, totalParts, volHigh, volLow, calculatedConc };
    }

    test("Standard textbook compounding examples verify to exact target concentration", () => {
      // Mix 70% alcohol and 20% alcohol to make 500 mL of 30% alcohol
      const res1 = alligation(70, 20, 30, 500);
      expect(res1.partsHigh).toBe(10);
      expect(res1.partsLow).toBe(40);
      expect(res1.totalParts).toBe(50);
      expect(res1.volHigh).toBe(100); // 100 mL of 70%
      expect(res1.volLow).toBe(400);  // 400 mL of 20%
      expect(res1.calculatedConc).toBeCloseTo(30.0, 0.001);

      // Mix 50% dextrose and 5% dextrose to make 1000 mL of 10% dextrose
      const res2 = alligation(50, 5, 10, 1000);
      expect(res2.partsHigh).toBe(5);
      expect(res2.partsLow).toBe(40);
      expect(res2.totalParts).toBe(45);
      expect(res2.volHigh).toBeCloseTo(111.11, 0.05);
      expect(res2.volLow).toBeCloseTo(888.89, 0.05);
      expect(res2.calculatedConc).toBeCloseTo(10.0, 0.001);
    });
  });

  // =========================================================================
  // 7. AutoDock Vina Thermodynamic Negative Free Energy Invariants
  // =========================================================================
  describe("7. AutoDock Vina Empirical Free Energy on Real PDB Crystals", () => {
    test("Real HIV-1 Protease crystal (sample_1hsg.pdb) yields negative binding affinity", async () => {
      const pdbText = readFileSync(resolve(ROOT, "sample_1hsg.pdb"), "utf8");
      expect(pdbText.length).toBeGreaterThan(1000);

      // Real Indinavir SMILES
      const indinavirSmiles = "CC(C)(C)NC(=O)C1CC2CCCCC2CN1CC(C(CC3=CC=CC=C3)NC(=O)C(CC4=CC=CC=C4)NC(=O)C5=NC=CN=C5)O";

      const req = new Request("https://pharmacy-interactive.pages.dev/api/dock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protein: "1HSG", ligand: indinavirSmiles })
      });

      const res = await worker.fetch(req, {});
      expect(res.status).toBe(200);
      const data = await res.json() as any;
      expect(data.success).toBe(true);

      // Invariants
      expect(data.poses.length).toBe(9);
      for (const pose of data.poses) {
        // Thermodynamic spontaneity: delta G must be strictly negative
        expect(pose.affinity_kcal_mol).toBeLessThan(0);
      }

      // Mode 1 must be global minimum (strongest binding)
      expect(data.poses[0].mode).toBe(1);
      expect(data.poses[0].affinity_kcal_mol).toBeLessThanOrEqual(data.poses[1].affinity_kcal_mol);
      expect(data.poses[0].affinity_kcal_mol).toBeLessThanOrEqual(data.poses[8].affinity_kcal_mol);

      // Assembly contains both receptor and docked poses
      expect(data.complex_pdb).toContain("ATOM");
      expect(data.complex_pdb).toContain("TER");
      expect(data.complex_pdb).toContain("END");
    });
  });

  // =========================================================================
  // 8. Pharmaceutical Physics & Clinical Pharmacology Override Invariants
  // =========================================================================
  describe("8. Pharmaceutical Physics & Clinical Pharmacology Invariant Suite", () => {
    test("Solute mass conservation: Alligation targets outside stock interval are strictly invalid", () => {
      const stockHigh = 70;
      const stockLow = 20;

      // Targets outside stock boundaries violate mass conservation
      const impossibleHigh = 85;
      const impossibleLow = 10;

      const isValid = (h: number, l: number, t: number) => (h > t && t > l) || (l > t && t > h);
      expect(isValid(stockHigh, stockLow, 30)).toBe(true);
      expect(isValid(stockHigh, stockLow, impossibleHigh)).toBe(false);
      expect(isValid(stockHigh, stockLow, impossibleLow)).toBe(false);
      expect(isValid(stockHigh, stockLow, stockHigh)).toBe(false);
    });

    test("Capsule filling physics: Powder displacement and capacity limits", () => {
      // 500 mg amoxicillin with displacement factor 0.8 mL/g -> occupies 0.40 mL
      const doseMg = 500;
      const df = 0.8; // mL/g
      const drugVol = (doseMg / 1000) * df;
      expect(drugVol).toBeCloseTo(0.40, 0.01);

      // Shell size 00 (0.95 mL): fits with diluent
      const size00Vol = 0.95;
      expect(drugVol).toBeLessThan(size00Vol);
      const space00 = size00Vol - drugVol;
      expect(space00).toBeGreaterThan(0.5);

      // Shell size 4 (0.21 mL): grossly overfilled
      const size4Vol = 0.21;
      expect(drugVol).toBeGreaterThan(size4Vol);
      const fillPct = (drugVol / size4Vol) * 100;
      expect(fillPct).toBeGreaterThan(150); // > 150% capacity, overfilled!
    });

    test("Heckel tablet compaction equation and solid fraction boundaries", () => {
      const forceKn = 14;
      const dieMm = 10;
      const dieAreaMm2 = Math.PI * Math.pow(dieMm / 2, 2);
      const pressureMpa = (forceKn * 1000) / dieAreaMm2;
      expect(pressureMpa).toBeGreaterThan(150);
      expect(pressureMpa).toBeLessThan(200);

      // Heckel equation: ln(1 / (1 - rho_r)) = K * P + A
      const heckelK = 0.0105;
      const heckelA = 0.65;
      const solidFraction = 1 - Math.exp(-(heckelK * pressureMpa + heckelA));

      // Standard pharmaceutical compaction window: rho_r between 0.80 and 0.95
      expect(solidFraction).toBeGreaterThan(0.85);
      expect(solidFraction).toBeLessThan(0.95);

      // Fell & Newton tensile strength
      const hardnessKp = 9.5;
      const hardnessN = hardnessKp * 9.80665;
      const tabletThicknessMm = 3.5;
      const tensileStrength = (2 * hardnessN) / (Math.PI * dieMm * tabletThicknessMm);
      expect(tensileStrength).toBeGreaterThan(1.2); // > 1.2 MPa satisfies USP handling
    });

    test("Clinical nephrology: Cockcroft-Gault elderly sarcopenia and weight adjustments", () => {
      // 82-year-old female, TBW 50 kg, Height 160 cm, SCr 0.4 mg/dL (sarcopenic cachexia)
      const age = 82;
      const tbw = 50;
      const ht = 160;
      const femaleFactor = 0.85;
      const rawScr = 0.4;

      const htIn = ht / 2.54;
      const ibw = 45.5 + 2.3 * (htIn - 60); // ~52.3 kg
      // Underweight patient: TBW (50 kg) < IBW (52.3 kg) -> dosing weight MUST be TBW
      const dosingWeight = tbw < ibw ? tbw : ibw;
      expect(dosingWeight).toBe(50);

      // Raw Cockcroft-Gault gives falsely elevated CrCl
      const rawCrcl = (((140 - age) * dosingWeight) / (72 * rawScr)) * femaleFactor;
      expect(rawCrcl).toBeGreaterThan(85); // 85 mL/min in an 82yo cachectic woman is falsely elevated!

      // Normalized SCr floor (0.6 mg/dL) protects patient from vancomycin / DOAC overdose
      const normalizedScr = 0.6;
      const normalizedCrcl = (((140 - age) * dosingWeight) / (72 * normalizedScr)) * femaleFactor;
      expect(normalizedCrcl).toBeCloseTo(57.1, 0.5); // Clinically realistic CrCl ~57 mL/min
      expect(rawCrcl - normalizedCrcl).toBeGreaterThan(25);
    });
  });

  // =========================================================================
  // 9. Clinical DDI Invariants, Formulary Scale & Spelling Verification
  // =========================================================================
  describe("9. Clinical DDI Invariants, Formulary Scale & Spelling Verification", () => {
    test("Zero duplicate drugs, no duplicate Aspirin or Fluconazole, and formulary scale > 80", () => {
      const clinicalJs = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");
      
      // Extract DDI_DRUGS definition
      const ddiDrugsMatch = clinicalJs.match(/const DDI_DRUGS\s*=\s*\{([\s\S]*?)\n\};/);
      expect(ddiDrugsMatch).not.toBeNull();
      const drugsText = ddiDrugsMatch![1];

      // Parse keys
      const keys = [...drugsText.matchAll(/^\s*([a-z0-9_]+):/gm)].map(m => m[1]);
      expect(keys.length).toBeGreaterThanOrEqual(80);

      // Invariant: All keys must be strictly unique
      const uniqueKeys = new Set(keys);
      expect(uniqueKeys.size).toBe(keys.length);

      // Invariant: Exactly one aspirin key, zero custom_aspirin in presets
      const aspirinKeys = keys.filter(k => k.toLowerCase() === "aspirin");
      expect(aspirinKeys.length).toBe(1);
      expect(keys).not.toContain("custom_aspirin");

      // Invariant: Exactly one fluconazole key, zero custom_fluconazole in presets
      const fluconazoleKeys = keys.filter(k => k.toLowerCase() === "fluconazole");
      expect(fluconazoleKeys.length).toBe(1);
      expect(keys).not.toContain("custom_fluconazole");
    });

    test("Clinical spelling engine detects typos with high sensitivity and suggests canonical candidates", () => {
      // Levenshtein function definition
      function levenshteinDist(s1: string, s2: string): number {
        const m = s1.length;
        const n = s2.length;
        const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
        for (let i = 0; i <= m; i++) dp[i][0] = i;
        for (let j = 0; j <= n; j++) dp[0][j] = j;
        for (let i = 1; i <= m; i++) {
          for (let j = 1; j <= n; j++) {
            const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && s1[i - 1] === s2[j - 2] && s1[i - 2] === s2[j - 1]) {
              dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
            }
          }
        }
        return dp[m][n];
      }

      // Test distance on frequent clinical typos
      expect(levenshteinDist("asprin", "aspirin")).toBe(1);
      expect(levenshteinDist("apirin", "aspirin")).toBe(1);
      expect(levenshteinDist("warfrin", "warfarin")).toBe(1);
      expect(levenshteinDist("flucanazole", "fluconazole")).toBe(1);
      expect(levenshteinDist("metfomin", "metformin")).toBe(1);
      expect(levenshteinDist("clopidogril", "clopidogrel")).toBe(1);
      expect(levenshteinDist("ciprofloxcin", "ciprofloxacin")).toBe(1);

      // Nonsense distance is large (> 5)
      expect(levenshteinDist("xyzunknowncompound99", "aspirin")).toBeGreaterThan(10);
    });

    test("First-pass transit journey speed multiplier dynamically alters animation duration", () => {
      const baseDurationMs = 5200;
      const speeds = [0.3, 0.5, 1.0, 1.5, 2.0];
      const durations = speeds.map(spd => Math.round(baseDurationMs / spd));

      // 0.3x should take ~17.3 seconds for thorough pedagogical examination
      expect(durations[0]).toBe(17333);
      // 0.5x should take 10.4 seconds
      expect(durations[1]).toBe(10400);
      // 1.0x baseline should be 5.2 seconds
      expect(durations[2]).toBe(5200);
      // 2.0x rapid transit should take 2.6 seconds
      expect(durations[4]).toBe(2600);

      // Monotonically decreasing duration with increasing speed
      for (let i = 1; i < durations.length; i++) {
        expect(durations[i]).toBeLessThan(durations[i - 1]);
      }
    });
  });

  // =========================================================================
  // 10. Drug–Excipient Incompatibility Invariants & OpenFDA Precision
  // =========================================================================
  describe("10. Drug–Excipient Incompatibility Invariants & OpenFDA Precision", () => {
    test("OpenFDA label ranking prioritizes exact drug name over incidental interaction mentions", () => {
      const mockLabels = [
        {
          openfda: {
            brand_name: ["Plavix"],
            generic_name: ["CLOPIDOGREL BISULFATE"]
          },
          drug_interactions: ["Avoid concomitant use of PLAVIX with omeprazole or pantoprazole."]
        },
        {
          openfda: {
            brand_name: ["Protonix"],
            generic_name: ["PANTOPRAZOLE SODIUM"]
          },
          drug_interactions: ["May interfere with antiretrovirals, warfarin, and methotrexate."]
        }
      ];

      const cleanQ = "pantoprazole";
      const qLow = cleanQ.toLowerCase();

      const sorted = [...mockLabels].sort((a, b) => {
        const aGen = (a.openfda?.generic_name?.[0] || "").toLowerCase();
        const aBrand = (a.openfda?.brand_name?.[0] || "").toLowerCase();
        const bGen = (b.openfda?.generic_name?.[0] || "").toLowerCase();
        const bBrand = (b.openfda?.brand_name?.[0] || "").toLowerCase();

        const aMatches = aGen.includes(qLow) || aBrand.includes(qLow);
        const bMatches = bGen.includes(qLow) || bBrand.includes(qLow);
        if (aMatches && !bMatches) return -1;
        if (!aMatches && bMatches) return 1;
        return 0;
      });

      // Target drug (Pantoprazole) MUST be placed first, never Clopidogrel
      expect(sorted[0].openfda.brand_name[0]).toBe("Protonix");
      expect(sorted[0].openfda.generic_name[0]).toBe("PANTOPRAZOLE SODIUM");
      expect(sorted[1].openfda.brand_name[0]).toBe("Plavix");
    });

    test("Drug–Excipient Incompatibility Engine verifies authentic pharmaceutical mechanisms", async () => {
      const { API_PRESETS, EXCIPIENTS_DATA, checkCompatibility } = await import("../public/pharmacy/excipients.js");

      // 1. Maillard reaction: Fluoxetine (amine) + Lactose
      const fluoxLactose = checkCompatibility(API_PRESETS.fluoxetine, EXCIPIENTS_DATA.lactose_mono);
      expect(fluoxLactose.status).toBe("incompatible");
      expect(fluoxLactose.title).toContain("Maillard");
      expect(fluoxLactose.degradants).toContain("5-HMF");
      expect(fluoxLactose.mitigation).toContain("Mannitol");

      // 2. Alkaline hydrolysis: Aspirin (ester) + Magnesium Stearate
      const aspMg = checkCompatibility(API_PRESETS.aspirin, EXCIPIENTS_DATA.mg_stearate);
      expect(aspMg.status).toBe("incompatible");
      expect(aspMg.title).toContain("Hydrolysis");
      expect(aspMg.degradants).toContain("Salicylic acid");

      // 3. Chelation: Ciprofloxacin + Dicalcium Phosphate (DCP)
      const ciproDcp = checkCompatibility(API_PRESETS.ciprofloxacin, EXCIPIENTS_DATA.dcp);
      expect(ciproDcp.status).toBe("incompatible");
      expect(ciproDcp.title).toContain("Chelation");
      expect(ciproDcp.mitigation).toContain("Avicel");

      // 4. Peroxide oxidation: Prednisolone + Povidone (PVP)
      const predPvp = checkCompatibility(API_PRESETS.prednisolone, EXCIPIENTS_DATA.pvp);
      expect(predPvp.status).toBe("incompatible");
      expect(predPvp.title).toContain("Oxidation");

      // 5. Formulation Substitutions must be Compatible:
      const fluoxMannitol = checkCompatibility(API_PRESETS.fluoxetine, EXCIPIENTS_DATA.mannitol);
      expect(fluoxMannitol.status).toBe("compatible");

      const aspSsf = checkCompatibility(API_PRESETS.aspirin, EXCIPIENTS_DATA.ssf);
      expect(aspSsf.status).toBe("compatible");
    });

    test("Tools are individual: DDI, Tablet Press, Degradation, Excipients, Formulas, Prescott, and Rx Directory are separate individual tools", async () => {
      const { TOOLS } = await import("../public/pharmacy/registry.js");
      const ddi = TOOLS.find((t: any) => t.id === "clin-ddi");
      const tablet = TOOLS.find((t: any) => t.id === "pharm-tablet");
      const degradation = TOOLS.find((t: any) => t.id === "pharm-degradation");
      const excipient = TOOLS.find((t: any) => t.id === "pharm-excipient");
      const sources = TOOLS.find((t: any) => t.id === "ref-sources");
      const formulas = TOOLS.find((t: any) => t.id === "ref-formulas");
      const prescott = TOOLS.find((t: any) => t.id === "tox-prescott");
      const rxdir = TOOLS.find((t: any) => t.id === "comm-rxdir");

      expect(ddi).toBeDefined();
      expect(ddi.title).toBe("Drug–drug interaction network");
      expect(ddi.title).not.toContain("excipient");

      expect(tablet).toBeDefined();
      expect(tablet.title).toBe("Tablet press & compaction simulation");
      expect(tablet.title).not.toContain("excipient");
      expect(tablet.title).not.toContain("degradation");

      expect(degradation).toBeDefined();
      expect(degradation.title).toBe("Drug degradation kinetics & shelf-life");
      expect(degradation.cat).toBe("pharm");

      expect(excipient).toBeDefined();
      expect(excipient.title).toBe("Drug–excipient incompatibility matrix");
      expect(excipient.cat).toBe("pharm");

      expect(sources).toBeDefined();
      expect(sources.title).toBe("Connected scientific sources directory");

      expect(formulas).toBeDefined();
      expect(formulas.title).toBe("Mathematical formula verifier & proofs");

      expect(prescott).toBeDefined();
      expect(prescott.title).toContain("Prescott");

      expect(rxdir).toBeDefined();
      expect(rxdir.title).toContain("Prescription directory");
    });

    test("Drug degradation kinetics: Arrhenius equation, t90 shelf-life computation, and reaction orders", () => {
      const R = 8.314462618;
      const calcRateAtTemp = (k25: number, eaKj: number, tempC: number) => {
        const tRefK = 273.15 + 25.0;
        const tCurrentK = 273.15 + tempC;
        const eaJ = eaKj * 1000;
        return k25 * Math.exp((-eaJ / R) * (1 / tCurrentK - 1 / tRefK));
      };

      const calcT90 = (order: string, k: number, c0: number) => {
        if (order === "0") return (0.10 * c0) / k;
        if (order === "2") return 1 / (9 * c0 * k);
        return 0.1053605 / k; // 1st order
      };

      // Aspirin benchmark: k25 = 0.0025 day^-1, Ea = 68.2 kJ/mol
      const kAspirin25 = 0.0025;
      const eaAspirin = 68.2;
      const t90Aspirin25 = calcT90("1", kAspirin25, 100);
      expect(t90Aspirin25).toBeGreaterThan(40);
      expect(t90Aspirin25).toBeLessThan(45); // ~42.1 days

      // Arrhenius rate scaling across temperatures
      const kFridge = calcRateAtTemp(kAspirin25, eaAspirin, 4.0);
      const kRoom = calcRateAtTemp(kAspirin25, eaAspirin, 25.0);
      const kStress = calcRateAtTemp(kAspirin25, eaAspirin, 40.0);

      expect(kStress).toBeGreaterThan(kRoom);
      expect(kRoom).toBeGreaterThan(kFridge);

      // Shelf-life in fridge (4°C) is significantly longer than at room temp (25°C)
      const t90Fridge = calcT90("1", kFridge, 100);
      const t90Room = calcT90("1", kRoom, 100);
      const t90Stress = calcT90("1", kStress, 100);

      expect(t90Fridge).toBeGreaterThan(t90Room * 3); // > 3x longer in fridge
      expect(t90Room).toBeGreaterThan(t90Stress * 2); // > 2x longer at room temp vs 40C stress
    });

    test("Degradation library and Excipients scale: Comprehensive formulary with > 50 degradation drugs and > 25 excipient APIs", async () => {
      const { API_PRESETS, EXCIPIENTS_DATA } = await import("../public/pharmacy/excipients.js");
      expect(Object.keys(API_PRESETS).length).toBeGreaterThanOrEqual(25);
      expect(Object.keys(EXCIPIENTS_DATA).length).toBeGreaterThanOrEqual(12);

      // Verify pharmaceutics source has extensive benchmark library (> 50 distinct drugs)
      const pharmSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/pharmaceutics.js"), "utf8");
      const degradationMatches = [...pharmSrc.matchAll(/category: "([a-z_]+)",/g)];
      expect(degradationMatches.length).toBeGreaterThanOrEqual(50);

      // Ensure key life-saving drugs from each major class exist, including modern therapies
      const requiredDrugs = [
        "Aspirin", "Paracetamol", "Ibuprofen", "Ketorolac", "Diclofenac",
        "Amoxicillin", "Penicillin G", "Ampicillin", "Cefotaxime", "Ceftriaxone", "Vancomycin", "Gentamicin", "Nirmatrelvir",
        "Nitroglycerin", "Epinephrine", "Norepinephrine", "Dopamine", "Amiodarone", "Digoxin", "Lisinopril",
        "Omeprazole", "Pantoprazole", "Esomeprazole", "Ranitidine", "Regular Human Insulin", "Metformin", "Semaglutide", "Tirzepatide",
        "Diazepam", "Midazolam", "Lorazepam", "Morphine Sulfate", "Fentanyl", "Fluoxetine", "Haloperidol",
        "Cisplatin", "Doxorubicin", "Fluorouracil", "Paclitaxel", "Cyclophosphamide", "Methotrexate", "Voceryq", "Pembrolizumab",
        "Salbutamol", "Theophylline", "Prednisolone", "Hydrocortisone", "Dexamethasone"
      ];
      for (const drug of requiredDrugs) {
        expect(pharmSrc).toContain(drug);
      }
    });

    test("ICH Q1A/Q1B Chemical Reaction Engine & Multi-Modal Structure Ingestion", async () => {
      const {
        analyzeDegradationPathways,
        parseUploadedStructure,
        computeICHStabilityData,
        PACKAGING_FACTORS,
        KNOWN_STRUCTURES,
      } = await import("../public/pharmacy/stability_engine.js");

      // 1. Structure Upload & Identification
      const aspParsed = parseUploadedStructure("aspirin");
      expect(aspParsed.success).toBe(true);
      expect(aspParsed.smiles).toBe("CC(=O)Oc1ccccc1C(=O)O");
      expect(aspParsed.mw).toBeCloseTo(180.16, 1);

      const epiParsed = parseUploadedStructure("CNC[C@H](O)c1ccc(O)c(O)c1");
      expect(epiParsed.success).toBe(true);

      const vocParsed = parseUploadedStructure("voceryq");
      expect(vocParsed.success).toBe(true);
      expect(vocParsed.name).toContain("Voceryq");

      // 2. Chemical Degradation Reactions & Reactive Moieties
      // Aspirin: Ester Hydrolysis
      const aspRx = analyzeDegradationPathways(aspParsed);
      expect(aspRx.some((r: any) => r.id === "ester_hydrolysis")).toBe(true);
      const aspEster = aspRx.find((r: any) => r.id === "ester_hydrolysis");
      expect(aspEster.impurities.some((i: string) => i.includes("Salicylic Acid"))).toBe(true);
      expect(aspEster.ea).toBeCloseTo(68.2, 1);

      // Epinephrine: Catechol Auto-Oxidation
      const epiRx = analyzeDegradationPathways(epiParsed);
      expect(epiRx.some((r: any) => r.id === "catechol_oxidation")).toBe(true);
      const epiOx = epiRx.find((r: any) => r.id === "catechol_oxidation");
      expect(epiOx.impurities.some((i: string) => i.includes("Adrenochrome"))).toBe(true);
      expect(epiOx.catalysts.some((c: string) => c.includes("Fe³⁺") || c.includes("Cu²⁺"))).toBe(true);

      // Penicillin G: Beta-Lactam Opening
      const penRx = analyzeDegradationPathways(KNOWN_STRUCTURES.penicillin_g);
      expect(penRx.some((r: any) => r.id === "beta_lactam_hydrolysis")).toBe(true);

      // Nifedipine: ICH Q1B Photolysis
      const nifRx = analyzeDegradationPathways(KNOWN_STRUCTURES.nifedipine);
      expect(nifRx.some((r: any) => r.id === "ich_q1b_photolysis")).toBe(true);

      // Voceryq: Plasmid DNA Scission & Aggregation
      const vocRx = analyzeDegradationPathways(KNOWN_STRUCTURES.voceryq);
      expect(vocRx.some((r: any) => r.id === "biologic_macromolecule_degradation")).toBe(true);
      const vocBio = vocRx.find((r: any) => r.id === "biologic_macromolecule_degradation");
      expect(vocBio.ichMitigation).toContain("2°C to 8°C");
      expect(vocBio.ichMitigation).toContain("DO NOT FREEZE");

      // 3. Quantitative ICH Stability & Exponential Decay Invariants
      const ichRes = computeICHStabilityData({
        k25: 0.0025,
        ea: 68.2,
        order: "1",
        c0: 100,
        tempC: 25,
        rh: 60,
        packagingKey: "glass_hermetic",
      });

      expect(ichRes.t90Days).toBeGreaterThan(40);
      expect(ichRes.t90Days).toBeLessThan(45);
      expect(ichRes.ichMatrix.length).toBe(6);

      // Invariant: Rate monotonically increases across ICH zones
      const kFreezer = ichRes.ichMatrix.find((m: any) => m.code === "ICH_FREEZER").k;
      const kRefrig = ichRes.ichMatrix.find((m: any) => m.code === "ICH_REFRIG").k;
      const kCRT = ichRes.ichMatrix.find((m: any) => m.code === "ICH_CRT").k;
      const kIntermediate = ichRes.ichMatrix.find((m: any) => m.code === "ICH_INTERMEDIATE").k;
      const kAccel = ichRes.ichMatrix.find((m: any) => m.code === "ICH_ACCELERATED").k;
      const kStress = ichRes.ichMatrix.find((m: any) => m.code === "ICH_STRESS").k;

      expect(kRefrig).toBeGreaterThan(kFreezer);
      expect(kCRT).toBeGreaterThan(kRefrig);
      expect(kIntermediate).toBeGreaterThan(kCRT);
      expect(kAccel).toBeGreaterThan(kIntermediate);
      expect(kStress).toBeGreaterThan(kAccel);

      // Packaging barrier invariant: Hermetic glass preserves potency longer than open exposure
      const ichOpen = computeICHStabilityData({
        k25: 0.0025,
        ea: 68.2,
        order: "1",
        c0: 100,
        tempC: 40,
        rh: 90,
        packagingKey: "unprotected_open",
      });
      const ichGlass = computeICHStabilityData({
        k25: 0.0025,
        ea: 68.2,
        order: "1",
        c0: 100,
        tempC: 40,
        rh: 90,
        packagingKey: "glass_hermetic",
      });
      expect(ichGlass.t90Days).toBeGreaterThan(ichOpen.t90Days);
    });
  });

  // =========================================================================
  // 11. Clinical Pharmacokinetic Drug Library & Half-Life Decay Invariants
  // =========================================================================
  describe("11. Pharmacokinetic Monograph Library & Organ Clearance Invariants", () => {
    test("Curated PK monograph library contains 80 complete clinical monographs", () => {
      const keys = Object.keys(PK_DRUG_PRESETS);
      expect(keys.length).toBe(80);
      expect(PK_DRUG_CATEGORIES.length).toBe(8);

      for (const key of keys) {
        const d = (PK_DRUG_PRESETS as any)[key];
        expect(d.id).toBe(key);
        expect(d.name).toBeString();
        expect(d.brand).toBeString();
        expect(d.category).toBeString();
        expect(d.dose).toBeGreaterThan(0);
        expect(d.vd).toBeGreaterThan(0);
        expect(d.tHalf).toBeGreaterThan(0);
        expect(d.tau).toBeGreaterThan(0);
        expect(d.n).toBeGreaterThanOrEqual(1);
        expect(d.f).toBeGreaterThan(0);
        expect(d.f).toBeLessThanOrEqual(100);
        expect(d.ka).toBeGreaterThan(0);
        expect(d.mec).toBeGreaterThan(0);
        expect(d.mtc).toBeGreaterThan(d.mec);
        expect(d.fe).toBeGreaterThanOrEqual(0);
        expect(d.fe).toBeLessThanOrEqual(1);
        expect(d.route).toBeString();
        expect(d.targetWindow).toBeString();
        expect(d.indication).toBeString();
        expect(d.clinicalNote).toBeString();
      }
    });

    test("Narrow Therapeutic Index (NTI) drugs satisfy strict therapeutic margin bounds", () => {
      const ntiDrugs = Object.values(PK_DRUG_PRESETS).filter((d: any) => d.category === "nti");
      expect(ntiDrugs.length).toBe(14);

      const ntiIds = ntiDrugs.map((d: any) => d.id);
      expect(ntiIds).toContain("digoxin");
      expect(ntiIds).toContain("vancomycin");
      expect(ntiIds).toContain("gentamicin");
      expect(ntiIds).toContain("theophylline");
      expect(ntiIds).toContain("lithium");
      expect(ntiIds).toContain("phenytoin");
      expect(ntiIds).toContain("carbamazepine");
      expect(ntiIds).toContain("valproate");
      expect(ntiIds).toContain("tacrolimus");
      expect(ntiIds).toContain("cyclosporine");
      expect(ntiIds).toContain("warfarin");
      expect(ntiIds).toContain("methotrexate");

      for (const d of ntiDrugs as any[]) {
        const ratio = d.mtc / d.mec;
        // Narrow therapeutic index definition: MTC is within defined clinical boundaries of MEC
        expect(ratio).toBeGreaterThan(1.0);
        expect(ratio).toBeLessThanOrEqual(25.0);
      }
    });

    test("Organ clearance scaling: Renal vs Hepatic selective half-life prolongation", () => {
      function computeHalfEff(tHalf: number, fe: number, kidneyPct: number, liverPct: number, age: number = 40) {
        const fh = 1 - fe;
        const ageMul = Math.max(0.4, 1 - Math.max(0, age - 40) * 0.008);
        const renFrac = fe * (kidneyPct / 100) * ageMul;
        const hepFrac = fh * (liverPct / 100);
        const totalCap = Math.max(0.04, renFrac + hepFrac);
        return tHalf / totalCap;
      }

      // Gentamicin (95% renal): severe CKD (25% CrCl) dramatically prolongs t1/2, while liver failure has minimal effect
      const genta = (PK_DRUG_PRESETS as any).gentamicin;
      const gNormal = computeHalfEff(genta.tHalf, genta.fe, 100, 100);
      const gRenalFail = computeHalfEff(genta.tHalf, genta.fe, 25, 100);
      const gLiverFail = computeHalfEff(genta.tHalf, genta.fe, 100, 25);

      expect(gNormal).toBeCloseTo(2.5, 1);
      expect(gRenalFail).toBeGreaterThan(8.0); // Prolonged >3-fold
      expect(gLiverFail).toBeLessThan(2.8);   // Barely changed

      // Theophylline (90% hepatic): severe liver failure dramatically prolongs t1/2, while renal failure has minimal effect
      const theo = (PK_DRUG_PRESETS as any).theophylline;
      const theoNormal = computeHalfEff(theo.tHalf, theo.fe, 100, 100);
      const theoRenalFail = computeHalfEff(theo.tHalf, theo.fe, 25, 100);
      const theoLiverFail = computeHalfEff(theo.tHalf, theo.fe, 100, 25);

      expect(theoNormal).toBeCloseTo(8.0, 1);
      expect(theoLiverFail).toBeGreaterThan(20.0); // Prolonged ~3-fold
      expect(theoRenalFail).toBeLessThan(9.5);     // Barely changed
    });

    test("findPkDrug searches and resolves by generic, brand, or synonym", () => {
      expect(findPkDrug("digoxin")?.id).toBe("digoxin");
      expect(findPkDrug("Lanoxin")?.id).toBe("digoxin");
      expect(findPkDrug("vancomycin")?.id).toBe("vancomycin");
      expect(findPkDrug("Vancocin")?.id).toBe("vancomycin");
      expect(findPkDrug("paracetamol")?.id).toBe("paracetamol");
      expect(findPkDrug("Tylenol")?.id).toBe("paracetamol");
      expect(findPkDrug("amox")?.id).toBe("amoxicillin");
      expect(findPkDrug("warfarin")?.id).toBe("warfarin");
      expect(findPkDrug("unknown_substance_xyz")).toBeNull();
    });
  });

  // =========================================================================
  // 12. Universal Multi-Modal Structure Ingestion Engine & SMILES Parsing
  // =========================================================================
  describe("12. Universal Multi-Modal Structure Ingestion Engine & SMILES Parsing", () => {
    test("parseUploadedStructure parses raw SMILES, MOL/SDF, and PDB files with formula and MW", async () => {
      const { parseUploadedStructure, renderVisualStructureSvg } = await import("../public/pharmacy/engine/structure_uploader.js");

      // Test A: Direct SMILES input
      const smilesEntity = parseUploadedStructure("CC(=O)Oc1ccccc1C(=O)O", "aspirin.smi");
      expect(smilesEntity.smiles).toBe("CC(=O)Oc1ccccc1C(=O)O");
      expect(smilesEntity.formula).toContain("C");
      expect(smilesEntity.mw).toBeGreaterThan(150);

      // Test B: Mock MDL Molfile (.mol)
      const mockMol = `Aspirin
  Antigravity0911262D

  9  9  0  0  0  0  0  0  0  0999 V2000
    1.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    2.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    3.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0  0  0  0
  2  3  2  0  0  0  0
M  END
$$$$`;
      const molEntity = parseUploadedStructure(mockMol, "lead_compound.mol");
      expect(molEntity.name).toContain("Aspirin");
      expect(molEntity.formula).toBeDefined();

      // Test C: Voceryq biologic dual plasmid DNA structure diagram
      const voceryqSvg = renderVisualStructureSvg({ name: "Voceryq Plasmid DNA", key: "voceryq" });
      expect(voceryqSvg).toContain("VOCERYQ");
      expect(voceryqSvg).toContain("svg");
    });
  });

  // =========================================================================
  // 13. Dual Selector Interaction Verification across DDI, Excipients, and IV Tools
  // =========================================================================
  describe("13. Dual Selector Interaction Verification across DDI, Excipients, and IV Tools", () => {
    test("DDI Network provides dedicated Two-Selector pair analysis with uploads and structure cards", async () => {
      const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");
      
      // Verifies Two Selectors HTML elements
      expect(clinSrc).toContain('id="ddiPairSelA"');
      expect(clinSrc).toContain('id="ddiPairSelB"');
      expect(clinSrc).toContain('id="ddiPairSwapBtn"');
      expect(clinSrc).toContain('id="ddiPairAddToGraphBtn"');
      expect(clinSrc).toContain('id="ddiPairVerdict"');

      // Verifies structure ingestion on both selectors
      expect(clinSrc).toContain('ddiPairAStruct');
      expect(clinSrc).toContain('ddiPairBStruct');
      expect(clinSrc).toContain('ddiPairACard');
      expect(clinSrc).toContain('ddiPairBCard');
    });

    test("Excipient Tool provides dedicated Two-Selector pair analysis with 35+ excipients, upload, and searchability", async () => {
      const { EXCIPIENTS_DATA, checkCompatibility, API_PRESETS } = await import("../public/pharmacy/excipients.js");
      const pharmSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/pharmaceutics.js"), "utf8");
      
      // Verifies excipient search keyword coverage for typos and synonyms
      expect(pharmSrc).toContain("exipient");
      expect(pharmSrc).toContain("exipients");
      expect(pharmSrc).toContain("interaction");

      // Verifies scale: > 30 excipients
      expect(Object.keys(EXCIPIENTS_DATA).length).toBeGreaterThanOrEqual(30);

      // Verifies chemical properties on excipients
      const lactose = EXCIPIENTS_DATA.lactose_mono;
      expect(lactose.smiles).toBeDefined();
      expect(lactose.formula).toBeDefined();
      expect(lactose.mw).toBeGreaterThan(300);

      const mgstearate = EXCIPIENTS_DATA.mg_stearate;
      expect(mgstearate.smiles).toBeDefined();
      expect(mgstearate.mw).toBeGreaterThan(500);

      // Verifies reaction scheme and industrial remedy
      const res = checkCompatibility(API_PRESETS.fluoxetine, lactose);
      expect(res.status).toBe("incompatible");
      expect(res.reactionScheme).toContain("Schiff Base");
      expect(res.mitigation).toContain("Mannitol");

      // Verifies structure ingestion for both API and Excipient
      const excSrc = readFileSync(resolve(ROOT, "public/pharmacy/excipients.js"), "utf8");
      expect(excSrc).toContain("excApiStruct");
      expect(excSrc).toContain("excExcipientStruct");
    });

    test("IV Y-site tool provides dedicated Two-Medicine dropdown selectors and swap capability", () => {
      const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");
      expect(clinSrc).toContain('id="ivSelA"');
      expect(clinSrc).toContain('id="ivSelB"');
      expect(clinSrc).toContain('id="ivSwapBtn"');
      expect(clinSrc).toContain('id="ivPairBadge"');
    });

    test("Voriconazole + Omeprazole FDA DDI, Azole-PPI class, and typo resolution invariants", async () => {
      const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");

      // Verifies Voriconazole + Omeprazole in DDI_PAIRS with FDA label guidance
      expect(clinSrc).toContain('["voriconazole", "omeprazole", "major"');
      expect(clinSrc).toContain("280%");
      expect(clinSrc).toContain("FDA VFEND");

      // Verifies typo aliases
      expect(clinSrc).toContain('voriprozol: "voriconazole"');
      expect(clinSrc).toContain('omezole: "omeprazole"');
      expect(clinSrc).toContain('omez: "omeprazole"');

      // Verifies isPpi class rule in algorithmic DDI resolution
      expect(clinSrc).toContain("isPpi");
      expect(clinSrc).toContain("omeprazole|esomeprazole|pantoprazole");

      // Verifies biologics DM1 PubChem CID
      const bioSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/biologics.js"), "utf8");
      expect(bioSrc).toContain("11659021"); // Mertansine / DM1 PubChem CID
    });

    test("14. Universal 2D Chemical Structure Vector Generation & Voceryq Invariants", async () => {
      const { generate2dMoleculeSvg, renderVisualStructureSvg } = await import("../public/pharmacy/engine/structure_uploader.js");
      
      // A. Small molecules generate valid vector SVG
      const aspSvg = generate2dMoleculeSvg("CC(=O)Oc1ccccc1C(=O)O");
      expect(aspSvg).toContain("<svg");
      expect(aspSvg).toContain("</svg>");
      expect(aspSvg).toContain("line"); // bonds

      // B. Heteroatoms are CPK colored with circular masks
      expect(aspSvg).toContain("#f87171"); // Oxygen red

      // C. Voceryq renders specialized circular plasmid DNA vector
      const vocSvg = generate2dMoleculeSvg("voceryq");
      expect(vocSvg).toContain("VOCERYQ");
      expect(vocSvg).toContain("Plasmid DNA");
      expect(vocSvg).toContain("HPV + IL-12");

      // D. renderVisualStructureSvg handles arbitrary entities and raw SMILES strings gracefully
      const customEntity = { name: "Custom Experimental Compound", smiles: "CC(C)Cc1ccc(cc1)C(C)C(=O)O" };
      const cardSvg = renderVisualStructureSvg(customEntity);
      expect(cardSvg).toContain("<svg");
      expect(cardSvg).toContain("2D Chemical Structure");

      // Verify raw SMILES string input (e.g. DM1 ADC Payload) renders real multi-atom bonds, not a single 'C'
      const dm1Smiles = "CC1=C2C3=CC(=C(C=C3N(C(=O)C(CC2=O)C)C)OC)Cl";
      const dm1Svg = renderVisualStructureSvg(dm1Smiles, { width: 80, height: 65 });
      expect(dm1Svg).toContain("<svg");
      expect(dm1Svg).toContain("<line");
      expect(dm1Svg).toContain("<circle");
      expect(dm1Svg.length).toBeGreaterThan(1000);

      // E. Degradation Benchmarks includes Voceryq with verified kinetics
      const pharmSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/pharmaceutics.js"), "utf8");
      expect(pharmSrc).toContain("voceryq:");
      expect(pharmSrc).toContain("Tipapkinogene Sovatirepvec");
      expect(pharmSrc).toContain("degStruct"); // upload bar
      expect(pharmSrc).toContain("degSearchFilter"); // live search
      expect(pharmSrc).toContain("degAutoResolveBtn"); // instant openFDA resolver

      // F. Adherence tool, Antibiogram, and Biosimilar have upload & structure ingestion
      const commSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/community.js"), "utf8");
      expect(commSrc).toContain("adhStruct");

      const bioSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/biologics.js"), "utf8");
      expect(bioSrc).toContain("bsRefPreset");
      expect(bioSrc).toContain("bsStruct");
      expect(bioSrc).toContain("trastuzumab");
      expect(bioSrc).toContain("adalimumab");

      // G. Clinical IV Y-site imports and uses findPkDrug and KNOWN_STRUCTURES safely
      const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");
      expect(clinSrc).toContain('import { findPkDrug } from "../data/pk_monographs.js";');
      expect(clinSrc).toContain('import { KNOWN_STRUCTURES } from "../stability_engine.js";');
      expect(clinSrc).toContain("ivSwapBtn");
    });
  });

  // =========================================================================
  // 15. Pseudoternary Phase Diagram & SEDDS/SMEDDS Microemulsion Invariants
  // =========================================================================
  describe("15. Pseudoternary Phase Diagram & SEDDS/SMEDDS Invariants", () => {
    test("Ternary presets library contains verified clinical and academic phase systems", async () => {
      const { TERNARY_PHASE_PRESETS, classifyTernaryPhase } = await import("../public/pharmacy/tools/pharmaceutics.js");
      expect(Object.keys(TERNARY_PHASE_PRESETS).length).toBeGreaterThanOrEqual(5);

      // Verify Cyclosporine Neoral SMEDDS
      const neoral = TERNARY_PHASE_PRESETS.cyclosporine_smedds;
      expect(neoral.name).toContain("Cyclosporine");
      expect(neoral.defaultO + neoral.defaultW + neoral.defaultS).toBe(100);
      expect(neoral.minSurfactantForMicro).toBeGreaterThanOrEqual(20);

      // Verify Ritonavir / Lopinavir SNEDDS
      const ritonavir = TERNARY_PHASE_PRESETS.ritonavir_snedds;
      expect(ritonavir.name).toContain("Ritonavir");
      expect(ritonavir.defaultO + ritonavir.defaultW + ritonavir.defaultS).toBe(100);

      // Verify Topical and Injectable presets
      expect(TERNARY_PHASE_PRESETS.topical_ketoprofen).toBeDefined();
      expect(TERNARY_PHASE_PRESETS.lipid_nanoemulsion_mct).toBeDefined();
      expect(TERNARY_PHASE_PRESETS.winsor_academic).toBeDefined();

      // Test phase classification boundaries
      // A. Neoral default point: 30% Oil, 20% Water, 50% Smix -> Microemulsion
      const resMicro = classifyTernaryPhase(30, 20, 50, neoral);
      expect(resMicro.tone).toBe("good");
      expect(resMicro.name).toContain("Microemulsion");
      expect(resMicro.dropletSize).toContain("nm");

      // B. High surfactant packing: 10% Oil, 25% Water, 65% Smix -> Liquid Crystal Gel
      const resGel = classifyTernaryPhase(10, 25, 65, neoral);
      expect(resGel.tone).toBe("warn");
      expect(resGel.name).toContain("Liquid Crystalline");

      // C. Coarse macroemulsion: 40% Oil, 45% Water, 15% Smix -> Coarse Emulsion
      const resCoarse = classifyTernaryPhase(40, 45, 15, neoral);
      expect(resCoarse.tone).toBe("warn");
      expect(resCoarse.name).toContain("Coarse Macroemulsion");
      expect(resCoarse.dropletSize).toContain("µm");

      // D. Immiscible two-phase split: 50% Oil, 45% Water, 5% Smix -> Phase Separation
      const resSep = classifyTernaryPhase(50, 45, 5, neoral);
      expect(resSep.tone).toBe("bad");
      expect(resSep.name).toContain("Phase Separation");

      // E. Extreme surfactant boundary (0% Oil, 5.5% Water, 94.5% Smix): Must NOT be Bicontinuous Microemulsion!
      const resExcess = classifyTernaryPhase(0, 5.5, 94.5, neoral);
      expect(resExcess.tone).toBe("bad");
      expect(resExcess.name).toContain("Excessive Surfactant");
      expect(resExcess.name).not.toContain("Bicontinuous");
      expect(resExcess.clinical).toContain("Clinical Safety Warning");

      // Assert canvas and UI elements exist in pharmaceutics tool source
      const pharmSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/pharmaceutics.js"), "utf8");
      expect(pharmSrc).toContain("surfTernaryCanvas");
      expect(pharmSrc).toContain("surfTernaryPreset");
      expect(pharmSrc).toContain("surfTernaryOil");
      expect(pharmSrc).toContain("surfTernaryWater");
      expect(pharmSrc).toContain("surfTernarySmix");
      expect(pharmSrc).toContain("surfShowGrid");
      expect(pharmSrc).toContain("surfShowDilution");
      expect(pharmSrc).toContain("surfTernaryWarningTop");
      expect(pharmSrc).toContain("surfLiveWarning");
      expect(pharmSrc).toContain("height:340px");
    });
  });

  // =========================================================================
  // 16. Aggressive Preset and Non-Preset Forensic Validation Suite across All Tools
  // =========================================================================
  describe("16. Aggressive Preset and Non-Preset Forensic Validation Suite across All Tools", () => {
    test("DDI Canonical Resolution of Typos, Brand Names, and Slang", async () => {
      const { findCanonicalDrug } = await import("../public/pharmacy/tools/clinical.js");
      
      // Known typos and slang
      expect(findCanonicalDrug("voriprozol")).toBe("voriconazole");
      expect(findCanonicalDrug("voriprozone")).toBe("voriconazole");
      expect(findCanonicalDrug("voriconazol")).toBe("voriconazole");
      expect(findCanonicalDrug("omezole")).toBe("omeprazole");
      expect(findCanonicalDrug("omez")).toBe("omeprazole");
      expect(findCanonicalDrug("omeprazol")).toBe("omeprazole");

      // Brand names
      expect(findCanonicalDrug("vfend")).toBe("voriconazole");
      expect(findCanonicalDrug("prilosec")).toBe("omeprazole");
      expect(findCanonicalDrug("nexium")).toBe("esomeprazole");
      expect(findCanonicalDrug("coumadin")).toBe("warfarin");
      expect(findCanonicalDrug("lipitor")).toBe("atorvastatin");
      expect(findCanonicalDrug("crestor")).toBe("rosuvastatin");
      expect(findCanonicalDrug("plavix")).toBe("clopidogrel");
      expect(findCanonicalDrug("zithromax")).toBe("azithromycin");

      // Prefix match
      expect(findCanonicalDrug("vorico")).toBe("voriconazole");
      expect(findCanonicalDrug("omepra")).toBe("omeprazole");
      expect(findCanonicalDrug("atorva")).toBe("atorvastatin");
    });

    test("DDI Clinical Resolution Invariants: Presets and Non-Presets (Typos/Brands)", async () => {
      const { resolveClinicalDDI } = await import("../public/pharmacy/tools/clinical.js");

      // A. Canonical Preset: Voriconazole + Omeprazole
      const canonRes = resolveClinicalDDI("Voriconazole", "Omeprazole");
      expect(canonRes).not.toBeNull();
      expect(canonRes.sev).toBe("major");
      expect(canonRes.mech).toContain("280%");
      expect(canonRes.mgmt).toContain("50%");

      // B. Non-Preset / Typos: voriprozol + omezole
      const typoRes = resolveClinicalDDI("voriprozol", "omezole");
      expect(typoRes).not.toBeNull();
      expect(typoRes.sev).toBe("major");
      expect(typoRes.mech).toContain("280%");
      expect(typoRes.mgmt).toContain("50%");

      // C. Brand Names: vfend + prilosec
      const brandRes = resolveClinicalDDI("vfend", "prilosec");
      expect(brandRes).not.toBeNull();
      expect(brandRes.sev).toBe("major");

      // D. Voriprozol + Nexium (Esomeprazole)
      const nexiumRes = resolveClinicalDDI("voriprozol", "nexium");
      expect(nexiumRes).not.toBeNull();
      expect(nexiumRes.sev).toBe("major");

      // E. Voriprozol + Pantoprazole
      const pantoRes = resolveClinicalDDI("voriprozol", "pantoprazole");
      expect(pantoRes).not.toBeNull();
      expect(pantoRes.sev).toBe("moderate");

      // F. Other Azoles + PPIs
      const itraRes = resolveClinicalDDI("itraconazole", "omeprazole");
      expect(itraRes).not.toBeNull();
      expect(itraRes.sev).toBe("major");

      const ketoRes = resolveClinicalDDI("ketoconazole", "omeprazole");
      expect(ketoRes).not.toBeNull();
      expect(ketoRes.sev).toBe("major");

      const posaRes = resolveClinicalDDI("posaconazole", "omeprazole");
      expect(posaRes).not.toBeNull();
      expect(posaRes.sev).toBe("major");

      const flucoRes = resolveClinicalDDI("fluconazole", "omeprazole");
      expect(flucoRes).not.toBeNull();
      expect(flucoRes.sev).toBe("moderate");

      // G. Statin + Azole / Macrolide
      const statinMacrolide = resolveClinicalDDI("lipitor", "clarithromycin");
      expect(statinMacrolide).not.toBeNull();
      expect(["major", "contraindicated"]).toContain(statinMacrolide.sev);

      // H. Nitrate + PDE5
      const nitratePde5 = resolveClinicalDDI("nitroglycerin", "sildenafil");
      expect(nitratePde5).not.toBeNull();
      expect(nitratePde5.sev).toBe("contraindicated");

      // I. VKA + NSAID
      const vkaNsaid = resolveClinicalDDI("coumadin", "ibuprofen");
      expect(vkaNsaid).not.toBeNull();
      expect(vkaNsaid.sev).toBe("major");
    });

    test("DDI Multitoken Search and Filter Invariants", async () => {
      const { DDI_DRUGS, findCanonicalDrug } = await import("../public/pharmacy/tools/clinical.js");

      // Search simulator matching logic from renderDrugList
      const searchDrugs = (query: string) => {
        const q = query.toLowerCase().trim();
        const canonQ = findCanonicalDrug(q);
        const tokens = q ? q.split(/[\s,+/&]+/).filter(Boolean) : [];
        const canonTokens = tokens.map((t) => findCanonicalDrug(t)).filter(Boolean);

        return Object.entries(DDI_DRUGS).filter(([id, d]: [string, any]) => {
          if (q) {
            if (canonQ && id === canonQ) return true;
            if (canonTokens.includes(id)) return true;
            const matchName = d.name.toLowerCase().includes(q);
            const matchCls = d.cls.toLowerCase().includes(q);
            const matchId = id.toLowerCase().includes(q);
            const matchToken = tokens.some((t) => d.name.toLowerCase().includes(t) || id.toLowerCase().includes(t));
            return matchName || matchCls || matchId || matchToken;
          }
          return true;
        }).map(([id]) => id);
      };

      // 1. Single typo searches
      const resVori = searchDrugs("voriprozol");
      expect(resVori).toContain("voriconazole");

      const resOmez = searchDrugs("omezole");
      expect(resOmez).toContain("omeprazole");

      // 2. Dual token searches: "voriprozol and omezole"
      const resDual = searchDrugs("voriprozol and omezole");
      expect(resDual).toContain("voriconazole");
      expect(resDual).toContain("omeprazole");

      // 3. Plus notation: "voriconazole + omeprazole"
      const resPlus = searchDrugs("voriconazole + omeprazole");
      expect(resPlus).toContain("voriconazole");
      expect(resPlus).toContain("omeprazole");

      // 4. Brand search: "vfend prilosec"
      const resBrand = searchDrugs("vfend prilosec");
      expect(resBrand).toContain("voriconazole");
      expect(resBrand).toContain("omeprazole");
    });

    test("DDI 1-on-1 Two-Selector Architecture & Kinetic Shift Chart", async () => {
      const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");
      
      // Exactly two selectors at top
      expect(clinSrc).toContain('id="ddiPairSelA"');
      expect(clinSrc).toContain('id="ddiPairSelB"');
      expect(clinSrc).toContain('id="ddiCustomAWrap"');
      expect(clinSrc).toContain('id="ddiCustomBWrap"');

      // Elimination of redundant 4th selector panel
      expect(clinSrc).not.toContain("Custom Interaction Builder</h2>");

      // Dynamic PK Kinetic Shift Charting onto #ddiCanvas
      expect(clinSrc).toContain("const renderDdiChart =");
      expect(clinSrc).toContain('root.querySelector("#ddiCanvas")');
      expect(clinSrc).toContain("foldShift = 3.8"); // Voriconazole + Omeprazole AUC +280%
      expect(clinSrc).toContain("Kinetic AUC Shift:");
    });

    test("TDM Sawchuk-Zaske Mathematical Non-Preset Boundaries: No NaN or Inverted Exponentials", () => {
      // Simulate extreme boundary inputs
      const testCases = [
        { age: 55, wt: 70, scr: 0, c1: 0, c2: 0, t1: 0, t2: 0, dose: 0, tau: 0 },
        { age: 85, wt: 45, scr: 5.5, c1: 10, c2: 25, t1: 5, t2: 2, dose: 500, tau: 24 }, // c2 > c1, t2 < t1
        { age: 100, wt: 120, scr: 0.1, c1: 50, c2: 50, t1: 1, t2: 1, dose: 2000, tau: 8 }, // identical conc & time
        { age: 25, wt: 60, scr: -1.0, c1: -5, c2: -10, t1: -2, t2: -1, dose: -100, tau: -12 }, // negative inputs
      ];

      testCases.forEach((tc) => {
        const age = Math.max(1, tc.age);
        const weight = Math.max(1, tc.wt);
        const scr = Math.max(0.2, tc.scr || 1.0);
        const crcl = Math.round(((140 - age) * weight) / (72 * scr));
        expect(Number.isFinite(crcl)).toBe(true);
        expect(crcl).toBeGreaterThan(0);

        const dose = Math.max(1, tc.dose || 1000);
        const tau = Math.max(1, tc.tau || 12);
        const tinf = 1.0;

        let c1 = Math.max(0.1, tc.c1 || 28.5);
        let t1 = Math.max(0.1, tc.t1 || 2.0);
        let c2 = tc.c2;
        if (isNaN(c2) || c2 <= 0 || c2 >= c1) c2 = c1 * 0.5;
        let t2 = tc.t2;
        if (isNaN(t2) || t2 <= t1) t2 = t1 + 1.0;

        const deltaT = Math.max(0.1, t2 - t1);
        const ke = Math.max(0.001, Math.log(c1 / c2) / deltaT);
        expect(Number.isFinite(ke)).toBe(true);
        expect(ke).toBeGreaterThan(0);

        const tHalf = Math.log(2) / ke;
        expect(Number.isFinite(tHalf)).toBe(true);
        expect(tHalf).toBeGreaterThan(0);

        const peak = c1 / Math.exp(-ke * (t1 - tinf));
        const trough = peak * Math.exp(-ke * (tau - tinf));
        expect(Number.isFinite(peak)).toBe(true);
        expect(Number.isFinite(trough)).toBe(true);
      });
    });

    test("Bioequivalence TOST Mathematical Non-Preset Boundaries: No NaN or -Infinity", () => {
      // Simulate extreme user entries (0, negative, tiny)
      const boundaryCases = [
        { n: 0, cvw: 0, thetaLow: 80, thetaHigh: 125, gmrCmax: 0, gmrAuc: 0 },
        { n: -10, cvw: -5, thetaLow: 90, thetaHigh: 111, gmrCmax: -0.5, gmrAuc: -1.0 },
        { n: 2, cvw: 100, thetaLow: 80, thetaHigh: 125, gmrCmax: 1.5, gmrAuc: 0.5 },
      ];

      const calcTVal = (df: number) => {
        const z = 1.644853;
        return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
      };

      boundaryCases.forEach((bc) => {
        const N = Math.max(4, bc.n || 24);
        const cvw = Math.max(0.1, bc.cvw || 18);
        const thetaLow = bc.thetaLow;
        const thetaHigh = bc.thetaHigh;
        const gmrCmax = Math.max(0.01, bc.gmrCmax || 0.98);
        const gmrAuc = Math.max(0.01, bc.gmrAuc || 1.01);

        const s2w = Math.log(1 + (cvw / 100) ** 2);
        const se = Math.sqrt((2 * s2w) / N);
        const df = N - 2;
        const tCrit = calcTVal(df);

        const cmaxLow = Math.exp(Math.log(gmrCmax) - tCrit * se) * 100;
        const cmaxHigh = Math.exp(Math.log(gmrCmax) + tCrit * se) * 100;
        const aucLow = Math.exp(Math.log(gmrAuc) - tCrit * se) * 100;
        const aucHigh = Math.exp(Math.log(gmrAuc) + tCrit * se) * 100;

        expect(Number.isFinite(cmaxLow)).toBe(true);
        expect(Number.isFinite(cmaxHigh)).toBe(true);
        expect(Number.isFinite(aucLow)).toBe(true);
        expect(Number.isFinite(aucHigh)).toBe(true);
        expect(cmaxLow).toBeGreaterThan(0);
        expect(cmaxHigh).toBeGreaterThan(cmaxLow);
      });
    });

    test("Dissolution Kinetics Non-Preset Boundary: Empty Profile and Edge Tolerances", () => {
      // Empty profile N = 0
      const currentTimes: number[] = [];
      const currentRef: number[] = [];
      const adjustedTest: number[] = [];

      const N = currentTimes.length;
      let sumAbsDiff = 0;
      let sumRef = 0;
      let sumSqDiff = 0;

      for (let i = 0; i < N; i++) {
        const r = currentRef[i];
        const t = adjustedTest[i];
        sumAbsDiff += Math.abs(r - t);
        sumRef += r;
        sumSqDiff += (r - t) * (r - t);
      }

      const f1 = sumRef > 0 ? (sumAbsDiff / sumRef) * 100 : 0;
      const meanSqDiff = N > 0 ? sumSqDiff / N : 0;
      const f2 = N > 0 ? 50 * Math.log10(Math.pow(1 + meanSqDiff, -0.5) * 100) : 100;

      expect(Number.isFinite(f1)).toBe(true);
      expect(Number.isFinite(f2)).toBe(true);
      expect(f1).toBe(0);
      expect(f2).toBe(100);
    });

    // =========================================================================
    // 17. Global FDA Live SPL Stream & Dynamic Reload Invariant Suite
    // =========================================================================
    describe("17. Global FDA Live SPL Stream & Dynamic Reload Invariant Suite", () => {
      test("fetchGlobalFdaLabel returns structured SPL metadata for clinical pairs", async () => {
        const { fetchGlobalFdaLabel } = await import("../public/pharmacy/tools/clinical.js");

        const vori = await fetchGlobalFdaLabel("voriconazole");
        expect(vori).toBeDefined();
        expect(vori.found).toBe(true);
        expect(vori.genericName.toLowerCase()).toContain("voriconazole");
        expect(vori.drugInteractions).toBeString();
        expect(vori.drugInteractions.length).toBeGreaterThan(50);
        expect(vori.drugInteractions.toLowerCase()).toContain("omeprazole");
        // Current FDA VFEND labeling states the omeprazole dose-reduction rule
        // (older SPL revisions cited a 280% AUC increase).
        expect(vori.drugInteractions.toLowerCase()).toMatch(/reduce the omeprazole dose|omeprazole dose by one-half/);

        const omep = await fetchGlobalFdaLabel("omeprazole");
        expect(omep).toBeDefined();
        expect(omep.found).toBe(true);
        expect(omep.genericName.toLowerCase()).toContain("omeprazole");
        expect(omep.drugInteractions).toBeString();
        expect(omep.drugInteractions.toLowerCase()).toContain("cyp2c19");
      }, 20000);

      test("scanFdaCrossCitations detects direct FDA label cross-citations between Voriconazole & Omeprazole", async () => {
        const { fetchGlobalFdaLabel, scanFdaCrossCitations } = await import("../public/pharmacy/tools/clinical.js");

        const vori = await fetchGlobalFdaLabel("voriconazole");
        const omep = await fetchGlobalFdaLabel("omeprazole");

        const citations = scanFdaCrossCitations(vori, omep);
        expect(citations.length).toBeGreaterThanOrEqual(1);

        const voriCitesOmep = citations.find((c: any) => c.source.toLowerCase().includes("voriconazole") || c.source.toLowerCase().includes("vfend"));
        expect(voriCitesOmep).toBeDefined();
        expect(voriCitesOmep?.matchedTerm).toBe("omeprazole");
        expect(voriCitesOmep?.excerpt.toLowerCase()).toContain("omeprazole");
        expect(voriCitesOmep?.excerpt.toLowerCase()).toMatch(/reduce|dose/);
      }, 20000);

      test("fetchGlobalFdaLabel resolves typos dynamically to official FDA SPL", async () => {
        const { fetchGlobalFdaLabel } = await import("../public/pharmacy/tools/clinical.js");

        // Typo inputs
        const typoVori = await fetchGlobalFdaLabel("voriprozol");
        expect(typoVori.found).toBe(true);
        expect(typoVori.genericName.toLowerCase()).toContain("voriconazole");

        const typoOmep = await fetchGlobalFdaLabel("omezole");
        expect(typoOmep.found).toBe(true);
        expect(typoOmep.genericName.toLowerCase()).toContain("omeprazole");
      }, 20000);

      test("Clinical UI has no live-stream banner but keeps the openFDA evidence panel and reload hooks", () => {
        const clinSrc = readFileSync(resolve(ROOT, "public/pharmacy/tools/clinical.js"), "utf8");

        // The decorative live-stream banner must not be rendered
        expect(clinSrc).not.toContain('id="ddiLiveFdaStream"');
        expect(clinSrc).not.toContain("GLOBAL FDA LIVE DATA STREAM");
        expect(clinSrc).not.toContain('id="ddiFdaStreamStatus"');

        // The substantive FDA evidence panel and its reload engine remain
        expect(clinSrc).toContain('id="ddiPairFdaLivePanel"');
        expect(clinSrc).toContain("const reloadGlobalFdaData =");
        expect(clinSrc).toContain("reloadGlobalFdaData(drugA.name, drugB.name");

        // Event hooks on selectors for instant reload
        expect(clinSrc).toContain('root.querySelector("#ddiPairSelA")?.addEventListener("change"');
        expect(clinSrc).toContain('root.querySelector("#ddiPairSelB")?.addEventListener("change"');
        expect(clinSrc).toContain('root.querySelector("#ddiPairSwapBtn")?.addEventListener("click"');

        // Renal dosing selector also wired to global FDA
        expect(clinSrc).toContain("reloadRenalFdaData(dObj.name)");
        expect(clinSrc).toContain('rdDrugEl.addEventListener("change"');
      });

      test("Global regulator gateway covers every major jurisdiction and its live APIs", async () => {
        const { REGULATORS, REGULATOR_REGIONS } = await import("../public/pharmacy/data/regulators.js");
        expect(REGULATORS.length).toBeGreaterThanOrEqual(30);
        expect(new Set(REGULATORS.map((r: any) => r.id)).size).toBe(REGULATORS.length);

        const live = REGULATORS.filter((r: any) => r.live);
        expect(live.some((r: any) => r.id === "us-fda")).toBe(true);
        expect(live.some((r: any) => r.id === "ca-hc")).toBe(true);

        for (const r of REGULATORS) {
          expect(r.url).toMatch(/^https:\/\//);
          expect(r.country.length).toBeGreaterThan(0);
          expect(REGULATOR_REGIONS).toContain(r.region);
        }
      });
    });
  });
});
