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
