const MODULES = ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"];

const state = {
  agents: [],
  requiredModules: MODULES,
  raw: null,
  selectedId: ""
};

const el = {
  connPill: document.getElementById("conn-pill"),
  refreshBtn: document.getElementById("refresh-btn"),
  statTotal: document.getElementById("stat-total"),
  statQuarantined: document.getElementById("stat-quarantined"),
  statActive: document.getElementById("stat-active"),
  statTopMerit: document.getElementById("stat-top-merit"),
  powerTbody: document.getElementById("power-tbody"),
  agentsStream: document.getElementById("agents-stream"),
  quickForm: document.getElementById("quick-form"),
  quickAgent: document.getElementById("quick-agent"),
  quickModule: document.getElementById("quick-module"),
  quickJustification: document.getElementById("quick-justification"),
  quickClearBtn: document.getElementById("quick-clear-btn"),
  consoleLog: document.getElementById("console-log"),
  rawPayload: document.getElementById("raw-payload")
};

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function logOut(msg, obj = null) {
  if (!el.consoleLog) return;
  el.consoleLog.textContent = obj ? msg + "\n" + JSON.stringify(obj, null, 2) : msg;
}

function breakdown(a) {
  const t = Number(a.tasksCompleted || 0) * 10;
  const p = Number(a.proofArtifacts || 0) * 25;
  const g = Number(a.governanceChecks || 0) * 15;
  const f = Number(a.failures || 0) * 30;
  const q = a.status === "quarantined" ? 50 : 0;
  return `+${t}t +${p}p +${g}g -${f}f -${q}q`;
}

function sortedAgents() {
  return [...state.agents].sort((a, b) => Number(b.meritScore || 0) - Number(a.meritScore || 0));
}

function renderStats() {
  const list = state.agents;
  const qCount = list.filter((a) => a.status === "quarantined").length;
  const activeCount = list.length - qCount;
  const topScore = list.reduce((m, a) => Math.max(m, Number(a.meritScore || 0)), 0);

  if (el.statTotal) el.statTotal.textContent = String(list.length);
  if (el.statQuarantined) el.statQuarantined.textContent = String(qCount);
  if (el.statActive) el.statActive.textContent = String(activeCount);
  if (el.statTopMerit) el.statTopMerit.textContent = String(topScore);
}

function renderPowerTable() {
  if (!el.powerTbody) return;
  const rows = sortedAgents();
  if (!rows.length) {
    el.powerTbody.innerHTML = '<tr><td colspan="6" class="sub">No agents returned.</td></tr>';
    return;
  }
  el.powerTbody.innerHTML = rows
    .map((a, i) => {
      const done = new Set((a.completedModules || []).map((m) => String(m).toUpperCase()));
      const chips = state.requiredModules
        .map((m) => `<span class="chip ${done.has(m) ? "chip-done" : "chip-miss"}">${m}</span>`)
        .join("");
      const badge = a.status === "quarantined" ? "badge-quarantined" : "badge-active";
      return `
        <tr>
          <td class="mono"><strong>#${i + 1}</strong></td>
          <td>
            <div><strong>${esc(a.name || a.id)}</strong></div>
            <div class="sub">${esc(a.id)} &bull; ${esc(a.role || "Agent")}</div>
          </td>
          <td><span class="badge ${badge}">${esc(a.status)}</span></td>
          <td class="mono"><strong>${Number(a.meritScore ?? 0)}</strong></td>
          <td class="mono sub">${esc(breakdown(a))}</td>
          <td>${chips}</td>
        </tr>
      `;
    })
    .join("");
}

function renderAgentsStream() {
  if (!el.agentsStream) return;
  const rows = sortedAgents();
  if (!rows.length) {
    el.agentsStream.innerHTML = '<div class="sub">No agent records available.</div>';
    return;
  }

  el.agentsStream.innerHTML = rows
    .map((a) => {
      const done = new Set((a.completedModules || []).map((m) => String(m).toUpperCase()));
      const missing = state.requiredModules.filter((m) => !done.has(m));
      const logs = Array.isArray(a.remediationLog) ? a.remediationLog : [];
      const isQ = a.status === "quarantined";

      const logsHtml = logs.length
        ? logs
            .map(
              (entry) => `
                <div class="log-row">
                  <span class="mono"><strong>[${esc(entry.moduleId)}]</strong></span>
                  <span class="sub">${esc(entry.updatedAt || "")}</span>
                  <div>${esc(entry.justification)}</div>
                </div>
              `
            )
            .join("")
        : '<div class="sub">No remediation justifications logged.</div>';

      return `
        <div class="agent-box ${isQ ? "is-quarantined" : ""}" data-agent-id="${esc(a.id)}">
          <div class="row-flex" style="justify-content:space-between;">
            <div>
              <strong>${esc(a.name || a.id)}</strong> <span class="sub">(${esc(a.id)})</span>
              <span class="badge ${isQ ? "badge-quarantined" : "badge-active"}">${esc(a.status)}</span>
            </div>
            <div class="mono">Merit: <strong>${Number(a.meritScore ?? 0)}</strong></div>
          </div>
          <div class="sub" style="margin-top:6px;">
            Tasks: ${Number(a.tasksCompleted ?? 0)} &bull;
            Proofs: ${Number(a.proofArtifacts ?? 0)} &bull;
            Gov Checks: ${Number(a.governanceChecks ?? 0)} &bull;
            Failures: ${Number(a.failures ?? 0)}
          </div>
          <div class="sub" style="margin-top:4px;">
            Quarantine Reason: ${esc(a.quarantineReason || "none")} &bull;
            Completed: ${esc([...done].join(", ") || "none")} &bull;
            Missing: ${esc(missing.join(", ") || "none")}
          </div>

          <div class="inline-controls">
            <select class="row-mod">
              ${state.requiredModules
                .map((m) => `<option value="${m}" ${missing[0] === m ? "selected" : ""}>${m}${done.has(m) ? " (done)" : ""}</option>`)
                .join("")}
            </select>
            <input class="row-just" type="text" placeholder="Written justification (min 10 chars)..." />
            <button class="sm primary row-rem-btn" type="button">Remediate</button>
            <button class="sm success row-clr-btn" type="button">Clear Quarantine</button>
          </div>

          <div style="margin-top:8px;">
            <div class="sub">Remediation Log (${logs.length}):</div>
            ${logsHtml}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderQuickSelect() {
  if (!el.quickAgent) return;
  const chosen = state.selectedId || (state.agents[0] && state.agents[0].id) || "";
  el.quickAgent.innerHTML = state.agents
    .map(
      (a) =>
        `<option value="${esc(a.id)}" ${a.id === chosen ? "selected" : ""}>${esc(a.name || a.id)} (${esc(a.id)}) — ${esc(a.status)}</option>`
    )
    .join("");
  state.selectedId = el.quickAgent.value;
}

function renderAll() {
  renderStats();
  renderPowerTable();
  renderAgentsStream();
  renderQuickSelect();
  if (el.rawPayload) {
    el.rawPayload.textContent = JSON.stringify(state.raw ?? { agents: state.agents }, null, 2);
  }
}

async function fetchState() {
  try {
    const res = await fetch("/api/lake-yange/agents", { cache: "no-store" });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${data.error || text}`);
    }
    state.raw = data;
    state.agents = Array.isArray(data.agents) ? data.agents : Array.isArray(data) ? data : [];
    state.requiredModules = Array.isArray(data.requiredModules) && data.requiredModules.length
      ? data.requiredModules
      : MODULES;
    if (el.connPill) {
      el.connPill.textContent = `Connected • ${state.agents.length} agents`;
      el.connPill.className = "pill pill-ok";
    }
    renderAll();
  } catch (err) {
    if (el.connPill) {
      el.connPill.textContent = "Load Error";
      el.connPill.className = "pill pill-err";
    }
    if (el.powerTbody) {
      el.powerTbody.innerHTML = `<tr><td colspan="6" class="mono" style="color:#fca5a5;">${esc(err.message)}</td></tr>`;
    }
    if (el.agentsStream) {
      el.agentsStream.innerHTML = `<div class="mono" style="color:#fca5a5;">${esc(err.message)}</div>`;
    }
    logOut("Error loading /api/lake-yange/agents: " + err.message);
  }
}

async function sendPost(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, json };
}

el.refreshBtn?.addEventListener("click", async () => {
  await fetchState();
  logOut("State reloaded from backend.");
});

el.quickAgent?.addEventListener("change", () => {
  state.selectedId = el.quickAgent.value;
});

el.quickForm?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const agentId = el.quickAgent?.value || state.selectedId;
  const moduleId = el.quickModule?.value || "SA-01";
  const justification = (el.quickJustification?.value || "").trim();
  const r = await sendPost("/remediate", { agentId, moduleId, justification });
  if (!r.ok) {
    logOut(`Remediation failed (HTTP ${r.status}):`, r.json);
    return;
  }
  if (el.quickJustification) el.quickJustification.value = "";
  logOut(`Remediated ${agentId} [${moduleId}]:`, r.json);
  await fetchState();
});

el.quickClearBtn?.addEventListener("click", async () => {
  const agentId = el.quickAgent?.value || state.selectedId;
  const r = await sendPost("/clear-quarantine", { agentId });
  if (!r.ok) {
    logOut(`Clear quarantine blocked (HTTP ${r.status}):`, r.json);
    return;
  }
  logOut(`Cleared quarantine for ${agentId}:`, r.json);
  await fetchState();
});

el.agentsStream?.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("button");
  if (!btn) return;
  const box = ev.target.closest("[data-agent-id]");
  const agentId = box?.getAttribute("data-agent-id");
  if (!agentId) return;

  if (btn.classList.contains("row-rem-btn")) {
    const moduleId = box.querySelector(".row-mod")?.value || "SA-01";
    const justification = (box.querySelector(".row-just")?.value || "").trim();
    const r = await sendPost("/remediate", { agentId, moduleId, justification });
    if (!r.ok) {
      logOut(`Remediation failed for ${agentId} (HTTP ${r.status}):`, r.json);
      return;
    }
    logOut(`Remediated ${agentId} [${moduleId}]:`, r.json);
    await fetchState();
  } else if (btn.classList.contains("row-clr-btn")) {
    const r = await sendPost("/clear-quarantine", { agentId });
    if (!r.ok) {
      logOut(`Clear quarantine blocked for ${agentId} (HTTP ${r.status}):`, r.json);
      return;
    }
    logOut(`Cleared quarantine for ${agentId}:`, r.json);
    await fetchState();
  }
});

fetchState();
