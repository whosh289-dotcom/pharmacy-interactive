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

describe("GET /api/ca/drug — Health Canada DPD proxy", () => {
  test("valid name returns mapped DPD records and encodes the upstream query", async () => {
    let requested = "";
    stubFetch(async (input) => {
      requested = String(input);
      return new Response(
        JSON.stringify([
          {
            drug_code: 13510,
            brand_name: "ASPIRIN TAB 325MG USP",
            drug_identification_number: "01904949",
            company_name: "STERLING WINTHROP INC.",
            class_name: "Human",
            last_update_date: "2025-03-22",
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    const res = await worker.fetch(
      new Request(`${ORIGIN}/api/ca/drug?name=${encodeURIComponent("Aspirin 325")}`),
      {}
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");

    const data = (await res.json()) as any;
    expect(data.success).toBe(true);
    expect(data.source).toContain("Health Canada");
    expect(data.total).toBe(1);
    expect(data.results).toHaveLength(1);
    expect(data.results[0]).toEqual({
      drug_code: 13510,
      brand_name: "ASPIRIN TAB 325MG USP",
      din: "01904949",
      company: "STERLING WINTHROP INC.",
      class_name: "Human",
      updated: "2025-03-22",
    });
    expect(requested).toContain("https://health-products.canada.ca/api/drug/drugproduct/");
    expect(requested).toContain("brandname=Aspirin%20325");
    expect(requested).toContain("lang=en");
    expect(requested).toContain("type=json");
  });

  test("caps results at 12 records", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ drug_code: i, brand_name: `B${i}` }))), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    const res = await worker.fetch(new Request(`${ORIGIN}/api/ca/drug?name=metformin`), {});
    const data = (await res.json()) as any;
    expect(res.status).toBe(200);
    expect(data.total).toBe(40);
    expect(data.results).toHaveLength(12);
  });

  test("empty, malformed, oversized and traversal-style names are rejected without hitting upstream", async () => {
    let calls = 0;
    stubFetch(async () => {
      calls++;
      return new Response("[]", { status: 200 });
    });

    const badNames = [
      "",
      "   ",
      "a".repeat(61),
      "<script>alert(1)</script>",
      'aspirin" OR 1=1',
      "../../etc/passwd",
      "aspirin;drop",
      "aspirin/325",
      "aspirin+metformin",
    ];

    for (const name of badNames) {
      const res = await worker.fetch(
        new Request(`${ORIGIN}/api/ca/drug?name=${encodeURIComponent(name)}`),
        {}
      );
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.success).toBe(false);
      expect(data.error).toContain("valid medicine name");
    }

    // Missing parameter entirely
    const missing = await worker.fetch(new Request(`${ORIGIN}/api/ca/drug`), {});
    expect(missing.status).toBe(400);

    expect(calls).toBe(0);
  });

  test("upstream network failure returns 502 with a safe error", async () => {
    stubFetch(async () => {
      throw new TypeError("fetch failed");
    });

    const res = await worker.fetch(new Request(`${ORIGIN}/api/ca/drug?name=aspirin`), {});
    expect(res.status).toBe(502);
    const data = (await res.json()) as any;
    expect(data.success).toBe(false);
    expect(data.error).toBe("fetch failed");
  });

  test("upstream non-OK status returns 502", async () => {
    stubFetch(async () => new Response("upstream down", { status: 503 }));

    const res = await worker.fetch(new Request(`${ORIGIN}/api/ca/drug?name=aspirin`), {});
    expect(res.status).toBe(502);
    const data = (await res.json()) as any;
    expect(data.success).toBe(false);
    expect(data.error).toContain("HTTP 503");
  });

  test("empty upstream array is a successful zero-result lookup", async () => {
    stubFetch(async () => new Response("[]", { status: 200 }));

    const res = await worker.fetch(new Request(`${ORIGIN}/api/ca/drug?name=unobtainium`), {});
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.success).toBe(true);
    expect(data.total).toBe(0);
    expect(data.results).toEqual([]);
  });
});
