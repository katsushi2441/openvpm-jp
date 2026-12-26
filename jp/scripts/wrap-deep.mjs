#!/usr/bin/env node
// wrap-strings.mjs が拾えない文言（変数に入れた文字列・三項の中・配列・埋め込みのある `...`）を tx() で包む。
//   node jp/scripts/wrap-deep.mjs [--dry] [--list out.json] ファイル...
// `Open client ${name}` は tx("Open client {name}", { name: name }) になる。英語の表示は変わらない。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const WEB = path.join(ROOT, "apps/web");
const ts = createRequire(path.join(WEB, "package.json"))("typescript");
const argv = process.argv.slice(2), DRY = argv.includes("--dry"), li = argv.indexOf("--list"), LIST = li >= 0 ? argv[li + 1] : null;
const files = argv.filter((a, i) => !a.startsWith("--") && !(li >= 0 && i === li + 1));
// --server: サーバー側。画面へ返る message / error / reason と new …Error() の文だけを見る。
//   埋め込みのある文は包み、決まった文は一覧に出すだけ（server/trpc.ts の errorFormatter がまとめて訳す）。--literals を付けると決まった文も包む
const SERVER = argv.includes("--server"), LITERALS = argv.includes("--literals");
const FN = new Set(["tx", "txUi", "txv", "txFrom", "mt", "pt", "ptv"]);
const SKIP_ATTR = /^(className|class|href|src|id|key|type|name|value|htmlFor|role|variant|size|rel|target|method|action|d|viewBox|fill|stroke|style|autoComplete|inputMode|data-.*|pattern|accept|as|side|align|mode|scope|xmlns|transform|points|.*ClassName)$/;
const SKIP_KEY = /^(className|href|id|key|type|value|variant|icon|path|slug|url|code|table|column|channel|source|event|kind|dedupeKey|keyPrefix|cache|headers|fontFamily|font|color|background.*|border.*|grid.*|display|transition.*|transform|boxShadow|width|height|padding.*|margin.*|email|firstName|lastName|sampleCsv|examples|examplesText)$/;
const CALL_SKIP = /(^|\.)(cn|cva|clsx|require|log|warn|debug|sql|eq|enum|pgEnum|querySelector\w*|getElementById|addEventListener|removeEventListener|includes|startsWith|endsWith|indexOf|split|join|replace|replaceAll|test|match|has|get|set|getAttribute|setAttribute|append|addFont|setFont|getItem|setItem|removeItem|createElement|localeCompare|toLocale\w+|createLogger|captureException|logAudit\w*)$|^console\./;
const isEn = (s) => { const v = s.trim();
  if (!/[A-Za-z]{2,}/.test(v) || /[ぁ-んァ-ヶ一-龠]/.test(v)) return false;
  if (/^(https?:|mailto:|tel:|\/|#|\.\/|@|data:|blob:|use |<\w)/.test(v)) return false;
  if (/^[a-z][\w.:/-]*$/.test(v) || /^[A-Z0-9_]+$/.test(v) || /^[A-Z][a-z]+\/[A-Z]/.test(v)) return false;
  if (/^[A-Z][a-z]+[A-Z]\w+$/.test(v) && !/^OpenVPM/.test(v)) return false;         // PascalCase の名前
  if (/^(OpenVPM|List-Unsubscribe.*|Idempotency-Key|Content-\w+)$/.test(v) || /serif|\bpx\b|^data(Min|Max) |^xM|^list-/.test(v)) return false;
  if (/(^|\s)(flex|grid|text-|bg-|border-|px-|py-|mt-|mb-|rounded|items-|w-|h-|gap-|hover:|sm:|md:|animate-)/.test(v)) return false;
  return /[A-Z][a-z]|[a-z]{2,} [a-z]|^ ?[a-z]{2,} ?$|\b[a-z]{2,}\b/.test(v); };
const all = new Map(); let total = 0;
for (const file of files) {
  const src = fs.readFileSync(file, "utf8"), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const has = src.match(/import \{([^}]*)\} from "@\/lib\/i18n";/);
  const names = has ? has[1].split(",").map((x) => x.trim()) : [];
  let clash = false; (function f(n) { if (ts.isIdentifier(n) && n.text === "tx" && !names.includes("tx")) clash = true; ts.forEachChild(n, f); })(sf);
  const fn = names.includes("tx as txUi") || clash ? "txUi" : "tx";
  let n0 = 0, txvUsed = false; const compared = new Set();
  const note = (m, n) => { n0++; if (!all.has(m)) all.set(m, []); all.get(m).push(path.relative(WEB, file) + ":" + (sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)); };
  const isStr = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  // 部分木を書き換えた文字列を返す
  function render(n) {
    const r = rewrite(n); if (r !== null) return r;
    let out = "", pos = n.getFullStart(); const kids = []; ts.forEachChild(n, (c) => { kids.push(c); });
    for (const c of kids) { if (c.getFullStart() < pos) continue; out += src.slice(pos, c.getFullStart()) + render(c); pos = c.getEnd(); }
    return out + src.slice(pos, n.getEnd());
  }
  const raw = (n) => src.slice(n.getFullStart(), n.getEnd());
  const lead = (n) => src.slice(n.getFullStart(), n.getStart());
  const shown = (n) => { for (let p = n.parent, c = n; p; c = p, p = p.parent) {
    if (ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || (ts.isBinaryExpression(p) && /^(\|\||\?\?|\+)$/.test(p.operatorToken.getText()))) continue;
    if (ts.isPropertyAssignment(p)) return /^(message|error|reason|invalid_type_error|required_error)$/.test(p.name.getText());
    if (ts.isNewExpression(p)) return /Error$/.test(p.expression.getText()) && p.arguments?.includes(c);
    if (ts.isCallExpression(p)) return /\.(min|max|length|refine|regex|email|int|positive|nonnegative|superRefine)$/.test(p.expression.getText());
    return false; } return false; };
  function rewrite(n) {
    if (SERVER && (isStr(n) || ts.isTemplateExpression(n)) && !shown(n)) return isStr(n) ? raw(n) : null;
    if (SERVER && isStr(n) && !LITERALS) { if (isEn(n.text)) { if (!all.has(n.text)) all.set(n.text, []); all.get(n.text).push(path.relative(WEB, file)); } return raw(n); }
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isTaggedTemplateExpression(n)) return raw(n);
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) { const c = n.expression.getText();
      if (FN.has(c)) { if (!(n.arguments?.length > 1)) return raw(n);
        const a0 = n.arguments[0]; return src.slice(n.getFullStart(), a0.getEnd()) + n.arguments.slice(1).map((a, i) => src.slice(n.arguments[i].getEnd(), a.getFullStart()) + render(a)).join("") + src.slice(n.arguments.at(-1).getEnd(), n.getEnd()); }
      if (CALL_SKIP.test(c)) { if (ts.isPropertyAccessExpression(n.expression) && !/^console/.test(c)) { n.arguments.forEach((a) => isStr(a) && compared.add(a.text));
          // map.set(key, { label: "…" }) の中身は見る。文字列をそのまま渡しているところは触らない
          let o = render(n.expression), pos = n.expression.getEnd();
          for (const a of n.arguments) { o += src.slice(pos, a.getFullStart()) + (isStr(a) || ts.isTemplateExpression(a) ? raw(a) : render(a)); pos = a.getEnd(); }
          return o + src.slice(pos, n.getEnd()); } return raw(n); } }
    if (ts.isBinaryExpression(n) && /^(===|!==|==|!=|in)$/.test(n.operatorToken.getText())) { [n.left, n.right].forEach((a) => isStr(a) && compared.add(a.text)); return raw(n); }
    if (ts.isElementAccessExpression(n)) return raw(n);
    if (ts.isCaseClause(n)) return raw(n.getChildAt(0)) + raw(n.expression) + src.slice(n.expression.getEnd(), n.statements.length ? n.statements[0].getFullStart() : n.getEnd()) + n.statements.map(render).join("");
    if (ts.isPropertyAssignment(n)) { const k = n.name.getText().replace(/["']/g, ""); if (SKIP_KEY.test(k)) return raw(n); return raw(n.name) + src.slice(n.name.getEnd(), n.initializer.getFullStart()) + render(n.initializer); }
    if (ts.isJsxAttribute(n) && SKIP_ATTR.test(n.name.getText())
      // <ReadinessTile value="…"> のような自作の部品の value は画面に出る文字
      && !(n.name.getText() === "value" && /^[A-Z]/.test(n.parent.parent.tagName.getText()) && !/Select|Tab|Input|Option|Radio|Context|Provider|Item|Picker|Field|Toggle|Textarea/.test(n.parent.parent.tagName.getText()))) return raw(n);
    if (ts.isJsxAttribute(n) && n.initializer && ts.isStringLiteral(n.initializer) && isEn(n.initializer.text) && /[A-Z ]/.test(n.initializer.text)) { note(n.initializer.text, n); return raw(n.name) + `={${fn}(${JSON.stringify(n.initializer.text)})}`; }
    // {a.charAt(0).toUpperCase() + a.slice(1)} / {status.replace(/_/g, " ")} → txv(…)
    if (!SERVER && ts.isExpression(n) && !ts.isJsxExpression(n) && /^[\w.?!]+(\.charAt\(0\)|\[0\]!?)\.toUpperCase\(\)\s*\+\s*[\w.?!]+\.slice\(1\)$|^[\w.?!]+\.replace(All)?\((\/_\/g|"_"), " "\)$/.test(n.getText()) && !(ts.isCallExpression(n.parent) && n.parent.expression.getText() === "txv") && !ts.isPropertyAccessExpression(n.parent) && !/^tz\b/.test(n.getText())) { n0++; txvUsed = true; return lead(n) + `txv(${n.getText()})`; }
    if (ts.isJsxText(n)) return raw(n);
    if (isStr(n)) {
      // 小文字だけの1語は値かもしれないので包まない
      if (isEn(n.text) && /[A-Z][a-z]|[a-z]{2,} [a-z]|^ .*[a-z]{2}|[a-z]{2}.* $/.test(n.text) && !ts.isJsxAttribute(n.parent)) { note(n.text, n); return lead(n) + `${fn}(${JSON.stringify(n.text)})`; }
      return raw(n); }
    if (ts.isTemplateExpression(n)) {
      const lit = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)];
      const words = lit.join(" ");
      if (!isEn(words) || !/[A-Za-z]{2,}/.test(words) || /[{}]/.test(words) || !/[A-Z][a-z]| [a-z]{2,}|[a-z]{2,} /.test(words) || /^[\w:-]*$/.test(words.replace(/\s/g, ""))&& !/\s/.test(lit.join(""))) return null;
      const used = new Map(); let msg = n.head.text; const vars = [];
      for (const s of n.templateSpans) { const e = s.expression.getText();
        let name = used.get(e);
        if (!name) { const ids = (ts.isIdentifier(s.expression) || ts.isPropertyAccessExpression(s.expression)) ? e.replace(/\?/g, "").split(".") : (e.match(/[A-Za-z_]\w*/g) ?? []).filter((w) => !/^(tx|txUi|String|length|toLocaleString|null|undefined)$/.test(w));
          name = (ts.isPropertyAccessExpression(s.expression) || ts.isIdentifier(s.expression)) ? ids.at(-1) : ids[0] ?? "v";
          if (name === "length" || name === "message" || name === "name") name = (ids.at(-2) ?? "") && name === "length" ? ids.at(-2) : name;
          const base = name; let i = 2; while ([...used.values()].includes(name)) name = base + i++;
          used.set(e, name); vars.push(`${name}: ${render(s.expression).trim()}`); }
        msg += `{${name}}` + s.literal.text; }
      note(msg, n); return lead(n) + `${fn}(${JSON.stringify(msg)}, { ${vars.join(", ")} })`;
    }
    return null;
  }
  let out = ""; for (const st of sf.statements) out += render(st); out += src.slice(sf.statements.at(-1)?.getEnd() ?? 0);
  if (!n0) continue; total += n0;
  for (const m of all.keys()) if (compared.has(m)) console.log("比べている文字列:", path.relative(WEB, file), JSON.stringify(m));
  const wants = [fn === "tx" ? "tx" : "tx as txUi", ...(txvUsed ? ["txv"] : [])];
  if (!has) { let at = 0; const s2 = ts.createSourceFile(file, out, ts.ScriptTarget.Latest, true);
    for (const st of s2.statements) if (ts.isImportDeclaration(st) || (at === 0 && ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))) at = st.getEnd();
    const imp = `import { ${wants.join(", ")} } from "@/lib/i18n";`; out = at ? out.slice(0, at) + "\n" + imp + out.slice(at) : imp + "\n" + out;
  } else if (wants.some((w) => !names.includes(w))) out = out.replace(has[0], `import { ${[...new Set([...names.filter(Boolean), ...wants])].join(", ")} } from "@/lib/i18n";`);
  if (!DRY) fs.writeFileSync(file, out);
}
console.log(`${DRY ? "[dry] " : ""}${total} 箇所・${all.size} 種類`);
if (LIST) fs.writeFileSync(LIST, JSON.stringify(Object.fromEntries(all), null, 1));
