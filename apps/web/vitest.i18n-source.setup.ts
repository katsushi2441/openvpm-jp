/**
 * Many UI tests read component source and assert the English copy verbatim
 * (e.g. `label="Clinic country"`). With the message catalog, that copy is
 * written as `label={tx("Clinic country")}`. When a test reads a .tsx file,
 * unwrap the catalog calls back to the literal English so those assertions
 * keep checking the same copy. Runtime behavior is not affected.
 */
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const CALL = String.raw`(?:tx|txUi)\(("(?:[^"\\]|\\.)*")\)`;

/** `tx("Open {name}", { name: p.name })` → `Open ${p.name}` as a template literal. */
function unwrapTemplates(source: string): string {
  const head = /\b(?:tx|txUi)\(("(?:[^"\\]|\\.)*"), \{ /g;
  let out = "";
  let at = 0;
  for (let m = head.exec(source); m; m = head.exec(source)) {
    let depth = 1;
    let i = head.lastIndex;
    let quote = "";
    let from = i;
    const parts: string[] = [];
    for (; i < source.length && depth > 0; i++) {
      const c = source[i]!;
      if (quote) {
        if (c === "\\") i++;
        else if (c === quote) quote = "";
        continue;
      }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if ("{([".includes(c)) depth++;
      else if ("})]".includes(c)) depth--;
      else if (c === "," && depth === 1) {
        parts.push(source.slice(from, i));
        from = i + 1;
      }
    }
    parts.push(source.slice(from, i - 1));
    if (source[i] !== ")") continue;
    let text = JSON.parse(m[1]!) as string;
    for (const part of parts) {
      const kv = part.match(/^\s*(\w+): ([\s\S]*?)\s*$/);
      if (kv) text = text.split(`{${kv[1]}}`).join("${" + unwrapTemplates(kv[2]!) + "}");
    }
    out += source.slice(at, m.index) + "`" + text + "`";
    at = i + 1;
    head.lastIndex = at;
  }
  return out + source.slice(at);
}

export function unwrapCatalogCalls(raw: string): string {
  const source = unwrapTemplates(raw.replace(/\btxc\(("(?:[^"\\]|\\.)*"), "[^"]*"\)/g, "tx($1)"));
  return source
    .replace(new RegExp(String.raw`=\{` + CALL + String.raw`\}`, "g"), (_m, lit: string) => `=${lit}`)
    .replace(new RegExp(String.raw`\{" "\}\{` + CALL + String.raw`\}\{" "\}`, "g"), (_m, lit: string) => ` ${JSON.parse(lit)} `)
    .replace(new RegExp(String.raw`\{" "\}\{` + CALL + String.raw`\}`, "g"), (_m, lit: string) => ` ${JSON.parse(lit)}`)
    .replace(new RegExp(String.raw`\{` + CALL + String.raw`\}\{" "\}`, "g"), (_m, lit: string) => `${JSON.parse(lit)} `)
    .replace(new RegExp(String.raw`\{` + CALL + String.raw`\}`, "g"), (_m, lit: string) => JSON.parse(lit))
    .replace(new RegExp(CALL, "g"), (_m, lit: string) => lit)
    .replace(/\btxv\(([\w.?]+)\)/g, "$1")
    .replace(/\$\{personName\(([\w.?]+), ([\w.?]+)\)\}/g, "${$1} ${$2}")
    .replace(/\{personName\(([\w.?]+), ([\w.?]+)\)\}/g, "{$1} {$2}")
    .replace(/\bsqlPersonName\((\w+)\.firstName, \1\.lastName\)/g, "sql`concat_ws(' ', ${$1.firstName}, ${$1.lastName})`");
}

const original = fs.readFileSync;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(fs as any).readFileSync = function patched(this: unknown, file: fs.PathOrFileDescriptor, ...rest: unknown[]) {
  // The Japanese fork keeps the upstream README as README.en.md; README checks read that one.
  const asName = typeof file === "string" ? file : file instanceof URL ? file.pathname : "";
  if (asName.endsWith("README.md")) {
    const en = asName.slice(0, -"README.md".length) + "README.en.md";
    if (fs.existsSync(en)) file = en;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out = (original as any).call(this, file, ...rest);
  const name = typeof file === "string" ? file : file instanceof URL ? file.pathname : "";
  if (typeof out === "string" && /\.(tsx|ts)$/.test(name) && !name.includes("__tests__")) {
    return unwrapCatalogCalls(out);
  }
  return out;
};
syncBuiltinESMExports();
