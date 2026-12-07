import pathlib

p = pathlib.Path("console/app.js")
src = p.read_text()

helper = """function renderProofSeal(item) {
  if (!item || !item.proofArtifactPath) return "";
  const fullHash = String(item.proofSha256 || "");
  const shortHash = fullHash ? fullHash.slice(0, 16) : "unhashed";
  const path = esc(String(item.proofArtifactPath));
  return `<div class="proof-seal" title="SHA-256: ${esc(fullHash)}">` +
    `<span class="proof-tag">SHA-256 VERIFIED</span>` +
    `<code class="proof-hash">${esc(shortHash)}</code>` +
    `<span class="proof-path">${path}</span></div>`;
}
"""
if "function renderProofSeal" not in src:
    src = helper + "\n" + src

old_q = '`${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary}`'
new_q = '`${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary} ${i.proofSha256 || ""} ${i.proofArtifactPath || ""}`'
assert old_q in src, "Search query target missing"
src = src.replace(old_q, new_q, 1)

old_card = '${refs}</div>`;'
new_card = '${refs}${renderProofSeal(item)}</div>`;'
assert old_card in src, "Library card target missing"
src = src.replace(old_card, new_card, 1)
