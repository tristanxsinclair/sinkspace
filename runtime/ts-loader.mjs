import fs from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

function splitParams(raw) {
  const list = [];
  let cur = "";
  let p = 0, a = 0, b = 0, k = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "(") p++;
    else if (ch === ")") p = Math.max(0, p - 1);
    else if (ch === "<") a++;
    else if (ch === ">") a = Math.max(0, a - 1);
    else if (ch === "{") b++;
    else if (ch === "}") b = Math.max(0, b - 1);
    else if (ch === "[") k++;
    else if (ch === "]") k = Math.max(0, k - 1);
    if (ch === "," && p === 0 && a === 0 && b === 0 && k === 0) {
      list.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) list.push(cur);
  return list;
}

function stripParamProps(src) {
  let out = "";
  let pos = 0;
  while (pos < src.length) {
    const idx = src.indexOf("constructor(", pos);
    if (idx === -1) {
      out += src.slice(pos);
      break;
    }
    out += src.slice(pos, idx);
    let pDepth = 0;
    let closeParen = -1;
    for (let i = idx + "constructor".length; i < src.length; i++) {
      if (src[i] === "(") pDepth++;
      else if (src[i] === ")") {
        pDepth--;
        if (pDepth === 0) {
          closeParen = i;
          break;
        }
      }
    }
    const afterParen = closeParen !== -1 ? src.slice(closeParen + 1) : "";
    const braceMatch = afterParen.match(/^\s*\{/);
    if (closeParen === -1 || !braceMatch) {
      out += "constructor(";
      pos = idx + "constructor(".length;
      continue;
    }
    const openBrace = closeParen + 1 + braceMatch.index + braceMatch[0].length - 1;
    const params = splitParams(src.slice(idx + "constructor(".length, closeParen));
    const fields = [];
    const assigns = [];
    const cleanParams = [];
    let modified = false;

    for (const rawParam of params) {
      const t = rawParam.trim();
      const m = t.match(/^(?:public|private|protected)\s+(?:readonly\s+)?([A-Za-z_$][\w$]*)(\??)\s*(?::\s*([^=]+))?(?:\s*=\s*([\s\S]+))?$/);
      if (!m) {
        cleanParams.push(t);
        continue;
      }
      modified = true;
      const [, name, opt, typ, defVal] = m;
      fields.push("  private readonly " + name + (opt || "") + (typ ? ": " + typ.trim() : "") + ";");
      assigns.push("    this." + name + " = " + name + ";");
      cleanParams.push(name + (opt || "") + (typ ? ": " + typ.trim() : "") + (defVal ? " = " + defVal.trim() : ""));
    }

    if (modified) {
      out += fields.join("\n") + "\n\n  constructor(" + cleanParams.join(", ") + ") {\n" + assigns.join("\n") + "\n";
    } else {
      out += src.slice(idx, openBrace + 1);
    }
    pos = openBrace + 1;
  }
  return out;
}

function cleanTypeOnlyImports(src, fileUrl) {
  return src.replace(
    /import\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["']/g,
    (full, specBlock, spec) => {
      let targetSrc = "";
      if (spec.startsWith(".")) {
        try {
          const tsUrl = new URL(spec.replace(/\.js$/, ".ts"), fileUrl);
          const tsPath = fileURLToPath(tsUrl);
          if (fs.existsSync(tsPath)) targetSrc = fs.readFileSync(tsPath, "utf8");
        } catch {}
      }
      const kept = specBlock
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .filter((item) => {
          if (/^type\s+/.test(item)) return false;
          const importedName = item.split(/\s+as\s+/)[0].trim();
          if (!targetSrc) return true;
          const exportRe = new RegExp("export\\s+(?:async\\s+)?(?:function\\*|function|class|const|let|var|enum)\\s+" + importedName + "\\b");
          return exportRe.test(targetSrc);
        });
      if (!kept.length) return "";
      return "import { " + kept.join(", ") + " } from \"" + spec + "\"";
    }
  );
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith(".js") && context.parentURL && context.parentURL.startsWith("file://")) {
      try {
        const candidateUrl = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL);
        if (fs.existsSync(fileURLToPath(candidateUrl))) {
          return nextResolve(candidateUrl.href, context);
        }
      } catch {}
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file://") && url.endsWith(".ts") && !url.endsWith(".d.ts")) {
      const rawSource = fs.readFileSync(fileURLToPath(url), "utf8");
      const cleanedImports = cleanTypeOnlyImports(rawSource, url);
      const rewritten = stripParamProps(cleanedImports);
      const stripped = stripTypeScriptTypes(rewritten, { mode: "strip" });
      return {
        format: "module",
        source: stripped,
        shortCircuit: true
      };
    }
    return nextLoad(url, context);
  }
});
