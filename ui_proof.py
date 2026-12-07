import pathlib

p = pathlib.Path("console/app.js")
src = p.read_text()

old_filter = '`${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary}`'
new_filter = '`${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary} ${i.proofSha256 || ""} ${i.proofArtifactPath || ""}`'

old_end = '${refs}</div>`;'
new_end = '${refs}${item.proofArtifactPath ? `<div class="sub mono" style="margin-top:5px;color:#86efac;">Proof: ${esc(item.proofArtifactPath)} • sha256:${esc(String(item.proofSha256 || "").slice(0, 12))}</div>` : ""}</div>`;'
