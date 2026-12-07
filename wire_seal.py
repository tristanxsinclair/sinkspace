import pathlib
p = pathlib.Path("console/app.js")
s = p.read_text()
q1 = '`${i.id} ${i.title} ${i.studyTrack} ${i.agentName} ${i.summary}`'
q2 = q1[:-1] + ' ${i.proofSha256||""} ${i.proofArtifactPath||""}`'
if q1 in s:
    s = s.replace(q1, q2, 1)
if "${refs}</div>`;" in s:
    s = s.replace("${refs}</div>`;", "${refs}${renderProofSeal(item)}</div>`;", 1)
if "proof-seal-css" not in s:
    c = '<style id="proof-seal-css">.proof-seal{display:flex;flex-wrap:wrap;'
    c += 'gap:8px;align-items:center;margin-top:8px;padding:6px 10px;'
    c += 'border-radius:6px;font-size:11px;background:rgba(16,185,129,.08);'
    c += 'border:1px solid rgba(16,185,129,.28)}.proof-tag{color:#34d399;'
    c += 'font-weight:700}.proof-hash{color:#a7f3d0;background:rgba(0,0,0,.35);'
    c += 'padding:2px 6px;border-radius:4px}.proof-path{color:#94a3b8;'
    c += 'font-family:monospace}</style>'
    s = f'document.head.insertAdjacentHTML("beforeend",`{c}`);\n' + s
p.write_text(s)
print("STEP 2 OK")
