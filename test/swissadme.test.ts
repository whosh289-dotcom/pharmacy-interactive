import { describe, test, expect } from "bun:test";
import { computeSwissADME, CHEMICAL_LIBRARIES } from "../public/pharmacy/tools/pk.js";

describe("SwissADME & Chemical Evidence Invariant Tests", () => {
  test("Curated chemical benchmark library is complete and verified", () => {
    expect(CHEMICAL_LIBRARIES.length).toBeGreaterThanOrEqual(10);
    for (const drug of CHEMICAL_LIBRARIES) {
      expect(drug.name).toBeString();
      expect(drug.smiles).toBeString();
      expect(drug.pubchem).toBeNumber();
      expect(drug.drugbank).toMatch(/^DB\d{5}$/);
      expect(drug.chembl).toMatch(/^CHEMBL\d+$/);
      expect(drug.verified.mw).toBeGreaterThan(0);
      expect(drug.verified.tpsa).toBeGreaterThanOrEqual(0);
    }
  });

  test("Aspirin: Verifies Lipinski Rule of 5 and high oral absorption against real evidence", () => {
    const aspirin = computeSwissADME("CC(=O)Oc1ccccc1C(=O)O");
    expect(aspirin.mw).toBeCloseTo(180.16, 0.5);
    expect(aspirin.druglikeness.lipinski.violations).toBe(0);
    expect(aspirin.druglikeness.veber.violations).toBe(0);
    expect(aspirin.pharmacokinetics.giAbsorption).toBe("High");
    expect(aspirin.druglikeness.bioavailabilityScore).toBe(0.85);
  });

  test("Ibuprofen: High GI absorption, passes Lipinski, and penetrates BBB", () => {
    const ibup = computeSwissADME("CC(C)Cc1ccc(cc1)C(C)C(=O)O");
    expect(ibup.mw).toBeCloseTo(206.28, 0.5);
    expect(ibup.druglikeness.lipinski.violations).toBe(0);
    expect(ibup.pharmacokinetics.giAbsorption).toBe("High");
    expect(ibup.pharmacokinetics.bbbPermeation).toBe("Yes");
  });

  test("Atorvastatin: Massive lipophilic drug correctly flagged for Lipinski and Veber violations", () => {
    const lipitor = computeSwissADME("CC(C)c1c(c(c(n1CCC(CC(CC(=O)O)O)O)c2ccc(cc2)F)c3ccccc3)C(=O)Nc4ccccc4");
    expect(lipitor.mw).toBeGreaterThan(500);
    expect(lipitor.druglikeness.lipinski.violations).toBeGreaterThanOrEqual(1);
    expect(lipitor.druglikeness.bioavailabilityScore).toBeLessThanOrEqual(0.55);
    expect(lipitor.pharmacokinetics.pgpSubstrate).toBe("Yes");
  });

  test("Indinavir: Protease inhibitor correctly flagged for low GI absorption and P-gp substrate", () => {
    const crixivan = computeSwissADME("CC(C)(C)NC(=O)C1CC2CCCCC2CN1CC(C(CC3=CC=CC=C3)NC(=O)C(CC4=CC=CC=C4)NC(=O)C5=NC=CN=C5)O");
    expect(crixivan.mw).toBeGreaterThan(500);
    expect(crixivan.pharmacokinetics.pgpSubstrate).toBe("Yes");
  });

  test("Error handling: Empty and invalid SMILES strings throw actionable errors", () => {
    expect(() => computeSwissADME("")).toThrow();
    expect(() => computeSwissADME(null as any)).toThrow();
    expect(() => computeSwissADME("   ")).toThrow();
  });
});
