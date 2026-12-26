#!/usr/bin/env node
// 画面に出る英語の取りこぼしを探す。tx() などの訳の関数を通っていない、英語らしい文字列を場所つきで一覧にする。
//   node jp/scripts/audit-strings.mjs [出力.json]
// 直す道具ではなく、見つける道具。結果には画面に出ないもの（記録・内部の名前）も混ざる。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const WEB = path.join(ROOT, "apps/web");
const ts = createRequire(path.join(WEB, "package.json"))("typescript");
const FN = new Set(["tx", "txUi", "txv", "txFrom", "mt", "pt", "ptv"]);
const SKIP_ATTR = /^(className|class|href|src|id|key|type|name|value|htmlFor|role|variant|size|rel|target|method|action|d|viewBox|fill|stroke|style|autoComplete|inputMode|data-.*|pattern|accept|as|side|align|mode|scope|xmlns|transform|points|.*ClassName)$/;
const SKIP_KEY = /^(className|href|id|key|type|value|variant|icon|path|slug|url|code|table|column|channel|source|event|kind|dedupeKey|keyPrefix|cache|fontFamily|color|background.*|border.*|font.*|grid.*|display|transition.*|transform|boxShadow|width|height|padding.*|margin.*)$/;
const CALL_SKIP = /^(cn|cva|clsx|require|import|console\.\w+|sql|eq|z\.enum|pgEnum|vi\.\w+|alertOps|Error|querySelector.*|getElementById|addEventListener|.*\.(includes|startsWith|endsWith|indexOf|split|join|replace|test|match|has|get|set|getAttribute|setAttribute|append|querySelector\w*|addEventListener|removeEventListener|addFont|setFont|getItem|setItem|removeItem|createElement|localeCompare|toLocale\w+))$/;
const isEn = (s) => { const v = s.trim();
  if (!/[A-Za-z]{2,}/.test(v) || /[ぁ-んァ-ヶ一-龠]/.test(v)) return false;
  if (/^(https?:|mailto:|tel:|\/|#|\.\/|@|data:|blob:|use )/.test(v)) return false;
  if (/^[a-z][\w.:/-]*$/.test(v)) return false;            // 識別子・小文字1語
  if (/^[A-Z0-9_]+$/.test(v)) return false;                 // 定数・略号
  if (/^[A-Z][a-z]+\/[A-Z]/.test(v)) return false;          // Asia/Tokyo
  if (/(^|\s)(flex|grid|text-|bg-|border-|px-|py-|mt-|mb-|rounded|items-|w-|h-|gap-|hover:|sm:|md:)/.test(v)) return false;
  return /[A-Z][a-z]|[a-z]{2,} [a-z]/.test(v); };
const out = [];
function walk(d, exts) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (["node_modules", ".next", "__tests__", "messages"].includes(e.name)) continue;
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p, exts); else if (exts.test(e.name) && !/\.(test|spec|d)\.tsx?$/.test(e.name)) scan(p); } }
function scan(file) {
  const src = fs.readFileSync(file, "utf8"), sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const add = (n, text, how) => out.push({ at: path.relative(WEB, file) + ":" + (sf.getLineAndCharacterOfPosition(n.getStart()).line + 1), how, text: text.replace(/\s+/g, " ").trim() });
  (function v(n) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n)) return;
    if (ts.isTaggedTemplateExpression(n)) return;
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) { const c = n.expression.getText(); if (FN.has(c)) return; if (CALL_SKIP.test(c)) { return; } }
    if (ts.isBinaryExpression(n) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(n.operatorToken.kind)) return;
    if (ts.isElementAccessExpression(n) || ts.isCaseClause(n) && (n.statements.forEach(v), true)) return;
    if (ts.isJsxAttribute(n) && SKIP_ATTR.test(n.name.getText())) return;
    if (ts.isPropertyAssignment(n)) { const k = n.name.getText().replace(/["']/g, ""); if (SKIP_KEY.test(k)) return; return v(n.initializer); }
    if (ts.isJsxText(n)) { if (isEn(n.text)) add(n, n.text, "jsx"); return; }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (isEn(n.text)) add(n, n.text, n.parent.kind === ts.SyntaxKind.PropertyAssignment ? "prop:" + n.parent.name.getText() : "str"); return; }
    if (ts.isTemplateExpression(n)) { const t = n.head.text + n.templateSpans.map((s) => "${" + s.expression.getText().replace(/\s+/g, " ") + "}" + s.literal.text).join("");
      if (isEn(n.head.text + n.templateSpans.map((s) => " " + s.literal.text).join(" "))) add(n, t, n.parent.kind === ts.SyntaxKind.PropertyAssignment ? "tpl:" + n.parent.name.getText() : "tpl"); n.templateSpans.forEach((s) => v(s.expression)); return; }
    ts.forEachChild(n, v);
  })(sf);
}
for (const d of ["app", "components", "lib", "server", "hooks"]) if (fs.existsSync(path.join(WEB, d))) walk(path.join(WEB, d), /\.tsx?$/);
const dst = process.argv[2]; if (dst) fs.writeFileSync(dst, JSON.stringify(out, null, 1));
const by = {}; for (const o of out) { const k = o.at.split(":")[0]; by[k] = (by[k] ?? 0) + 1; }
console.log(out.length, "件"); for (const [k, c] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 400)) console.log(String(c).padStart(4), k);
