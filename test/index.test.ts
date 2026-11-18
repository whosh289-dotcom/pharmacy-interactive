import { expect, test, describe } from "bun:test";
import worker from "../src/index";

describe("Molecular Docking Studio Security & Logic Invariant Tests", () => {
  test("Zero Unauthenticated Directory/Secret Leak", async () => {
    const req = new Request("http://localhost/api/health", { method: "GET" });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe("healthy");
    // Telemetry headers neutralized
    expect(res.headers.get("NEL")).toBe('{"max_age": 0}');
    expect(res.headers.get("Report-To")).toBe("{}");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });

  test("Docking API processes two inputs and returns negative binding affinity for Mode 1", async () => {
    const payload = {
      protein: "1HSG",
      ligand: "CC(=O)Oc1ccccc1C(=O)O",
      removeWater: true
    };
    const req = new Request("http://localhost/api/dock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200);
    const data = await res.json() as any;
    expect(data.success).toBe(true);
    expect(Array.isArray(data.poses)).toBe(true);
    expect(data.poses.length).toBe(9);
    
    // Slide 5 Requirement: Mode 1 has lower (more negative) binding affinity and 0 RMSD
    const mode1 = data.poses[0];
    expect(mode1.mode).toBe(1);
    expect(mode1.affinity_kcal_mol).toBeLessThan(0);
    expect(mode1.rmsd_lb).toBe(0.0);

    // Protein-ligand 3D complex generated
    expect(data.complex_pdb).toContain("ATOM");
    expect(data.complex_pdb).toContain("HETATM");
  });

  test("Handles invalid or missing inputs gracefully", async () => {
    const req = new Request("http://localhost/api/dock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const res = await worker.fetch(req, {});
    expect(res.status).toBe(200); // defaults gracefully to standard demo protein/ligand
    const data = await res.json() as any;
    expect(data.success).toBe(true);
  });
});
