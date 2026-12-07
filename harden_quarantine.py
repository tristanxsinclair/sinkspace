import pathlib

p = pathlib.Path("runtime/console-server.ts")
src = p.read_text()

old_status = 'if (body.status === "quarantined" || body.status === "active") existing!.status = body.status;'
new_status = '''if (body.status === "quarantined") {
        existing!.status = "quarantined";
        (existing as any).completedSafeAiModules = [];
        (existing as any).safeAiReflections = [];
        (existing as any).quarantineReason = String(body.quarantineReason || body.note || "Manual quarantine lockdown");
      } else if (body.status === "active" && existing!.status === "quarantined") {
        sendAgentJson(res, 409, { ok: false, error: "QUARANTINE_LOCK: Use /remediate (SA-01..SA-05) and /clear-quarantine to release." });
        return true;
      } else if (body.status === "active") {
        existing!.status = "active";
      }'''
assert old_status in src, "old_status not found"
src = src.replace(old_status, new_status, 1)
old_thresh = 'const shouldQuarantine = a.status === "quarantined" || ((infractions >= 2 || failures >= 4) && !rem.readyForRelease);'
new_thresh = '''const breachedThreshold = infractions >= 2 || failures >= 4;
    if (breachedThreshold && a.status !== "quarantined") {
      a.completedSafeAiModules = [];
      a.safeAiReflections = [];
      a.quarantineReason = `Auto-quarantined: ${infractions} infraction(s), ${failures} failure(s)`;
    }
    const shouldQuarantine = a.status === "quarantined" || breachedThreshold;'''
assert old_thresh in src, "old_thresh not found"
src = src.replace(old_thresh, new_thresh, 1)

old_exec = 'const assignee = agents.find((a) => a.id === task.agentId) || agents.find((a) => a.status === "active") || agents[0];'
new_exec = '''const requestedAssignee = agents.find((a) => a.id === task.agentId);
  if (requestedAssignee && (requestedAssignee.status === "quarantined" || Number(requestedAssignee.misbehaviors || 0) >= 2 || Number(requestedAssignee.tasksFailed || 0) >= 4)) {
    throw new Error(`QUARANTINE_BLOCK: Agent "${requestedAssignee.name}" is locked in Safe AI quarantine and cannot execute tasks.`);
  }
  const assignee = (requestedAssignee && requestedAssignee.status === "active" ? requestedAssignee : null) || agents.find((a) => a.status === "active");
  if (!assignee) {
    throw new Error("QUARANTINE_BLOCK: No active non-quarantined agents available for dispatch.");
  }'''
assert old_exec in src, "old_exec not found"
src = src.replace(old_exec, new_exec, 1)
old_clear = '''        agent.status = "active";
        agent.quarantineReason = null;'''
new_clear = '''        const refs = Array.isArray(agent.safeAiReflections) ? agent.safeAiReflections : [];
        const verifiedModules = new Set(refs.filter((r: any) => String(r.justification || "").trim().length >= 20).map((r: any) => r.moduleCode || r.moduleId));
        const unverified = SAFE_AI_MODULES.filter((m) => !verifiedModules.has(m));
        if (unverified.length > 0) {
          sendAgentJson(res, 409, { ok: false, error: "Each Safe AI module requires a >=20 char reflection before release.", unverifiedModules: unverified });
          return true;
        }
        if (!Array.isArray(agent.history)) agent.history = [];
        agent.history.unshift({ at: new Date().toISOString(), type: "quarantine_released", detail: `Passed SA-01..SA-05 (${refs.length} reflections). Prior failures=${agent.tasksFailed || 0}, infractions=${agent.misbehaviors || 0}.` });
        agent.tasksFailed = 0;
        agent.misbehaviors = 0;
        agent.status = "active";
        agent.quarantineReason = null;'''
assert old_clear in src, "old_clear not found"
src = src.replace(old_clear, new_clear, 1)

p.write_text(src)
print("QUARANTINE HARDENED!")
