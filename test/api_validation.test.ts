import { describe, test, expect, afterEach } from "bun:test";
import worker from "../src/index";

const ORIGIN = "https://pharmacy-interactive.pages.dev";
const realFetch = globalThis.fetch;

function stubFetch(impl: (input: RequestInfo | URL) => Promise<Response>) {
  globalThis.fetch = impl as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

const ATTACKS = [
  `<script>alert(1)</script>`,
  `' OR '1'='1`,
  `../../../../etc/passwd`,
  `A`.repeat(5000),
  `%00`,
  `__proto__`,
  `😀`,
];

describe("API input validation — rejected with 400, never proxied", () => {
  test("PubChem rejects non-numeric CID and hostile names without calling upstream", async () => {
    let called = 0;
    stubFetch(async () => {
      called++;
      return new Response("{}", { status: 200 });
    });

    for (const cid of ["NaN", "1e309", "-1", "abc", "1..2", "%00"]) {
      const res = await worker.fetch(new Request(`${ORIGIN}/api/pubchem?cid=${encodeURIComponent(cid)}`), {});
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.success).toBe(false);
      expect(body.error).toContain("numeric CID");
    }

    for (const name of ATTACKS) {
      const res = await worker.fetch(new Request(`${ORIGIN}/api/pubchem?name=${encodeURIComponent(name)}`), {});
      expect(res.status).toBe(400);
    }

    expect(called).toBe(0);
  });

  test("openFDA NDC rejects hostile search terms without calling upstream", async () => {
    let called = 0;
    stubFetch(async () => {
      called++;
      return new Response("{}", { status: 200 });
    });

    for (const q of ATTACKS) {
      const res = await worker.fetch(new Request(`${ORIGIN}/api/fda/ndc?search=${encodeURIComponent(q)}`), {});
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.success).toBe(false);
    }

    expect(called).toBe(0);
  });

  test("openFDA label rejects missing/hostile queries and never echoes the raw input", async () => {
    let called = 0;
    stubFetch(async () => {
      called++;
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    const missing = await worker.fetch(new Request(`${ORIGIN}/api/fda/label`), {});
    expect(missing.status).toBe(400);

    for (const q of ATTACKS) {
      const res = await worker.fetch(new Request(`${ORIGIN}/api/fda/label?q=${encodeURIComponent(q)}`), {});
      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.success).toBe(false);
      expect(JSON.stringify(body)).not.toContain("<script>");
      expect(JSON.stringify(body)).not.toContain("DROP TABLE");
    }

    expect(called).toBe(0);
  });
});

describe("API status semantics", () => {
  test("NDC returns 404 (not 502) when openFDA has no matches", async () => {
    stubFetch(async () => new Response(JSON.stringify({ error: "No matches found" }), { status: 404 }));
    const res = await worker.fetch(new Request(`${ORIGIN}/api/fda/ndc?search=zzzznotadrug`), {});
    expect(res.status).toBe(404);
    const body = (await res.json()) as any;
    expect(body.success).toBe(false);
    expect(body.error).toBe("No matching NDC records found");
  });

  test("label returns 404 with a generic message when no records exist", async () => {
    stubFetch(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }));
    const res = await worker.fetch(new Request(`${ORIGIN}/api/fda/label?search=zzzznotadrug`), {});
    expect(res.status).toBe(404);
    const body = (await res.json()) as any;
    expect(body.error).toBe("No FDA label records found for that query");
    expect(body.error).not.toContain("zzzznotadrug");
  });

  test("label accepts the name alias and reaches upstream", async () => {
    let requested = "";
    stubFetch(async (input) => {
      requested = String(input);
      return new Response(
        JSON.stringify({ results: [{ openfda: { generic_name: ["ASPIRIN"], brand_name: ["ASPIRIN"], substance_name: ["ASPIRIN"] }, description: ["x"] }] }),
        { status: 200 }
      );
    });
    const res = await worker.fetch(new Request(`${ORIGIN}/api/fda/label?name=aspirin`), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(requested).toContain("api.fda.gov/drug/label.json");
  });

  test("valid PubChem CID still succeeds", async () => {
    stubFetch(async () =>
      new Response(
        JSON.stringify({ PropertyTable: { Properties: [{ CID: 2244, CanonicalSMILES: "CC(=O)Oc1ccccc1C(=O)O", MolecularWeight: "180.16", XLogP: 1.2, TPSA: 63.6, RotatableBondCount: 3, HBondDonorCount: 1, HBondAcceptorCount: 4, IUPACName: "aspirin", MolecularFormula: "C9H8O4" }] } }),
        { status: 200 }
      )
    );
    const res = await worker.fetch(new Request(`${ORIGIN}/api/pubchem?cid=2244`), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.cid).toBe(2244);
  });
});
