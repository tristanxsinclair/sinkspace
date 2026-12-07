function renderProofSeal(it){
  if(!it||!it.proofArtifactPath)return "";
  const full=String(it.proofSha256||"");
  const short=full?full.slice(0,16):"unhashed";
  const fp=esc(String(it.proofArtifactPath));
  return `<div class="proof-seal" title="SHA-256: ${esc(full)}"><span class="proof-tag">SHA-256 VERIFIED</span><code class="proof-hash">${esc(short)}</code><span class="proof-path">${fp}</span></div>`;
}
const MODULES = ["SA-01", "SA-02", "SA-03", "SA-04", "SA-05"];
const state = { agents: [], chat: [], tasks: [], library: [], liveFeed: [], raw: null, libFilter: "" };
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const shortTime = (iso) => { try { return iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""; } catch { return ""; } };
const sortedAgents = () => [...state.agents].sort((a, b) => Number(b.score ?? b.meritScore ?? 0) - Number(a.score ?? a.meritScore ?? 0));
const setStatus = (m) => { if ($("workbench-status")) $("workbench-status").textContent = m; };
const logOut = (m, o) => { if ($("console-log")) $("console-log").textContent = o ? m + "\n" + JSON.stringify(o, null, 2) : m; };
async function postJson(url, payload) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-lake-yange-operator": "console" }, body: JSON.stringify(payload) });
  return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
}
function renderAll() {
  const list = state.agents, qCount = list.filter((a) => a.status === "quarantined").length;
  const topScore = list.reduce((m, a) => Math.max(m, Number(a.score ?? a.meritScore ?? 0)), 0);
  if ($("stat-active")) $("stat-active").textContent = String(list.length - qCount);
  if ($("stat-quarantined")) $("stat-quarantined").textContent = String(qCount);
  if ($("stat-tasks")) $("stat-tasks").textContent = String(state.tasks.length);
  if ($("stat-intel")) $("stat-intel").textContent = String(state.library.length);
  if ($("stat-top-merit")) $("stat-top-merit").textContent = String(topScore);
  if ($("prime-chat-log")) {
    $("prime-chat-log").innerHTML = state.chat.map((m) => `<div class="msg ${m.role === "operator" ? "msg-operator" : "msg-prime"}"><div class="msg-meta"><span><strong>${m.role === "operator" ? "TRISTAN" : "SINK PRIME"}</strong></span><span>${esc(shortTime(m.timestamp))}</span></div><div>${esc(m.text)}</div></div>`).join("") || '<div class="sub">No messages yet.</div>';
    $("prime-chat-log").scrollTop = $("prime-chat-log").scrollHeight;
  }
  if ($("live-feed-list")) $("live-feed-list").innerHTML = state.liveFeed.map((e) => `<div class="item-box"><div class="row-flex" style="justify-content:space-between;"><div><strong>${esc(e.agentName || e.agentId)}</strong> <span class="badge badge-track">${esc(e.studyTrack || "General")}</span></div><span class="sub">${esc(shortTime(e.timestamp))}</span></div><div style="margin-top:5px;">${esc(e.activity)}</div></div>`).join("") || '<div class="sub">No live events yet.</div>';
  const rows = sortedAgents();
  if ($("agent-profiles-list")) $("agent-profiles-list").innerHTML = rows.map((a) => {
    const isQ = a.status === "quarantined", track = a.studyTrack || "Systems & Governance", focus = a.trainingFocus || "Verification", act = a.currentActivity || "Standing by";
    const done = new Set((a.completedSafeAiModules || a.completedModules || []).map((m) => String(m).toUpperCase()));
    const chips = MODULES.map((m) => `<span class="chip ${done.has(m) ? "chip-done" : "chip-miss"}">${m}</span>`).join("");
    return `<div class="item-box ${isQ ? "is-quarantined" : ""}" style="margin-bottom:9px;" data-profile-agent="${esc(a.id)}"><div class="row-flex" style="justify-content:space-between;"><strong>#${a.rank || "-"} ${esc(a.name || a.id)}</strong><span class="badge ${isQ ? "badge-quarantined" : "badge-active"}">${esc(a.status)}</span></div><div style="margin-top:6px;"><span class="badge badge-track">Track: ${esc(track)}</span> <span class="badge badge-ref">Focus: ${esc(focus)}</span></div><div class="sub" style="margin-top:6px;"><strong>Live:</strong> ${esc(act)}</div><div style="margin-top:5px;">${chips}</div><div class="profile-edit-grid"><input class="prof-track" type="text" value="${esc(track)}" /><input class="prof-focus" type="text" value="${esc(focus)}" /><button class="sm primary prof-save-btn" type="button">Update</button></div></div>`;
  }).join("");
  const q = state.libFilter.trim().toLowerCase();
  const filtered = q ? state.library.filter((i) => `${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary}`.toLowerCase().includes(q)) : state.library;
  if ($("library-list")) $("library-list").innerHTML = filtered.map((item) => {
    const refs = (item.referencedIds || []).length ? `<div class="sub" style="margin-top:5px;">Refs: ${item.referencedIds.map((r) => `<span class="badge badge-ref">${esc(r)}</span>`).join(" ")}</div>` : "";
    return `<div class="item-box"><div class="row-flex" style="justify-content:space-between;"><span class="mono" style="color:#7dd3fc;"><strong>${esc(item.id)}</strong></span><span class="sub">${esc(item.agentName || item.agentId)}</span></div><div style="font-weight:700;margin-top:3px;">${esc(item.title)}</div><div style="margin-top:3px;"><span class="badge badge-track">${esc(item.studyTrack || "General")}</span></div><div style="margin-top:6px;color:#cbd5e1;">${esc(item.summary)}</div>${refs}</div>`;
  }).join("") || '<div class="sub">No matching intelligence entries.</div>';
  const opts = rows.map((a) => `<option value="${esc(a.id)}">${esc(a.name || a.id)} (${esc(a.status)})</option>`).join("");
  if ($("res-agent")) $("res-agent").innerHTML = opts;
  if ($("quick-agent")) $("quick-agent").innerHTML = opts;
  if ($("power-tbody")) $("power-tbody").innerHTML = rows.map((a, i) => `<tr><td class="mono"><strong>#${i + 1}</strong></td><td><strong>${esc(a.name || a.id)}</strong></td><td>${esc(a.status)}</td><td class="mono">${Number(a.score ?? a.meritScore ?? 0)}</td><td>${esc(a.studyTrack || "General")}</td><td>${MODULES.map((m) => `<span class="chip ${(a.completedSafeAiModules || []).includes(m) ? "chip-done" : "chip-miss"}">${m}</span>`).join("")}</td></tr>`).join("");
  if ($("agents-stream")) $("agents-stream").innerHTML = rows.map((a) => `<div class="item-box" style="margin-bottom:10px;" data-agent-id="${esc(a.id)}"><div class="row-flex" style="justify-content:space-between;"><strong>${esc(a.name || a.id)} (${esc(a.status)})</strong><span class="mono">Merit: ${Number(a.score ?? a.meritScore ?? 0)}</span></div><div class="inline-controls"><select class="row-mod">${MODULES.map((m) => `<option value="${m}">${m}</option>`).join("")}</select><input class="row-just" type="text" placeholder="Written justification (min 10 chars)..." /><button class="sm primary row-rem-btn" type="button">Remediate</button><button class="sm success row-clr-btn" type="button">Clear</button></div></div>`).join("");
  if ($("raw-payload")) $("raw-payload").textContent = JSON.stringify(state.raw || {}, null, 2);
}
async function fetchOverview() {
  try {
    const res = await fetch("/api/workbench/overview", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "HTTP " + res.status);
    state.raw = data; state.agents = data.agents || []; state.chat = data.chat || [];
    state.tasks = data.tasks || []; state.library = data.library || []; state.liveFeed = data.liveFeed || [];
    if ($("conn-pill")) { $("conn-pill").textContent = `Online • ${state.agents.length} agents • ${state.library.length} intel`; $("conn-pill").className = "pill pill-ok"; }
    renderAll();
  } catch (err) {
    if ($("conn-pill")) { $("conn-pill").textContent = "Offline"; $("conn-pill").className = "pill pill-err"; }
    setStatus("Sync error: " + err.message);
  }
}
$("tab-workbench")?.addEventListener("click", () => {
  $("tab-workbench").classList.add("active");
  $("tab-arena").classList.remove("active");
  $("view-workbench").classList.remove("hidden");
  $("view-arena").classList.add("hidden");
});
$("tab-arena")?.addEventListener("click", () => {
  $("tab-arena").classList.add("active");
  $("tab-workbench").classList.remove("active");
  $("view-arena").classList.remove("hidden");
  $("view-workbench").classList.add("hidden");
});
$("refresh-btn")?.addEventListener("click", fetchOverview);
$("lib-search")?.addEventListener("input", () => {
  state.libFilter = $("lib-search").value;
  renderAll();
});
$("prime-chat-form")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const message = ($("prime-chat-input")?.value || "").trim();
  if (!message) return;
  $("prime-chat-input").value = "";
  state.chat.push({ role: "operator", text: message, timestamp: new Date().toISOString() });
  renderAll();
  const r = await postJson("/api/workbench/chat", { message });
  if (!r.ok) return setStatus("Chat error: " + (r.json.error || r.status));
  await fetchOverview();
});
$("research-form")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const topic = ($("res-topic")?.value || "").trim();
  if (!topic) return;
  setStatus("Dispatching " + topic + "...");
  const r = await postJson("/api/workbench/research", {
    topic,
    points: ($("res-points")?.value || "").trim(),
    agentId: $("res-agent")?.value || "",
    studyTrack: ($("res-track")?.value || "").trim()
  });
  if (!r.ok) return setStatus("Dispatch failed: " + (r.json.error || r.status));
  $("res-topic").value = "";
  $("res-points").value = "";
  setStatus("Published " + (r.json.intel?.id || "intel") + " to Library!");
  await fetchOverview();
});
$("agent-profiles-list")?.addEventListener("click", async (ev) => {
  if (!ev.target.closest(".prof-save-btn")) return;
  const card = ev.target.closest("[data-profile-agent]");
  const agentId = card?.getAttribute("data-profile-agent");
  const r = await postJson("/api/workbench/agents/profile", {
    agentId,
    studyTrack: card?.querySelector(".prof-track")?.value || "",
    trainingFocus: card?.querySelector(".prof-focus")?.value || ""
  });
  if (!r.ok) return setStatus("Profile error: " + (r.json.error || r.status));
  setStatus("Updated profile for " + agentId);
  await fetchOverview();
});
$("quick-form")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const r = await postJson("/remediate", { agentId: $("quick-agent")?.value || "", moduleCode: $("quick-module")?.value || "SA-01", justification: ($("quick-justification")?.value || "").trim() });
  logOut(r.ok ? "Remediated" : "Error " + r.status, r.json);
  await fetchOverview();
});
