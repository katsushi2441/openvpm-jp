#!/usr/bin/env python3
"""全部の画面を開いて、残っている英語を拾う（日本語版の点検）。
  BASE=http://127.0.0.1:18493 /usr/bin/python3 jp/scripts/crawl_english.py [--shots 保存先] [--only 語]
見本データの入った環境で使う（ログインは見本の人）。タブ・「追加」などの入力欄・選択肢・入力例・読み上げ用の名前まで見る。
保存・送信・削除のボタンは押さない。英語が残っていれば場所つきで出して、終了コード 1。"""
import argparse, json, os, re, sys
from urllib.parse import quote
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright
B = os.environ.get("BASE", "http://127.0.0.1:18493").rstrip("/")
PATHBASE = "/" + B.split("/", 3)[3] if B.count("/") > 2 else ""
ap = argparse.ArgumentParser(); ap.add_argument("--shots"); ap.add_argument("--only"); ap.add_argument("--json"); ap.add_argument("--prepare", action="store_true", help="試す環境だけで使う。予約の受付ページ・飼い主ポータル・署名の案内を作って、その画面も見る"); A = ap.parse_args()
PW = "password123"; D = "@neighborhoodvet.example.com"
# 固有の名前・略語・単位・見本のメールなど、英語のままでよいもの
OKW = set("""OpenVPM OpenPIMS OPENVPM SOAP SMS CSV PDF API URL ID AI JSON HTML MFA TOTP GitHub AGPL Stripe IDEXX Antech Zoetis Heska Resend Telnyx Twilio HL FHIR DEA USDA VCPR A2P DLC EIN
BPM bpm kg mg mL ml lb lbs oz cm mm dL dl IU mEq mmHg pH cal kcal CRT BCS TPR DHPP FVRCP FeLV FIV PCR CBC ALT ALP BUN CREA GLU PCV WBC RBC HCT HGB PLT TP ALB GLOB TBIL AST CK UA PNG JPG JPEG WebP HEIC MB KB GB Google Apple Microsoft Chrome Safari iPhone iPad Android Wi Fi QR
Vetcove Rhapsody Outlook HomeAgain Vertex Gemini Borrelia burgdorferi AVImark Cornerstone ezyVet Shepherd Impromed Neo Digitail Vetspire Provet Covetrus Pulse Excel Claude ChatGPT GPT OpenAI Anthropic MCP Webhook Bearer JPY USD EUR GBP CAD AUD NZD Asia Tokyo UTC PIMS Pro Cloud Enterprise ZIP Enter Esc Tab Ctrl Shift Cmd PO BID SID TID QID PRN IM IV SC SQ q h XR MRI CT ECG VAT GST HST OK vs IP DB OS S O A P No""".split())
JS = r"""() => { const o=[]; const vis=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x);if(s.display==='none'||s.visibility==='hidden')return false}return true};
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n; while(n=w.nextNode()){const p=n.parentElement; if(!p||/^(SCRIPT|STYLE|NOSCRIPT|CODE|PRE|KBD)$/.test(p.tagName)||p.closest('code,pre,nextjs-portal'))continue; const t=n.textContent.trim(); if(t&&(p.tagName==='OPTION'||vis(p)))o.push([t,p.tagName.toLowerCase()])}
 for(const e of document.querySelectorAll('[placeholder],[title],[aria-label],[alt]')) for(const a of ['placeholder','title','aria-label','alt']){const v=e.getAttribute(a); if(v&&v.trim())o.push([v.trim(),'@'+a])}
 o.push([document.title,'title']); return o}"""
def english(t):
    if re.fullmatch(r"[\w.+-]+@[\w.-]+|https?://\S+|[A-Z0-9_-]+|\S*[/_]\S*", t): return []
    t2 = re.sub(r"\b[0-9a-f]{8}-[0-9a-f-]{27}\b|\b\d+ga\b|your-clinic-name|America/[A-Z]\w+( [A-Z]\w+)?|Stripe Connect|DS Plus MSM|alt\+T|https?://\S+|[\w.+-]+@[\w.-]+|\b[a-z]+[._][a-z_.]+\b|#\w+", " ", t)
    return [w for w in re.findall(r"[A-Za-z][A-Za-z'’]+", t2) if w not in OKW and not (w.isupper() and len(w) <= 4)]
def run(job):
    role, email, pages = job; found = {}; notes = []
    def grab(g, where):
        for t, k in g.evaluate(JS):
            e = english(t)
            if e: found.setdefault((t[:300], k), where)
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(viewport={"width": 1366, "height": 1000}, locale="ja-JP", timezone_id="Asia/Tokyo"); g = c.new_page(); g.set_default_timeout(8000)
        if email:
            g.goto(B + "/login", wait_until="networkidle"); g.fill("input[type=email]", email); g.fill("input[type=password]", PW); g.locator("button[type=submit]").first.click()
            g.wait_for_url(lambda u: "/login" not in u, timeout=60000)
        def ready():
            try: g.wait_for_load_state("networkidle", timeout=9000)
            except Exception: pass
            g.wait_for_timeout(500)
        for path in pages:
            if A.only and A.only not in path: continue
            try:
                r = g.goto(B + path, timeout=60000); ready()
                if r and r.status >= 400: notes.append(f"{role} {path}: HTTP {r.status}")
                grab(g, f"{role} {path}")
                if A.shots: g.screenshot(path=f"{A.shots}/{role}_{re.sub('[^A-Za-z]+','_',path)[:50]}.png", full_page=True)
                root = g.locator("main") if g.locator("main").count() else g.locator("body")
                tabs = root.locator("[role=tab], nav button, [data-tab]"); labels = []
                for i in range(min(tabs.count(), 30)): labels.append((tabs.nth(i).inner_text() or "").strip())
                views = [None] + [x for x in dict.fromkeys(labels) if x]
                for v in views:
                    if v:
                        try: root.locator("[role=tab], nav button, [data-tab]").filter(has_text=v).first.click(); ready(); grab(g, f"{role} {path} [{v[:20]}]")
                        except Exception as e: notes.append(f"{role} {path} [{v[:20]}] {str(e)[:60]}"); continue
                    # 入力欄を開くだけのボタン（保存・送信・削除は押さない）
                    names = [ (x.inner_text() or x.get_attribute("aria-label") or "").strip() for x in root.locator("button:visible").all()[:60]]
                    for nm in [x for x in dict.fromkeys(names) if x and "\n" not in x and re.search(r"追加|新規|作成|新しい|編集|記録|絞り込み|詳細|取り込|連絡|予約を|調整|New|Add|Edit", x) and not re.search(r"保存|送信|削除|確定|書き出|ダウンロード|完了|無効|Save|Send|サンプル|見本", x)][:12]:
                        try:
                            url = g.url; root.get_by_role("button", name=nm, exact=True).first.click(timeout=2500); g.wait_for_timeout(500); grab(g, f"{role} {path} [{(v or '')[:12]}→{nm[:16]}]")
                            if g.url != url: g.goto(B + path); ready(); (v and root.locator("[role=tab], nav button, [data-tab]").filter(has_text=v).first.click()); g.wait_for_timeout(500)
                            else: g.keyboard.press("Escape"); g.wait_for_timeout(150)
                        except Exception: pass
            except Exception as e: notes.append(f"{role} {path}: {str(e)[:100]}")
        b.close()
    return [(k[0], k[1], w) for k, w in found.items()], notes
def ids():
    """見本の患者・飼い主・来院の番号を画面の API から取る"""
    with sync_playwright() as p:
        b = p.chromium.launch(); c = b.new_context(); g = c.new_page(); g.goto(B + "/login", wait_until="networkidle"); g.fill("input[type=email]", "sarah.chen" + D); g.fill("input[type=password]", PW); g.locator("button[type=submit]").first.click(); g.wait_for_url(lambda u: "/login" not in u, timeout=60000)
        out = {}
        for k, sel in (("patient", "patients"), ("client", "clients")):
            g.goto(f"{B}/{sel}", wait_until="networkidle"); g.wait_for_timeout(1500); out[k] = re.findall(rf"/{sel}/([0-9a-f-]{{36}})", g.content())
            if not out[k]:
                g.locator("tbody tr").first.click(); g.wait_for_url(re.compile(rf"/{sel}/[0-9a-f-]{{36}}")); out[k] = [g.url.rstrip("/").split("/")[-1]]
        g.goto(f"{B}/schedule", wait_until="networkidle"); g.wait_for_timeout(1500); out["visit"] = re.findall(r"/encounters/([0-9a-f-]{36})", g.content())
        if A.prepare:
            def api(req, path, d=None, get=False):
                h = {"content-type": "application/json", "origin": B[:-len(PATHBASE)] if PATHBASE else B}
                r = req.get(f"{B}/api/trpc/{path}?input=" + quote(json.dumps({"json": d}))) if get else req.post(f"{B}/api/trpc/{path}", data=json.dumps({"json": d}), headers=h)
                j = r.json(); return j["result"]["data"]["json"] if "result" in j else print("※ 準備", path, str(j)[:300])
            def login(email):
                c = b.new_context(); g = c.new_page(); g.goto(B + "/login", wait_until="networkidle"); g.fill("input[type=email]", email + D); g.fill("input[type=password]", PW); g.locator("button[type=submit]").first.click(); g.wait_for_url(lambda u: "/login" not in u, timeout=60000); return c.request
            ad, dr, pub = login("admin"), c.request, []
            pg = api(ad, "booking.getMyPage", None, True) or {}
            ty = api(ad, "appointments.listTypes", None, True) or []
            if ty:
                conf = {**(pg.get("config") or {}), "bookableTypeIds": [t["id"] for t in ty]}
                if api(ad, "booking.savePage", {"slug": "mihon-tenken", "published": True, "config": conf}): pub.append("/book/mihon-tenken")
            t = api(ad, "clients.rotatePortalAccessToken", {"id": out["client"][0]})
            if t: pub += ["/portal/access/" + t["accessToken"], "/portal", "/portal/appointments", "/portal/book", "/portal/invoices", "/portal/messages"]
            pets = (api(ad, "clients.getById", {"id": out["client"][0]}, True) or {}).get("patients") or []
            if t and pets: pub.append("/portal/pets/" + pets[0]["id"])
            forms = api(dr, "records.listConsentForms", None, True) or []
            f = next((x for x in forms if "____" not in x["body"] and "（スタッフ：" not in x["body"]), None)
            r = f and api(dr, "records.createConsentRequest", {"patientId": out["patient"][0], "formId": f["id"]})
            tk = r and re.search(r'"token": ?"([^"]+)"|/sign/([A-Za-z0-9_-]+)', json.dumps(r))
            if tk: pub.append("/sign/" + (tk.group(1) or tk.group(2)))
            out["public"] = pub; print("準備した画面:", [re.sub(r"/[\w-]{25,}", "/…", u) for u in pub])
        b.close(); return out
if __name__ == "__main__":
    if A.shots: os.makedirs(A.shots, exist_ok=True)
    x = ids(); P, C = x["patient"][0], x["client"][0]; V = x["visit"][:1] + os.environ.get("VISITS", "").split()
    extra = x.get("public", []) + os.environ.get("PUBLIC_PATHS", "").split()   # 飼い主の画面（/portal/<札> /sign/<札> /book/<名> など）
    vet, adm, fd = "sarah.chen" + D, "admin" + D, "casey.reed" + D
    jobs = [("獣医師", vet, ["/", "/schedule", "/whiteboard", "/patients", "/patients/new"]),
            ("獣医師", vet, [f"/patients/{P}", f"/patients/{P}/edit", "/patients/duplicates"]),
            ("獣医師", vet, [f"/records?patientId={P}", "/records", f"/records/new-soap/{P}"]),
            ("獣医師", vet, [f"/encounters/{v}" for v in V] + ["/lab-results", "/agent"]),
            ("受付", fd, ["/", "/clients", "/clients/new", f"/clients/{C}", f"/clients/{C}/edit", "/inbox"]),
            ("受付", fd, ["/billing", "/billing/new", "/care-reminders", "/recalls"]),
            ("管理者", adm, ["/settings"]),
            ("管理者", adm, ["/inventory", "/controlled-substances", "/reports", "/migration-archive", "/onboarding"]),
            ("だれでも", None, ["/login", "/register", "/forgot-password", "/reset-password?token=x", "/verify-email?token=x", "/accept-invite?token=x", "/clinic-fit", "/email-preferences", "/portal"]),
            ("飼い主", None, extra)]
    allf, alln = {}, []
    with ProcessPoolExecutor(5) as ex:
        for f, n in ex.map(run, jobs):
            alln += n
            for t, k, w in f: allf.setdefault((t, k), w)
    for (t, k), w in sorted(allf.items(), key=lambda i: i[1]): print(f"{w}\t{k}\t{t[:200]}")
    for n in alln: print("※", n)
    if A.json: json.dump([[t, k, w] for (t, k), w in allf.items()], open(A.json, "w"), ensure_ascii=False, indent=0)
    print(f"英語が残っている文字: {len(allf)} 件"); sys.exit(1 if allf else 0)
