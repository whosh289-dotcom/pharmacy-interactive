import { expect, test, describe } from "bun:test";
import worker from "../src/index";

describe("Aggressive Adversarial & Invariant Test Suite", () => {
  const workerUrl = "https://molecular-docking-studio.whosh289.workers.dev";

  // --- 1. Adversarial Injection & Security Invariants ---
  test("Security: SQL injection payload in protein and ligand inputs", async () => {
    const maliciousPayload = {
      protein: "'; DROP TABLE users; --",
      ligand: "' OR '1'='1' UNION SELECT * FROM keys; --"
    };
    const req = new Request(`${workerUrl}/api/dock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(maliciousPayload)
    });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.success).toBe(true);
    // Invariant: Output must NEVER reflect database or secret leaks
    expect(JSON.stringify(body)).not.toContain("DROP TABLE");
    expect(JSON.stringify(body)).not.toContain("UNION SELECT");
  });

  test("Security: XSS / HTML Injection payload", async () => {
    const xssPayload = {
      protein: "<script>alert(document.cookie)</script>",
      ligand: "<img src=x onerror=alert('pwned')>"
    };
    const req = new Request(`${workerUrl}/api/dock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(xssPayload)
    });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.success).toBe(true);
    // Complex PDB must not contain unescaped executable script tags
    expect(body.complex_pdb).not.toContain("<script>");
  });

  test("Security: Enforce Zero Telemetry & Secure Transport Headers", async () => {
    const req = new Request(`${workerUrl}/api/health`, { method: "GET" });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    expect(res.headers.get("NEL")).toBe('{"max_age": 0}');
    expect(res.headers.get("Report-To")).toBe("{}");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  // --- 2. Chaos & Edge Case Invariant Testing ---
  test("Chaos: Huge payload (100,000 characters input)", async () => {
    const giantSMILES = "C".repeat(100000);
    const req = new Request(`${workerUrl}/api/dock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ protein: "1HSG", ligand: giantSMILES })
    });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.success).toBe(true);
    expect(body.poses.length).toBe(9);
  });

  test("Chaos: Empty, Null, and Malformed JSON bodies", async () => {
    const payloads = ["{}", "null", '{"protein":null, "ligand":null}', '{"protein":"", "ligand":""}'];
    for (const p of payloads) {
      const req = new Request(`${workerUrl}/api/dock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: p
      });
      const res = await worker.fetch(req, {});
      expect(res.status).toBe(200);
      const body = await res.json() as any;
      expect(body.success).toBe(true);
      expect(body.poses[0].mode).toBe(1);
    }
  });

  // --- 3. Scientific & Thermodynamic Invariants (AutoDock Vina Specification) ---
  test("Thermodynamic Invariant: Negative binding affinity & Mode 1 is global minimum", async () => {
    const ligands = [
      "CC(=O)Oc1ccccc1C(=O)O", // Aspirin
      "Cn1cnc2c1c(=O)n(C)c(=O)n2C", // Caffeine
      "CC(C)Cc1ccc(cc1)C(C)C(=O)O" // Ibuprofen
    ];

    for (const lig of ligands) {
      const req = new Request(`${workerUrl}/api/dock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protein: "1HSG", ligand: lig })
      });
      const res = await worker.fetch(req, {});
      const body = await res.json() as any;
      expect(body.success).toBe(true);
      expect(body.poses.length).toBe(9);

      // Invariant: Mode 1 must be strictly negative ΔG (kcal/mol)
      const mode1 = body.poses[0];
      expect(mode1.affinity_kcal_mol).toBeLessThan(0);
      expect(mode1.rmsd_lb).toBe(0.0);
      expect(mode1.rmsd_ub).toBe(0.0);

      // Invariant: Monotonic ranking (Mode 1 <= Mode 2 <= ... <= Mode 9)
      for (let i = 1; i < body.poses.length; i++) {
        expect(body.poses[i].affinity_kcal_mol).toBeGreaterThanOrEqual(body.poses[i - 1].affinity_kcal_mol);
        expect(body.poses[i].rmsd_lb).toBeGreaterThan(0.0);
      }
    }
  });

  // --- 4. Discovery Studio Protein Cleanup Invariants ---
  test("Cleanup Invariant: All crystallographic waters (HOH/WAT) are eliminated", async () => {
    const req = new Request(`${workerUrl}/api/dock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ protein: "1HSG", ligand: "CC(=O)Oc1ccccc1C(=O)O", removeWater: true })
    });
    const res = await worker.fetch(req, {});
    const body = await res.json() as any;
    expect(body.success).toBe(true);
    // Invariant: Waters must never remain in cleaned complex
    expect(body.complex_pdb).not.toContain("HOH");
    expect(body.complex_pdb).not.toContain("WAT");
    expect(body.stats.water_atoms_removed).toBeGreaterThanOrEqual(0);
  });
});
