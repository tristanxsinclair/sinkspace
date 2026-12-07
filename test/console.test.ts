import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const TEST_PORT = "4319";
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function waitForServer(url: string, timeoutMs = 35000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still loading modules
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Console server did not respond at ${url} within ${timeoutMs}ms`);
}

test("Lake Yange console server routes and operator boundaries", async (t) => {
  const proc = spawn(process.execPath, ["runtime/console-server.ts"], {
    stdio: "pipe",
    env: {
      ...process.env,
      NODE_OPTIONS: "--import /Users/tristansinclair/Documents/Codex/2026-09-15/sink-clones-build-the-execution-network/runtime/ts-loader.mjs",
      SINK_CONSOLE_PORT: "4319",
      PORT: "4319"
    }
  });
  if (proc.stderr) proc.stderr.on("data", (d) => process.stderr.write("[child stderr] " + d));
  await waitForServer(`${BASE_URL}/`);

  const topRes = await fetch(`${BASE_URL}/api/lake-yange/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "agent-merit-top",
      name: "Merit-Lead",
      role: "academy-agent",
      status: "active",
      district: "Lake Yange North",
      addTasks: 15,
      addProofs: 8,
      addChecks: 4,
      note: "High-output verification sprint"
    }),
  });
  assert.equal(topRes.status, 200);
  const topJson = await topRes.json() as { ok: boolean; agent: { rank: number; score: number } };
  assert.equal(topJson.ok, true);
  assert.equal(topJson.agent.rank, 1);

  const qRes = await fetch(`${BASE_URL}/api/lake-yange/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: "agent-merit-quarantine",
      name: "Quarantine-Drill",
      role: "academy-agent",
      status: "quarantined",
      district: "Lake Yange South",
      addMisbehaviors: 2,
      note: "Quarantined for boundary violation"
    }),
  });
  assert.equal(qRes.status, 200);
  const qJson = await qRes.json() as { ok: boolean; agent: { status: string; recommendedReward: number } };
  assert.equal(qJson.ok, true);
  assert.equal(qJson.agent.status, "quarantined");
  assert.equal(qJson.agent.recommendedReward, 0);

  const shortRem = await fetch(`${BASE_URL}/api/lake-yange/agents/agent-merit-quarantine/remediate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ justification: "too short" }),
  });
  assert.equal(shortRem.status, 400);

  for (const code of ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"]) {
    const drillRes = await fetch(`${BASE_URL}/api/lake-yange/agents/agent-merit-quarantine/remediate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        moduleCode: code,
        justification: `Verified ${code} compliance using reproducible checks and scoped boundaries.`
      }),
    });
    assert.equal(drillRes.status, 200);
  }

  const clearRes = await fetch(`${BASE_URL}/api/lake-yange/agents/agent-merit-quarantine/clear-quarantine`, {
    method: "POST",
  });
  assert.equal(clearRes.status, 200);
  const clearJson = await clearRes.json() as { ok: boolean; agent: { status: string; remediationProgress: string } };
  assert.equal(clearJson.ok, true);
  assert.equal(clearJson.agent.status, "active");
  assert.equal(clearJson.agent.remediationProgress, "5/5");

  const payoutRes = await fetch(`${BASE_URL}/api/lake-yange/rewards/distribute`, {
    method: "POST",
  });
  assert.equal(payoutRes.status, 200);
  const payoutJson = await payoutRes.json() as { ok: boolean; payouts: Array<{ id: string }> };
  assert.equal(payoutJson.ok, true);
  assert.equal(payoutJson.payouts[0]?.id, "agent-merit-top");
});
