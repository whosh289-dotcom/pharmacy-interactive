#!/usr/bin/env node
/**
 * Security-Headers-style audit for the Pharmacy Interactive deployment.
 * Rubric is modelled on the public Security Headers checks (CSP, HSTS,
 * X-Frame-Options, X-Content-Type-Options, Referrer-Policy,
 * Permissions-Policy, COOP, CORP) and is intentionally transparent so the
 * certificate can be reproduced without a third-party API key.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const target = process.argv[2] || "https://pharmacy-interactive.pages.dev/";
const outFile = process.argv[3] || "public/audits/security-headers.json";

const res = await fetch(target, { redirect: "follow" });
const h = Object.fromEntries([...res.headers.entries()].map(([k, v]) => [k.toLowerCase(), v]));

const csp = h["content-security-policy"] || "";
const scriptSrc = (csp.match(/script-src[^;]*/i) || [""])[0];

const checks = [
  {
    id: "content-security-policy",
    label: "Content-Security-Policy",
    weight: 25,
    pass: Boolean(csp) && !/'unsafe-eval'/i.test(scriptSrc) && !/'unsafe-inline'/i.test(scriptSrc),
    detail: csp ? scriptSrc.trim() : "missing",
  },
  {
    id: "strict-transport-security",
    label: "Strict-Transport-Security",
    weight: 20,
    pass: /max-age=(\d+)/i.test(h["strict-transport-security"] || "") &&
      Number((h["strict-transport-security"].match(/max-age=(\d+)/i) || [])[1]) >= 15552000,
    detail: h["strict-transport-security"] || "missing",
  },
  {
    id: "frame-protection",
    label: "Clickjacking protection",
    weight: 15,
    pass: /deny|sameorigin/i.test(h["x-frame-options"] || "") || /frame-ancestors\s+'none'/i.test(csp),
    detail: h["x-frame-options"] || (csp.match(/frame-ancestors[^;]*/i) || ["missing"])[0],
  },
  {
    id: "content-type-options",
    label: "X-Content-Type-Options",
    weight: 10,
    pass: /nosniff/i.test(h["x-content-type-options"] || ""),
    detail: h["x-content-type-options"] || "missing",
  },
  {
    id: "referrer-policy",
    label: "Referrer-Policy",
    weight: 10,
    pass: Boolean(h["referrer-policy"]),
    detail: h["referrer-policy"] || "missing",
  },
  {
    id: "permissions-policy",
    label: "Permissions-Policy",
    weight: 10,
    pass: Boolean(h["permissions-policy"]),
    detail: h["permissions-policy"] || "missing",
  },
  {
    id: "cross-origin-opener-policy",
    label: "Cross-Origin-Opener-Policy",
    weight: 5,
    pass: /same-origin/i.test(h["cross-origin-opener-policy"] || ""),
    detail: h["cross-origin-opener-policy"] || "missing",
  },
  {
    id: "cross-origin-resource-policy",
    label: "Cross-Origin-Resource-Policy",
    weight: 5,
    pass: /same-origin|same-site/i.test(h["cross-origin-resource-policy"] || ""),
    detail: h["cross-origin-resource-policy"] || "missing",
  },
];

const score = checks.filter((c) => c.pass).reduce((sum, c) => sum + c.weight, 0);
const grade = score >= 95 ? "A+" : score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";

const report = {
  target,
  finalUrl: res.url,
  status: res.status,
  auditedAt: new Date().toISOString(),
  rubric: "Security-Headers-style transparent local rubric (100 points)",
  grade,
  score,
  passed: checks.filter((c) => c.pass).length,
  total: checks.length,
  checks,
  headers: {
    "content-security-policy": h["content-security-policy"] || null,
    "strict-transport-security": h["strict-transport-security"] || null,
    "x-frame-options": h["x-frame-options"] || null,
    "x-content-type-options": h["x-content-type-options"] || null,
    "referrer-policy": h["referrer-policy"] || null,
    "permissions-policy": h["permissions-policy"] || null,
    "cross-origin-opener-policy": h["cross-origin-opener-policy"] || null,
    "cross-origin-resource-policy": h["cross-origin-resource-policy"] || null,
    "x-xss-protection": h["x-xss-protection"] || null,
    "access-control-allow-origin": h["access-control-allow-origin"] || null,
  },
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ grade, score, passed: report.passed, total: report.total, file: outFile }, null, 2));
