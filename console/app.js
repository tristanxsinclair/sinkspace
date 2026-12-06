const state = { projection: null, economy: null, academy: null, cycles: [], runs: [], view: 'overview', filter: 'ALL', pendingPrimeMission: null, primeSubmitting: false };
const views = { overview: ['SYSTEM', 'Overview'], agents: ['SYSTEM', 'Agents'], missions: ['SYSTEM', 'Missions'], world: ['SIMULATION', 'World'], economy: ['CIVILIZATION', 'Economy'], institutions: ['CIVILIZATION', 'Institutions'], academy: ['CIVILIZATION', 'Academy'], entertainment: ['CIVILIZATION', 'Entertainment'], governance: ['TRUST LAYER', 'Governance'], operations: ['TRUST LAYER', 'Operations'], evidence: ['TRUST LAYER', 'Evidence'] };
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
const short = value => value ? String(value).slice(0, 8) : '—';
const stamp = value => value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const clock = value => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';

async function api(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `${response.status} ${response.statusText}`);
  return data;
}
function postJson(url, body) {
  return api(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lake-yange-operator': 'console' }, body: JSON.stringify(body) });
}
function agents() { return (state.projection?.agent_records ?? []).map(agent => ({ ...agent, id: agent.system_id, enabled: agent.presence !== 'OFFLINE', purpose: agent.role, capabilities: agent.granted_authority ?? [] })); }
function runs() { return state.runs ?? []; }
function badge(value = 'UNKNOWN') { const good = ['ONLINE', 'COMPLETED', 'VERIFIED', 'PASS', 'ACTIVE'].includes(value); return `<span class="badge ${good ? 'good' : 'muted'}"><span class="status-dot ${good ? 'live' : ''}"></span>${esc(value)}</span>`; }
function head(kicker, title, action = '') { return `<div class="section-heading"><div><span class="eyebrow">${kicker}</span><h2>${title}</h2></div>${action}</div>`; }
function empty(title, copy) { return `<div class="empty-state"><span class="empty-glyph">◌</span><strong>${title}</strong><p>${copy}</p></div>`; }
function metric(label, value, tone = '') { return `<div class="metric-card ${tone}"><span class="metric-label">${label}</span><strong>${esc(value)}</strong><span class="metric-rule"></span></div>`; }
function authority(agent) { return agent.id === 'SINK-PRIME' ? 'STEWARD' : agent.id === 'SINK-05' ? 'EVIDENCE' : agent.id === 'SINK-03' ? 'AUDIT' : agent.id === 'SINK-02' ? 'ENGINEERING' : agent.risk_class || 'BOUNDED'; }
function activity() { const persisted = runs().flatMap(run => (run.events ?? []).map(event => ({ ...event, run }))); const projected = (state.projection?.operations ?? []).map(operation => ({ agent_id: operation.agents?.[0] || 'SYSTEM', summary: operation.title, timestamp: operation.occurred_at, run: { run_id: operation.operation_id } })); return [...persisted, ...projected].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 8); }

function overview() {
  const items = activity();
  const population = state.projection?.settlement?.population ?? '—';
  const generation = state.projection?.settlement?.generation ?? '—';
  const institutions = state.projection?.institutions?.length ?? '—';
  return `<div class="page-view"><section class="world-hero"><div class="hero-copy"><span class="eyebrow accent">SINKSPACE / EXECUTION NETWORK</span><h1>One clear view of<br><em>what the system does.</em></h1><p>Give Prime an outcome. Follow how bounded agents work, where human approval is needed, and what evidence proves the result.</p><div class="hero-status">${badge('ONLINE')}<span>SYSTEM CONSOLE</span><span class="mono">${stamp(new Date())}</span></div></div><div class="hero-signal"><div class="signal-ring ring-one"></div><div class="signal-ring ring-two"></div><div class="signal-core">◉<span>PRIME</span></div><i class="signal-point point-one"></i><i class="signal-point point-two"></i></div></section><section class="metric-grid">${metric('POPULATION', population, 'gold')}${metric('GENERATION', generation)}${metric('AGENTS', agents().length)}${metric('INSTITUTIONS', institutions)}</section><div class="content-grid"><section class="panel activity-panel">${head('WHAT IS HAPPENING NOW', 'Live activity', `<span class="panel-meta">${items.length} EVENTS</span>`)}${items.length ? `<div class="activity-list">${items.map(item => `<button class="activity-item" data-run-id="${esc(item.run.run_id)}"><span class="activity-marker"></span><span class="activity-main"><strong>${esc(item.agent_id || 'SYSTEM')}</strong><span>${esc(item.summary || item.type || 'State transition')}</span></span><span class="activity-time">${clock(item.timestamp)}</span></button>`).join('')}</div>` : empty('No activity recorded', 'Persisted run events will appear here when the system acts.')}</section><section class="panel pulse-panel">${head('HOW TRUST WORKS', 'Boundaries are visible')}<div class="pulse-stat"><div class="pulse-icon">✓</div><div><strong>Prime plans; specialists do bounded work</strong><span>Each agent operates within declared capabilities.</span></div></div><div class="pulse-stat"><div class="pulse-icon gold">◈</div><div><strong>Review before execution</strong><span>New missions are previewed; higher-impact actions require approval.</span></div></div><button class="text-button" data-navigate="governance">Inspect authority <span>→</span></button></section></div><section class="panel launch-panel">${head('EXPLORE THE SYSTEM', 'Where should I look?')}<div class="launch-grid"><button class="launch-card" data-navigate="agents"><span class="launch-icon">◈</span><strong>Agents &amp; authority</strong><small>Who can do what, and where the boundaries sit.</small><span class="launch-arrow">↗</span></button><button class="launch-card" data-navigate="missions"><span class="launch-icon gold">✦</span><strong>Missions &amp; runs</strong><small>Follow work from request to recorded result.</small><span class="launch-arrow">↗</span></button><button class="launch-card" data-navigate="evidence"><span class="launch-icon">✓</span><strong>Evidence &amp; receipts</strong><small>Inspect the records behind each system claim.</small><span class="launch-arrow">↗</span></button></div></section></div>`;
}
function agentsPage() { return `<div class="page-view">${head('WORLD / CAST', 'Agent command center', '<span class="panel-meta">REAL REGISTRY · READ ONLY</span>')}<div class="agent-grid">${agents().map(agent => `<button class="agent-card" data-agent-id="${esc(agent.id)}"><div class="agent-top"><span class="agent-sigil">${agent.id === 'SINK-PRIME' ? '◉' : '◈'}</span>${badge(agent.enabled ? 'ONLINE' : 'DISABLED')}</div><div class="agent-name">${esc(agent.name || agent.id)}</div><div class="agent-id mono">${esc(agent.id)}</div><p>${esc(agent.purpose || 'Bounded runtime agent')}</p><div class="agent-footer"><span><small>AUTHORITY</small><strong>${authority(agent)}</strong></span><span><small>CAPABILITIES</small><strong>${agent.capabilities?.length ?? 0}</strong></span></div></button>`).join('')}</div>${agents().length ? '' : empty('No agents registered', 'The runtime registry is currently empty.')}</div>`; }
function missionsPage() { const list = runs().filter(run => state.filter === 'ALL' || run.status === state.filter); return `<div class="page-view">${head('WORLD / INTENT', 'Mission ledger', `<div class="filter-tabs">${['ALL', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED'].map(filter => `<button class="filter-tab ${state.filter === filter ? 'active' : ''}" data-filter="${filter}">${filter}</button>`).join('')}</div>`)}${list.length ? `<div class="mission-list">${list.map(run => `<button class="mission-card" data-run-id="${esc(run.run_id)}"><div class="mission-card-main"><span class="mission-symbol">✦</span><div><span class="eyebrow">${esc(run.adapter || 'LOCAL ADAPTER')}</span><h3>${esc(run.objective || 'Untitled mission')}</h3><span class="mono">RUN ${short(run.run_id)} · ${stamp(run.created_at)}</span></div></div><div class="mission-card-side">${badge(run.status)}<span class="mission-arrow">↗</span></div></button>`).join('')}</div>` : empty('No missions in this state', 'The persisted run ledger has no matching missions.')}</div>`; }
function evidencePage() { const items = activity(); return `<div class="page-view">${head('TRUST LAYER / RED SINK', 'Evidence & audit', '<span class="panel-meta">PERSISTED RECEIPTS</span>')}<div class="evidence-banner"><div class="evidence-seal">✓</div><div><span class="eyebrow accent">NO ARTIFACT / NO CLAIM</span><h3>Trust is a visible system.</h3><p>Lake Yange exposes the events and receipts behind its projections.</p></div></div><section class="panel timeline-panel"><div class="timeline">${items.length ? items.map((item, index) => `<div class="timeline-item"><span class="timeline-line"></span><span class="timeline-dot">${index ? '○' : '●'}</span><div><span class="eyebrow">${clock(item.timestamp)} · ${esc(item.agent_id || 'SYSTEM')}</span><strong>${esc(item.summary || item.type || 'Recorded event')}</strong><p>Persisted in run <button class="inline-link" data-run-id="${esc(item.run.run_id)}">${short(item.run.run_id)}</button></p></div></div>`).join('') : empty('No audit events yet', 'Evidence will appear once a persisted run is available.')}</div></section></div>`; }
function governancePage() { const rows = [['Prime', 'SINK-PRIME', 'Steward / planning intelligence', 'STEWARD'], ['Vera', 'SINK-05', 'Evidence gathering and evaluation', 'EVIDENCE ONLY'], ['Forge', 'SINK-02', 'Bounded engineering execution', 'REQUIRES APPROVAL'], ['Red Sink', 'RED-SINK', 'Independent audit and rejection', 'AUDIT']]; return `<div class="page-view">${head('TRUST LAYER / AUTHORITY', 'Governance', '<span class="panel-meta">BOUNDARIES ARE EXPLICIT</span>')}<div class="governance-intro"><span class="eyebrow accent">AUTHORITY MAP</span><h3>Power is not implied by proximity.</h3><p>Planning, evidence, execution, and audit remain separate.</p></div><div class="authority-list">${rows.map(row => `<div class="authority-row"><span class="authority-symbol">${row[3] === 'STEWARD' ? '◉' : row[3] === 'AUDIT' ? '✓' : '○'}</span><div><strong>${row[0]}</strong><span class="mono">${row[1]}</span></div><p>${row[2]}</p><span class="authority-state">${row[3]}</span></div>`).join('')}</div></div>`; }
function operationsPage() { return `<div class="page-view">${head('TRUST LAYER / SYSTEM', 'Operations', '<span class="panel-meta">OPERATOR VIEW</span>')}<div class="ops-grid"><div class="panel ops-health"><span class="eyebrow">RUNTIME HEALTH</span><div class="health-readout"><span class="status-dot live"></span><strong>LOCAL RUNTIME ONLINE</strong></div><p>Persisted state is the authority for this console.</p><div class="health-line"><span>Registry</span><b>VALID</b></div><div class="health-line"><span>Receipts</span><b>${runs().length} RUNS</b></div></div><div class="panel ops-ledger"><span class="eyebrow">RUN QUEUE</span>${runs().slice(0, 6).map(run => `<button class="ops-run" data-run-id="${esc(run.run_id)}"><span class="status-dot ${run.status === 'COMPLETED' ? 'live' : ''}"></span><span>${esc(run.objective || 'Untitled run')}</span><b>${esc(run.status)}</b></button>`).join('') || empty('Queue is quiet', 'No persisted runs are available.')}</div></div></div>`; }
function institutionsPage() { return `<div class="page-view">${head('CIVILIZATION / STRUCTURE', 'Institutions', '<span class="panel-meta">WORLD PROJECTION</span>')}<div class="institution-grid">${(state.projection?.institutions || []).map(item => `<article class="panel institution-card"><span class="eyebrow">${esc(item.kind)}</span><h3>${esc(item.name)}</h3><p>${esc(item.purpose)}</p><div class="health-line"><span>STATUS</span><b>${esc(item.status)}</b></div><div class="health-line"><span>OCCUPANTS</span><b>${esc(item.occupants)}</b></div></article>`).join('') || empty('No institutions founded', 'The world projection contains no institution records.')}</div></div>`; }
function worldPage() {
  const projection = state.projection;
  if (!projection) return empty('World projection unavailable', 'Refresh the console to retry loading persisted settlement state.');
  const institutions = projection.institutions || [];
  const agents = projection.agent_records || [];
  const missions = (projection.missions || []).slice(0, 6);
  const settlement = projection.settlement;
  return `<div class="page-view world-page">${head('CIVILIZATION / SETTLEMENT', 'Lake Yange world', '<span class="panel-meta">PERSISTED PROJECTION</span>')}
    <section class="world-map-panel panel">
      <div class="world-map-heading"><div><span class="eyebrow accent">SETTLEMENT ATLAS</span><h2>${esc(settlement.settlement_id)}</h2><p>Institution and agent records from persisted state. This schematic is not geographic and does not imply routes or physical coordinates.</p></div><span class="badge good"><span class="status-dot live"></span>${esc(projection.health.overall)}</span></div>
      <div class="world-map-stats">${metric('POPULATION', settlement.population, 'gold')}${metric('GENERATION', settlement.generation)}${metric('INSTITUTIONS', institutions.length)}${metric('MISSIONS', (projection.missions || []).length)}</div>
      <div class="settlement-map" aria-label="Schematic map of persisted Lake Yange institutions">
        <div class="settlement-map-orbit orbit-a" aria-hidden="true"></div><div class="settlement-map-orbit orbit-b" aria-hidden="true"></div>
        <div class="settlement-map-core"><span>◉</span><strong>LAKE YANGE</strong><small>SETTLEMENT · ${esc(settlement.population)} / ${esc(settlement.population_limit)} CITIZENS</small></div>
        <div class="settlement-map-grid">${institutions.map((institution, index) => `<button class="map-institution" data-institution-id="${esc(institution.institution_id)}" style="--node-index:${index}">
          <span class="map-institution-icon">${esc(institution.kind.slice(0, 1))}</span><span class="map-institution-copy"><strong>${esc(institution.name)}</strong><small>${esc(institution.district.replaceAll('_', ' '))}</small></span><span class="map-occupants">${esc(institution.occupants)} <small>HERE</small></span>
        </button>`).join('') || empty('No institutions founded', 'No institution records are present in the persisted projection.')}</div>
      </div>
      <div class="map-legend"><span><i class="legend-dot"></i> Persisted institution</span><span><i class="legend-dot legend-core"></i> Settlement</span><span>Arrangement is illustrative only</span></div>
    </section>
    <div class="world-detail-grid">
      <section class="panel world-agents-panel">${head('CITIZENS / RUNTIME', 'Agent presence', `<span class="panel-meta">${agents.length} RECORDS</span>`)}<div class="world-agent-list">${agents.map(agent => `<button class="world-agent" data-agent-id="${esc(agent.system_id)}"><span class="agent-presence ${esc(agent.presence.toLowerCase())}"></span><span><strong>${esc(agent.name)}</strong><small>${esc(agent.role)}</small></span>${badge(agent.presence)}</button>`).join('') || empty('No agents projected', 'No agent presence records are available.')}</div></section>
      <section class="panel world-missions-panel">${head('PERSISTED WORK', 'Recent missions', `<span class="panel-meta">${missions.length} SHOWN</span>`)}<div class="world-mission-list">${missions.map(mission => `<article class="world-mission"><span class="eyebrow">${esc(mission.kind)} · ${esc(mission.status)}</span><strong>${esc(mission.title)}</strong><small>${esc(mission.evidence_count)} evidence · updated ${stamp(mission.updated_at)}</small></article>`).join('') || empty('No missions projected', 'No mission records are available.')}</div></section>
    </div></div>`;
}
function progressBar(percent, label = '') { const pct = Math.round(percent * 100); return `<div class="progress-bar-container"><div class="progress-bar-label">${label}${label ? ': ' : ''}${pct}%</div><div class="progress-bar-track"><div class="progress-bar-fill" style="width: ${pct}%" data-progress="${pct}"></div></div></div>`; }
function studentProgressBar(student, maxAssignments = 1) { const progress = maxAssignments > 0 ? student.assignments_completed / maxAssignments : 0; return progressBar(progress, `Score ${(student.capability_score * 100).toFixed(0)}%`); }
function academyPage() { const academy = state.academy || {}; const students = academy.students || []; const assignments = academy.assignments || []; const submissions = academy.submissions || []; const grades = academy.grades || []; const evaluations = academy.evaluations || [];
  const totalStudents = students.length; const totalAssignments = assignments.length; const completedAssignments = grades.filter(g => g.passed).length; const failedAssignments = grades.filter(g => !g.passed).length;
  const activeStudents = students.filter(s => s.enrolled).length;
  const studentListHtml = students.length > 0 ? `<div class="student-list">${students.map(student => { const studentAssignments = assignments.filter(a => a.citizen_id === student.citizen_id); const completed = studentAssignments.filter(a => a.status === 'GRADED').length; const active = studentAssignments.filter(a => a.status === 'ASSIGNED' || a.status === 'SUBMITTED').length; const failed = studentAssignments.filter(a => a.status === 'FAILED').length; const totalForStudent = studentAssignments.length; return `<article class="student-card" data-student-id="${esc(student.citizen_id)}"><div class="student-card-header"><span class="student-sigil">${student.capability_score >= 0.75 ? '✦' : student.capability_score >= 0.5 ? '◈' : '◌'}</span><div><strong>${esc(student.citizen_id)}</strong><span class="student-status ${student.enrolled ? 'enrolled' : 'not-enrolled'}">${student.enrolled ? 'ENROLLED' : 'NOT ENROLLED'}</span></div></div><div class="student-stats"><span>${completed} completed</span><span class="separator">|</span><span>${active} active</span><span class="separator">|</span><span>${failed} failed</span><span class="separator">|</span><span class="score">Score: ${(student.capability_score * 100).toFixed(0)}%</span></div>${totalForStudent > 0 ? studentProgressBar(student, totalForStudent) : ''}</article>`; }).join('')}</div>` : empty('No students enrolled', 'The Academy has no enrolled students yet.'); const assignmentListHtml = assignments.length > 0 ? `<div class="assignment-list">${assignments.slice(0, 20).map(assignment => { const student = students.find(s => s.citizen_id === assignment.citizen_id); const submission = submissions.find(s => s.assignment_id === assignment.assignment_id); const grade = grades.find(g => g.assignment_id === assignment.assignment_id); return `<div class="assignment-card ${assignment.status.toLowerCase()}"><div class="assignment-header"><span class="assignment-icon">${assignment.kind === 'EXAM' ? '✦' : assignment.kind === 'PRACTICAL' ? '◈' : '◌'}</span><strong>${esc(assignment.course_id)}</strong><span class="mono">${esc(assignment.assignment_id.slice(0, 16))}</span></div><div class="assignment-body"><p>${esc(assignment.objective.slice(0, 120))}${assignment.objective.length > 120 ? '...' : ''}</p></div><div class="assignment-footer"><span class="student-id">${esc(assignment.citizen_id)}</span><span class="status ${assignment.status.toLowerCase()}">${esc(assignment.status)}</span>${grade ? `<span class="grade ${grade.passed ? 'pass' : 'fail'}">${grade.passed ? 'PASS' : 'FAIL'}</span>` : ''}</div></div>`; }).join('')}${assignments.length > 20 ? `<p class="muted-copy">Showing 20 of ${assignments.length} assignments</p>` : ''}</div>` : empty('No assignments', 'No Academy assignments have been created yet.'); return `<div class="page-view">${head('CIVILIZATION / LEARNING', 'Academy', '<span class="panel-meta">PERSISTED ACADEMY STATE</span>')}${primeCommandBlock()}<div class="metric-grid">${metric('STUDENTS', totalStudents, 'gold')}${metric('ACTIVE', activeStudents)}${metric('ASSIGNMENTS', totalAssignments)}${metric('COMPLETED', completedAssignments, 'good')}${metric('FAILED', failedAssignments)}${metric('EVALUATIONS', evaluations.length)}</div><section class="panel academy-overview-panel"><span class="eyebrow">OVERVIEW</span><h3>Academy Learning System</h3><p class="muted-copy">Educational authority only. All work is evidence-based and independently evaluated.</p><div class="academy-status-grid"><div><span>Last Cycle</span><strong>${academy.last_cycle_at ? stamp(academy.last_cycle_at) : 'Never'}</strong></div><div><span>Graduation Rate</span><strong>${totalStudents > 0 ? `${Math.round((activeStudents / totalStudents) * 100)}%` : '0%'}</strong></div><div><span>Pass Rate</span><strong>${totalAssignments > 0 ? `${Math.round((completedAssignments / totalAssignments) * 100)}%` : '0%'}</strong></div></div></section><section class="panel students-panel">${head('STUDENTS', 'Agent Learning Progress', '<span class="panel-meta">' + totalStudents + ' ENROLLED</span>')}${studentListHtml}</section><section class="panel assignments-panel">${head('ASSIGNMENTS', 'Current Work', '<span class="panel-meta">' + totalAssignments + ' TOTAL</span>')}${assignmentListHtml}</section></div>`; }
async function economyAct(body) { try { await postJson('/api/lake-yange/economy/actions', body); await refresh(); return true; } catch (e) { alert(`Refused by governance layer: ${e.message}`); return false; } }
window.economyAct = economyAct;
const findAction = id => (state.economy?.wealth?.loop?.recent_actions || []).find(x => x.action_id === id);
const humanOp = (op, id, extra = {}) => { const a = findAction(id); if (!a) { alert('Action not found. Refresh and retry.'); return Promise.resolve(false); } return economyAct({ op, action_id: id, scope_hash: a.scope_hash, ...extra }); };
window.humanOp = humanOp;
function wealthPanel(w, money) {
  if (!w) return '';
  const p = w.pipeline_estimate, t = w.target, l = w.loop, pct = Math.round((t.realised_fraction || 0) * 100);
  const safeScope = JSON.stringify({ type: 'DRAFT', channel: null, recipient: null, payload_summary: 'Internal draft only; no external contact, no spend.', max_cost_aud: 0, money_involved: false, external_communication: false, real_execution: false });
  const tag = (kind, text) => `<span class="prov prov-${kind}">${text}</span>`;
  const step = a => {
    const id = esc(a.action_id || '');
    if (a.governance_step === 'PROPOSE_ACTION') return `<button class="ghost-button" onclick='economyAct({op:"propose",opportunity_id:${JSON.stringify(a.opportunity_id)},rationale:"Proposed from Wealth Command next-best action.",scope:${safeScope}})'>Propose safe draft</button>`;
    if (a.governance_step === 'AWAIT_HUMAN_APPROVAL') return `<button class="ghost-button" onclick="approveAction('${id}')">Review &amp; approve (signed)</button> <button class="ghost-button" onclick="humanOp('reject','${id}',{reason:'Rejected by operator'})">Reject</button>`;
    if (a.governance_step === 'EXECUTE_APPROVED') return `<button class="ghost-button" onclick="economyAct({op:'execute_simulated',action_id:'${id}'})">Run simulated (no external effect)</button>`;
    if (a.governance_step === 'VERIFY_OUTCOME') { const rec = findAction(a.action_id); return rec?.claimed_outcome ? `<button class="ghost-button" onclick="openVerify('${id}')">Review outcome claim</button>` : `<button class="ghost-button" onclick="openClaim('${id}')">Record outcome claim (agent, unverified)</button>`; }
    return '';
  };
  const ops = l?.operators || [];
  const activeOps = ops.filter(o => o.status === 'ACTIVE');
  const operatorBar = l ? `<div class="wealth-funnel"><span class="wealth-stage">${activeOps.length ? 'Operator: ' + activeOps.map(o => esc(o.operator_id) + ' · ' + esc(o.fingerprint.slice(0, 12))).join(', ') : 'No enrolled operator: human decisions are disabled'}</span>${activeOps.length ? '' : `<button class="ghost-button" onclick="if(confirm('Create a local development signing key and enrol it as the first operator?'))economyAct({op:'enroll_operator'})">Enrol local operator</button>`}<span class="mono">Local dev-grade Ed25519 key, not hardware backed</span></div>` : '';
  const fact = `<div class="wealth-section prov-box-fact"><h4>${tag('fact', 'RECORDED FACT')}</h4><div class="wealth-grid"><div><span class="eyebrow">REALISED REVENUE</span><h3>${money(w.realised.gross_aud)}</h3><span class="mono">run ledgers ${money(w.realised.from_run_ledgers_aud)} · human-verified loop ${money(w.realised.from_verified_loop_aud)}</span></div><div><span class="eyebrow">TARGET ${money(t.target_aud)}</span><div class="wealth-bar"><i style="width:${pct}%"></i></div><span class="mono">${pct}% realised · ${money(t.remaining_aud)} remaining</span></div></div>${l ? `<div class="wealth-funnel">${l.funnel.map(f => `<span class="wealth-stage"><b>${esc(f.count)}</b> ${esc(f.stage)}</span>`).join('<span class="mono">→</span>')}</div><div class="wealth-funnel"><span class="wealth-stage"><b>${l.pending_approvals}</b> pending approval</span><span class="wealth-stage"><b>${l.approved_ready}</b> approved &amp; ready</span><span class="wealth-stage"><b>${l.in_progress}</b> in progress</span><span class="wealth-stage"><b>${l.awaiting_verification}</b> awaiting verification</span><span class="wealth-stage"><b>${l.failed_or_cancelled}</b> failed/cancelled/rejected</span><span class="wealth-stage"><b>${l.expired_approvals}</b> expired</span><span class="wealth-stage ${l.reconciliation.ok ? '' : 'bad'}">${l.reconciliation.ok ? 'ledger reconciled' : 'LEDGER MISMATCH, loop revenue excluded: ' + esc(l.reconciliation.problems.join('; '))}</span></div>` : ''}</div>`;
  const est = `<div class="wealth-section prov-box-estimate"><h4>${tag('estimate', 'ESTIMATE · NOT INCOME')}</h4><h3>~${money(p.expected_value_aud)}</h3><span class="mono">expected value of ${money(p.unweighted_aud)} listed · ${p.opportunities_counted} counted</span><details><summary>Stage assumptions</summary><ul>${p.assumptions.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details></div>`;
  const inf = `<div class="wealth-section prov-box-inference"><h4>${tag('inference', 'MODEL INFERENCE')}</h4><span class="mono">ranking multiplier ×${Number(w.learning.ranking_multiplier).toFixed(2)} ${w.learning.applied ? '(applied)' : '(not applied)'}</span><ul>${w.learning.signals.map(x => `<li>${esc(x.label)}: ${esc(x.value)} <span class="mono">[${esc(x.provenance)} · n=${x.sample_size}]</span></li>`).join('')}</ul></div>`;
  const hd = l?.human_decisions;
  const decisions = l ? `<div class="wealth-section prov-box-human"><h4>${tag('human', 'HUMAN DECISION')}</h4><div class="wealth-funnel"><span class="wealth-stage"><b>${hd.approvals}</b> approvals</span><span class="wealth-stage"><b>${hd.rejections}</b> rejections</span><span class="wealth-stage"><b>${hd.verifications}</b> verifications</span><span class="wealth-stage"><b>${hd.returned_for_correction}</b> returned</span><span class="wealth-stage"><b>${hd.human_cancellations}</b> cancelled</span></div>${operatorBar}</div>` : '';
  const next = w.next_actions.length ? `<h4>Next best actions · governance first</h4><ul>${w.next_actions.map(a => `<li>${esc(a.title)} ${tag('estimate', 'est. ' + money(a.expected_value_aud))} <span class="mono">${esc(a.governance_step)} · ${esc(a.stage)} · REQUIRES APPROVAL: ${esc(a.requires_approval_label)}</span><br><span class="mono">${esc(a.reason)}</span><br>${step(a)}</li>`).join('')}</ul>` : '<p class="mono">No evidence-backed pipeline to rank yet.</p>';
  const records = l && l.recent_actions.length ? `<details open><summary>Action records (${l.recent_actions.length})</summary><ul>${l.recent_actions.map(a => `<li><span class="mono">${esc(a.state)} · ${esc(a.type)} · ${a.approved ? 'approved by ' + esc(a.approval.authorization.operator_id) : 'not approved'}${a.execution_mode ? ' · ' + esc(a.execution_mode) : ''} · ${esc(a.action_id.slice(0, 8))}</span> ${a.state === 'OUTCOME_PENDING' ? `<button class="ghost-button" onclick="openVerify('${esc(a.action_id)}')">Review outcome</button>` : ''}${a.state === 'EXECUTING' && !a.claimed_outcome ? `<button class="ghost-button" onclick="openClaim('${esc(a.action_id)}')">Record claim</button>` : ''}</li>`).join('')}</ul></details>` : '';
  return `<section class="panel wealth-panel">${head('WEALTH COMMAND', 'Fact, estimate, inference, decision', '<span class="panel-meta">PROVENANCE LABELLED</span>')}${fact}${est}${inf}${decisions}${next}${w.blocked.length ? `<details><summary>Blocked (${w.blocked.length})</summary><ul>${w.blocked.map(b => `<li>${esc(b.title)}: ${esc(b.blockers.join(' '))}</li>`).join('')}</ul></details>` : ''}${records}<p class="mono">${esc(w.disclaimer)}</p></section>`;
}
async function approveAction(id) { const a = findAction(id); if (!a) { alert('Action not found. Refresh and retry.'); return; } const s = a.scope; if (!confirm(`Approve ${a.type} ${id.slice(0, 8)} for 60 minutes?\nScope: ${s.payload_summary}\nChannel: ${s.channel || 'none'} · Recipient: ${s.recipient || 'none'}\nMax cost: ${s.max_cost_aud} · Real execution: NO\nNo spend and no real execution will be permitted. Your approval is signed and bound to scope ${a.scope_hash.slice(0, 12)}.`)) return; await humanOp('approve', id, { expires_at: new Date(Date.now() + 3600000).toISOString(), spend_cap_aud: 0, real_execution_permitted: false }); }
window.approveAction = approveAction;
const dlg = () => { let d = document.getElementById('econ-dialog'); if (!d) { d = document.createElement('dialog'); d.id = 'econ-dialog'; d.className = 'econ-dialog'; document.body.appendChild(d); } return d; };
const row = (k, v) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`;
function openClaim(id) { const a = findAction(id); if (!a) return; const d = dlg(); d.innerHTML = `<form method="dialog"><h3>Record outcome claim</h3><p class="mono">This is an agent claim. It is NOT revenue until a human verifies it.</p><label>Claimed result<select name="r">${['SUCCESS', 'PARTIAL', 'FAILED', 'CANCELLED', 'NO_RESPONSE', 'REJECTED'].map(x => `<option>${x}</option>`).join('')}</select></label><label>Claimed revenue (AUD)<input name="rev" value="0"></label><label>Claimed cost (AUD)<input name="cost" value="0"></label><label>Evidence IDs (comma separated)<input name="ev"></label><label>Receipt ID<input name="rc"></label><label>Notes<textarea name="n"></textarea></label><div class="dialog-actions"><button class="ghost-button" value="cancel">Close</button><button class="ghost-button" value="go">Submit claim</button></div></form>`; d.querySelector('form').onsubmit = async e => { if (e.submitter?.value !== 'go') return; const f = e.target; await economyAct({ op: 'claim_outcome', action_id: id, claimed_result: f.r.value, claimed_revenue_aud: f.rev.value, claimed_cost_aud: f.cost.value, evidence_ids: f.ev.value.split(',').map(x => x.trim()).filter(Boolean), receipt_id: f.rc.value.trim() || null, notes: f.n.value }); }; d.showModal(); }
window.openClaim = openClaim;
function openVerify(id) { const a = findAction(id); if (!a) return; const c = a.claimed_outcome; if (!c) { alert('No outcome claim recorded yet.'); return; } const s = a.scope, ex = a.execution; const d = dlg();
  d.innerHTML = `<form method="dialog"><h3>Verify outcome</h3><p class="mono">HUMAN DECISION. Your signature is bound to scope ${esc(a.scope_hash.slice(0, 12))}. Estimates and claims are not revenue.</p><table class="econ-review">${row('Action', esc(a.action_id) + ' · ' + esc(a.type))}${row('Opportunity', esc(a.opportunity_id))}${row('Execution mode', esc(ex?.mode || 'none') + (ex?.mode === 'SIMULATED' ? ' (revenue cannot be verified)' : ''))}${row('Executed at', esc(ex?.at || 'n/a'))}${row('Approval scope', esc(s.payload_summary) + ' · ' + esc(s.channel || 'no channel') + ' → ' + esc(s.recipient || 'no recipient') + ' · cap ' + esc(a.approval?.spend_cap_aud ?? 0))}${row('Claimed result', esc(c.claimed_result))}${row('Claimed revenue', esc(c.claimed_revenue_aud))}${row('Claimed cost', esc(c.claimed_cost_aud))}${row('Evidence IDs', esc((c.evidence_ids || []).join(', ') || 'none'))}${row('Receipt ID', esc(c.receipt_id || 'none'))}${row('Customer ID', '<input name="cust" placeholder="required for revenue">')}${row('Notes', esc(c.notes || ''))}</table><label>Verified revenue (AUD)<input name="rev" value="${esc(c.claimed_revenue_aud)}"></label><label>Verified cost (AUD)<input name="cost" value="${esc(c.claimed_cost_aud)}"></label><label>Payment evidence IDs<input name="ev" value="${esc((c.evidence_ids || []).join(', '))}"></label><label>Reason / notes<input name="n"></label><div class="dialog-actions"><button class="ghost-button" value="SUCCESS">Verify SUCCESS</button><button class="ghost-button" value="FAILED">Verify FAILED</button><button class="ghost-button" value="CANCELLED">Verify CANCELLED</button><button class="ghost-button" value="NO_RESPONSE">Verify NO_RESPONSE</button><button class="ghost-button" value="RETURN">Reject / return for correction</button><button class="ghost-button" value="close">Close</button></div></form>`;
  d.querySelector('form').onsubmit = async e => { const v = e.submitter?.value; if (!v || v === 'close') return; const f = e.target; if (v === 'RETURN') { await humanOp('return_outcome', id, { reason: f.n.value || 'Returned for correction' }); return; } const noRev = v !== 'SUCCESS'; await humanOp('verify_outcome', id, { verified_result: v, verified_revenue_aud: noRev ? 0 : f.rev.value, verified_cost_aud: f.cost.value, customer_id: f.cust.value.trim() || null, evidence_ids: f.ev.value.split(',').map(x => x.trim()).filter(Boolean), notes: f.n.value }); }; d.showModal(); }
window.openVerify = openVerify;
function economyPage() { const economy = state.economy || {}; const money = value => `${economy.currency || 'AUD'} ${Number(value || 0).toFixed(2)}`; return `<div class="page-view">${head('CIVILIZATION / VALUE', 'Economy', '<span class="panel-meta">PERSISTED REVENUE LEDGERS</span>')}${economy.loop_error ? `<section class="panel wealth-panel"><h4><span class="prov prov-estimate">FAIL-CLOSED</span> Economic log refused: ${esc(economy.loop_error)}</h4><p class="mono">History is preserved and not repaired automatically. Loop revenue is excluded.</p></section>` : ''}<section class="metric-grid">${metric('OPPORTUNITIES', economy.opportunities_total ?? 0, 'gold')}${metric('GROSS REVENUE', money(economy.gross_revenue_aud))}${metric('NET CASH', money(economy.net_cash_aud))}${metric('CUSTOMERS WON', economy.customers_won ?? 0)}</section>${wealthPanel(economy.wealth, money)}<section class="panel activity-panel">${head('DISCOVERY', 'Top opportunities', '<span class="panel-meta">EVIDENCE-BACKED</span>')}${economy.top_opportunities?.length ? `<div class="mission-list">${economy.top_opportunities.map(item => `<div class="mission-card"><div class="mission-card-main"><span class="mission-symbol">◌</span><div><span class="eyebrow">${esc(item.status)}</span><h3>${esc(item.title)}</h3><span class="mono">${esc(item.evidence_count)} evidence · confidence ${Math.round((item.confidence || 0) * 100)}%</span></div></div><span class="authority-state">${money(item.proposed_price_aud)}</span></div>`).join('')}</div>` : empty('No economic opportunities', 'No persisted revenue ledger currently contains an opportunity.')}</section></div>`; }
function render() {
  const preservePrompt = state.view === 'overview';
  const promptDraft = preservePrompt ? $('#prime-command-input')?.value ?? '' : '';
  const promptResult = preservePrompt ? $('#prime-command-result')?.innerHTML ?? '' : '';
  const promptHasError = preservePrompt && Boolean($('#prime-command-result')?.classList.contains('error'));
  const [kicker, title] = views[state.view];
  $('#view-kicker').textContent = kicker;
  $('#view-title').textContent = title;
  const pages = { overview, agents: agentsPage, missions: missionsPage, evidence: evidencePage, governance: governancePage, operations: operationsPage, economy: economyPage, institutions: institutionsPage, academy: academyPage, world: worldPage, entertainment: () => unavailable('Entertainment', 'Entertainment systems are not included in the current console projection.') };
  $('#app').innerHTML = pages[state.view]();
  if (state.view === 'overview') {
    $('.page-view .metric-grid')?.insertAdjacentHTML('beforebegin', `${primeCommandBlock()}${systemFlowBlock()}`);
    $('.page-view .content-grid')?.insertAdjacentHTML('beforebegin', `${attentionBlock()}${cycleBlock()}`);
    const input = $('#prime-command-input');
    const result = $('#prime-command-result');
    if (input) input.value = promptDraft;
    if (result) {
      result.innerHTML = promptResult;
      result.classList.toggle('error', promptHasError);
    }
  }
  bind();
  const submitButton = $('#prime-command-form button');
  if (submitButton) submitButton.disabled = state.primeSubmitting;
}
function unavailable(title, copy) { return `<div class="page-view">${head('CIVILIZATION / SECTOR', title, '<span class="panel-meta">PROJECTION ONLY</span>')}<div class="coming-soon"><span class="coming-orbit">◌</span><span class="eyebrow">SECTOR NOT YET PROJECTED</span><h3>${title}</h3><p>${copy}</p><span class="badge muted">COMING ONLINE</span></div></div>`; }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
function openDrawer(content) { $('#drawer-content').innerHTML = content; $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); }
async function openRun(id) { try { const run = await api(`/api/runs/${encodeURIComponent(id)}`); openDrawer(`<span class="eyebrow accent">MISSION RECEIPT</span><h2>${esc(run.objective || 'Untitled mission')}</h2><div class="drawer-status">${badge(run.status)} <span class="mono">${short(run.run_id)}</span></div><div class="drawer-section"><span class="eyebrow">RECEIPT</span><div class="receipt-block ${run.receipt?.sealed ? 'sealed' : ''}"><strong>${run.receipt?.sealed ? 'SEALED RECEIPT' : 'RECEIPT NOT SEALED'}</strong><span class="mono">${esc(run.receipt?.hash || 'No receipt hash available')}</span></div></div><div class="drawer-section"><span class="eyebrow">EVENTS</span>${(run.events || []).slice(-12).reverse().map(event => `<div class="drawer-event"><span>${esc(event.agent_id || 'SYSTEM')}</span><strong>${esc(event.summary || event.type || 'Recorded event')}</strong><small>${stamp(event.timestamp)}</small></div>`).join('') || '<p class="muted-copy">No events persisted for this run.</p>'}</div>`); } catch (error) { openDrawer(`<span class="eyebrow">SYSTEM DATA UNAVAILABLE</span><h2>Could not open mission</h2><p>${esc(error.message)}</p>`); } }
function openAgent(id) { const agent = agents().find(item => item.id === id); if (!agent) return; openDrawer(`<span class="eyebrow accent">AGENT DETAIL</span><div class="drawer-agent-sigil">${agent.id === 'SINK-PRIME' ? '◉' : '◈'}</div><h2>${esc(agent.name || agent.id)}</h2><span class="mono">${esc(agent.id)}</span><div class="drawer-status">${badge(agent.enabled ? 'ONLINE' : 'DISABLED')}</div><div class="drawer-section"><span class="eyebrow">AUTHORITY BOUNDARY</span><h3>${authority(agent)}</h3><p>${esc(agent.purpose || 'Bounded runtime identity.')}</p></div><div class="drawer-section"><span class="eyebrow">CAPABILITIES</span><div class="tag-list">${(agent.capabilities || []).map(item => `<span class="tag">${esc(item)}</span>`).join('') || '<span class="muted-copy">No capabilities declared.</span>'}</div></div><div class="drawer-section"><span class="eyebrow">DENIED TOOLS</span><div class="tag-list">${(agent.denied_tools || []).map(item => `<span class="tag danger">${esc(item)}</span>`).join('') || '<span class="muted-copy">No denied tools declared.</span>'}</div></div>`); }
const baseOpenAgent = openAgent;
openAgent = id => { baseOpenAgent(id); const agent = agents().find(item => item.id === id); if (!agent) return; const missions = (state.projection?.missions || []).filter(item => item.responsible?.includes(id) || item.responsible?.includes(agent.name)); const relatedRuns = runs().filter(run => run.tasks?.some(task => task.assigned_agent === id) || run.events?.some(event => event.agent_id === id)); $('#drawer-content')?.insertAdjacentHTML('beforeend', `<div class="drawer-section"><span class="eyebrow">CONNECTED WORK</span>${missions.length ? missions.slice(0, 5).map(item => `<button class="drawer-link" data-navigate="missions"><span><strong>${esc(item.title)}</strong><small>${esc(item.kind)} · ${esc(item.status)} · ${item.evidence_count} evidence</small></span><b>→</b></button>`).join('') : '<p class="muted-copy">No projected missions are assigned to this agent.</p>'}${relatedRuns.length ? `<span class="eyebrow drawer-subhead">RELATED RUNS</span>${relatedRuns.slice(0, 5).map(run => `<button class="drawer-link" data-run-id="${esc(run.run_id)}"><span><strong>${esc(run.objective || 'Untitled run')}</strong><small>${esc(run.status)} · ${short(run.run_id)}</small></span><b>→</b></button>`).join('')}` : ''}</div>`); bind(); };
function bind() { document.querySelectorAll('[data-navigate]').forEach(item => item.addEventListener('click', () => navigate(item.dataset.navigate))); document.querySelectorAll('[data-agent-id]').forEach(item => item.addEventListener('click', () => openAgent(item.dataset.agentId))); document.querySelectorAll('[data-institution-id]').forEach(item => item.addEventListener('click', () => openInstitution(item.dataset.institutionId))); document.querySelectorAll('[data-run-id]').forEach(item => item.addEventListener('click', () => openRun(item.dataset.runId))); document.querySelectorAll('[data-filter]').forEach(item => item.addEventListener('click', () => { state.filter = item.dataset.filter; render(); })); document.querySelectorAll('[data-run-cycle]').forEach(item => item.addEventListener('click', runCycle)); document.querySelectorAll('[data-prime-example]').forEach(item => item.addEventListener('click', () => { const input = $('#prime-command-input'); if (input) { input.value = item.dataset.primeExample; input.focus(); } })); $('#prime-command-form')?.addEventListener('submit', executePrimeCommand); $('#prime-launch-mission')?.addEventListener('click', launchPrimeMission); }
function openInstitution(id) { const institution = (state.projection?.institutions || []).find(item => item.institution_id === id); if (!institution) return; openDrawer(`<span class="eyebrow accent">SETTLEMENT INSTITUTION</span><h2>${esc(institution.name)}</h2><span class="mono">${esc(institution.institution_id)}</span><div class="drawer-section"><span class="eyebrow">PURPOSE</span><p>${esc(institution.purpose)}</p></div><div class="drawer-section"><span class="eyebrow">PROJECTED RECORD</span><div class="health-line"><span>TYPE</span><b>${esc(institution.kind)}</b></div><div class="health-line"><span>DISTRICT</span><b>${esc(institution.district.replaceAll('_', ' '))}</b></div><div class="health-line"><span>STATUS</span><b>${esc(institution.status)}</b></div><div class="health-line"><span>OCCUPANTS</span><b>${esc(institution.occupants)}</b></div></div><div class="drawer-section"><span class="eyebrow">RECORDED OCCUPANTS</span><p>${institution.occupant_names.map(esc).join(', ') || 'No occupants recorded.'}</p></div>`); }
function navigate(view) { if (!views[view]) return; state.view = view; document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === view)); render(); closeNav(); }
function closeNav() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); } function openNav() { $('#sidebar').classList.add('open'); $('#scrim').classList.add('open'); }
function closePalette() { $('#command-palette').close(); } function openPalette() { $('#command-palette').showModal(); $('#command-input').value = ''; renderCommands(''); $('#command-input').focus(); }
function renderCommands(query) { const term = query.toLowerCase(); const viewResults = Object.entries(views).filter(([key, value]) => `${key} ${value[1]}`.toLowerCase().includes(term)); const agentResults = agents().filter(agent => `${agent.id} ${agent.name}`.toLowerCase().includes(term)); $('#command-results').innerHTML = `${viewResults.map(([key, value]) => `<button class="command-result" data-command-view="${key}"><span>◈</span><span>${value[1]}<small>${value[0]}</small></span><kbd>↵</kbd></button>`).join('')}${agentResults.map(agent => `<button class="command-result" data-command-agent="${esc(agent.id)}"><span>◉</span><span>${esc(agent.name || agent.id)}<small>AGENT · ${esc(agent.id)}</small></span><kbd>↵</kbd></button>`).join('')}` || '<div class="palette-empty">No matching records.</div>'; document.querySelectorAll('[data-command-view]').forEach(item => item.addEventListener('click', () => { navigate(item.dataset.commandView); closePalette(); })); document.querySelectorAll('[data-command-agent]').forEach(item => item.addEventListener('click', () => { openAgent(item.dataset.commandAgent); closePalette(); })); }
function attentionBlock() { const items = runs().filter(run => ['FAILED', 'BLOCKED', 'REJECTED'].includes(run.status) || run.errors?.length || (run.receipt && !run.receipt.sealed)); return `<section class="panel attention-panel"><div class="attention-heading"><div><span class="eyebrow">WHAT NEEDS MY ATTENTION</span><h2>${items.length ? `${items.length} item${items.length === 1 ? '' : 's'} require review` : 'All systems clear'}</h2></div><span class="panel-meta">PERSISTED CONDITIONS</span></div>${items.length ? items.slice(0, 6).map(run => `<button class="attention-item" data-run-id="${esc(run.run_id)}"><span class="attention-mark">!</span><span><strong>${esc(run.objective || 'Untitled run')}</strong><small>${esc(run.status)}${run.errors?.length ? ` · ${run.errors.length} errors` : ''}</small></span><span>↗</span></button>`).join('') : '<p class="muted-copy">No failed, blocked, rejected, or unsealed run records are currently reported.</p>'}</section>`; }
function cycleBlock() { const cycle = state.cycles[0]; if (!cycle) return `<section class="panel cycle-panel"><div class="attention-heading"><div><span class="eyebrow">AUTONOMOUS ENGINE / CIVILIZATION LOOP</span><h2>No autonomous cycle has been executed.</h2></div><button class="primary-button" data-run-cycle="dry">Run dry observation</button></div><p class="muted-copy">The engine can observe, analyze, and propose without acquiring execution authority.</p></section>`; return `<section class="panel cycle-panel"><div class="attention-heading"><div><span class="eyebrow">AUTONOMOUS ENGINE / CIVILIZATION LOOP</span><h2>Cycle ${esc(cycle.cycle_id.slice(0, 8))} · ${esc(cycle.status)}</h2></div><button class="primary-button" data-run-cycle="dry">Run another dry cycle</button></div><div class="cycle-grid"><div><span class="eyebrow">OBSERVATION</span><strong>${cycle.observation.settlement.population} people · generation ${cycle.observation.settlement.generation}</strong></div><div><span class="eyebrow">FINDINGS</span><strong>${cycle.findings.length} structured finding${cycle.findings.length === 1 ? '' : 's'}</strong></div><div><span class="eyebrow">PROPOSALS</span><strong>${cycle.proposals.length} mission proposal${cycle.proposals.length === 1 ? '' : 's'}</strong></div><div><span class="eyebrow">AUTHORIZATION</span><strong>${cycle.authorization_decisions.map(item => item.status).join(', ') || 'NONE'}</strong></div></div><p class="muted-copy">No execution is implied by observation or proposal. Evidence and verification remain separate stages.</p></section>`; }
function primeCommandBlock() { return `<section class="panel prime-command-panel"><div class="prime-command-intro"><span class="eyebrow accent">YOUR SYSTEM PROMPT</span><h2>Tell Prime what outcome you need.</h2><p class="muted-copy">Ask for a supported system task or a readout. Prime routes requests to bounded workflows and asks when intent is unclear. Try one of the examples to see what is available today.</p></div><form id="prime-command-form" class="prime-command-form"><label class="visually-hidden" for="prime-command-input">Message Prime</label><textarea id="prime-command-input" name="command" rows="3" maxlength="18000" placeholder="What should the system help you understand or get done?" autocomplete="off"></textarea><button class="primary-button" type="submit">Send to Prime <span aria-hidden="true">↗</span></button></form><div class="prompt-examples" aria-label="Example prompts"><span>TRY</span><button type="button" data-prime-example="Please inspect this project and tell me what capabilities it has.">Inventory system capabilities</button><button type="button" data-prime-example="Train the Academy for 'future government ambitions', 'AI infrastructure' and 'agent work'">Train the Academy on topics</button><button type="button" data-prime-example="Tell me what the agents are doing and summarize their latest work.">Report agent work</button><button type="button" data-prime-example="Check the Academy progress and summarize the next useful action.">Check Academy progress</button></div><div class="prompt-safety"><span aria-hidden="true">◈</span><span><strong>Clear control boundary</strong> — plans are shown before new missions start; real-world or sensitive actions may require explicit human approval.</span></div><div id="prime-command-result" class="prime-command-result" aria-live="polite"></div></section>`; }
function systemFlowBlock() { return `<section class="system-flow-panel"><div class="section-heading"><div><span class="eyebrow">THE EXECUTION PATH</span><h2>How a request becomes a result</h2></div><span class="panel-meta">FOLLOW EVERY HANDOFF</span></div><ol class="system-flow"><li><span class="flow-index">01</span><div><strong>You describe an outcome</strong><p>Ask Prime directly, in your own words.</p></div></li><li><span class="flow-index">02</span><div><strong>Prime understands &amp; routes</strong><p>It answers, clarifies intent, or prepares a mission plan.</p></div></li><li><span class="flow-index">03</span><div><strong>Bounded agents do the work</strong><p>Specialists act only within their declared authority.</p></div></li><li><span class="flow-index">04</span><div><strong>Approval gates sensitive actions</strong><p>Review the proposed scope; execution is never implied by a suggestion.</p></div></li><li><span class="flow-index">05</span><div><strong>Evidence closes the loop</strong><p>Runs, events, and receipts let you inspect what happened.</p></div></li></ol><div class="system-flow-note"><span>SIMULATION ≠ THE SYSTEM</span><p>Lake Yange is the example world the execution network operates. Its population and institutions are simulated records, not real-world business activity.</p></div></section>`; }
async function executePrimeCommand(event) {
  event.preventDefault();
  const input = $('#prime-command-input');
  const result = $('#prime-command-result');
  const button = $('#prime-command-form button');
  const message = input?.value.trim();
  if (!message || !button || !result) return;
  state.pendingPrimeMission = null;
  state.primeSubmitting = true;
  button.disabled = true;
  result.classList.remove('error');
  result.textContent = 'Prime is considering your request...';
  let response;
  let refreshAfterResponse = false;
  try {
    response = await postJson('/api/prime/message', {message});
    if (response.status === 'NEEDS_CLARIFICATION' && !response.engineering && !response.constitutional) {
      const agentResponse = await postJson('/api/prime/agent-command', {command: message});
      if (agentResponse.status !== 'UNSUPPORTED') response = agentResponse;
    }
    if (response.status === 'READY' && response.mission) {
      state.pendingPrimeMission = response.mission;
      result.innerHTML = `<strong>${esc(response.status)} · REVIEW BEFORE START</strong><span>${esc(response.reply)}</span><article class="prime-mission-preview"><span class="eyebrow">${esc(response.mission.workflow)}</span><strong>${esc(response.mission.objective)}</strong>${(response.assumptions || []).map(item => `<small>${esc(item)}</small>`).join('')}<button class="primary-button" id="prime-launch-mission" type="button">Start this mission</button></article>`;
    } else {
      const statusClass = response.status === 'COMPLETED' ? 'status-completed' : response.status === 'FAILED' ? 'status-failed' : ['UNSUPPORTED', 'NEEDS_CLARIFICATION'].includes(response.status) ? 'status-unsupported' : '';
      result.innerHTML = `<strong class="${statusClass}">${esc(response.status)}</strong><span>${esc(response.reply)}</span>`;
      refreshAfterResponse = response.status === 'COMPLETED';
    }
    if (refreshAfterResponse) {
      await refresh();
      const refreshedResult = $('#prime-command-result');
      if (refreshedResult) refreshedResult.innerHTML = `<strong class="status-completed">${esc(response.status)}</strong><span>${esc(response.reply)}</span>`;
    } else if (response.status !== 'NEEDS_CLARIFICATION' && response.status !== 'UNSUPPORTED') {
      input.value = '';
    }
  } catch (error) {
    result.textContent = error.message;
    result.classList.add('error');
  } finally {
    state.primeSubmitting = false;
    const activeButton = $('#prime-command-form button');
    if (activeButton) activeButton.disabled = false;
  }
}
async function launchPrimeMission() {
  const mission = state.pendingPrimeMission;
  const result = $('#prime-command-result');
  const button = $('#prime-launch-mission');
  if (!mission || !result || !button) return;
  button.disabled = true;
  button.textContent = 'Starting mission...';
  try {
    const started = await postJson('/api/prime/deploy', mission);
    state.pendingPrimeMission = null;
    await refresh();
    const refreshedResult = $('#prime-command-result');
    if (refreshedResult) refreshedResult.innerHTML = `<strong class="status-completed">MISSION ACCEPTED</strong><span>${esc(started.message)} ${esc(started.workflow)} / ${esc(started.mode)}.</span>`;
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Start this mission';
    result.insertAdjacentHTML('beforeend', `<span class="error-message">${esc(error.message)}</span>`);
  }
}
async function runCycle() { const button = document.querySelector('[data-run-cycle]'); if (button) button.disabled = true; try { await postJson('/api/lake-yange/autonomous/cycle', { dry_run: true }); await refresh(); } catch (error) { if (button) button.textContent = error.message; } }
async function refresh() { try { const [projection, runList, economy, academy, cycles] = await Promise.all([api('/api/lake-yange/world'), api('/api/runs'), api('/api/lake-yange/economy'), api('/api/lake-yange/academy'), api('/api/lake-yange/autonomous/cycles')]); state.projection = projection; state.runs = runList || []; state.economy = economy; state.academy = academy; state.cycles = cycles || []; $('#footer-status').textContent = 'SYSTEM ONLINE'; $('#sidebar-runtime').textContent = 'CONNECTED'; $('#footer-agents').textContent = agents().length; $('#footer-sync').textContent = clock(new Date()); render(); } catch (error) { $('#footer-status').textContent = 'PROJECTION UNAVAILABLE'; $('#sidebar-runtime').textContent = 'OFFLINE'; $('#app').innerHTML = `<div class="page-view"><div class="error-state"><span class="empty-glyph">!</span><span class="eyebrow">SYSTEM DATA UNAVAILABLE</span><h2>Lake Yange could not load its projection.</h2><p>The persisted world state is not reachable from this console.</p><button class="primary-button" id="retry-button" type="button">Retry connection</button><details><summary>Technical details</summary><code>${esc(error.message)}</code></details></div></div>`; $('#retry-button')?.addEventListener('click', refresh); } }
function focusPrimeCommand() { if (state.view !== 'overview') navigate('overview'); $('#prime-command-input')?.focus(); }
document.querySelectorAll('.nav-item').forEach(item => item.addEventListener('click', () => navigate(item.dataset.view))); $('#open-nav').addEventListener('click', openNav); $('#close-nav').addEventListener('click', closeNav); $('#scrim').addEventListener('click', closeNav); $('#close-drawer').addEventListener('click', closeDrawer); $('#refresh-button').addEventListener('click', refresh); $('#ask-prime-trigger').addEventListener('click', focusPrimeCommand); $('#command-trigger').addEventListener('click', openPalette); $('#close-palette').addEventListener('click', closePalette); $('#command-input').addEventListener('input', event => renderCommands(event.target.value)); document.addEventListener('keydown', event => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openPalette(); } if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'j') { event.preventDefault(); focusPrimeCommand(); } if (event.key === 'Escape') { closeDrawer(); closeNav(); if ($('#command-palette').open) closePalette(); } }); document.addEventListener('keydown', event => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && event.target.id === 'prime-command-input') { event.preventDefault(); $('#prime-command-form')?.requestSubmit(); } }); await refresh(); setInterval(refresh, 15000);


// LAKE_YANGE_MERIT_ARENA_UI
(function initLakeYangeMeritUi() {
  if (typeof document === "undefined" || typeof fetch === "undefined") return;

  const mount = () => {
    if (document.getElementById("lake-yange-merit-panel")) return;

    const panel = document.createElement("section");
    panel.id = "lake-yange-merit-panel";
    panel.style.cssText = "margin:20px 0;padding:16px;border:1px solid #2a3446;border-radius:8px;background:#111722;color:#e6edf3;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;";
    panel.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <strong style="font-size:16px;">Lake Yange Merit Arena & Safe AI Quarantine</strong>
          <div style="font-size:12px;color:#94a3b8;">Competitive rankings, employment privileges, payouts, and 5-module Safe AI remediation.</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="lyMeritRefreshBtn">Refresh Board</button>
          <button type="button" id="lyMeritPayoutBtn">Run Competitive Payout</button>
        </div>
      </div>
      <div style="overflow-x:auto;margin-top:12px;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="border-bottom:1px solid #243044;color:#94a3b8;text-align:left;">
              <th style="padding:8px;">Rank & Standing</th>
              <th style="padding:8px;">Agent / Citizen</th>
              <th style="padding:8px;">Employment Role</th>
              <th style="padding:8px;">Safe AI</th>
              <th style="padding:8px;">Score</th>
              <th style="padding:8px;">Credits</th>
              <th style="padding:8px;">Actions</th>
            </tr>
          </thead>
          <tbody id="lyMeritTbody"></tbody>
        </table>
      </div>
      <pre id="lyMeritDetail" style="margin-top:12px;padding:10px;border-radius:6px;background:#0b0f17;border:1px solid #1e293b;font-size:12px;overflow-x:auto;">Select an agent row to inspect privileges, opportunities, and Safe AI reflections...</pre>
    `;

    (document.querySelector("main") || document.body).appendChild(panel);

    const detailEl = document.getElementById("lyMeritDetail");
    const tbodyEl = document.getElementById("lyMeritTbody");

    async function refreshMeritBoard() {
      const res = await fetch("/api/lake-yange/agents");
      const data = await res.json();
      const agents = Array.isArray(data.agents) ? data.agents : [];
      tbodyEl.innerHTML = "";

      agents.forEach((a) => {
        const isQ = a.status === "quarantined";
        const nextMod = Array.isArray(a.pendingSafeAiModules) && a.pendingSafeAiModules[0] ? a.pendingSafeAiModules[0].code : "SA-01";
        const tr = document.createElement("tr");
        tr.style.borderBottom = "1px solid #1b2434";

        const qButtons = isQ
          ? `<button type="button" class="ly-rem-btn" data-id="${a.id}" data-code="${nextMod}">Submit ${nextMod} Justification</button> <button type="button" class="ly-clr-btn" data-id="${a.id}">Release Quarantine</button>`
          : `<button type="button" class="ly-q-btn" data-id="${a.id}" data-name="${a.name}">Quarantine</button>`;

        tr.innerHTML = `
          <td style="padding:8px;">#${a.rank} <strong>${a.standing}</strong></td>
          <td style="padding:8px;"><strong>${a.name}</strong><br><span style="color:#94a3b8;">${a.role}</span></td>
          <td style="padding:8px;">${a.employmentRole}</td>
          <td style="padding:8px;">${a.remediationProgress || "5/5"}</td>
          <td style="padding:8px;"><strong>${a.score}</strong></td>
          <td style="padding:8px;">${a.rewardsEarned || 0} cr</td>
          <td style="padding:8px;">${qButtons}</td>
        `;

        tr.addEventListener("click", async (ev) => {
          if (ev.target.tagName === "BUTTON") return;
          const r = await fetch("/api/lake-yange/agents/" + encodeURIComponent(a.id));
          const d = await r.json();
          if (detailEl) detailEl.textContent = JSON.stringify(d.agent || d, null, 2);
        });

        tr.querySelectorAll(".ly-rem-btn").forEach((btn) => {
          btn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const id = btn.getAttribute("data-id");
            const code = btn.getAttribute("data-code");
            const justification = window.prompt("Enter Safe AI justification (min 20 chars) for " + code + ":") || "";
            const r = await fetch("/api/lake-yange/agents/" + encodeURIComponent(id) + "/remediate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ moduleCode: code, justification })
            });
            const d = await r.json();
            if (detailEl) detailEl.textContent = JSON.stringify(d, null, 2);
            await refreshMeritBoard();
          });
        });

        tr.querySelectorAll(".ly-clr-btn").forEach((btn) => {
          btn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const id = btn.getAttribute("data-id");
            const r = await fetch("/api/lake-yange/agents/" + encodeURIComponent(id) + "/clear-quarantine", { method: "POST" });
            const d = await r.json();
            if (detailEl) detailEl.textContent = JSON.stringify(d, null, 2);
            await refreshMeritBoard();
          });
        });

        tr.querySelectorAll(".ly-q-btn").forEach((btn) => {
          btn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const id = btn.getAttribute("data-id");
            const name = btn.getAttribute("data-name");
            await fetch("/api/lake-yange/agents", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, name, status: "quarantined", addMisbehaviors: 1, note: "Quarantined from console" })
            });
            await refreshMeritBoard();
          });
        });

        tbodyEl.appendChild(tr);
      });
    }

    document.getElementById("lyMeritRefreshBtn")?.addEventListener("click", refreshMeritBoard);
    document.getElementById("lyMeritPayoutBtn")?.addEventListener("click", async () => {
      const r = await fetch("/api/lake-yange/rewards/distribute", { method: "POST" });
      const d = await r.json();
      if (detailEl) detailEl.textContent = JSON.stringify(d, null, 2);
      await refreshMeritBoard();
    });

    refreshMeritBoard();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
