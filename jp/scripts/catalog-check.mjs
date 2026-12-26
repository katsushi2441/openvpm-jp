#!/usr/bin/env node
// 画面の文言（tx / txc / txv に渡している英語）のうち、ja.json に訳が無いものを一覧にする。
//   node jp/scripts/catalog-check.mjs   … 1件でもあれば終了コード 1
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const WEB = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../apps/web");
const ts = createRequire(path.join(WEB, "package.json"))("typescript");
const ja = JSON.parse(fs.readFileSync(path.join(WEB, "lib/i18n/messages/ja.json"), "utf8")), miss = new Map(); let n = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (["node_modules", ".next", "__tests__", "messages"].includes(e.name)) continue; const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name) && !/\.(test|spec|d)\.tsx?$/.test(e.name)) { const sf = ts.createSourceFile(p, fs.readFileSync(p, "utf8"), 99, true);
    (function v(x) { if (ts.isCallExpression(x) && ["tx", "txUi", "txc"].includes(x.expression.getText()) && x.arguments[0] && ts.isStringLiteralLike(x.arguments[0])) { n++; const m = x.arguments[0].text;
      const key = x.expression.getText() === "txc" && x.arguments[1] && ts.isStringLiteralLike(x.arguments[1]) ? `${m}|${x.arguments[1].text}` : m;
      if (!(key in ja)) miss.set(key, path.relative(WEB, p) + ":" + (sf.getLineAndCharacterOfPosition(x.getStart()).line + 1)); } ts.forEachChild(x, v); })(sf); } } })(WEB);
for (const [m, at] of miss) console.log(at + "\t" + JSON.stringify(m));
console.log(`文言 ${n} か所・訳が無いもの ${miss.size} 種類`); process.exit(miss.size ? 1 : 0);
