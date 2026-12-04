#!/usr/bin/env node
/**
 * Simple pre-event load test script for Fun Fair portal.
 * Usage: node scripts/load-test.mjs http://localhost:3000/e/fun-fair 200 1000
 */

const targetUrl = process.argv[2] || "http://localhost:3000/api/events/fun-fair";
const concurrency = Number(process.argv[3] || "100");
const totalRequests = Number(process.argv[4] || "1000");

async function run() {
  let completed = 0;
  let errors = 0;
  const latencies = [];
  const startAll = Date.now();

  async function worker() {
    while (true) {
      const idx = completed++;
      if (idx >= totalRequests) return;
      const t0 = performance.now();
      try {
        const res = await fetch(targetUrl);
        if (!res.ok) errors++;
      } catch {
        errors++;
      } finally {
        latencies.push(performance.now() - t0);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  latencies.sort((a, b) => a - b);
  const elapsedSec = (Date.now() - startAll) / 1000;
  const p50 = latencies[Math.floor(latencies.length * 0.5)]?.toFixed(1) ?? "0";
  const p95 = latencies[Math.floor(latencies.length * 0.95)]?.toFixed(1) ?? "0";
  const p99 = latencies[Math.floor(latencies.length * 0.99)]?.toFixed(1) ?? "0";

  console.log(
    JSON.stringify(
      {
        targetUrl,
        totalRequests,
        concurrency,
        elapsedSec: Number(elapsedSec.toFixed(2)),
        rps: Number((totalRequests / elapsedSec).toFixed(1)),
        errors,
        latencyMs: { p50: Number(p50), p95: Number(p95), p99: Number(p99) },
      },
      null,
      2
    )
  );
}

run();
