#!/usr/bin/env python3
"""日本語版の PDF を、本物の画面から全部出して確かめる（同意書は、飼い主のスマホの画面で署名するところから）。
使い方: python3 jp/scripts/try_pdf_ja.py <URL> <獣医師のメール> <パスワード> <出力フォルダ>
見本のデータ（pnpm db:seed:ja）を入れたテスト用の環境で使う。同意書の記録が1件増える。"""
import json, re, subprocess, sys, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

B, MAIL, PW, OUT = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3], Path(sys.argv[4])
OUT.mkdir(parents=True, exist_ok=True)
ng = 0
# 英字のままでよいもの（単位・略号・メールの番地など）
OK_WORDS = {"SOAP", "SKU", "kg", "mg", "ml", "mL", "SNS", "CPR", "ALT", "AST", "BUN", "CBC", "FeLV", "FIV", "IU", "cm", "mm"}


def ok(name, cond, extra=""):
    global ng
    ng += not cond
    print(("OK " if cond else "NG ") + name, extra)


def text(f):
    subprocess.run(["pdftoppm", "-r", "70", "-png", str(f), str(f.with_suffix(""))])
    return subprocess.run(["pdftotext", "-layout", str(f), "-"], capture_output=True, text=True).stdout


def english(t):
    t = re.sub(r"\S+@\S+|[0-9a-f]{8}-[0-9a-f-]{27}|https?://\S+", " ", t)
    return sorted({w for w in re.findall(r"[A-Za-z]{3,}", t)} - OK_WORDS)


with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1366, "height": 1000}, locale="ja-JP", timezone_id="Asia/Tokyo")
    g = c.new_page()
    g.goto(B + "/login", wait_until="networkidle")
    g.fill("input[type=email]", MAIL)
    g.fill("input[type=password]", PW)
    g.locator("button[type=submit]").first.click()
    g.wait_for_url(lambda u: "/login" not in u, timeout=60000)

    def q(path, data=None):
        s = "" if data is None else "?input=" + urllib.parse.quote(json.dumps({"json": data}))
        r = c.request.get(f"{B}/api/trpc/{path}{s}")
        return json.loads(r.text())["result"]["data"]["json"]

    def m(path, data):
        r = c.request.post(f"{B}/api/trpc/{path}", data=json.dumps({"json": data}), headers={"content-type": "application/json"})
        return r.status, json.loads(r.text())

    def save(name, click, must):
        with g.expect_download(timeout=45000) as d:
            click()
        f = OUT / f"{name}.pdf"
        d.value.save_as(str(f))
        t = text(f)
        ok(f"{name}: 日本語の見出し", all(w in t for w in must), [w for w in must if w not in t] or f"{f.stat().st_size:,} バイト")
        print("     英字の残り:", english(t))
        return t

    forms = q("records.listConsentForms")
    ok("同意書のひな形が10種類とも日本語", len(forms) >= 10 and all(re.search("[ぁ-ん]", f["title"]) for f in forms), [f["title"] for f in forms])
    pets = q("patients.list", {})
    pets = pets if isinstance(pets, list) else next(v for v in pets.values() if isinstance(v, list))
    pid = pets[0]["id"]
    surg = next(f for f in forms if f["slug"] == "surgery-anesthesia")
    s, r = m("records.createConsentRequest", {"patientId": pid, "formId": surg["id"]})
    ok("空欄が残ったひな形では署名の案内を作れない", s >= 400, s)
    body = surg["body"].replace("手術・処置の内容：____", "手術・処置の内容：歯の処置").replace("電話番号：____", "電話番号：090-0000-0000").replace("（スタッフ：送る前にどちらかを消す）", "").replace(" ／ 蘇生を行わない", "")
    s, r = m("records.createConsentRequest", {"patientId": pid, "formId": surg["id"], "title": surg["title"], "bodyText": body})
    ok("埋めると作れる", s == 200, s if s == 200 else str(r)[:300])
    tok = re.search(r'"token": ?"([^"]+)"|/sign/([A-Za-z0-9_-]+)', json.dumps(r))
    tok = tok.group(1) or tok.group(2)

    ph = b.new_context(viewport={"width": 390, "height": 844}, locale="ja-JP", device_scale_factor=2, accept_downloads=True).new_page()
    ph.goto(f"{B}/sign/{tok}", wait_until="networkidle")
    ph.wait_for_timeout(1500)
    t = ph.inner_text("body")
    ok("署名の画面が日本語", "手術・麻酔の同意書" in t and "任された代理人です" in t, english(t))
    ph.screenshot(path=str(OUT / "sign_sp.png"), full_page=True)
    ok("署名の画面が横にはみ出さない", ph.evaluate("document.documentElement.scrollWidth") <= 390)
    ph.locator("canvas").scroll_into_view_if_needed()
    box = ph.locator("canvas").bounding_box()
    ph.mouse.move(box["x"] + 40, box["y"] + 90)
    ph.mouse.down()
    for i in range(24):
        ph.mouse.move(box["x"] + 40 + i * 10, box["y"] + 90 + (-30 if i % 2 else 30))
    ph.mouse.up()
    ph.locator("input[type=text], input:not([type])").first.fill("渡邊 花子")
    ph.locator("input[type=checkbox]").check()
    ph.get_by_role("button", name="同意して署名").click()
    ph.wait_for_timeout(5000)
    t = ph.inner_text("body")
    btn = ph.locator("button")
    ok("署名できた", "署名" in t and btn.count() >= 1 and ph.locator("canvas").count() == 0, t[:160].replace("\n", " "))
    with ph.expect_download(timeout=30000) as d:
        btn.first.click()
    f = OUT / "consent.pdf"
    d.value.save_as(str(f))
    t = text(f)
    ok("同意書の PDF が日本語で読める", all(w in t for w in ("手術・麻酔の同意書", "署名した人：渡邊 花子", "日本時間", "歯の処置")), f"{f.stat().st_size:,} バイト")
    print("     英字の残り:", english(t))

    g.goto(f"{B}/patients/{pid}", wait_until="networkidle")
    g.wait_for_timeout(2500)
    save("summary", lambda: g.get_by_role("button", name="要約をダウンロード").click(), ["診療記録のまとめ", "患者の情報", "飼い主の情報"])

    g.goto(f"{B}/reports", wait_until="networkidle")
    g.wait_for_timeout(2500)
    pdfb = lambda: g.get_by_role("button", name=re.compile("PDF")).first.click()
    save("report-revenue", pdfb, ["収益レポート", "項目", "選んだ期間の合計"])
    for tab, must in (("予約", ["獣医師別", "完了率"]), ("サービス|診療", ["件数"]), ("在庫", ["在庫アラートレポート", "作成日"])):
        g.get_by_role("button", name=re.compile(f"^({tab})")).or_(g.get_by_role("tab", name=re.compile(f"^({tab})"))).last.click()
        g.wait_for_timeout(3000)
        save("report-" + tab.split("|")[0], pdfb, must)

    g.goto(f"{B}/billing", wait_until="networkidle")
    g.wait_for_timeout(2500)
    rows = g.locator("tbody tr")
    for i in range(min(rows.count(), 6)):
        rows.nth(i).click()
        g.wait_for_timeout(2500)
        if g.get_by_role("button", name=re.compile("PDF")).count():
            break
    save("invoice", lambda: g.get_by_role("button", name=re.compile("PDF")).last.click(), ["請求先", "小計", "消費税", "合計"])

    rx = next(((x["id"], r) for x in pets for r in q("records.listPrescriptions", {"patientId": x["id"]}) if r.get("effectiveStatus") == "active"), None)
    ok("有効な処方のある患者がいる", rx)
    if rx:
        g.goto(f"{B}/records?patientId={rx[0]}", wait_until="networkidle")
        g.wait_for_timeout(2000)
        g.get_by_role("button", name=re.compile("^処方")).or_(g.get_by_role("tab", name=re.compile("^処方"))).first.click()
        g.wait_for_timeout(2000)
        save("label", lambda: g.locator("button:enabled", has_text="ラベルを印刷").first.click(), ["患者：", "飼い主：", "処方した獣医師：", "日付："])
        i = subprocess.run(["pdfinfo", str(OUT / "label.pdf")], capture_output=True, text=True).stdout
        ok("薬のラベルが 4×2 インチの1枚", re.search(r"Pages: +1\n", i) and re.search(r"Page size: +288 x 144 pts", i), re.findall(r"Page size:.*", i))
    b.close()
print("NG", ng, "件")
sys.exit(1 if ng else 0)
